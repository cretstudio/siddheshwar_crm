"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowDown, ArrowUp, GripVertical, Loader2 } from "lucide-react"

import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { useToast } from "@/hooks/use-toast"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  HeaderNavigationItem,
  headerNavigationTypeLabel,
} from "../header-navigation-data"

// Reordering is saved through the same PATCH endpoint the edit form uses, one
// request per item, after the user pauses. The pause keeps a fast sequence of
// drags from firing a request per drop.
const SAVE_DEBOUNCE_MS = 800
// Position is a global sequence, so the dialog always loads the full ordered
// list rather than the paginated page the table is showing. 99 is the maximum
// page size the header-navigation endpoint accepts.
const REORDER_PAGE_SIZE = 99

export function HeaderNavigationReorderDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const [items, setItems] = useState<HeaderNavigationItem[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const saveTimerRef = useRef<number | null>(null)
  // The pending order is held in a ref so a debounce that fires after more
  // drops always persists the latest arrangement.
  const pendingRef = useRef<HeaderNavigationItem[]>([])
  const savingRef = useRef(false)
  const queuedRef = useRef(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const query = new URLSearchParams({
        page: "1",
        limit: String(REORDER_PAGE_SIZE),
        sortBy: "displayOrder",
        order: "asc",
      })
      const response = await apiFetchDeduped(
        `${API_ROUTES.headerNavigation.base}?${query.toString()}`,
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message || "Failed to load navigation items")
      const list: HeaderNavigationItem[] = Array.isArray(data.data) ? data.data : []
      const ordered = [...list].sort(
        (a, b) => Number(a.displayOrder ?? 0) - Number(b.displayOrder ?? 0),
      )
      setItems(ordered)
      pendingRef.current = ordered
    } catch (error) {
      toast({
        title: "Unable to load navigation items",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  useEffect(
    () => () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current)
    },
    [],
  )

  const persist = useCallback(
    async (ordered: HeaderNavigationItem[]) => {
      // A move can land while the previous save is still running. Serialize
      // them, and remember that a newer order is waiting so it is not lost.
      if (savingRef.current) {
        queuedRef.current = true
        return
      }
      savingRef.current = true
      setSaving(true)
      try {
        // Every item is rewritten because a move shifts the position of all
        // items between the source and the target.
        const results = await Promise.all(
          ordered.map((entry, index) =>
            apiFetch(
              `${API_ROUTES.headerNavigation.base}/${encodeURIComponent(entry.id)}`,
              { method: "PATCH", body: JSON.stringify({ displayOrder: index }) },
            ),
          ),
        )
        const failed = results.findIndex((response) => !response.ok)
        if (failed !== -1) {
          const body = await results[failed].json().catch(() => ({}))
          throw new Error(body.message || "Failed to save the new order")
        }
        toast({ title: "Navigation order updated" })
        onSaved()
      } catch (error) {
        toast({
          title: "Unable to save the new order",
          description: error instanceof Error ? error.message : "Please try again.",
          variant: "destructive",
        })
        // Re-read so the list reflects the order the server actually stored.
        await load()
      } finally {
        savingRef.current = false
        setSaving(false)
        if (queuedRef.current) {
          queuedRef.current = false
          await persist(pendingRef.current)
        }
      }
    },
    [load, onSaved, toast],
  )

  const scheduleSave = useCallback(() => {
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current)
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null
      void persist(pendingRef.current)
    }, SAVE_DEBOUNCE_MS)
  }, [persist])

  const applyOrder = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return
    setItems((current) => {
      const next = [...current]
      const [moved] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, moved)
      pendingRef.current = next
      return next
    })
    scheduleSave()
  }

  const moveBy = (index: number, offset: number) => {
    const target = index + offset
    if (target < 0 || target >= items.length) return
    applyOrder(index, target)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && saveTimerRef.current !== null) {
          // Flush a pending change instead of dropping it on close.
          window.clearTimeout(saveTimerRef.current)
          saveTimerRef.current = null
          void persist(pendingRef.current)
        }
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Reorder Navigation</DialogTitle>
          <DialogDescription>
            Drag an item, or use the arrows, to set the order it appears in the
            Website header. Changes save automatically a moment after each move.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
          {loading ? (
            <div className="flex h-40 items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : items.length ? (
            items.map((item, index) => (
              <div
                key={item.id}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault()
                  if (draggedIndex === null) return
                  applyOrder(draggedIndex, index)
                  setDraggedIndex(null)
                }}
                className={`flex items-center gap-3 rounded-lg border bg-background px-3 py-2.5 transition ${
                  draggedIndex === index
                    ? "border-primary/30 bg-primary/5"
                    : "hover:bg-muted/40"
                }`}
              >
                <div
                  draggable
                  role="button"
                  tabIndex={0}
                  title="Drag to reorder"
                  aria-label={`Drag to reorder ${item.resolvedLabel || item.label || "navigation item"}`}
                  className="cursor-grab rounded p-1 text-muted-foreground active:cursor-grabbing"
                  onDragStart={(event) => {
                    setDraggedIndex(index)
                    event.dataTransfer.effectAllowed = "move"
                  }}
                  onDragEnd={() => setDraggedIndex(null)}
                >
                  <GripVertical className="h-4 w-4" />
                </div>
                <span className="w-6 shrink-0 text-center text-sm tabular-nums text-muted-foreground">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {item.resolvedLabel || item.label || "Untitled"}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {item.resolvedUrl || item.customUrl || "-"}
                  </p>
                </div>
                <Badge variant="outline" className="shrink-0">
                  {headerNavigationTypeLabel(item.type)}
                </Badge>
                {!item.isVisible && (
                  <Badge variant="secondary" className="shrink-0">
                    Hidden
                  </Badge>
                )}
                <div className="flex shrink-0 items-center">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    aria-label={`Move ${item.resolvedLabel || item.label || "item"} up`}
                    disabled={index === 0 || saving}
                    onClick={() => moveBy(index, -1)}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    aria-label={`Move ${item.resolvedLabel || item.label || "item"} down`}
                    disabled={index === items.length - 1 || saving}
                    onClick={() => moveBy(index, 1)}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No navigation items to reorder.
            </p>
          )}
        </div>
        <DialogFooter>
          {saving ? (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Saving order...
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Order is applied to every item, including hidden ones.
            </p>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
