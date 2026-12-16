"use client"

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { AlertCircle, Building2, Globe2, Loader2, MapPin, Pencil, Phone, Plus, Save, Trash2, Upload, X } from "lucide-react"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/components/ui/use-toast"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { codMaxOrderAmountValue, isValidCodMaxOrderAmount } from "@/lib/store-settings-cod"

interface StoreSettingsFormProps { onError?: (error: string) => void }
type SocialLinks = Record<"instagram" | "facebook" | "twitter" | "pinterest" | "youtube" | "linkedin" | "website", string>
type StoreHour = { days: string; hours: string }
type StoreAddress = { title: string; addressLine1: string; addressLine2: string; landmark: string; city: string; state: string; country: string; postalCode: string }
type PlatformSettingForm = {
  codMaxOrderAmount: string;
  isDiscountEnabled: boolean;
  platformName: string; businessName: string; GSTNumber: string; returnWindowDays: string; exchangeCoveragePercent: string; refundCoveragePercent: string; supportContact: string; whatsAppNumber: string; supportEmail: string; address: string; socialLinks: SocialLinks; storeHours: StoreHour[]; storeAddress: StoreAddress[]
}
type PlatformSetting = Partial<Omit<PlatformSettingForm, "codMaxOrderAmount">> & { codMaxOrderAmount?: string | null; id?: string; signature?: string | null; exchangeCoveragePercent?: string | number | null; refundCoveragePercent?: string | number | null; returnWindowDays?: number | string | null; socialLinks?: Partial<Record<string, string | null>> | null; storeHours?: Array<Partial<StoreHour>> | null; storeAddress?: Array<Partial<StoreAddress>> | null }
type SettingsListResponse = { settings?: PlatformSetting[]; setting?: PlatformSetting; data?: PlatformSetting | PlatformSetting[] | { settings?: PlatformSetting[]; setting?: PlatformSetting } }

const socialLinkLabels: Record<keyof SocialLinks, string> = { instagram: "Instagram", facebook: "Facebook", twitter: "Twitter", pinterest: "Pinterest", youtube: "YouTube", linkedin: "LinkedIn", website: "Website" }
const socialLinkPlaceholders: Record<keyof SocialLinks, string> = {
  instagram: "https://instagram.com/yourstore",
  facebook: "https://facebook.com/yourstore",
  twitter: "https://twitter.com/yourstore",
  pinterest: "https://pinterest.com/yourstore",
  youtube: "https://youtube.com/@yourstore",
  linkedin: "https://linkedin.com/company/yourstore",
  website: "https://yourstore.com",
}
const emptySocialLinks: SocialLinks = Object.fromEntries(Object.keys(socialLinkLabels).map((key) => [key, ""])) as SocialLinks
const emptyStoreHour = (): StoreHour => ({ days: "", hours: "" })
const emptyStoreAddress = (): StoreAddress => ({ title: "", addressLine1: "", addressLine2: "", landmark: "", city: "", state: "", country: "India", postalCode: "" })
const emptyForm: PlatformSettingForm = { codMaxOrderAmount: "", isDiscountEnabled: false, platformName: "", businessName: "", GSTNumber: "", returnWindowDays: "", exchangeCoveragePercent: "", refundCoveragePercent: "", supportContact: "", whatsAppNumber: "", supportEmail: "", address: "", socialLinks: emptySocialLinks, storeHours: [], storeAddress: [] }

const stringValue = (value: unknown) => value === null || value === undefined ? "" : String(value)
const getApiErrorMessage = (data: unknown, fallback: string) => { const value = data as { message?: string; error?: string; errors?: Array<{ message?: string }> }; return value?.message || value?.error || value?.errors?.[0]?.message || fallback }
const hasAddressValue = (address: StoreAddress) => Object.values(address).some((value) => value.trim())
const isValidUrl = (value: string) => /^https?:\/\/\S+\.\S+/.test(value)
const takeSingleStoreHour = (hours: StoreHour[]): StoreHour[] => {
  const first = hours.find((hour) => hour.days.trim() || hour.hours.trim())
  return first ? [{ days: first.days, hours: first.hours }] : []
}
const normalizeSetting = (setting?: PlatformSetting | null): PlatformSettingForm => ({
  codMaxOrderAmount: setting?.codMaxOrderAmount ?? "",
  isDiscountEnabled: setting?.isDiscountEnabled === true,
  platformName: setting?.platformName || "", businessName: setting?.businessName || "", GSTNumber: setting?.GSTNumber || "", returnWindowDays: stringValue(setting?.returnWindowDays), exchangeCoveragePercent: stringValue(setting?.exchangeCoveragePercent), refundCoveragePercent: stringValue(setting?.refundCoveragePercent), supportContact: setting?.supportContact || "", whatsAppNumber: setting?.whatsAppNumber || "", supportEmail: setting?.supportEmail || "", address: setting?.address || "",
  socialLinks: Object.fromEntries((Object.keys(socialLinkLabels) as Array<keyof SocialLinks>).map((key) => [key, setting?.socialLinks?.[key] || ""])) as SocialLinks,
  storeHours: takeSingleStoreHour((setting?.storeHours || []).map((hour) => ({ days: hour.days || "", hours: hour.hours || "" }))),
  storeAddress: (setting?.storeAddress || []).map((address) => ({ title: address.title || "", addressLine1: address.addressLine1 || "", addressLine2: address.addressLine2 || "", landmark: address.landmark || "", city: address.city || "", state: address.state || "", country: address.country || "India", postalCode: address.postalCode || "" })),
})
const getFirstSetting = (data: SettingsListResponse): PlatformSetting | null => {
  if (Array.isArray(data.settings)) return data.settings[0] || null
  if (data.setting) return data.setting
  if (Array.isArray(data.data)) return data.data[0] || null
  if (data.data && "settings" in data.data && Array.isArray(data.data.settings)) return data.data.settings[0] || null
  if (data.data && "setting" in data.data) return data.data.setting || null
  return data.data && !Array.isArray(data.data) ? data.data as PlatformSetting : null
}
const getSetting = (data: unknown): PlatformSetting | null => { const value = data as { setting?: PlatformSetting; data?: PlatformSetting } & PlatformSetting; return value?.setting || value?.data || (value?.id ? value : null) }

const buildMultipartPayload = (form: PlatformSettingForm, signatureFile: File | null, clearSignature: boolean, isUpdate: boolean) => {
  const payload = new FormData()
  payload.append("isDiscountEnabled", String(form.isDiscountEnabled))
  if (form.codMaxOrderAmount !== "") payload.append("codMaxOrderAmount", form.codMaxOrderAmount)
  const scalarFields: Array<[keyof Omit<PlatformSettingForm, "socialLinks" | "storeHours" | "storeAddress" | "isDiscountEnabled">, string]> = [
    ["platformName", form.platformName], ["businessName", form.businessName], ["GSTNumber", form.GSTNumber], ["returnWindowDays", form.returnWindowDays], ["exchangeCoveragePercent", form.exchangeCoveragePercent], ["refundCoveragePercent", form.refundCoveragePercent], ["supportContact", form.supportContact], ["whatsAppNumber", form.whatsAppNumber], ["supportEmail", form.supportEmail], ["address", form.address],
  ]
  scalarFields.forEach(([key, value]) => payload.append(key, value.trim()))
  const socialLinks = Object.fromEntries(Object.entries(form.socialLinks).map(([key, value]) => [key, value.trim()]).filter(([, value]) => Boolean(value)))
  payload.append("socialLinks", JSON.stringify(socialLinks))
  payload.append("storeHours", JSON.stringify(takeSingleStoreHour(form.storeHours)))
  payload.append("storeAddress", JSON.stringify(form.storeAddress.filter(hasAddressValue)))
  if (signatureFile) payload.append("signature", signatureFile, signatureFile.name)
  else if (isUpdate && clearSignature) payload.append("signature", "")
  return payload
}

export function StoreSettingsForm({ onError }: StoreSettingsFormProps) {
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const savedFormRef = useRef<PlatformSettingForm>(emptyForm)
  const savedSignatureUrlRef = useRef("")
  const [settingId, setSettingId] = useState("")
  const [form, setForm] = useState<PlatformSettingForm>(emptyForm)
  const [signatureUrl, setSignatureUrl] = useState("")
  const [signatureFile, setSignatureFile] = useState<File | null>(null)
  const [signaturePreview, setSignaturePreview] = useState("")
  const [clearSignature, setClearSignature] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [isEditing, setIsEditing] = useState(false)

  useEffect(() => {
    let active = true
    const loadSettings = async () => {
      setIsLoading(true)
      try {
        const listResponse = await apiFetch(API_ROUTES.settings.base)
        const listData: SettingsListResponse = await listResponse.json().catch(() => ({}))
        if (!listResponse.ok) throw new Error(getApiErrorMessage(listData, "Failed to load platform settings"))
        const listedSetting = getFirstSetting(listData)
        let setting = listedSetting
        if (listedSetting?.id) {
          const detailResponse = await apiFetch(`${API_ROUTES.settings.base}/${encodeURIComponent(listedSetting.id)}`)
          const detailData = await detailResponse.json().catch(() => ({}))
          if (!detailResponse.ok) throw new Error(getApiErrorMessage(detailData, "Failed to load platform setting details"))
          setting = getSetting(detailData) || listedSetting
        }
        if (!active) return
        setSettingId(setting?.id || "")
        const normalized = normalizeSetting(setting)
        savedFormRef.current = normalized
        setForm(normalized)
        setSignatureUrl(setting?.signature || "")
        setSignatureFile(null); setSignaturePreview(""); setClearSignature(false)
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to load platform settings"
        toast({ title: "Error", description: message, variant: "destructive" }); onError?.(message)
      } finally { if (active) setIsLoading(false) }
    }
    void loadSettings()
    return () => { active = false }
  }, [onError, toast])

  useEffect(() => () => { if (signaturePreview.startsWith("blob:")) URL.revokeObjectURL(signaturePreview) }, [signaturePreview])

  const updateField = (field: Exclude<keyof PlatformSettingForm, "socialLinks" | "storeHours" | "storeAddress" | "isDiscountEnabled">, value: string) => setForm((current) => ({ ...current, [field]: value }))
  const updateSocialLink = (field: keyof SocialLinks, value: string) => setForm((current) => ({ ...current, socialLinks: { ...current.socialLinks, [field]: value } }))
  const updateStoreHour = (field: keyof StoreHour, value: string) => setForm((current) => ({ ...current, storeHours: [{ ...(current.storeHours[0] ?? emptyStoreHour()), [field]: value }] }))
  const updateStoreAddress = (index: number, field: keyof StoreAddress, value: string) => setForm((current) => ({ ...current, storeAddress: current.storeAddress.map((address, itemIndex) => itemIndex === index ? { ...address, [field]: value } : address) }))

  const handleSignatureChange = (file: File | null) => {
    if (!file) return
    if (!file.type.startsWith("image/")) { toast({ title: "Invalid signature", description: "Choose an image file for the signature.", variant: "destructive" }); return }
    if (signaturePreview.startsWith("blob:")) URL.revokeObjectURL(signaturePreview)
    setSignatureFile(file); setSignaturePreview(URL.createObjectURL(file)); setClearSignature(false)
  }
  const removeSignature = () => {
    if (signaturePreview.startsWith("blob:")) URL.revokeObjectURL(signaturePreview)
    setSignatureFile(null); setSignaturePreview(""); setSignatureUrl(""); setClearSignature(Boolean(settingId))
    if (fileInputRef.current) fileInputRef.current.value = ""
  }
  const startEditing = () => {
    savedFormRef.current = form
    savedSignatureUrlRef.current = signatureUrl
    setSignatureFile(null); setSignaturePreview(""); setClearSignature(false)
    setIsEditing(true)
  }
  const cancelEditing = () => {
    setForm(savedFormRef.current)
    setSignatureUrl(savedSignatureUrlRef.current)
    setSignatureFile(null); setSignaturePreview(""); setClearSignature(false)
    if (fileInputRef.current) fileInputRef.current.value = ""
    setIsEditing(false)
  }
  const validate = () => {
    if (!isValidCodMaxOrderAmount(form.codMaxOrderAmount)) return "Enter a COD maximum from 0 to 9999999999.99 with up to two decimal places, or leave it blank."
    if (!form.platformName.trim()) return "Platform name is required."
    if (!form.businessName.trim()) return "Business name is required."
    if (!form.supportContact.trim()) return "Support contact is required."
    if (!form.supportEmail.trim()) return "Support email is required."
    if (!Number.isInteger(Number(form.returnWindowDays)) || Number(form.returnWindowDays) < 0) return "Return window must be a whole number of days."
    if (!Number.isFinite(Number(form.exchangeCoveragePercent))) return "Enter a valid exchange coverage percentage."
    if (!Number.isFinite(Number(form.refundCoveragePercent))) return "Enter a valid refund coverage percentage."
    if (form.storeAddress.filter(hasAddressValue).some((address) => !address.addressLine1.trim() || !address.city.trim() || !address.state.trim() || !address.country.trim())) return "Each store address needs address line 1, city, state, and country."
    const invalidSocialLink = (Object.keys(socialLinkLabels) as Array<keyof SocialLinks>).find((key) => form.socialLinks[key].trim() && !isValidUrl(form.socialLinks[key].trim()))
    if (invalidSocialLink) return `${socialLinkLabels[invalidSocialLink]} link must be a valid URL starting with http:// or https://.`
    if (form.storeHours.some((hour) => Boolean(hour.days.trim()) !== Boolean(hour.hours.trim()))) return "Store hours need both the days and the time range."
    return ""
  }
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validationError = validate()
    if (validationError) { toast({ title: "Required fields missing", description: validationError, variant: "destructive" }); return }
    setIsSubmitting(true)
    try {
      const isUpdate = Boolean(settingId)
      const endpoint = isUpdate ? `${API_ROUTES.settings.base}/${encodeURIComponent(settingId)}` : API_ROUTES.settings.base
      const multipart = buildMultipartPayload(form, signatureFile, clearSignature, isUpdate)
      const json = Object.fromEntries(multipart.entries()) as Record<string, unknown>
      json.isDiscountEnabled = form.isDiscountEnabled
      json.codMaxOrderAmount = codMaxOrderAmountValue(form.codMaxOrderAmount)
      for (const key of ["returnWindowDays", "exchangeCoveragePercent", "refundCoveragePercent"]) json[key] = Number(json[key])
      for (const key of ["socialLinks", "storeHours", "storeAddress"]) json[key] = JSON.parse(String(json[key]))
      const response = await apiFetch(endpoint, { method: isUpdate ? "PATCH" : "POST", body: signatureFile ? multipart : JSON.stringify(json) })
      let data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getApiErrorMessage(data, "Failed to save platform settings"))
      // Multipart cannot clear the COD maximum: follow an upload with actual JSON null.
      if (signatureFile && form.codMaxOrderAmount === "" && isUpdate) {
        const clearResponse = await apiFetch(endpoint, { method: "PATCH", body: JSON.stringify({ codMaxOrderAmount: null }) })
        const clearData = await clearResponse.json().catch(() => ({}))
        if (!clearResponse.ok) throw new Error(getApiErrorMessage(clearData, "Settings and signature saved, but the COD maximum could not be cleared. Please retry."))
        data = clearData
      }
      const savedSetting = getSetting(data)
      if (savedSetting) { setSettingId(savedSetting.id || settingId); const normalized = normalizeSetting(savedSetting); savedFormRef.current = normalized; setForm(normalized); setSignatureUrl(savedSetting.signature || "") }
      if (signaturePreview.startsWith("blob:")) URL.revokeObjectURL(signaturePreview)
      setSignatureFile(null); setSignaturePreview(""); setClearSignature(false)
      setIsEditing(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
      toast({ title: "Success", description: getApiErrorMessage(data, "Platform settings saved successfully") })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save platform settings"
      toast({ title: "Error", description: message, variant: "destructive" }); onError?.(message)
    } finally { setIsSubmitting(false) }
  }
  const deleteSetting = async () => {
    if (!settingId) return
    setIsDeleting(true)
    try {
      const response = await apiFetch(`${API_ROUTES.settings.base}/${encodeURIComponent(settingId)}`, { method: "DELETE" })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(getApiErrorMessage(data, "Failed to delete platform settings"))
      setSettingId(""); setForm(emptyForm); setSignatureUrl(""); setSignatureFile(null); setSignaturePreview(""); setClearSignature(false); setDeleteOpen(false)
      toast({ title: "Platform setting deleted", description: getApiErrorMessage(data, "The platform setting was soft-deleted successfully") })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to delete platform settings"
      toast({ title: "Error", description: message, variant: "destructive" }); onError?.(message)
    } finally { setIsDeleting(false) }
  }

  if (isLoading) return <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin" /><span className="ml-2">Loading platform settings...</span></div>
  const signatureSource = signaturePreview || signatureUrl

  if (!isEditing) {
    const hasSetting = Boolean(settingId)
    const savedHours = takeSingleStoreHour(form.storeHours)
    const savedAddresses = form.storeAddress.filter(hasAddressValue)
    const socialKeys = Object.keys(socialLinkLabels) as Array<keyof SocialLinks>
    return (
      <div className="space-y-8">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white/70 p-4 shadow-sm md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100">
              <Building2 className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">{hasSetting ? "Store settings" : "Store settings not configured yet"}</p>
              <p className="text-xs text-slate-500">{hasSetting ? "Review the current configuration below." : "Create the platform setting record to configure your store."}</p>
            </div>
          </div>
          <Button type="button" onClick={startEditing}>
            <Pencil className="mr-2 h-4 w-4" />
            {hasSetting ? "Edit Settings" : "Add Settings"}
          </Button>
        </div>

        {!hasSetting ? (
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-10 text-center">
              <Building2 className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-4 text-sm font-medium text-slate-700">No store settings found.</p>
              <p className="mt-1 text-sm text-slate-500">Click the button above to add your store configuration.</p>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="border-slate-200 shadow-sm">
              <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Building2 className="h-5 w-5 text-blue-600" />Business and policy details</CardTitle></CardHeader>
              <CardContent>
                <ReviewGrid items={[
                  { label: "Discount", value: form.isDiscountEnabled ? "Enabled" : "Disabled" },
                  { label: "COD Maximum Order Amount (INR)", value: form.codMaxOrderAmount === "" ? "Not configured" : form.codMaxOrderAmount },
                  { label: "Platform Name", value: form.platformName },
                  { label: "Business Name", value: form.businessName },
                  { label: "GST Number", value: form.GSTNumber },
                  { label: "Return Window (days)", value: form.returnWindowDays },
                  { label: "Exchange Coverage (%)", value: form.exchangeCoveragePercent },
                  { label: "Refund Coverage (%)", value: form.refundCoveragePercent },
                ]} />
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-sm">
              <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Phone className="h-5 w-5 text-green-600" />Support and signature</CardTitle></CardHeader>
              <CardContent>
                <div className="grid gap-5 md:grid-cols-2">
                  <ReviewGrid items={[
                    { label: "Support Contact", value: form.supportContact },
                    { label: "WhatsApp Number", value: form.whatsAppNumber },
                    { label: "Support Email", value: form.supportEmail },
                  ]} />
                  <div className="space-y-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Signature image</p>
                    <div className="flex h-20 w-32 items-center justify-center overflow-hidden rounded-lg border bg-muted">{signatureSource ? <img src={signatureSource} alt="Signature preview" className="h-full w-full object-contain" /> : <span className="text-xs text-muted-foreground">No signature</span>}</div>
                  </div>
                </div>
                <div className="mt-5 space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Business Address</p>
                  <p className="whitespace-pre-line text-sm text-slate-900">{form.address.trim() || "—"}</p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-sm">
              <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Globe2 className="h-5 w-5 text-purple-600" />Storefront information</CardTitle></CardHeader>
              <CardContent className="space-y-6">
                <ReviewGrid items={socialKeys.map((key) => ({ label: socialLinkLabels[key], value: form.socialLinks[key] }))} />
                <div>
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Store Hours</p>
                  {savedHours.length ? (
                    <div className="flex gap-4 rounded-lg border bg-slate-50 px-3 py-2 text-sm text-slate-900"><span className="min-w-0 flex-1">{savedHours[0].days.trim() || "—"}</span><span className="text-slate-600">{savedHours[0].hours.trim() || "—"}</span></div>
                  ) : <p className="text-sm text-slate-500">No store hours added.</p>}
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-sm">
              <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><MapPin className="h-5 w-5 text-orange-600" />Store addresses</CardTitle></CardHeader>
              <CardContent className="space-y-5">
                {savedAddresses.length ? savedAddresses.map((address, index) => {
                  const parts = [address.title, address.addressLine1, address.addressLine2, address.landmark].filter((part) => part.trim())
                  const location = [address.city, address.state, address.country].filter((part) => part.trim()).join(", ")
                  if (location) parts.push(location)
                  if (address.postalCode.trim()) parts.push(address.postalCode.trim())
                  return (
                    <div key={index} className="rounded-lg border bg-slate-50 px-4 py-3">
                      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">Address {index + 1}</p>
                      <p className="text-sm text-slate-900">{parts.join(", ") || "—"}</p>
                    </div>
                  )
                }) : <p className="text-sm text-slate-500">No store addresses added.</p>}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    )
  }

  return <form onSubmit={handleSubmit} className="space-y-8">
    <Card className="border-slate-200 shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Building2 className="h-5 w-5 text-blue-600" />Business and policy details</CardTitle><CardDescription>Required fields for the platform setting record.</CardDescription></CardHeader><CardContent className="grid gap-5 md:grid-cols-2"><Field label="Platform Name *"><Input value={form.platformName} onChange={(event) => updateField("platformName", event.target.value)} /></Field><Field label="Business Name *"><Input value={form.businessName} onChange={(event) => updateField("businessName", event.target.value)} /></Field><Field label="COD Maximum Order Amount (INR)"><Input aria-label="COD Maximum Order Amount (INR)" type="text" inputMode="decimal" placeholder="e.g. 5000.00" value={form.codMaxOrderAmount} onChange={(event) => updateField("codMaxOrderAmount", event.target.value)} /><p className="text-sm text-muted-foreground">Leave blank to remove the configured maximum. Zero is a valid amount.</p></Field><Field label="GST Number"><Input value={form.GSTNumber} onChange={(event) => updateField("GSTNumber", event.target.value)} /></Field><Field label="Return Window (days) *"><Input type="number" min="0" step="1" value={form.returnWindowDays} onChange={(event) => updateField("returnWindowDays", event.target.value)} /></Field><Field label="Exchange Coverage (%) *"><Input type="number" min="0" step="0.01" value={form.exchangeCoveragePercent} onChange={(event) => updateField("exchangeCoveragePercent", event.target.value)} /></Field><Field label="Refund Coverage (%) *"><Input type="number" min="0" step="0.01" value={form.refundCoveragePercent} onChange={(event) => updateField("refundCoveragePercent", event.target.value)} /></Field></CardContent></Card>
    <Card className="border-slate-200 shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Phone className="h-5 w-5 text-green-600" />Support and signature</CardTitle><CardDescription>The signature is uploaded as a binary image file in multipart form-data.</CardDescription></CardHeader><CardContent className="grid gap-5 md:grid-cols-2"><Field label="Support Contact *"><Input value={form.supportContact} onChange={(event) => updateField("supportContact", event.target.value)} /></Field><Field label="WhatsApp Number"><Input value={form.whatsAppNumber} onChange={(event) => updateField("whatsAppNumber", event.target.value)} /></Field><Field label="Support Email *"><Input type="email" value={form.supportEmail} onChange={(event) => updateField("supportEmail", event.target.value)} /></Field><Field label="Signature image"><div className="flex items-center gap-3 rounded-lg border p-3"><div className="flex h-20 w-32 items-center justify-center overflow-hidden rounded-md border bg-muted">{signatureSource ? <img src={signatureSource} alt="Signature preview" className="h-full w-full object-contain" /> : <span className="text-xs text-muted-foreground">No signature</span>}</div><div className="flex flex-1 flex-wrap gap-2"><Button type="button" variant="outline" asChild><label htmlFor="signature-upload" className="cursor-pointer"><Upload className="mr-2 h-4 w-4" />Choose image</label></Button>{signatureSource && <Button type="button" variant="ghost" size="icon" onClick={removeSignature} aria-label="Remove signature"><X className="h-4 w-4" /></Button>}<input ref={fileInputRef} id="signature-upload" type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => handleSignatureChange(event.target.files?.[0] || null)} /></div></div></Field><Field label="Business Address" className="md:col-span-2"><Textarea rows={3} value={form.address} onChange={(event) => updateField("address", event.target.value)} /></Field></CardContent></Card>
    <Card className="border-slate-200 shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Globe2 className="h-5 w-5 text-purple-600" />Storefront information</CardTitle><CardDescription>Social links and store hours are sent as JSON strings in the multipart request. Only one store hours entry is supported for now.</CardDescription></CardHeader><CardContent className="space-y-6"><div className="grid gap-5 md:grid-cols-2">{Object.keys(socialLinkLabels).map((key) => <Field key={key} label={socialLinkLabels[key as keyof SocialLinks]}><Input type="url" placeholder={socialLinkPlaceholders[key as keyof SocialLinks]} value={form.socialLinks[key as keyof SocialLinks]} onChange={(event) => updateSocialLink(key as keyof SocialLinks, event.target.value)} /></Field>)}</div><div><Label htmlFor="store-hours-days">Store Hours</Label><p className="mt-1 text-sm text-muted-foreground">Add the days and the time range the store is open.</p><div className="mt-2 grid gap-3 md:grid-cols-2"><Input id="store-hours-days" placeholder="Monday - Saturday" value={form.storeHours[0]?.days ?? ""} onChange={(event) => updateStoreHour("days", event.target.value)} /><Input aria-label="Store hours" placeholder="10:00 AM - 9:00 PM" value={form.storeHours[0]?.hours ?? ""} onChange={(event) => updateStoreHour("hours", event.target.value)} /></div></div></CardContent></Card>
    <Card className="border-slate-200 shadow-sm"><CardHeader><div className="flex items-center justify-between gap-3"><div><CardTitle className="flex items-center gap-2 text-lg"><MapPin className="h-5 w-5 text-orange-600" />Store addresses</CardTitle><CardDescription>Add branch or office addresses for the customer storefront.</CardDescription></div><Button type="button" variant="outline" size="sm" onClick={() => setForm((current) => ({ ...current, storeAddress: [...current.storeAddress, emptyStoreAddress()] }))}><Plus className="mr-1 h-4 w-4" />Add address</Button></div></CardHeader><CardContent className="space-y-5">{form.storeAddress.map((address, index) => <div key={index} className="rounded-xl border p-4"><div className="mb-4 flex justify-between"><p className="font-medium">Address {index + 1}</p><Button type="button" variant="ghost" size="icon" onClick={() => setForm((current) => ({ ...current, storeAddress: current.storeAddress.filter((_, itemIndex) => itemIndex !== index) }))} aria-label="Remove store address"><X className="h-4 w-4" /></Button></div><div className="grid gap-4 md:grid-cols-2"><Field label="Title"><Input value={address.title} onChange={(event) => updateStoreAddress(index, "title", event.target.value)} /></Field><Field label="Address Line 1 *"><Input value={address.addressLine1} onChange={(event) => updateStoreAddress(index, "addressLine1", event.target.value)} /></Field><Field label="Address Line 2"><Input value={address.addressLine2} onChange={(event) => updateStoreAddress(index, "addressLine2", event.target.value)} /></Field><Field label="Landmark"><Input value={address.landmark} onChange={(event) => updateStoreAddress(index, "landmark", event.target.value)} /></Field><Field label="City *"><Input value={address.city} onChange={(event) => updateStoreAddress(index, "city", event.target.value)} /></Field><Field label="State *"><Input value={address.state} onChange={(event) => updateStoreAddress(index, "state", event.target.value)} /></Field><Field label="Country *"><Input value={address.country} onChange={(event) => updateStoreAddress(index, "country", event.target.value)} /></Field><Field label="Postal Code"><Input value={address.postalCode} onChange={(event) => updateStoreAddress(index, "postalCode", event.target.value)} /></Field></div></div>)}{!form.storeAddress.length && <p className="text-sm text-muted-foreground">No store addresses added.</p>}</CardContent></Card>
    <Card className="border-slate-200 shadow-sm"><CardHeader><CardTitle>POS Configuration</CardTitle></CardHeader><CardContent className="flex items-center justify-between gap-4"><div><Label htmlFor="isDiscountEnabled">Discount</Label><p className="text-sm text-muted-foreground">Show manual discount controls in POS.</p></div><Switch id="isDiscountEnabled" checked={form.isDiscountEnabled} disabled={isSubmitting} onCheckedChange={(checked) => setForm((current) => ({ ...current, isDiscountEnabled: checked }))} /></CardContent></Card>
    <div className="flex flex-col gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-sm text-blue-900 md:flex-row md:items-center md:justify-between"><div className="flex gap-2"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{settingId ? "Saving updates the existing platform setting." : "No setting exists yet. Saving creates the first platform setting."}</span></div><div className="flex gap-2">{settingId && <Button type="button" variant="destructive" disabled={isSubmitting || isDeleting} onClick={() => setDeleteOpen(true)}><Trash2 className="mr-2 h-4 w-4" />Delete</Button>}<Button type="button" variant="outline" disabled={isSubmitting || isDeleting} onClick={cancelEditing}><X className="mr-2 h-4 w-4" />Cancel</Button><Button type="submit" disabled={isSubmitting || isDeleting}>{isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}{isSubmitting ? "Saving..." : "Save Settings"}</Button></div></div>
    <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete platform setting?</AlertDialogTitle><AlertDialogDescription>This performs the documented soft-delete action. The stored setting will no longer be active.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={isDeleting} onClick={(event) => { event.preventDefault(); void deleteSetting() }}>{isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Delete setting</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </form>
}

function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) { return <div className={`space-y-2 ${className}`}><Label>{label}</Label>{children}</div> }

function ReviewGrid({ items }: { items: Array<{ label: string; value: string }> }) {
  return (
    <dl className="grid gap-5 md:grid-cols-2">
      {items.map((item) => (
        <div key={item.label} className="space-y-1">
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{item.label}</dt>
          <dd className="text-sm text-slate-900">{item.value.trim() || "—"}</dd>
        </div>
      ))}
    </dl>
  )
}
