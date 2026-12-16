"use client"

import { useState } from "react"
import { KeyRound, Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"

export function ArchivePasscodeSettings() {
  const [archivePasscode, setArchivePasscode] = useState("")
  const [archivePasscodeConfirmation, setArchivePasscodeConfirmation] = useState("")
  const [isUpdatingArchivePasscode, setIsUpdatingArchivePasscode] = useState(false)
  const { toast } = useToast()

  const updateArchivePasscode = async () => {
    if (isUpdatingArchivePasscode) return
    if (archivePasscode.length < 8 || archivePasscode.length > 128 || !archivePasscode.trim()) {
      toast({
        title: "Invalid archive passcode",
        description: "Use between 8 and 128 characters.",
        variant: "destructive",
      })
      return
    }
    if (archivePasscode !== archivePasscodeConfirmation) {
      toast({
        title: "Passcodes do not match",
        description: "Re-enter the same passcode in both fields.",
        variant: "destructive",
      })
      return
    }

    setIsUpdatingArchivePasscode(true)
    try {
      const response = await apiFetch(API_ROUTES.orders.archivePasscode, {
        method: "PATCH",
        body: JSON.stringify({ newPasscode: archivePasscode }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data?.message || data?.error || "Failed to update archive passcode")
      }
      setArchivePasscode("")
      setArchivePasscodeConfirmation("")
      toast({
        title: "Archive passcode updated",
        description: data?.message || "The new archive passcode is active.",
      })
    } catch (error) {
      toast({
        title: "Could not update archive passcode",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsUpdatingArchivePasscode(false)
    }
  }

  return (
    <Card className="border-amber-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-amber-600" />
          Order Deletion & Archive Passcode
        </CardTitle>
        <CardDescription>
          Set or replace the passcode required to delete orders and view archived orders. Changes take effect immediately.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            void updateArchivePasscode()
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="archivePasscode">New passcode</Label>
              <Input
                id="archivePasscode"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                value={archivePasscode}
                onChange={(event) => setArchivePasscode(event.target.value)}
                disabled={isUpdatingArchivePasscode}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="archivePasscodeConfirmation">Confirm passcode</Label>
              <Input
                id="archivePasscodeConfirmation"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                value={archivePasscodeConfirmation}
                onChange={(event) => setArchivePasscodeConfirmation(event.target.value)}
                disabled={isUpdatingArchivePasscode}
              />
            </div>
          </div>
          <div className="flex flex-col gap-3 rounded-lg border border-amber-100 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-amber-900">
              Use 8-128 characters. The existing passcode is not required and will stop working after this update.
            </p>
            <Button
              type="submit"
              className="shrink-0"
              disabled={isUpdatingArchivePasscode || !archivePasscode || !archivePasscodeConfirmation}
            >
              {isUpdatingArchivePasscode && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isUpdatingArchivePasscode ? "Updating..." : "Update Passcode"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
