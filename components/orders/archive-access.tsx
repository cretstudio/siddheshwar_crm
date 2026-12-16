"use client"

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { usePathname } from "next/navigation"
import { Loader2 } from "lucide-react"
import { useAppSelector } from "@/hooks/use-redux"
import { isSuperAdminUser } from "@/lib/store/auth-slice"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const ArchiveContext = createContext<{ archiveKey: string; unlock: (key: string) => void; lock: () => void } | null>(null)

export function ArchiveAccessProvider({ children }: { children: ReactNode }) {
  const user = useAppSelector((state) => state.auth.user)
  const pathname = usePathname()
  const [access, setAccess] = useState<{ userId: string; key: string } | null>(null)
  const authorized = Boolean(user && isSuperAdminUser(user))
  useEffect(() => { setAccess(null) }, [user?.id, authorized])
  useEffect(() => { if (pathname !== "/orders/archive") setAccess(null) }, [pathname])
  return <ArchiveContext.Provider value={{
    archiveKey: authorized && access?.userId === user?.id ? access?.key || "" : "",
    unlock: (key) => { if (user && authorized) setAccess({ userId: user.id, key }) },
    lock: () => setAccess(null),
  }}>{children}</ArchiveContext.Provider>
}

export function useArchiveAccess() {
  const context = useContext(ArchiveContext)
  if (!context) throw new Error("Archive access requires the orders layout")
  return context
}

export function ArchiveAccessDialog({ open, onCancel, onUnlocked }: { open: boolean; onCancel: () => void; onUnlocked: () => void }) {
  const { unlock } = useArchiveAccess()
  const [passcode, setPasscode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [retryAt, setRetryAt] = useState(0)
  const [now, setNow] = useState(Date.now())
  const inFlight = useRef(false)
  useEffect(() => { if (!open) { setPasscode(""); setError("") } }, [open])
  useEffect(() => {
    if (!retryAt) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [retryAt])
  const wait = Math.max(0, Math.ceil((retryAt - now) / 1000))
  const submit = async () => {
    if (inFlight.current || wait) return
    if (passcode.length < 8 || passcode.length > 128 || !passcode.trim()) { setError("Use a passcode of 8-128 characters."); return }
    inFlight.current = true
    setBusy(true)
    setError("")
    try {
      const response = await apiFetch(`${API_ROUTES.orders.archive}?page=1&itemPerPage=1`, { headers: { "X-Archive-Key": passcode }, cache: "no-store" })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (response.status === 429) {
          const seconds = Number(response.headers.get("Retry-After")) || 60
          setRetryAt(Date.now() + seconds * 1000)
          setNow(Date.now())
        }
        throw new Error(data.message || "Could not open Archive. Check the passcode or initialize it in Store Settings.")
      }
      unlock(passcode)
      setPasscode("")
      onUnlocked()
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not open Archive.") }
    finally { inFlight.current = false; setBusy(false) }
  }
  return <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen && !busy) onCancel() }}>
    <DialogContent className="sm:max-w-md"><form onSubmit={(event) => { event.preventDefault(); void submit() }}>
      <DialogHeader><DialogTitle>Open Archive</DialogTitle><DialogDescription>Enter the archive passcode to view deleted orders. SuperAdmin access is required.</DialogDescription></DialogHeader>
      <div className="space-y-2 py-4"><Label htmlFor="orders-archive-key">Archive passcode</Label><Input id="orders-archive-key" type="password" autoComplete="off" autoFocus minLength={8} maxLength={128} value={passcode} onChange={(event) => setPasscode(event.target.value)} disabled={busy} />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {wait > 0 && <p role="status" className="text-sm text-muted-foreground">Try again in {wait} seconds.</p>}
      </div>
      <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button><Button type="submit" disabled={busy || wait > 0 || passcode.length < 8}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Open Archive</Button></DialogFooter>
    </form></DialogContent>
  </Dialog>
}
