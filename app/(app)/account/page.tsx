"use client"

import { ChangeEvent, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Camera, Loader2, Trash2, UserRound } from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth, useSession } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { uploadMediaFile } from "@/lib/media-upload"

const normalizePhone = (value: string) => value.replace(/\D/g, "").slice(0, 10)
const isValidPhone = (value: string) => /^[6-9]\d{9}$/.test(normalizePhone(value))

export default function MyAccountPage() {
  const { data: session } = useSession()
  const { updateProfile } = useAuth()
  const { toast } = useToast()
  const user = session?.user
  const currentName = user?.name || user?.fullName || ""
  const currentPhone = user?.phone || ""
  const currentAvatar = user?.avatar || ""
  const [name, setName] = useState(currentName)
  const [phone, setPhone] = useState(normalizePhone(currentPhone))
  const [avatar, setAvatar] = useState(currentAvatar)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [avatarMediaId, setAvatarMediaId] = useState<string | null | undefined>(undefined)
  const avatarInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setName(currentName)
    setPhone(normalizePhone(currentPhone))
    setAvatar(currentAvatar)
  }, [currentName, currentPhone, currentAvatar])

  const selectAvatar = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    setError("")
    setUploadingAvatar(true)
    try {
      const uploaded = await uploadMediaFile(file)
      setAvatarMediaId(uploaded.mediaId)
      setAvatar(uploaded.publicUrl || URL.createObjectURL(uploaded.file))
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to upload the selected image.")
    } finally { setUploadingAvatar(false) }
  }

  const saveProfile = async () => {
    setError("")

    if (!name.trim()) {
      setError("Name is required.")
      return
    }

    if (phone && !isValidPhone(phone)) {
      setError("Enter a valid 10 digit phone number.")
      return
    }

    if (!user?.id) {
      setError("Unable to update profile because the user ID is missing.")
      return
    }

    try {
      setSaving(true)
      const normalizedPhone = normalizePhone(phone)
      const payload = {
        fullName: name.trim(),
        phone: normalizedPhone,
        ...(avatarMediaId !== undefined ? { mediaId: avatarMediaId } : {}),
      }
      const response = await apiFetch(`${API_ROUTES.users.base}/admins/${encodeURIComponent(user.id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data?.message || data?.error || "Unable to update profile.")
      }

      const updatedAdmin = data?.admin || data?.data?.admin || data?.data || {}
      const updatedName = updatedAdmin.fullName || name.trim()
      const updatedPhone = updatedAdmin.phone || normalizedPhone
      const updatedAvatar = (updatedAdmin.avatar ?? avatar) || null
      updateProfile({ name: updatedName, fullName: updatedName, phone: updatedPhone, avatar: updatedAvatar })
      toast({ title: "Account updated", description: data?.message || "Your profile details have been saved." })
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to update profile.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-3 mb-1">
          <Link href="/dashboard"><ArrowLeft className="h-4 w-4" />Back to Dashboard</Link>
        </Button>
        <h1 className="text-3xl font-bold tracking-tight">My Account</h1>
        <p className="mt-1 text-muted-foreground">Update your profile details.</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
              <UserRound className="h-5 w-5 text-muted-foreground" />
            </span>
            <div>
              <CardTitle>Profile Details</CardTitle>
              <CardDescription>Changes are saved to your administrator profile.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-4 rounded-xl border bg-muted/20 p-4 sm:flex-row sm:items-center">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-background">
              {avatar ? (
                <img src={avatar} alt="Profile picture preview" className="h-full w-full object-cover" />
              ) : (
                <UserRound className="h-10 w-10 text-muted-foreground" />
              )}
            </div>
            <div className="space-y-2">
              <div>
                <p className="text-sm font-medium">Profile Picture</p>
                <p className="text-xs text-muted-foreground">Upload a JPG, PNG or WebP. Large images are compressed automatically with high visual quality.</p>
              </div>
              <input ref={avatarInputRef} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" onChange={(event) => void selectAvatar(event)} disabled={uploadingAvatar} className="hidden" />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => avatarInputRef.current?.click()} disabled={saving || uploadingAvatar}>
                  {uploadingAvatar ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                  {uploadingAvatar ? "Uploading..." : avatar ? "Change Picture" : "Upload Picture"}
                </Button>
                {avatar ? (
                  <Button type="button" variant="ghost" size="sm" onClick={() => { setAvatar(""); setAvatarMediaId(null) }} disabled={saving || uploadingAvatar} className="text-destructive hover:text-destructive">
                    <Trash2 className="h-4 w-4" />
                    Remove
                  </Button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="account-name">Name</Label>
                  <Input id="account-name" value={name} onChange={(event) => setName(event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="account-phone">Phone Number</Label>
                  <Input
                    id="account-phone"
                    inputMode="numeric"
                    maxLength={10}
                    value={phone}
                    onChange={(event) => setPhone(normalizePhone(event.target.value))}
                  />
                </div>
          </div>
          <div className="flex justify-end">
            <Button onClick={saveProfile} disabled={saving || uploadingAvatar}>
              {saving || uploadingAvatar ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {uploadingAvatar ? "Uploading Picture" : "Save Changes"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
