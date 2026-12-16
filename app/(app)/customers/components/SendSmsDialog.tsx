"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import { apiCall } from "@/hooks/use-api"
import { formatAdminPhone } from "@/lib/admin-phone-display"

interface SendSmsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedCustomers: Array<{ id: string; phone: string }>
  onSuccess?: () => void
}

export function SendSmsDialog({ open, onOpenChange, selectedCustomers, onSuccess }: SendSmsDialogProps) {
  const [message, setMessage] = useState("")
  const [isSending, setIsSending] = useState(false)
  const { toast } = useToast()

  const handleSendSms = async () => {
    if (!message.trim()) {
      toast({
        title: "Error",
        description: "Please enter a message to send.",
        variant: "destructive",
      })
      return
    }

    const phoneNumbers = selectedCustomers
      .map((c) => c.phone)
      .filter((phone): phone is string => !!phone)

    if (phoneNumbers.length === 0) {
      toast({
        title: "Error",
        description: "No valid phone numbers found for selected customers.",
        variant: "destructive",
      })
      return
    }

    setIsSending(true)

    try {
      const { data, error } = await apiCall("/api/sms/send", {
        method: "POST",
        body: JSON.stringify({
          message,
          phoneNumbers,
        }),
      })

      if (error) {
        throw new Error(error)
      }

      toast({
        title: "Success",
        description: "SMS sent successfully!",
      })

      onOpenChange(false)
      setMessage("")
      onSuccess?.()
    } catch (error) {
      console.error("Error sending SMS:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to send SMS",
        variant: "destructive",
      })
    } finally {
      setIsSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Send SMS to {selectedCustomers.length} Customer{selectedCustomers.length !== 1 ? 's' : ''}</DialogTitle>
          <DialogDescription>
            Send a message to the selected customer(s). This will be sent via Notify.lk.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="message">Message</Label>
            <Textarea
              id="message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={6}
              className="resize-none"
            />
            <p className="text-sm text-muted-foreground">
              Characters: {message.length} (SMS limit: 160 characters per message)
            </p>
          </div>
          <div className="space-y-2">
            <Label>Recipients ({selectedCustomers.length})</Label>
            <div className="max-h-40 overflow-y-auto border rounded-md p-2 text-sm">
              {selectedCustomers.map((customer) => (
                <div key={customer.id} className="py-1">
                  <div className="font-medium">
                    {formatAdminPhone(customer.phone, "No phone number")}
                    {!customer.phone && <span className="text-muted-foreground">No phone number</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSending}
          >
            Cancel
          </Button>
          <Button onClick={handleSendSms} disabled={isSending || !message.trim()}>
            {isSending ? "Sending..." : "Send SMS"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
