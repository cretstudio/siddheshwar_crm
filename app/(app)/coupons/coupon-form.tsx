"use client"

import { useEffect, useState, type ReactNode } from "react"
import { ArrowLeft, Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { DateInput } from "@/components/date-input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/components/ui/use-toast"
import { apiFetch } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"

type DiscountType = "PERCENTAGE" | "FIXED"
type CouponStatus = "ACTIVE" | "INACTIVE" | "EXPIRED"
type UsagesType = "ONLINE" | "OFFLINE" | "BOTH"

const MAX_COUPON_DATE = "2099-12-31"

type Coupon = {
  id: string
  couponCode: string
  title: string
  message?: string | null
  discountType: DiscountType
  usagesType: UsagesType
  discountValue: string | number
  minOrderValue?: string | number | null
  maxDiscountValue?: string | number | null
  maxUsage: number
  status: CouponStatus
  startDate: string
  endDate: string
  maxUsagePerCustomer?: number | null
}

type CouponFormValues = {
  couponCode: string
  title: string
  message: string
  discountType: DiscountType
  usagesType: UsagesType
  discountValue: string
  minOrderValue: string
  maxDiscountValue: string
  maxUsage: string
  status: CouponStatus
  startDate: string
  endDate: string
  maxUsagePerCustomer: string
}

const emptyForm: CouponFormValues = {
  couponCode: "",
  title: "",
  message: "",
  discountType: "PERCENTAGE",
  usagesType: "BOTH",
  discountValue: "",
  minOrderValue: "",
  maxDiscountValue: "",
  maxUsage: "",
  status: "ACTIVE",
  startDate: "",
  endDate: "",
  maxUsagePerCustomer: "",
}

const toDateInput = (value?: string | null) => {
  if (!value) return ""
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10)
}

const toForm = (coupon: Coupon): CouponFormValues => ({
  couponCode: coupon.couponCode || "",
  title: coupon.title || "",
  message: coupon.message || "",
  discountType: coupon.discountType || "PERCENTAGE",
  usagesType: coupon.usagesType || "BOTH",
  discountValue: coupon.discountValue ? String(coupon.discountValue) : "",
  minOrderValue: coupon.minOrderValue ? String(coupon.minOrderValue) : "",
  maxDiscountValue: coupon.maxDiscountValue ? String(coupon.maxDiscountValue) : "",
  maxUsage: coupon.maxUsage ? String(coupon.maxUsage) : "",
  status: coupon.status || "ACTIVE",
  startDate: toDateInput(coupon.startDate),
  endDate: toDateInput(coupon.endDate),
  maxUsagePerCustomer: coupon.maxUsagePerCustomer ? String(coupon.maxUsagePerCustomer) : "",
})

const dateInputToIso = (value: string, endOfDay = false) =>
  value ? `${value}T${endOfDay ? "23:59:59.000" : "00:00:00.000"}Z` : ""

const normalizeCouponCode = (value: string) => value.replace(/[^a-z0-9]/gi, "").toUpperCase()

const parseErrorMessage = async (response: Response) => {
  try {
    const data = await response.json()
    return data?.message || data?.error || "Request failed."
  } catch {
    return "Request failed."
  }
}

const unwrapCoupon = (payload: unknown): Coupon => {
  const data = payload as { coupon?: Coupon; data?: Coupon }
  return data?.coupon || data?.data || (payload as Coupon)
}

export function CouponForm({ couponId }: { couponId?: string }) {
  const isEditing = Boolean(couponId)
  const { toast } = useToast()
  const router = useRouter()
  const [form, setForm] = useState<CouponFormValues>(emptyForm)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isLoading, setIsLoading] = useState(isEditing)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!couponId) return

    const loadCoupon = async () => {
      setIsLoading(true)
      try {
        const response = await apiFetch(
          `${API_ROUTES.coupons.base}/${encodeURIComponent(couponId)}`,
        )
        if (!response.ok) throw new Error(await parseErrorMessage(response))
        setForm(toForm(unwrapCoupon(await response.json())))
      } catch (error) {
        toast({
          title: "Unable to load coupon",
          description: error instanceof Error ? error.message : "Please try again.",
          variant: "destructive",
        })
      } finally {
        setIsLoading(false)
      }
    }

    void loadCoupon()
  }, [couponId, toast])

  const updateForm = (field: keyof CouponFormValues, value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: "" }))
  }

  const validateForm = () => {
    const nextErrors: Record<string, string> = {}
    if (!form.couponCode.trim()) nextErrors.couponCode = "Coupon code is required."
    else if (!/^[A-Z0-9]+$/.test(form.couponCode)) nextErrors.couponCode = "Coupon code can contain letters and numbers only."
    if (!form.title.trim()) nextErrors.title = "Title is required."
    if (!form.discountValue || Number(form.discountValue) <= 0) {
      nextErrors.discountValue = "Discount value is required."
    }
    if (!form.maxUsage || Number(form.maxUsage) <= 0) {
      nextErrors.maxUsage = "Maximum usage is required."
    }
    if (!form.startDate) nextErrors.startDate = "Start date is required."
    if (!form.endDate) nextErrors.endDate = "End date is required."
    if (form.startDate && form.endDate && new Date(form.endDate) < new Date(form.startDate)) {
      nextErrors.endDate = "End date must be after start date."
    }

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const saveCoupon = async () => {
    if (!validateForm()) return

    const payload: Record<string, string | number> = {
      couponCode: form.couponCode.trim().toUpperCase(),
      title: form.title.trim(),
      discountType: form.discountType,
      usagesType: form.usagesType,
      discountValue: Number(form.discountValue),
      maxUsage: Number(form.maxUsage),
      status: form.status,
      startDate: dateInputToIso(form.startDate),
      endDate: dateInputToIso(form.endDate, true),
    }
    if (form.message.trim()) payload.message = form.message.trim()
    if (form.minOrderValue) payload.minOrderValue = Number(form.minOrderValue)
    if (form.maxDiscountValue) payload.maxDiscountValue = Number(form.maxDiscountValue)
    if (form.maxUsagePerCustomer) payload.maxUsagePerCustomer = Number(form.maxUsagePerCustomer)

    setIsSaving(true)
    try {
      const response = await apiFetch(
        isEditing ? `${API_ROUTES.coupons.base}/${encodeURIComponent(couponId!)}` : API_ROUTES.coupons.base,
        { method: isEditing ? "PATCH" : "POST", body: JSON.stringify(payload) },
      )
      if (!response.ok) throw new Error(await parseErrorMessage(response))

      toast({
        title: isEditing ? "Coupon updated" : "Coupon created",
        description: `${payload.couponCode} saved successfully.`,
      })
      router.push("/coupons")
    } catch (error) {
      toast({
        title: isEditing ? "Unable to update coupon" : "Unable to create coupon",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-80 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="icon" onClick={() => router.push("/coupons")}>
          <ArrowLeft className="h-4 w-4" />
          <span className="sr-only">Back to coupons</span>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isEditing ? "Edit Coupon" : "Add Coupon"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isEditing ? "Update this coupon's discount and usage settings." : "Create a new ecommerce discount coupon."}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{isEditing ? "Coupon details" : "New coupon details"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Coupon Code *" error={errors.couponCode}><Input value={form.couponCode} onChange={(event) => updateForm("couponCode", normalizeCouponCode(event.target.value))} placeholder="e.g. SAVE20" autoCapitalize="characters" pattern="[A-Za-z0-9]*" title="Letters and numbers only" /></Field>
            <Field label="Title *" error={errors.title}><Input value={form.title} onChange={(event) => updateForm("title", event.target.value)} /></Field>
            <Field label="Discount Type *"><Select value={form.discountType} onValueChange={(value: DiscountType) => updateForm("discountType", value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="PERCENTAGE">Percentage</SelectItem><SelectItem value="FIXED">Fixed Amount</SelectItem></SelectContent></Select></Field>
            <Field label="Discount Value *" error={errors.discountValue}><Input type="number" min={0} value={form.discountValue} onChange={(event) => updateForm("discountValue", event.target.value)} /></Field>
            <Field label="Usage Type *"><Select value={form.usagesType} onValueChange={(value: UsagesType) => updateForm("usagesType", value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ONLINE">Online</SelectItem><SelectItem value="OFFLINE">Offline</SelectItem><SelectItem value="BOTH">Both</SelectItem></SelectContent></Select></Field>
            <Field label="Status"><Select value={form.status} onValueChange={(value: CouponStatus) => updateForm("status", value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ACTIVE">Active</SelectItem><SelectItem value="INACTIVE">Inactive</SelectItem><SelectItem value="EXPIRED">Expired</SelectItem></SelectContent></Select></Field>
            <Field label="Minimum Order Value"><Input type="number" min={0} value={form.minOrderValue} onChange={(event) => updateForm("minOrderValue", event.target.value)} /></Field>
            <Field label="Maximum Discount"><Input type="number" min={0} value={form.maxDiscountValue} onChange={(event) => updateForm("maxDiscountValue", event.target.value)} /></Field>
            <Field label="Maximum Usage *" error={errors.maxUsage}><Input type="number" min={1} value={form.maxUsage} onChange={(event) => updateForm("maxUsage", event.target.value)} /></Field>
            <Field label="Max Usage Per Customer"><Input type="number" min={1} value={form.maxUsagePerCustomer} onChange={(event) => updateForm("maxUsagePerCustomer", event.target.value)} /></Field>
            <Field label="Start Date *" error={errors.startDate}><DateInput value={form.startDate} onChange={(value) => updateForm("startDate", value)} max={MAX_COUPON_DATE} ariaLabel="Start date" showYearDropdown className="h-10" /></Field>
            <Field label="End Date *" error={errors.endDate}><DateInput value={form.endDate} onChange={(value) => updateForm("endDate", value)} min={form.startDate || undefined} max={MAX_COUPON_DATE} ariaLabel="End date" showYearDropdown className="h-10" /></Field>
            <div className="md:col-span-2"><Field label="Message"><Textarea value={form.message} onChange={(event) => updateForm("message", event.target.value)} rows={3} /></Field></div>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => router.push("/coupons")} disabled={isSaving}>Cancel</Button>
            <Button onClick={saveCoupon} disabled={isSaving}>{isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{isEditing ? "Update Coupon" : "Create Coupon"}</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return <div className="space-y-2"><Label>{label}</Label>{children}{error ? <p className="text-sm text-destructive">{error}</p> : null}</div>
}
