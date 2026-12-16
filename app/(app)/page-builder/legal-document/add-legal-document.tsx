"use client"

import { useState, type FormEvent } from "react"
import { Loader2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createLegalDocument, legalRequestMessage } from "./legal-document-api"

export function AddLegalDocument({ onCreated }: { onCreated: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  function changeOpen(nextOpen: boolean) {
    if (creating) return
    setOpen(nextOpen)
    setTitle("")
    setError(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedTitle = title.trim()
    if (creating || !trimmedTitle) return

    setError(null)
    setCreating(true)
    let document
    try {
      document = await createLegalDocument(trimmedTitle)
    } catch (error) {
      setError(legalRequestMessage(error))
      return
    } finally {
      setCreating(false)
    }

    setOpen(false)
    setTitle("")
    onCreated(document.id)
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button"><Plus aria-hidden />Add Document</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Document</DialogTitle>
          <DialogDescription>Create an unpublished legal document draft.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="new-legal-document-title">Title</Label>
            <Input
              id="new-legal-document-title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value)
                setError(null)
              }}
              placeholder="Warranty Policy"
              maxLength={191}
              required
              disabled={creating}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "new-legal-document-error" : undefined}
            />
            {error && <p id="new-legal-document-error" role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => changeOpen(false)} disabled={creating}>Cancel</Button>
            <Button type="submit" disabled={creating || !title.trim()}>
              {creating && <Loader2 aria-hidden className="animate-spin" />}
              {creating ? "Creating…" : "Create Draft"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
