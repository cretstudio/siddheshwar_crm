"use client"

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useDiscountEnabled } from "@/hooks/use-discount-enabled"
import { useRouter } from "next/navigation"
import {
  Banknote,
  Barcode,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronsUpDown,
  Clock3,
  CornerDownLeft,
  CreditCard,
  FileText,
  IndianRupee,
  Loader2,
  Maximize2,
  Minus,
  Minimize2,
  Pencil,
  Plus,
  ShoppingCart,
  Smartphone,
  Split,
  Store,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { useSidebar } from "@/components/ui/sidebar"
import { useApi } from "@/hooks/use-api"
import { useLeadSourceDropdown } from "@/hooks/use-lead-source-dropdown"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useToast } from "@/hooks/use-toast"
import { UpiPaymentQr } from "@/components/upi-payment-qr"
import { LeadSourcePicker } from "@/components/lead-source-picker"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { BRAND_NAME } from "@/lib/brand"
import { formatAdminPhone } from "@/lib/admin-phone-display"
import { buildLeadSourceCreateFields, type LeadSourceOption } from "@/lib/lead-source"
import { persistOfflineSale } from "@/lib/offline-sale-storage"
import { appendCartItemIds, orderCartItemsByIds } from "@/lib/pos-cart-order"
import { buildPosPaymentAccountPayload } from "@/lib/pos-payment-accounts"
import { findCashInHandAccountId } from "@/lib/bank-accounts"
import { getBankAccountUpiId, shouldShowUpiPaymentQr } from "@/lib/upi-payment"
import { cn } from "@/lib/utils"

type Mode = "POS_BILLING" | "IN_STORE"
type ExitIntent = { type: "navigate"; href: string; clearCart: boolean }
type PaymentMethod = "CASH" | "UPI" | "CARD"
type PaymentSelection = PaymentMethod | ""
type CustomerMode = "EXISTING" | "NEW"
type PosCustomer = { id: string; name: string; mobile: string; email: string; wallet: number }

type SplitPaymentProps = {
  splitPayment?: boolean
  onSplitPayment?: (value: boolean) => void
  cashAmount?: string
  onCashAmount?: (value: string) => void
  upiAmount?: string
  onUpiAmount?: (value: string) => void
  cardAmount?: string
  onCardAmount?: (value: string) => void
  upiReference?: string
  onUpiReference?: (value: string) => void
  cardReference?: string
  onCardReference?: (value: string) => void
  upiBankAccountId?: string
  onUpiBankAccountId?: (value: string) => void
  cardBankAccountId?: string
  onCardBankAccountId?: (value: string) => void
}

const splitAmountsOf = (cash: string, upi: string, card: string) => ({
  cash: Math.max(0, Number(cash) || 0),
  upi: Math.max(0, Number(upi) || 0),
  card: Math.max(0, Number(card) || 0),
})

const toPaise = (amount: number) => Math.round((amount + Number.EPSILON) * 100)

const isSplitPaymentValid = (amounts: { cash: number; upi: number; card: number }, references: { upi: string; card: string }, accounts: { upi: string; card: string }, total: number) => {
  const usedMethods = [amounts.cash, amounts.upi, amounts.card].filter((value) => value > 0).length
  return usedMethods >= 2 && toPaise(amounts.cash) + toPaise(amounts.upi) + toPaise(amounts.card) === toPaise(total) && (amounts.upi === 0 || (references.upi.trim().length > 0 && accounts.upi.trim().length > 0)) && (amounts.card === 0 || (references.card.trim().length > 0 && accounts.card.trim().length > 0))
}

type Product = { id: string; name: string; sku: string; barcode: string; variantName?: string | null; image?: string | null; category: string; price: number; compareAtPrice?: number; stock: number; mark: string; unit?: string }
type CartLine = Product & { barcodes?: string[]; quantity: number; unitPrice: number; barcodeType?: string | null }
  type PosCartItem = { id: string; productVariantId: string; productName: string; variantName?: string | null; sku: string; barcode?: string | null; barcodeType?: string | null; barcodes?: { value: string; type?: string; status?: string }[] | null; sellingPrice: number; compareAtPrice?: number; quantity: number; giftWrap?: boolean; giftWrapCharge?: number; availableQuantity: number; reservedQuantity: number; lineTotal: number; taxAmount: number; unit?: string; unitType?: string | null }
type PosCart = { id: string; employeeId?: string | null; expireAt?: string | null; subtotal: number; taxAmount: number; discountAmount: number; couponCode?: string | null; couponDiscountAmount?: number; giftWrap?: boolean; giftAmount?: number; giftWrapCharge?: number; grandTotal: number; items: PosCartItem[] }
type PosOrder = { id: string; orderNumber: string; customerId?: string; subTotal?: string | number; discountAmount?: string | number; taxAmount?: string | number; deliveryAmount?: string | number; grandTotal?: string | number; walletAmount?: string | number; totalQuantity?: number; paymentStatus?: string; orderStatus?: string; createdAt?: string; invoiceNumber?: string; [key: string]: any }

const PAYMENT_METHOD_TO_API: Record<PaymentMethod, string> = { CASH: "CASH", UPI: "UPI", CARD: "CARD" }
type SalesRepresentative = { id: string; fullName: string; phone: string; email: string; employeeCode: string; roleName: string }
type BankAccountOption = { id: string; bankName?: string | null; name?: string | null; ownerName?: string | null; handlerName?: string | null; accountNumber?: string | null; upi_Id?: string | null; upiId?: string | null }
type CreatedOrder = {
  id: string
  orderNumber: string
  source: Mode
  createdAt: string
  customer: { name: string; mobileNumber: string; email?: string }
  employee: string
  salesRepresentativeId: string
  salesRepresentativeName: string
  salesRepresentativeCode: string
  products: { id: string; name: string; sku: string; quantity: number; unitPrice: number; total: number }[]
  payment: { method: PaymentMethod | "SPLIT" | "WEBSITE"; amount: number; reference: string }
  subtotal: number
  discount: number
  wallet: number
  total: number
  remarks: string
  invoiceNumber: string
  corporateBilling?: { gstNumber: string; companyName: string; billingAddress: string; contactPhone: string; contactEmail: string; contactName: string }
  backendOrder?: PosOrder
  status: "COMPLETED"
}

const CUSTOMERS = [
  { id: "c1", name: "Aarav Mehta", mobile: "+91 98765 42110", wallet: 2450 },
  { id: "c2", name: "Diya Shah", mobile: "+91 98204 11872", wallet: 1200 },
  { id: "c3", name: "Kabir Nair", mobile: "+91 99451 30488", wallet: 800 },
  { id: "c4", name: "Meera Joshi", mobile: "+91 97665 83920", wallet: 980 },
]

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2 })

const normalizePosCustomer = (customer: { id?: string; _id?: string; fullName?: string; name?: string; mobileNumber?: string; phone?: string; email?: string; walletBalance?: number | string }): PosCustomer | null => {
  const id = customer.id || customer._id
  if (!id) return null
  return {
    id,
    name: customer.fullName?.trim() || customer.name?.trim() || "Unnamed customer",
    mobile: customer.mobileNumber || customer.phone || "",
    email: customer.email?.trim() || "",
    wallet: Number(customer.walletBalance) || 0,
  }
}

const lastTenDigits = (value: string) => value.replace(/\D/g, "").slice(-10)

export default function PosBillingPage() {
  const isDiscountEnabled = useDiscountEnabled()
  const router = useRouter()
  const { toast } = useToast()
  const { isMobile, setOpen, setOpenMobile } = useSidebar()
  const isPortraitSmall = useMediaQuery("(orientation: portrait) and (max-width: 1024px)")
  const [fullScreen, setFullScreen] = useState(true)
  const [mode, setMode] = useState<Mode>("POS_BILLING")
  const [exitIntent, setExitIntent] = useState<ExitIntent | null>(null)
  const [posCart, setPosCart] = useState<PosCart | null>(null)
  const [localCartItemIds, setLocalCartItemIds] = useState<string[] | null>(null)
  const [cartBusy, setCartBusy] = useState(false)
  const [stockLimit, setStockLimit] = useState<{ name: string; availableQuantity: number } | null>(null)
  const [clearCartOpen, setClearCartOpen] = useState(false)
  const [barcode, setBarcode] = useState("")
  const [applyingLineId, setApplyingLineId] = useState<string | null>(null)
  const [customerMode, setCustomerMode] = useState<CustomerMode>("EXISTING")
  const [customerId, setCustomerId] = useState("")
  const [newCustomerName, setNewCustomerName] = useState("")
  const [newCustomerMobile, setNewCustomerMobile] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [customerMobile, setCustomerMobile] = useState("")
  const [customerEmail, setCustomerEmail] = useState("")
  const [useCorporateBilling, setUseCorporateBilling] = useState(false)
  const [gstNumber, setGstNumber] = useState("")
  const [companyName, setCompanyName] = useState("")
  const [billingAddress, setBillingAddress] = useState("")
  const [contactName, setContactName] = useState("")
  const [contactPhone, setContactPhone] = useState("")
  const [contactEmail, setContactEmail] = useState("")
  const [skipCustomer, setSkipCustomer] = useState(false)
  const [selectedCustomer, setSelectedCustomer] = useState<PosCustomer | null>(null)
  const [customerSuggestions, setCustomerSuggestions] = useState<PosCustomer[]>([])
  const [customerSuggestionsLoading, setCustomerSuggestionsLoading] = useState(false)
  const [salesRepresentativeId, setSalesRepresentativeId] = useState("")
  const [leadSourceIds, setLeadSourceIds] = useState<string[]>([])
  const [leadSourceNote, setLeadSourceNote] = useState("")
  const [paymentMethod, setPaymentMethod] = useState<PaymentSelection>("")
  const [reference, setReference] = useState("")
  const [splitPayment, setSplitPayment] = useState(false)
  const [cashAmount, setCashAmount] = useState("")
  const [upiAmount, setUpiAmount] = useState("")
  const [cardAmount, setCardAmount] = useState("")
  const [upiReference, setUpiReference] = useState("")
  const [cardReference, setCardReference] = useState("")
  const [upiBankAccountId, setUpiBankAccountId] = useState("")
  const [cardBankAccountId, setCardBankAccountId] = useState("")
  const [discountInput, setDiscountInput] = useState(0)
  const [couponCode, setCouponCode] = useState("")
  const [couponVerifying, setCouponVerifying] = useState(false)
  const [couponRemoving, setCouponRemoving] = useState(false)
  const [giftWrap, setGiftWrap] = useState(false)
  const [giftWrapAmount, setGiftWrapAmount] = useState(0)
  const [giftWrapApplying, setGiftWrapApplying] = useState(false)
  const [giftWrapDirty, setGiftWrapDirty] = useState(false)
  const [cartExpiryFallback, setCartExpiryFallback] = useState<string | null>(null)
  const [salesNote, setSalesNote] = useState("")
  const [staffNote, setStaffNote] = useState("")
  const [walletAmount, setWalletAmount] = useState(0)
  const [creating, setCreating] = useState(false)

  const { data: representativesData, loading: representativesLoading, error: representativesError } = useApi<{ admins: SalesRepresentative[] }>(`${API_ROUTES.users.base}/admins/sales-representatives?page=1&itemPerPage=100&sortBy=createdAt&order=desc`)
  const { data: activeLeadSources, loading: leadSourcesLoading, error: leadSourcesError } = useLeadSourceDropdown()

  const customerFound = selectedCustomer
  const activeSalesRepresentatives = representativesData?.admins || []
  const leadSourceValid = leadSourceIds.length > 0 && leadSourceIds.every((id) => activeLeadSources.some((source) => source.id === id))
  const salesRepresentative = activeSalesRepresentatives.find((representative) => representative.id === salesRepresentativeId)
  const orderCustomerName = customerName.trim()
  const orderCustomerMobile = (customerMobile.replace(/\D/g, "") || "0000000000").slice(-10)
  const orderCustomerEmail = customerEmail.trim()
  const corporateBilling = useCorporateBilling ? { gstNumber: gstNumber.trim(), companyName: companyName.trim(), billingAddress: billingAddress.trim(), contactName: contactName.trim(), contactPhone: contactPhone.trim(), contactEmail: contactEmail.trim() } : null
  const cart: CartLine[] = (posCart?.items || []).map((item) => ({ id: item.id, name: item.productName, sku: item.sku, barcode: item.barcode || "", barcodes: Array.from(new Set((item.barcodes || []).map((entry) => entry.value).filter(Boolean))), category: "", price: item.sellingPrice, compareAtPrice: item.compareAtPrice, stock: item.availableQuantity, mark: "", quantity: item.quantity, unitPrice: item.sellingPrice, unit: item.unit || "", barcodeType: item.barcodeType ?? null }))
  const subtotal = posCart?.subtotal ?? cart.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
  const gstAmount = posCart?.taxAmount ?? 0
  const discount = discountInput
  const saleTotal = posCart?.grandTotal ?? Math.max(0, subtotal - discount)
  const total = saleTotal
  const cartExpiry = posCart?.expireAt || cartExpiryFallback
  const couponDiscount = posCart?.couponDiscountAmount ?? 0
  const appliedCouponCode = posCart?.couponCode || ""
  const splitAmounts = splitAmountsOf(cashAmount, upiAmount, cardAmount)
  const availableWallet = selectedCustomer?.wallet || 0
  const walletCap = Math.min(availableWallet, total)
  const walletApplied = Math.min(Math.max(0, walletAmount), walletCap)
  const walletBelowMinimum = false
  const balanceDue = Math.max(0, total - walletApplied)
  const walletCoversTotal = total > 0 && walletApplied >= total
  const walletEnabled = total > 0
  const splitValid = isSplitPaymentValid(splitAmounts, { upi: upiReference, card: cardReference }, { upi: upiBankAccountId, card: cardBankAccountId }, balanceDue)
  const paymentValid = walletCoversTotal ? true : (splitPayment ? splitValid : (!paymentMethod || paymentMethod === "CASH" || reference.trim().length > 0))
  const changeWalletAmount = (value: number) => {
    setWalletAmount(Math.max(0, Math.min(value, availableWallet, total)))
  }
  const canComplete = cart.length > 0 && total > 0 && !giftWrapDirty && !walletBelowMinimum && paymentValid && salesRepresentativeId.trim().length > 0 && customerName.trim().length > 0 && leadSourceValid
  const canChooseUpiAccount = cart.length > 0 && total > 0 && !giftWrapDirty && !walletBelowMinimum && salesRepresentativeId.trim().length > 0 && customerName.trim().length > 0 && leadSourceValid
  const effectiveMode: Mode = isPortraitSmall && mode === "POS_BILLING" ? "IN_STORE" : mode
  const modeLabel = effectiveMode === "POS_BILLING" ? "POS" : "Instore"

  const resetSale = () => {
    setBarcode(""); setCustomerId(""); setNewCustomerName(""); setNewCustomerMobile(""); setCustomerName(""); setCustomerMobile(""); setCustomerEmail(""); setUseCorporateBilling(false); setGstNumber(""); setCompanyName(""); setBillingAddress(""); setContactName(""); setContactPhone(""); setContactEmail(""); setSkipCustomer(false); setSalesRepresentativeId(""); setLeadSourceIds([]); setLeadSourceNote(""); setPaymentMethod(""); setReference(""); setSplitPayment(false); setCashAmount(""); setUpiAmount(""); setCardAmount(""); setUpiReference(""); setCardReference(""); setUpiBankAccountId(""); setCardBankAccountId(""); setSalesNote(""); setStaffNote(""); setWalletAmount(0)
    setApplyingLineId(null)
    setSelectedCustomer(null); setCustomerSuggestions([]); setCustomerSuggestionsLoading(false)
    setDiscountInput(0)
    setCouponCode(""); setGiftWrap(false); setGiftWrapAmount(0); setGiftWrapDirty(false)
    setStockLimit(null)
  }
  const switchMode = (value: Mode) => { setMode(value); resetSale() }

  const requestModeSwitch = (nextMode: Mode) => {
    if (nextMode !== mode) switchMode(nextMode)
  }

  const updateCustomerMobile = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 10)
    setCustomerMobile(digits)
    setSkipCustomer(false)
    if (selectedCustomer && lastTenDigits(selectedCustomer.mobile) !== digits) {
      setSelectedCustomer(null)
      setCustomerName("")
    }
  }

  const selectCustomerSuggestion = (customer: PosCustomer) => {
    setSelectedCustomer(customer)
    setCustomerMobile(lastTenDigits(customer.mobile) || customerMobile)
    setCustomerName(customer.name)
    setCustomerEmail(customer.email)
    setWalletAmount(0)
    setCustomerSuggestions([])
    setSkipCustomer(false)
  }

  useEffect(() => {
    const digits = customerMobile.replace(/\D/g, "")
    if (digits.length < 3) {
      setCustomerSuggestions([])
      setCustomerSuggestionsLoading(false)
      return
    }

    let active = true
    setCustomerSuggestionsLoading(true)
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ page: "1", itemPerPage: "10", sortBy: "createdAt", order: "desc", search: digits })
        const response = await apiFetchDeduped(`${API_ROUTES.users.base}/customers?${params.toString()}`)
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.message || data?.error || "Unable to search customers")
        const rawList: unknown = Array.isArray(data?.customers) ? data.customers : Array.isArray(data?.data?.customers) ? data.data.customers : []
        const list = rawList as Array<{ id?: string; _id?: string; fullName?: string; name?: string; mobileNumber?: string; phone?: string; email?: string; walletBalance?: number | string }>
        if (!active) return
        const matches = list
          .map(normalizePosCustomer)
          .filter((customer): customer is PosCustomer => customer !== null && lastTenDigits(customer.mobile).includes(digits.slice(-10)))
        setCustomerSuggestions(matches)
        if (digits.length === 10) {
          const exact = matches.find((customer) => lastTenDigits(customer.mobile) === digits)
          if (exact) selectCustomerSuggestion(exact)
        }
      } catch {
        if (active) setCustomerSuggestions([])
      } finally {
        if (active) setCustomerSuggestionsLoading(false)
      }
    }, 300)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [customerMobile])

  const extractPosCart = (payload: any): PosCart => {
    const raw = payload?.cart || payload?.data?.cart || (Array.isArray(payload?.items) ? payload : payload?.data) || {}
    return {
      id: raw.id || "",
      employeeId: raw.employeeId ?? null,
      expireAt: raw.expireAt ?? null,
      subtotal: Number(raw.subtotal) || 0,
      taxAmount: Number(raw.taxAmount ?? raw.gstAmount) || 0,
      discountAmount: Number(raw.discountAmount) || 0,
      couponCode: raw.couponCode ?? raw.coupon ?? null,
      couponDiscountAmount: Number(raw.couponDiscountAmount) || 0,
      giftAmount: Number(raw.giftAmount) || 0,
      giftWrap: Boolean(raw.giftWrap),
      giftWrapCharge: Number(raw.giftWrapCharge) || 0,
      grandTotal: Number(raw.grandTotal) || 0,
      items: (Array.isArray(raw.items) ? raw.items : []).map((item: any) => ({
        id: item.id || item.itemId || "",
        productVariantId: item.productVariantId || "",
        productName: item.productName || item.name || "",
        variantName: item.variantName ?? null,
        sku: item.sku || "",
        barcode: item.barcode ?? item.barcodes?.[0]?.value ?? null,
        barcodeType: item.barcodeType ?? null,
        barcodes: Array.isArray(item.barcodes) ? item.barcodes : item.barcodes ?? null,
        sellingPrice: Number(item.sellingPrice) || 0,
        compareAtPrice: Number(item.compareAtPrice) || 0,
        quantity: Number(item.quantity) || 0,
        giftWrap: Boolean(item.giftWrap),
        giftWrapCharge: Number(item.giftWrapCharge) || 0,
        availableQuantity: Number(item.availableQuantity) || 0,
        reservedQuantity: Number(item.reservedQuantity) || 0,
        lineTotal: Number(item.lineTotal) || 0,
        taxAmount: Number(item.taxAmount ?? item.gstAmount) || 0,
      })),
    }
  }

  const refreshCart = async (itemIds = localCartItemIds) => {
    try {
      const response = await apiFetch(`${API_ROUTES.pos.base}/cart`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Failed to load cart")
      const nextCart = extractPosCart(data)
      applyPosCart(nextCart, itemIds)
    } catch (error) {
      if (posCart) toast({ title: "Cart refresh failed", description: error instanceof Error ? error.message : "Failed to load cart", variant: "destructive" })
    }
  }

  useEffect(() => {
    void refreshCart()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const projectCartForSession = (serverCart: PosCart, itemIds = localCartItemIds): PosCart => {
    if (itemIds === null) return serverCart
    const items = orderCartItemsByIds(serverCart.items, itemIds)
    const subtotal = items.reduce((sum, item) => sum + (item.lineTotal || item.sellingPrice * item.quantity), 0)
    return { ...serverCart, expireAt: null, subtotal, taxAmount: items.reduce((sum, item) => sum + item.taxAmount, 0), discountAmount: 0, couponCode: null, couponDiscountAmount: 0, grandTotal: serverCart.grandTotal, items }
  }

  const applyPosCart = (cart: PosCart, itemIds = localCartItemIds) => {
    const visibleCart = projectCartForSession(cart, itemIds)
    setPosCart(visibleCart)
    if (itemIds !== null) setLocalCartItemIds(visibleCart.items.map((item) => item.id))
    setDiscountInput(Number(visibleCart.discountAmount) || 0)
    setCouponCode(visibleCart.couponCode || "")
    setGiftWrap(Boolean(visibleCart.giftWrap) || visibleCart.items.some((item) => item.giftWrap))
    setGiftWrapAmount(Number(visibleCart.giftAmount ?? visibleCart.giftWrapCharge) || 0)
    setCartExpiryFallback((current) =>
      visibleCart.items.length === 0
        ? null
        : itemIds !== null
          ? current || new Date(Date.now() + 10 * 60 * 1000).toISOString()
          : cart.expireAt
            ? null
            : current || new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    )
  }

  const applyAddedProductCart = (serverCart: PosCart, product: Pick<Product, "id" | "barcode">) => {
    const currentItemIds = localCartItemIds ?? (posCart?.items || []).map((item) => item.id)
    const matchedIds = serverCart.items
      .filter((item) => item.productVariantId === product.id || item.barcode === product.barcode || item.barcodes?.some((entry) => entry.value === product.barcode))
      .map((item) => item.id)
    const newlyReturnedIds = serverCart.items.map((item) => item.id).filter((id) => !currentItemIds.includes(id))
    const nextItemIds = appendCartItemIds(currentItemIds, matchedIds.length ? matchedIds : newlyReturnedIds)
    setLocalCartItemIds(nextItemIds)
    applyPosCart(serverCart, nextItemIds)
    return nextItemIds
  }

  const updateQuantity = async (id: string, quantity: number) => {
    if (quantity <= 0) return removeLine(id)
    setCartBusy(true)
    try {
      const response = await apiFetch(`${API_ROUTES.pos.base}/cart`, { method: "PATCH", body: JSON.stringify({ itemId: id, quantity }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Failed to update quantity")
      await refreshCart()
    } catch (error) {
      toast({ title: "Could not update quantity", description: error instanceof Error ? error.message : "Failed to update quantity", variant: "destructive" })
    } finally {
      setCartBusy(false)
    }
  }
  const removeLine = async (id: string) => {
    const cartItem = posCart?.items.find((item) => item.id === id)
    const code = cartItem?.barcodes?.[0]?.value || cartItem?.barcode
    if (!code) {
      toast({ title: "Could not remove item", description: "This cart item has no barcode.", variant: "destructive" })
      return
    }
    setCartBusy(true)
    try {
      const response = await apiFetch(`${API_ROUTES.pos.base}/product`, { method: "POST", body: JSON.stringify({ code, quantity: 0 }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Failed to remove item")
      await refreshCart()
    } catch (error) {
      toast({ title: "Could not remove item", description: error instanceof Error ? error.message : "Failed to remove item", variant: "destructive" })
    } finally {
      setCartBusy(false)
    }
  }
  const clearPosCart = async () => {
    const response = await apiFetch(`${API_ROUTES.pos.base}/cart`, { method: "DELETE" })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data?.message || data?.error || "Failed to clear cart")
  }

  const resetCart = async (silent = false) => {
    const cartItems = posCart?.items ?? []
    const uidFilter = localCartItemIds?.length ? new Set(localCartItemIds) : null
    const items = uidFilter ? cartItems.filter((item) => uidFilter.has(item.id)) : cartItems
    setPosCart(null)
    setLocalCartItemIds([])
    setCartExpiryFallback(null)
    resetSale()
    const clearTasks = Array.from(new Set(items.flatMap((item) => {
      const barcodes = (item.barcodes || []).map((barcode) => barcode.value).filter(Boolean)
      return barcodes.length ? barcodes : [item.barcode].filter(Boolean)
    })))
      .map((code) =>
        apiFetch(`${API_ROUTES.pos.base}/product`, { method: "POST", body: JSON.stringify({ code, quantity: 0 }) })
      )
    if (clearTasks.length) {
      try {
        await Promise.allSettled(clearTasks)
      } catch {
        // Best-effort server cleanup; local cart is cleared regardless.
      }
    }
    await refreshCart()
    if (!silent) toast({ title: "Cart reset", description: "A fresh cart is ready." })
  }

  const sendAddProduct = async (code: string, quantity?: number): Promise<boolean> => {
    const payload: { code: string; quantity?: number } = { code }
    if (quantity !== undefined) {
      if (!Number.isFinite(quantity) || quantity <= 0) {
        toast({ title: "Invalid quantity", description: "Quantity must be a positive number or decimal.", variant: "destructive" })
        return false
      }
      payload.quantity = quantity
    }
    setCartBusy(true)
    try {
      const response = await apiFetch(`${API_ROUTES.pos.base}/product`, { method: "POST", body: JSON.stringify(payload) })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.message || body?.error || "Product not found")
      const product = body?.data || {}
      const nextCart = extractPosCart(body)
      const nextItemIds = applyAddedProductCart(nextCart, { id: product?.productVariantId || "", barcode: code })
      await refreshCart(nextItemIds)
      const cartItems: any[] = Array.isArray(product?.cart?.items) ? product.cart.items : []
      const addedItem = cartItems.find((entry: any) => String(entry.barcode) === code || String(entry.sku) === code)
      toast({ title: "Product added", description: addedItem?.productName || product?.productName || body?.message || "Product added to cart" })
      return true
    } catch (error) {
      toast({ title: "Product not found", description: error instanceof Error ? error.message : "Check the barcode or SKU and try again.", variant: "destructive" })
      return false
    } finally {
      setCartBusy(false)
    }
  }

  const scanProduct = async () => {
    const code = barcode.trim()
    if (!code) return
    const added = await sendAddProduct(code)
    if (added) setBarcode("")
  }

  const applySharedQuantity = async (line: CartLine, quantity: number) => {
    if (!line.barcode) {
      toast({ title: "Cannot adjust quantity", description: "This product has no barcode to send with the quantity.", variant: "destructive" })
      return
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      toast({ title: "Invalid quantity", description: "Quantity must be a positive number or decimal.", variant: "destructive" })
      return
    }
    setApplyingLineId(line.id)
    try {
      await sendAddProduct(line.barcode, quantity)
    } finally {
      setApplyingLineId(null)
    }
  }
  const removeSharedLine = async (line: CartLine) => {
    const barcode = line.barcodes?.[0] || line.barcode
    if (!barcode) return removeLine(line.id)
    setApplyingLineId(line.id)
    setCartBusy(true)
    try {
      const response = await apiFetch(`${API_ROUTES.pos.base}/product`, { method: "POST", body: JSON.stringify({ code: barcode, quantity: 0 }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Failed to remove item")
      await refreshCart()
      toast({ title: "Product removed", description: `${line.name} was removed from the cart.` })
    } catch (error) {
      toast({ title: "Could not remove product", description: error instanceof Error ? error.message : "Failed to update quantity", variant: "destructive" })
    } finally {
      setApplyingLineId(null)
      setCartBusy(false)
    }
  }
  const applyDiscount = async (value: number) => {
    if (!isDiscountEnabled) return
    const nextDiscount = Math.max(0, Number(value) || 0)
    setDiscountInput(nextDiscount)
    setCartBusy(true)
    try {
      const response = await apiFetch(`${API_ROUTES.pos.base}/cart`, { method: "PATCH", body: JSON.stringify({ discountAmount: nextDiscount }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Failed to update discount")
      await refreshCart()
    } catch (error) {
      toast({ title: "Could not update discount", description: error instanceof Error ? error.message : "Failed to update discount", variant: "destructive" })
    } finally {
      setCartBusy(false)
    }
  }

  const verifyCoupon = async () => {
    if (!isDiscountEnabled) return
    const nextCouponCode = couponCode.trim()
    if (!nextCouponCode) return
    setCouponVerifying(true)
    try {
      const response = await apiFetch(`${API_ROUTES.pos.base}/cart`, {
        method: "PATCH",
        body: JSON.stringify({ coupon: nextCouponCode }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Could not verify coupon")
      await refreshCart()
      toast({ title: "Coupon verified", description: `${nextCouponCode} has been applied to this cart.` })
    } catch (error) {
      toast({ title: "Coupon could not be verified", description: error instanceof Error ? error.message : "Please check the code and try again.", variant: "destructive" })
    } finally {
      setCouponVerifying(false)
    }
  }

  const removeCoupon = async () => {
    if (!isDiscountEnabled) return
    setCouponRemoving(true)
    try {
      const response = await apiFetch(`${API_ROUTES.pos.base}/cart`, {
        method: "PATCH",
        body: JSON.stringify({ coupon: "" }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Could not remove coupon")
      setCouponCode("")
      await refreshCart()
      toast({ title: "Coupon removed" })
    } catch (error) {
      toast({ title: "Coupon could not be removed", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    } finally {
      setCouponRemoving(false)
    }
  }

  const persistGiftWrap = async (enabled: boolean, requestedAmount: number) => {
    if (!cart.length) {
      setGiftWrapDirty(false)
      if (enabled) toast({ title: "Add a product first", description: "Gift Wrap can be applied after the cart has an item.", variant: "destructive" })
      return
    }

    const amount = enabled ? Math.max(0, Number(requestedAmount) || 0) : 0
    setGiftWrapApplying(true)
    try {
      for (const [index, item] of cart.entries()) {
        const response = await apiFetch(`${API_ROUTES.pos.base}/cart`, {
          method: "PATCH",
          body: JSON.stringify({
            giftWrap: enabled,
            ...(enabled && index === 0 ? { giftAmount: amount } : {}),
          }),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.message || data?.error || "Could not update gift wrap")
      }
      await refreshCart()
      setGiftWrapDirty(false)
      toast({ title: enabled ? "Gift Wrap applied" : "Gift Wrap removed", description: enabled ? `${currency.format(amount)} will be applied to this bill.` : "Gift Wrap and its amount have been cleared." })
    } catch (error) {
      await refreshCart()
      toast({ title: "Could not update gift wrap", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    } finally {
      setGiftWrapApplying(false)
    }
  }

  const updateGiftWrapDraft = (enabled: boolean, amount: number) => {
    const nextAmount = enabled ? Math.max(0, Number(amount) || 0) : 0
    setGiftWrap(enabled)
    setGiftWrapAmount(nextAmount)
    setGiftWrapDirty(true)
  }

  const applyGiftWrap = (amount = giftWrapAmount) => void persistGiftWrap(amount > 0, amount)

  const extendCartExpiry = async () => {
    setCartBusy(true)
    try {
      const response = await apiFetch(`${API_ROUTES.pos.base}/cart/increase-expiry`, {
        method: "POST",
        body: JSON.stringify({ extensionMinutes: 15 }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Could not extend cart expiry")
      const nextCart = extractPosCart(data)
      if (nextCart.items.length || nextCart.expireAt) {
        applyPosCart(nextCart)
        if (localCartItemIds !== null) {
          setCartExpiryFallback((current) =>
            new Date(Math.max(Date.now(), current ? new Date(current).getTime() : 0) + 15 * 60 * 1000).toISOString(),
          )
        }
      }
      else {
        setCartExpiryFallback((current) =>
          new Date(Math.max(Date.now(), current ? new Date(current).getTime() : 0) + 15 * 60 * 1000).toISOString(),
        )
      }
      toast({ title: "Cart expiry extended", description: "The cart is available for another 15 minutes." })
    } catch (error) {
      toast({ title: "Could not extend cart expiry", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    } finally {
      setCartBusy(false)
    }
  }

  const buildOrder = (order: PosOrder): CreatedOrder => {
    const stamp = Date.now().toString().slice(-6)
    const backendPayments = (Array.isArray(order.payments) ? order.payments : []).filter((payment: any) => payment && typeof payment === "object")
    const firstPayment = backendPayments[0] || null
    const isSplit = backendPayments.length > 1
    const backendItems = Array.isArray(order.items) ? order.items : []
    return {
      id: order.id || `sale-${stamp}`,
      orderNumber: order.orderNumber || (effectiveMode === "POS_BILLING" ? `POS-${stamp}` : `STORE-${stamp}`),
      source: order.billingType === "INSTORE_BILLING" ? "IN_STORE" : "POS_BILLING",
      createdAt: order.createdAt || new Date().toISOString(),
      customer: { name: order.customer?.fullName || orderCustomerName, mobileNumber: order.customer?.phone || orderCustomerMobile, ...(order.customer?.email || orderCustomerEmail ? { email: order.customer?.email || orderCustomerEmail } : {}) },
      employee: order.employee?.fullName || salesRepresentative?.fullName || (effectiveMode === "POS_BILLING" ? "Cashier" : "Admin"),
      salesRepresentativeId: order.salesRepresentativeId || salesRepresentative?.id || "",
      salesRepresentativeName: order.salesRepresentative?.fullName || salesRepresentative?.fullName || "",
      salesRepresentativeCode: order.salesRepresentative?.employeeCode || salesRepresentative?.employeeCode || "",
      products: backendItems.length ? backendItems.map((item: any) => ({ id: item.id, name: item.productVariant?.product?.name || item.productName || "Product", sku: item.productVariant?.sku || item.sku || "-", quantity: Number(item.quantity) || 0, unitPrice: Number(item.price) || 0, total: (Number(item.price) || 0) * (Number(item.quantity) || 0) })) : cart.map((line) => ({ id: line.id, name: line.name, sku: line.sku, quantity: line.quantity, unitPrice: line.unitPrice, total: line.quantity * line.unitPrice })),
      payment: { method: isSplit ? "SPLIT" : (firstPayment?.paymentMethod || paymentMethod || "WEBSITE"), amount: Number(firstPayment?.amount ?? order.grandTotal ?? total) || 0, reference: backendPayments.map((payment: any) => payment.transactionId).filter(Boolean).join(", ") || (paymentMethod === "CASH" ? `CASH-${stamp}` : reference) },
      subtotal: Number(order.subTotal ?? subtotal) || 0,
      discount: Number(order.discountAmount ?? discount) || 0,
      wallet: Number(order.walletAmount ?? walletApplied) || 0,
      total: Number(order.grandTotal ?? total) || 0,
      remarks: [salesNote.trim(), staffNote.trim()].filter(Boolean).join(" | "),
      invoiceNumber: order.invoiceNumber || `INV-${effectiveMode === "POS_BILLING" ? "POS" : "STORE"}-${stamp}`,
      ...(corporateBilling ? { corporateBilling } : {}),
      backendOrder: order,
      status: "COMPLETED",
    }
  }

  const persistOrder = (order: CreatedOrder) =>
    persistOfflineSale(window.localStorage, order, Boolean(customerFound))

  const completeSale = async (bankAccountId?: string) => {
    if (!canComplete) return
    const accountSelection = buildPosPaymentAccountPayload({
      balanceDue,
      paymentMethod,
      splitPayment,
      bankAccountId: bankAccountId && !splitPayment ? bankAccountId : undefined,
      upiAmount: splitAmounts.upi,
      cardAmount: splitAmounts.card,
      upiBankAccountId,
      cardBankAccountId,
    })
    if (accountSelection.error) {
      toast({ title: "Choose payment account", description: accountSelection.error, variant: "destructive" })
      return
    }
    setCreating(true)
    try {
      const leadSourceFields = buildLeadSourceCreateFields(leadSourceIds, activeLeadSources, effectiveMode === "POS_BILLING" ? "" : leadSourceNote)
      // The page can retain a projected cart after the server-side POS cart
      // expires. Revalidate immediately before checkout so we never submit a
      // create-order request against a missing cart.
      const cartCheckResponse = await apiFetch(`${API_ROUTES.pos.base}/cart`)
      const cartCheckData = await cartCheckResponse.json().catch(() => ({}))
      const activeCart = extractPosCart(cartCheckData)
      if (!cartCheckResponse.ok || !activeCart.id || activeCart.items.length === 0) {
        setPosCart(null)
        setLocalCartItemIds([])
        setCartExpiryFallback(null)
        throw new Error("The POS cart has expired or is no longer available. Add the product again.")
      }

      const response = await apiFetch(`${API_ROUTES.pos.base}/order`, {
        method: "POST",
        body: JSON.stringify({
          customerName: orderCustomerName,
          mobileNumber: orderCustomerMobile,
          ...(orderCustomerEmail ? { customerEmail: orderCustomerEmail } : {}),
          billingType: effectiveMode === "POS_BILLING" ? "POS_BILLING" : "INSTORE_BILLING",
          ...(salesRepresentative?.id ? { salesRepresentativeId: salesRepresentative.id } : {}),
          ...leadSourceFields,
          giftWrap,
          giftAmount: giftWrap ? Math.max(0, Number(giftWrapAmount) || 0) : 0,
          isCorporateBilling: Boolean(corporateBilling),
          ...(corporateBilling ? { corporateBilling } : {}),
          ...(salesNote.trim() ? { salesNote: salesNote.trim() } : {}),
          ...(staffNote.trim() ? { staffNote: staffNote.trim() } : {}),
          ...(walletApplied > 0 ? { walletAmount: walletApplied } : {}),
          ...(accountSelection.payload || {}),
          ...(walletCoversTotal
            ? {}
            : splitPayment
            ? {
                isSplitPayment: true,
                cashAmount: splitAmounts.cash,
                upiAmount: splitAmounts.upi,
                cardAmount: splitAmounts.card,
                ...(splitAmounts.upi > 0 && upiReference.trim() ? { upiTransactionId: upiReference.trim() } : {}),
                ...(splitAmounts.card > 0 && cardReference.trim() ? { cardTransactionId: cardReference.trim() } : {}),
              }
            : walletCoversTotal || !paymentMethod
              ? {}
              : {
                  paymentMethod: PAYMENT_METHOD_TO_API[paymentMethod],
                  ...(paymentMethod !== "CASH" && reference.trim() ? { transactionId: reference.trim() } : {}),
                }),
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Failed to create order")
      const order = buildOrder(data?.data || data)
      const cacheSaved = persistOrder(order)
      setCreating(false)
      toast({
        title: "Sale completed",
        description: cacheSaved
          ? `${order.invoiceNumber} was generated successfully.`
          : `${order.invoiceNumber} was generated successfully. Browser cache could not be updated.`,
      })
      router.push(`/orders/${order.id}`)
    } catch (error) {
      setCreating(false)
      const message = error instanceof Error ? error.message : "Failed to create order"
      toast({ title: "Could not complete sale", description: message, variant: "destructive" })
    }
  }

  const leaveFullScreen = () => {
    setFullScreen(false)
    if (isMobile) setOpenMobile(true)
    else setOpen(true)
  }

  const clearCartState = () => {
    setPosCart(null)
    setLocalCartItemIds([])
    setCartExpiryFallback(null)
    resetSale()
  }

  const handleClearCart = async () => {
    setCartBusy(true)
    try {
      try {
        await clearPosCart()
      } catch (error) {
        toast({ title: "Could not clear cart", description: error instanceof Error ? error.message : "Failed to clear cart", variant: "destructive" })
        return
      }
      clearCartState()
      setClearCartOpen(false)
      toast({ title: "Cart cleared" })
    } finally {
      setCartBusy(false)
    }
  }

  const confirmExitIntent = async (clearCart: boolean) => {
    if (!exitIntent) return
    const destination = exitIntent.href
    if (cart.length === 0) {
      router.push(destination)
      setExitIntent(null)
      return
    }
    setCartBusy(true)
    try {
      if (clearCart) {
        try {
          await clearPosCart()
        } catch (error) {
          toast({ title: "Could not clear cart", description: error instanceof Error ? error.message : "Failed to clear cart", variant: "destructive" })
          return
        }
        clearCartState()
      }
      router.push(destination)
      setExitIntent(null)
    } finally {
      setCartBusy(false)
    }
  }

  useEffect(() => {
    const confirmRouteChange = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (!(event.target instanceof Element)) return
      const link = event.target.closest("a[href]") as HTMLAnchorElement | null
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return

      const destination = new URL(link.href, window.location.href)
      if (destination.origin !== window.location.origin || destination.pathname === window.location.pathname) return

      // If cart is empty, don't show confirmation dialog
      if (cart.length === 0) return

      event.preventDefault()
      event.stopPropagation()
      setExitIntent({ type: "navigate", href: `${destination.pathname}${destination.search}${destination.hash}`, clearCart: true })
    }

    document.addEventListener("click", confirmRouteChange, true)
    return () => document.removeEventListener("click", confirmRouteChange, true)
  }, [cart.length])

  useEffect(() => {
    const resetOnBack = () => { void resetCart(true) }
    window.addEventListener("popstate", resetOnBack)
    return () => window.removeEventListener("popstate", resetOnBack)
  }, [posCart])

  return (
    <div className={cn("flex w-full flex-col gap-4 text-slate-950", fullScreen ? "fixed inset-0 z-40 overflow-hidden bg-slate-50 p-4 md:p-5" : "mx-auto max-w-[1800px] pb-6 xl:h-[calc(100vh-7rem)] xl:min-h-[680px]")}>
      <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{modeLabel}</h1></div>
        <div className="flex items-center gap-2 self-start">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
            {isPortraitSmall ? (
              <ModeButton active onClick={() => void 0} icon={FileText}>Instore</ModeButton>
            ) : (
              <>
                <ModeButton active={mode === "POS_BILLING"} onClick={() => requestModeSwitch("POS_BILLING")} icon={Store}>POS</ModeButton>
                <ModeButton active={mode === "IN_STORE"} onClick={() => requestModeSwitch("IN_STORE")} icon={FileText}>Instore</ModeButton>
              </>
            )}
          </div>
          <Button variant="outline" size="icon" onClick={fullScreen ? leaveFullScreen : () => setFullScreen(true)} aria-label={fullScreen ? "Exit full screen and show sidebar" : "Open full screen"} title={fullScreen ? "Exit full screen" : "Open full screen"}>
            {fullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      </header>

      {effectiveMode === "POS_BILLING" ? (
        <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,7fr)_minmax(360px,3fr)]">
          <section className="flex min-h-0 flex-col gap-3 xl:h-full">
            <Card className="shrink-0 border-slate-200 shadow-sm"><CardContent className="p-3"><BarcodeScanField barcode={barcode} onBarcodeChange={setBarcode} onScan={scanProduct} disabled={cartBusy} /></CardContent></Card>
            <CartCard cart={cart} onQuantity={updateQuantity} onRemove={removeLine} grid onApplyShared={applySharedQuantity} onRemoveShared={removeSharedLine} applyingId={applyingLineId} onClearCart={() => setClearCartOpen(true)} clearCartDisabled={cartBusy} />
          </section>
          <PosBillingSummaryPanel availableWallet={availableWallet} walletAmount={walletApplied} onWalletAmount={changeWalletAmount} walletBelowMinimum={walletBelowMinimum} balanceDue={balanceDue} customerName={customerName} onCustomerName={setCustomerName} customerMobile={customerMobile} onCustomerMobile={updateCustomerMobile} customerEmail={customerEmail} onCustomerEmail={setCustomerEmail} useCorporateBilling={useCorporateBilling} onUseCorporateBilling={setUseCorporateBilling} gstNumber={gstNumber} onGstNumber={setGstNumber} companyName={companyName} onCompanyName={setCompanyName} billingAddress={billingAddress} onBillingAddress={setBillingAddress} contactName={contactName} onContactName={setContactName} contactPhone={contactPhone} onContactPhone={setContactPhone} contactEmail={contactEmail} onContactEmail={setContactEmail} salesNote={salesNote} onSalesNote={setSalesNote} staffNote={staffNote} onStaffNote={setStaffNote} leadSources={activeLeadSources} leadSourceIds={leadSourceIds} onLeadSourceIds={setLeadSourceIds} leadSourcesLoading={leadSourcesLoading} leadSourcesError={leadSourcesError} leadSourceNote={leadSourceNote} onLeadSourceNote={setLeadSourceNote} customerFound={customerFound} customerSuggestions={customerSuggestions} customerSuggestionsLoading={customerSuggestionsLoading} onSelectCustomer={selectCustomerSuggestion} skipCustomer={skipCustomer} onSkipCustomer={setSkipCustomer} cart={cart} onQuantity={updateQuantity} onRemove={removeLine} subtotal={subtotal} gstAmount={gstAmount} discount={discount} isDiscountEnabled={isDiscountEnabled} onDiscount={applyDiscount} couponCode={couponCode} appliedCouponCode={appliedCouponCode} onCouponChange={setCouponCode} couponDiscount={couponDiscount} onVerifyCoupon={verifyCoupon} couponVerifying={couponVerifying} onRemoveCoupon={removeCoupon} couponRemoving={couponRemoving} giftWrap={giftWrap} giftWrapAmount={giftWrapAmount} onGiftWrapChange={updateGiftWrapDraft} onApplyGiftWrap={applyGiftWrap} giftWrapApplying={giftWrapApplying} giftWrapDirty={giftWrapDirty} cartExpiry={cartExpiry} onExtendCartExpiry={extendCartExpiry} paymentMethod={paymentMethod} onPaymentMethod={setPaymentMethod} reference={reference} onReference={setReference} splitPayment={splitPayment} onSplitPayment={setSplitPayment} cashAmount={cashAmount} onCashAmount={setCashAmount} upiAmount={upiAmount} onUpiAmount={setUpiAmount} cardAmount={cardAmount} onCardAmount={setCardAmount} upiReference={upiReference} onUpiReference={setUpiReference} cardReference={cardReference} onCardReference={setCardReference} upiBankAccountId={upiBankAccountId} onUpiBankAccountId={setUpiBankAccountId} cardBankAccountId={cardBankAccountId} onCardBankAccountId={setCardBankAccountId} salesRepresentatives={activeSalesRepresentatives} salesRepresentativeId={salesRepresentativeId} onSalesRepresentative={setSalesRepresentativeId} representativesLoading={representativesLoading} representativesError={representativesError} total={total} canComplete={Boolean(canComplete)} creating={creating} onComplete={completeSale} onCreateOrder={completeSale} cartBusy={cartBusy} />
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto pr-1 xl:grid-cols-[minmax(0,7fr)_minmax(360px,3fr)]">
          <div className="space-y-5">
            <CustomerInformationCard customerName={customerName} onCustomerName={setCustomerName} customerMobile={customerMobile} onCustomerMobile={updateCustomerMobile} customerEmail={customerEmail} onCustomerEmail={setCustomerEmail} useCorporateBilling={useCorporateBilling} onUseCorporateBilling={setUseCorporateBilling} gstNumber={gstNumber} onGstNumber={setGstNumber} companyName={companyName} onCompanyName={setCompanyName} billingAddress={billingAddress} onBillingAddress={setBillingAddress} contactName={contactName} onContactName={setContactName} contactPhone={contactPhone} onContactPhone={setContactPhone} contactEmail={contactEmail} onContactEmail={setContactEmail} salesNote={salesNote} onSalesNote={setSalesNote} staffNote={staffNote} onStaffNote={setStaffNote} leadSources={activeLeadSources} leadSourceIds={leadSourceIds} onLeadSourceIds={setLeadSourceIds} leadSourcesLoading={leadSourcesLoading} leadSourcesError={leadSourcesError} leadSourceNote={leadSourceNote} onLeadSourceNote={setLeadSourceNote} customerFound={customerFound} customerSuggestions={customerSuggestions} customerSuggestionsLoading={customerSuggestionsLoading} onSelectCustomer={selectCustomerSuggestion} skipCustomer={skipCustomer} onSkipCustomer={setSkipCustomer} />
            <Card className="border-slate-200 shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><span>Products</span><Button variant="ghost" size="icon" className="ml-auto h-7 w-7 shrink-0 text-rose-500 hover:bg-rose-50 hover:text-rose-600" disabled={cartBusy || cart.length === 0} aria-label="Clear entire cart" title="Clear entire cart" onClick={() => setClearCartOpen(true)}><Trash2 className="h-4 w-4" /></Button></CardTitle></CardHeader><CardContent className="space-y-4"><BarcodeScanField barcode={barcode} onBarcodeChange={setBarcode} onScan={scanProduct} disabled={cartBusy} /><Separator /><CartCard cart={cart} onQuantity={updateQuantity} onRemove={removeLine} embedded grid onApplyShared={applySharedQuantity} onRemoveShared={removeSharedLine} applyingId={applyingLineId} /></CardContent></Card>
            <Card className="border-slate-200 shadow-sm"><CardHeader><CardTitle className="text-base">Remarks</CardTitle></CardHeader><CardContent className="space-y-4"><Field label="Sales Note"><Textarea value={salesNote} onChange={(event) => setSalesNote(event.target.value)} /></Field><Field label="Staff Note"><Textarea value={staffNote} onChange={(event) => setStaffNote(event.target.value)} /></Field></CardContent></Card>
          </div>
          <aside><Card className="sticky top-4 border-slate-200 shadow-sm"><CardHeader><CardTitle className="flex items-center justify-between gap-2 text-base"><span>Billing Summary</span><CartExpiryTimer expiresAt={cartExpiry} onExtend={extendCartExpiry} disabled={cartBusy} /></CardTitle></CardHeader><CardContent className="space-y-4"><SummaryFields subtotal={subtotal} gstAmount={gstAmount} discount={discount} isDiscountEnabled={isDiscountEnabled} onDiscount={applyDiscount} couponCode={couponCode} appliedCouponCode={appliedCouponCode} onCouponChange={setCouponCode} couponDiscount={couponDiscount} onVerifyCoupon={verifyCoupon} couponVerifying={couponVerifying} onRemoveCoupon={removeCoupon} couponRemoving={couponRemoving} giftWrap={giftWrap} giftWrapAmount={giftWrapAmount} onGiftWrapChange={updateGiftWrapDraft} onApplyGiftWrap={applyGiftWrap} giftWrapApplying={giftWrapApplying} giftWrapDirty={giftWrapDirty} total={total} /><Separator />{availableWallet > 0 && <div><h2 className="mb-2 text-sm font-semibold">Wallet</h2><WalletFields balance={availableWallet} applied={walletApplied} belowMinimum={walletBelowMinimum} total={total} onChange={changeWalletAmount} disabled={!walletEnabled} /></div>}<div><h2 className="mb-2 text-sm font-semibold">Payment *</h2><PaymentFields method={paymentMethod} onMethod={setPaymentMethod} reference={reference} onReference={setReference} total={balanceDue} splitPayment={splitPayment} onSplitPayment={setSplitPayment} cashAmount={cashAmount} onCashAmount={setCashAmount} upiAmount={upiAmount} onUpiAmount={setUpiAmount} cardAmount={cardAmount} onCardAmount={setCardAmount} upiReference={upiReference} onUpiReference={setUpiReference} cardReference={cardReference} onCardReference={setCardReference} upiBankAccountId={upiBankAccountId} onUpiBankAccountId={setUpiBankAccountId} cardBankAccountId={cardBankAccountId} onCardBankAccountId={setCardBankAccountId} /></div><SalesRepresentativeSelect representatives={activeSalesRepresentatives} value={salesRepresentativeId} onChange={setSalesRepresentativeId} loading={representativesLoading} error={representativesError} /><Separator /><PosPaymentSubmitButton className="w-full" paymentMethod={paymentMethod} splitPayment={splitPayment} walletCoversTotal={walletCoversTotal} amount={balanceDue} reference={reference} onReference={setReference} canComplete={Boolean(canComplete)} canChooseUpiAccount={canChooseUpiAccount} creating={creating} cartBusy={cartBusy} onComplete={completeSale} /></CardContent></Card></aside>
        </div>
      )}

      <Dialog open={Boolean(stockLimit)} onOpenChange={(open) => !open && setStockLimit(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Stock limit reached</DialogTitle>
            <DialogDescription>
              {stockLimit?.availableQuantity === 0
                ? `${stockLimit?.name || "This product"} is out of stock.`
                : `Only ${stockLimit?.availableQuantity} unit${stockLimit?.availableQuantity === 1 ? "" : "s"} of ${stockLimit?.name || "this product"} are available.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter><Button onClick={() => setStockLimit(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={clearCartOpen} onOpenChange={(open) => !open && !cartBusy && setClearCartOpen(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear the entire cart?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes all {cart.length} product{cart.length === 1 ? "" : "s"} from the current
              cart. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cartBusy}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={cartBusy} onClick={(event) => { event.preventDefault(); void handleClearCart() }}>
              {cartBusy ? "Clearing..." : "Clear Cart"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={Boolean(exitIntent) && cart.length > 0} onOpenChange={(open) => !open && setExitIntent(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Exit {modeLabel}?</DialogTitle>
            <DialogDescription>
              You can leave and keep the cart as it is, or clear it before leaving.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button type="button" variant="destructive" onClick={() => void confirmExitIntent(true)} disabled={cartBusy} className="order-1">Clear Cart &amp; Exit</Button>
            <Button type="button" variant="outline" onClick={() => void confirmExitIntent(false)} disabled={cartBusy} className="order-2">Exit &amp; Keep Cart</Button>
            <Button type="button" variant="ghost" onClick={() => setExitIntent(null)} disabled={cartBusy} className="order-3">Cancel</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}

function ModeButton({ active, onClick, icon: Icon, children }: { active: boolean; onClick: () => void; icon: typeof Store; children: React.ReactNode }) { return <button onClick={onClick} className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors ${active ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}><Icon className="h-4 w-4" />{children}</button> }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-2"><Label className="text-xs font-semibold text-slate-600">{label}</Label>{children}</div> }
function BarcodeScanField({ barcode, onBarcodeChange, onScan, disabled = false }: { barcode: string; onBarcodeChange: (value: string) => void; onScan: () => void; disabled?: boolean }) {
  return (
    <Field label="Barcode Scan">
      <div className="flex">
        <div className="relative flex-1">
          <Barcode className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={barcode} onChange={(event) => onBarcodeChange(event.target.value)} onKeyDown={(event) => event.key === "Enter" && onScan()} disabled={disabled} className="h-9 rounded-r-none pl-9" placeholder="Scan or enter barcode" />
        </div>
        <Button type="button" size="sm" onClick={onScan} disabled={disabled} className="h-9 rounded-l-none">
          Add
        </Button>
      </div>
    </Field>
  )
}

function CartLineQuantityEditor({ line, applying, onApply }: { line: CartLine; applying: boolean; onApply: (quantity: number) => void }) {
  const [value, setValue] = useState(() => String(line.quantity))
  const applyRef = useRef(onApply)
  const timerRef = useRef<number | null>(null)

  // onApply is recreated on every parent render, so hold it in a ref to keep
  // the pending timer's callback stable.
  useEffect(() => { applyRef.current = onApply }, [onApply])
  useEffect(() => { setValue(String(line.quantity)) }, [line.quantity])
  useEffect(() => () => { if (timerRef.current !== null) window.clearTimeout(timerRef.current) }, [])

  const cancelPending = () => {
    if (timerRef.current === null) return
    window.clearTimeout(timerRef.current)
    timerRef.current = null
  }

  const parsedChange = (next: string) => {
    const parsed = parseFloat(next)
    return Number.isFinite(parsed) && parsed > 0 && parsed !== line.quantity ? parsed : null
  }

  const queue = (next: string) => {
    setValue(next)
    cancelPending()
    const parsed = parsedChange(next)
    if (parsed === null) return
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      applyRef.current(parsed)
    }, 500)
  }

  const flush = () => {
    cancelPending()
    const parsed = parsedChange(value)
    if (parsed !== null) applyRef.current(parsed)
  }

  const adjust = (delta: number) => {
    const current = parseFloat(value)
    const next = Number.isFinite(current) ? current + delta : Math.max(0, delta)
    queue(String(Math.max(0, next)))
  }

  return (
    <div className="flex items-center gap-1">
      <Button type="button" variant="outline" size="icon" className="h-6 w-6" aria-label="Decrease quantity" onClick={() => adjust(-1)} disabled={applying}>
        <Minus className="h-3 w-3" />
      </Button>
      <Input type="number" inputMode="decimal" step="any" min="0" aria-label="Cart quantity" value={value} disabled={applying} onChange={(event) => queue(event.target.value)} onKeyDown={(event) => {
        if (event.key !== "Enter" || event.nativeEvent.isComposing) return
        event.preventDefault()
        event.stopPropagation()
        flush()
      }} className="h-6 w-14 px-1 text-center text-xs" />
      <Button type="button" variant="outline" size="icon" className="h-6 w-6" aria-label="Increase quantity" onClick={() => adjust(1)} disabled={applying}>
        <Plus className="h-3 w-3" />
      </Button>
      {applying ? <Loader2 className="h-3 w-3 shrink-0 animate-spin text-slate-400" role="status" aria-label="Applying quantity" /> : null}
    </div>
  )
}
function CustomerCard(props: { customerMode: CustomerMode; onCustomerMode: (value: CustomerMode) => void; customerId: string; onCustomerId: (value: string) => void; name: string; onName: (value: string) => void; mobile: string; onMobile: (value: string) => void }) { return <Card className="border-slate-200 shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4" /> Customer</CardTitle></CardHeader><CardContent><Tabs value={props.customerMode} onValueChange={(value) => props.onCustomerMode(value as CustomerMode)}><TabsList className="grid w-full grid-cols-2"><TabsTrigger value="EXISTING">Existing Customer</TabsTrigger><TabsTrigger value="NEW">New Customer</TabsTrigger></TabsList><TabsContent value="EXISTING" className="mt-4"><Select value={props.customerId} onValueChange={props.onCustomerId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{CUSTOMERS.map((customer) => <SelectItem key={customer.id} value={customer.id}>{customer.name} · {formatAdminPhone(customer.mobile, "-")}</SelectItem>)}</SelectContent></Select></TabsContent><TabsContent value="NEW" className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-1"><Field label="Customer Name"><Input value={props.name} onChange={(event) => props.onName(event.target.value)} /></Field><Field label="Mobile Number"><Input value={props.mobile} onChange={(event) => props.onMobile(event.target.value)} /></Field></TabsContent></Tabs></CardContent></Card> }

function expandCartBarcodes(cart: CartLine[]): CartLine[] {
  return cart.flatMap((line) => {
    const barcodes = Array.from(new Set((line.barcodes || []).filter(Boolean)))
    if (line.barcodeType === "SHARED") return [{ ...line, barcode: barcodes[0] || line.barcode, barcodes }]
    // Only split a complete set of unit barcodes; never invent inventory or lose quantity.
    if (barcodes.length === 0 || barcodes.length !== line.quantity) return [line]
    return barcodes.map((barcode) => ({ ...line, barcode, barcodes: [barcode], barcodeType: "UNIQUE", quantity: 1 }))
  })
}

function CartCard({ cart, onRemove, embedded = false, grid = false, onApplyShared, onRemoveShared, applyingId = null, onClearCart, clearCartDisabled = false }: { cart: CartLine[]; onQuantity: (id: string, value: number) => void; onRemove: (id: string) => void; embedded?: boolean; grid?: boolean; onApplyShared?: (line: CartLine, quantity: number) => void; onRemoveShared?: (line: CartLine) => void; applyingId?: string | null; onClearCart?: () => void; clearCartDisabled?: boolean }) { const cards = expandCartBarcodes(cart); const body = cart.length === 0 ? <div className="flex min-h-32 flex-1 flex-col items-center justify-center text-center"><ShoppingCart className="h-8 w-8 text-slate-300" /><p className="mt-3 text-sm font-medium text-slate-600">Cart is empty</p><p className="mt-1 text-xs text-slate-400">Add products to begin a sale</p></div> : <div className={grid ? "grid gap-3 md:grid-cols-3" : "space-y-3"}>{cards.map((line) => { const hasMarkdown = Number(line.compareAtPrice) > line.unitPrice; const discountPercent = hasMarkdown ? Math.round(((Number(line.compareAtPrice) - line.unitPrice) / Number(line.compareAtPrice)) * 100) : 0; const isShared = line.barcodeType === "SHARED"; const hasBarcode = Boolean(line.barcodes?.[0] || line.barcode); return <div key={JSON.stringify([line.id, line.barcode])} className="flex min-h-32 flex-col rounded-lg border border-slate-200 bg-white p-3 shadow-sm"><div className="flex items-start justify-between gap-2"><div className="min-w-0 flex-1"><p className="text-sm font-semibold leading-snug">{line.name}</p>{line.sku ? <p className="mt-0.5 truncate text-[11px] text-slate-400">SKU: {line.sku}</p> : null}</div><Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 text-rose-500" disabled={applyingId !== null} aria-label={`Remove ${line.name}${line.barcode ? ` barcode ${line.barcode}` : ""}`} onClick={() => (hasBarcode && onRemoveShared ? onRemoveShared(line) : onRemove(line.id))}><Trash2 className="h-4 w-4" /></Button></div>{hasMarkdown && <div className="mt-1 flex items-baseline gap-1.5"><span className="font-semibold text-slate-900">{currency.format(line.unitPrice)}</span></div>}<div className={cn("flex items-end justify-between gap-3 pb-1", hasMarkdown ? "mt-1" : "mt-auto pt-1")}><div className="flex flex-wrap items-center gap-1.5 text-[11px]">{hasMarkdown ? <><span className="line-through text-slate-400">{currency.format(Number(line.compareAtPrice))}</span><span className="font-semibold text-emerald-600">{discountPercent}% off</span></> : <span className="text-sm font-semibold text-slate-900">{currency.format(line.unitPrice)}</span>}</div>{isShared && line.barcode && <span aria-label={`Barcode ${line.barcode}`} className="min-w-0 break-all text-right text-xs tabular-nums text-slate-500">#{line.barcode}</span>}</div><div className={cn("flex items-center justify-between gap-2 border-t pt-2", hasMarkdown && "mt-auto")}>{isShared && onApplyShared ? <CartLineQuantityEditor line={line} applying={applyingId === line.id} onApply={(quantity) => onApplyShared(line, quantity)} /> : <span className="text-xs font-medium text-slate-500">Qty: {line.quantity}{line.unit ? ` ${line.unit}` : ""}</span>}<p className="font-semibold">{currency.format(line.quantity * line.unitPrice)}</p></div></div> })}</div>; if (embedded) return body; return <Card className="flex min-h-0 flex-1 flex-col border-slate-200 shadow-sm"><CardHeader className="shrink-0"><CardTitle className="flex flex-wrap items-center gap-3 text-base"><span className="flex items-center gap-2"><ShoppingCart className="h-4 w-4" /> Cart</span>
<span aria-live="polite" className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><span aria-hidden="true" className="h-1 w-1 shrink-0 rounded-full bg-slate-400" />{cards.length} {cards.length === 1 ? "Product" : "Products"} Added</span>
{onClearCart && <Button variant="ghost" size="icon" className="ml-auto h-7 w-7 shrink-0 text-rose-500 hover:bg-rose-50 hover:text-rose-600" disabled={clearCartDisabled || cart.length === 0} aria-label="Clear entire cart" title="Clear entire cart" onClick={onClearCart}><Trash2 className="h-4 w-4" /></Button>}
</CardTitle></CardHeader><CardContent className="flex min-h-0 flex-1 flex-col overflow-y-auto">{body}</CardContent></Card> }

function PaymentFields(props: { method: PaymentSelection; onMethod: (value: PaymentSelection) => void; reference: string; onReference: (value: string) => void; amountPaid?: number; onAmountPaid?: (value: number) => void; total?: number } & SplitPaymentProps) {
  const { method, onMethod, reference, onReference } = props
  const hasSplitHandlers = Boolean(props.onSplitPayment && props.onCashAmount && props.onUpiAmount && props.onCardAmount && props.onUpiReference && props.onCardReference && props.onUpiBankAccountId && props.onCardBankAccountId)
  const splitMode = hasSplitHandlers && props.splitPayment

  const splitAmounts = splitAmountsOf(props.cashAmount || "", props.upiAmount || "", props.cardAmount || "")
  const splitTotal = splitAmounts.cash + splitAmounts.upi + splitAmounts.card
  const splitValid = isSplitPaymentValid(splitAmounts, { upi: props.upiReference || "", card: props.cardReference || "" }, { upi: props.upiBankAccountId || "", card: props.cardBankAccountId || "" }, props.total || 0)

  const selectMethod = (next: PaymentMethod) => {
    const deselect = !splitMode && method === next
    props.onSplitPayment?.(false)
    onMethod(deselect ? "" : next)
    if (deselect) onReference("")
  }

  return <div className="space-y-3">
    <div className="grid grid-cols-4 gap-2">
      <Button type="button" variant="outline" aria-pressed={!splitMode && method === "CASH"} onClick={() => selectMethod("CASH")} className="flex h-auto flex-col items-center justify-center gap-1 border-emerald-200 bg-emerald-50 py-2 text-xs font-medium text-emerald-950 hover:border-emerald-300 hover:bg-emerald-100 hover:text-emerald-950 aria-pressed:border-emerald-700 aria-pressed:bg-emerald-700 aria-pressed:text-white aria-pressed:shadow-sm aria-pressed:hover:bg-emerald-800"><Banknote className="h-4 w-4" />Cash</Button>
      <Button type="button" variant="outline" aria-pressed={!splitMode && method === "CARD"} onClick={() => selectMethod("CARD")} className="flex h-auto flex-col items-center justify-center gap-1 border-sky-200 bg-sky-50 py-2 text-xs font-medium text-sky-950 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-950 aria-pressed:border-sky-700 aria-pressed:bg-sky-700 aria-pressed:text-white aria-pressed:shadow-sm aria-pressed:hover:bg-sky-800"><CreditCard className="h-4 w-4" />Card</Button>
      <Button type="button" variant="outline" aria-pressed={!splitMode && method === "UPI"} onClick={() => selectMethod("UPI")} className="flex h-auto flex-col items-center justify-center gap-1 border-amber-200 bg-amber-50 py-2 text-xs font-medium text-amber-950 hover:border-amber-300 hover:bg-amber-100 hover:text-amber-950 aria-pressed:border-amber-700 aria-pressed:bg-amber-700 aria-pressed:text-white aria-pressed:shadow-sm aria-pressed:hover:bg-amber-800"><Smartphone className="h-4 w-4" />UPI</Button>
      <SplitPaymentDialog {...props} total={props.total || 0}>
        <Button type="button" variant="outline" aria-pressed={Boolean(splitMode)} disabled={!hasSplitHandlers} onClick={(event) => {
          if (!splitMode) return
          event.preventDefault()
          props.onSplitPayment?.(false)
          onMethod("")
          onReference("")
        }} className="flex h-auto flex-col items-center justify-center gap-1 border-violet-200 bg-violet-50 py-2 text-xs font-medium text-violet-950 hover:border-violet-300 hover:bg-violet-100 hover:text-violet-950 aria-pressed:border-violet-700 aria-pressed:bg-violet-700 aria-pressed:text-white aria-pressed:shadow-sm aria-pressed:hover:bg-violet-800"><Split className="h-4 w-4" />Split</Button>
      </SplitPaymentDialog>
    </div>
    {splitMode ? (
      <div className={cn("flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs", splitValid ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900")}>
        <span>{splitValid ? "Split payment applied" : "Review split payment amounts"}</span>
        <span className="shrink-0 font-semibold">{currency.format(splitTotal)}</span>
      </div>
    ) : (
      method === "CARD" ? <Input aria-label="Card Transaction ID" value={reference} onChange={(event) => onReference(event.target.value)} placeholder="Enter transaction ID" /> : method === "UPI" && <Input aria-label="UPI Transaction ID" value={reference} onChange={(event) => onReference(event.target.value)} placeholder="Enter transaction ID" />
    )}
  </div>
}

function WalletFields({ balance, applied, belowMinimum, total, onChange, onSubmit, disabled = false }: { balance: number; applied: number; belowMinimum: boolean; total: number; onChange: (value: number) => void; onSubmit?: () => void; disabled?: boolean }) {
  if (balance <= 0) return null
  const cap = Math.min(balance, total)
  const remaining = Math.max(0, total - applied)
  return (
    <form onSubmit={(event) => { event.preventDefault(); onSubmit?.() }} className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-medium text-slate-700"><Wallet className="h-4 w-4 shrink-0 text-emerald-600" /> Wallet Balance</span>
        <span className="text-sm font-semibold tabular-nums text-emerald-700">{currency.format(balance)}</span>
      </div>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input aria-label="Wallet amount to use" type="number" min={0} step="0.01" value={applied || ""} disabled={disabled || cap <= 0} onChange={(event) => onChange(Math.max(0, Number(event.target.value) || 0))} className="h-9 pl-8 pr-9" placeholder="Amount to use" />
          <CornerDownLeft aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        </div>
        <Button type="button" variant="outline" className="h-9 shrink-0" title="Apply full wallet balance" disabled={disabled || cap <= 0 || applied === cap} onClick={() => onChange(cap)}>Full</Button>
      </div>
      {applied > 0 && <div className="flex items-center justify-between text-xs text-slate-600"><span>Wallet applied</span><span className="font-semibold tabular-nums text-emerald-700">−{currency.format(applied)}</span></div>}
      {applied > 0 && remaining > 0 && <div className="flex items-center justify-between text-xs text-slate-600"><span>Balance due</span><span className="font-semibold tabular-nums text-slate-900">{currency.format(remaining)}</span></div>}
      {applied > 0 && remaining === 0 && <p className="text-xs font-medium text-emerald-700">Wallet covers the full total.</p>}
    </form>
  )
}

async function fetchPaymentAccounts(keyword = ""): Promise<BankAccountOption[]> {
  const query = new URLSearchParams({ mode: "DROPDOWN", status: "ACTIVE", page: "1", limit: "100", sort: "newest" })
  const search = keyword.trim()
  if (search) query.set("keyword", search)
  const response = await apiFetchDeduped(`${API_ROUTES.bankAccounts.base}?${query.toString()}`)
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data?.message || data?.error || "Unable to load accounts.")
  return Array.isArray(data?.data) ? data.data : []
}

function SplitAccountPicker({ label, method, selected, onSelect, accounts, loading }: {
  label: string
  method: "UPI" | "CARD"
  selected: BankAccountOption | undefined
  onSelect: (account: BankAccountOption) => void
  accounts: BankAccountOption[]
  loading: boolean
}) {
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState("")
  const search = keyword.trim()
  const [result, setResult] = useState<{ keyword: string; accounts: BankAccountOption[]; error?: string } | null>(null)

  useEffect(() => {
    if (!open || !search) return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      try {
        const accounts = await fetchPaymentAccounts(search)
        if (!cancelled) setResult({ keyword: search, accounts })
      } catch (error) {
        if (!cancelled) setResult({
          keyword: search,
          accounts: [],
          error: error instanceof Error ? error.message : "Unable to load accounts.",
        })
      }
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [open, search])

  const currentResult = result?.keyword === search ? result : null
  const visibleAccounts = search ? currentResult?.accounts ?? [] : accounts
  const pending = search ? !currentResult : loading
  const formatLabel = (account: BankAccountOption) => [
    account.bankName || "Bank account",
    account.name || "Unnamed account",
    ...(method === "UPI" ? [getBankAccountUpiId(account) || "No QR code"] : []),
  ].join(" · ")

  return (
    <Popover open={open} onOpenChange={(next) => {
      if (!next) {
        setKeyword("")
        setResult(null)
      }
      setOpen(next)
    }}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" role="combobox" aria-label={label} aria-expanded={open} className="h-12 w-full justify-between font-normal">
          <span className="truncate">{selected ? formatLabel(selected) : "Choose account"}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="z-[220] w-[var(--radix-popover-trigger-width)] p-0">
        <Command shouldFilter={false}>
          <CommandInput
            aria-label={`Search ${label.toLowerCase()}`}
            placeholder="Search accounts"
            value={keyword}
            maxLength={150}
            onValueChange={(value) => {
              if (value.trim() !== search) setResult(null)
              setKeyword(value)
            }}
          />
          <CommandList>
            {pending ? (
              <div role="status" className="px-3 py-3 text-sm text-muted-foreground">Loading accounts...</div>
            ) : currentResult?.error ? (
              <div role="alert" className="px-3 py-3 text-sm text-destructive">{currentResult.error}</div>
            ) : (
              <>
                <CommandEmpty>{search ? "No accounts match your search." : "No active accounts available."}</CommandEmpty>
                <CommandGroup>
                  {visibleAccounts.map((account) => (
                    <CommandItem key={account.id} value={account.id} onSelect={() => { onSelect(account); setOpen(false); setKeyword(""); setResult(null) }}>
                      <Check className={cn("h-4 w-4 shrink-0", selected?.id !== account.id && "opacity-0")} />
                      <span className="truncate">{formatLabel(account)}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function SplitPaymentDialog(props: SplitPaymentProps & { total: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [amounts, setAmounts] = useState({ CASH: "", UPI: "", CARD: "" })
  const [references, setReferences] = useState({ UPI: "", CARD: "" })
  const [accounts, setAccounts] = useState({ UPI: "", CARD: "" })
  const [bankAccounts, setBankAccounts] = useState<BankAccountOption[]>([])
  const [selectedAccountDetails, setSelectedAccountDetails] = useState<Partial<Record<"UPI" | "CARD", BankAccountOption>>>({})
  const [accountsLoading, setAccountsLoading] = useState(false)
  const [accountsError, setAccountsError] = useState<string | null>(null)
  const options = [
    { method: "CASH" as const, label: "Cash", icon: Banknote, tone: "bg-emerald-50 text-emerald-600" },
    { method: "UPI" as const, label: "UPI", icon: Smartphone, tone: "bg-amber-50 text-amber-600" },
    { method: "CARD" as const, label: "Card", icon: CreditCard, tone: "bg-sky-50 text-sky-600" },
  ]
  const parsed = splitAmountsOf(amounts.CASH, amounts.UPI, amounts.CARD)
  const getSelectedAccount = (method: "UPI" | "CARD") => {
    const selected = selectedAccountDetails[method]
    return selected?.id === accounts[method] ? selected : bankAccounts.find((account) => account.id === accounts[method])
  }
  const selectedUpiAccount = getSelectedAccount("UPI")
  const selectedUpiId = selectedUpiAccount ? getBankAccountUpiId(selectedUpiAccount) : ""
  const paidPaise = toPaise(parsed.cash) + toPaise(parsed.upi) + toPaise(parsed.card)
  const remainingPaise = toPaise(props.total) - paidPaise
  const paid = paidPaise / 100
  const remaining = remainingPaise / 100
  const matches = props.total > 0 && remainingPaise === 0
  const invalidAmount = Object.values(amounts).some((value) => value.trim() !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0))
  const valid = !invalidAmount && props.total > 0 && isSplitPaymentValid(parsed, { upi: references.UPI, card: references.CARD }, { upi: accounts.UPI, card: accounts.CARD }, props.total)
  const usedMethods = [parsed.cash, parsed.upi, parsed.card].filter((value) => value > 0).length
  const missingAccounts = [
    parsed.upi > 0 && !accounts.UPI ? "UPI" : "",
    parsed.card > 0 && !accounts.CARD ? "Card" : "",
  ].filter(Boolean)
  const missingReferences = [
    parsed.upi > 0 && !references.UPI.trim() ? "UPI" : "",
    parsed.card > 0 && !references.CARD.trim() ? "Card" : "",
  ].filter(Boolean)
  const validationMessage = invalidAmount ? "Enter valid payment amounts"
    : props.total <= 0 ? "Add items to the bill before applying split payment"
    : !matches ? remaining >= 0 ? `${currency.format(remaining)} remaining` : `${currency.format(-remaining)} over total`
    : usedMethods < 2 ? "Enter a positive amount for at least 2 payment methods"
    : missingAccounts.length > 0 ? `Choose the ${missingAccounts.join(" and ")} collection account`
    : missingReferences.length > 0 ? `Enter the ${missingReferences.join(" and ")} transaction ID`
    : "Payment matches total amount"

  useEffect(() => {
    if (!open || bankAccounts.length > 0) return
    let cancelled = false
    const loadAccounts = async () => {
      setAccountsLoading(true)
      setAccountsError(null)
      try {
        const options = await fetchPaymentAccounts()
        if (!cancelled) setBankAccounts(options)
      } catch (error) {
        if (!cancelled) setAccountsError(error instanceof Error ? error.message : "Unable to load accounts.")
      } finally {
        if (!cancelled) setAccountsLoading(false)
      }
    }
    void loadAccounts()
    return () => { cancelled = true }
  }, [bankAccounts.length, open])

  const changeOpen = (next: boolean) => {
    if (next) {
      setAmounts({ CASH: props.cashAmount || "", UPI: props.upiAmount || "", CARD: props.cardAmount || "" })
      setReferences({ UPI: props.upiReference || "", CARD: props.cardReference || "" })
      setAccounts({ UPI: props.upiBankAccountId || "", CARD: props.cardBankAccountId || "" })
    }
    setOpen(next)
  }
  const apply = () => {
    if (!valid) return
    props.onCashAmount?.(amounts.CASH)
    props.onUpiAmount?.(amounts.UPI)
    props.onCardAmount?.(amounts.CARD)
    props.onUpiReference?.(references.UPI)
    props.onCardReference?.(references.CARD)
    props.onUpiBankAccountId?.(accounts.UPI)
    props.onCardBankAccountId?.(accounts.CARD)
    props.onSplitPayment?.(true)
    setOpen(false)
  }

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild>{props.children}</DialogTrigger>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-5xl gap-6 overflow-y-auto rounded-2xl border-slate-200 bg-white p-5 text-slate-950 sm:p-7">
      <div className="flex flex-col gap-4 pr-6 sm:flex-row sm:items-start sm:justify-between">
        <DialogHeader className="text-left">
          <DialogTitle className="text-2xl font-bold tracking-tight">Split Payment</DialogTitle>
          <DialogDescription className="text-slate-500">Enter each amount and choose the collection account for UPI or Card.</DialogDescription>
        </DialogHeader>
        <div className="shrink-0 sm:text-right"><p className="text-sm text-slate-500">Total Amount</p><p className="mt-1 text-2xl font-bold tabular-nums">{currency.format(props.total)}</p></div>
      </div>
      {accountsError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{accountsError}</p>}
      <div className="space-y-3">
        {options.map((option) => {
          const method = option.method
          const Icon = option.icon
          const methodAmount = method === "CASH" ? parsed.cash : method === "UPI" ? parsed.upi : parsed.card
          return <div key={method} className="grid grid-cols-1 items-start gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[minmax(110px,0.7fr)_minmax(130px,0.8fr)_minmax(190px,1.25fr)_minmax(170px,1fr)]">
            <div className="flex items-center gap-3 sm:pt-8"><span className={cn("rounded-md p-1.5", option.tone)}><Icon className="h-5 w-5" /></span><span className="font-semibold">{option.label}</span></div>
            <div className="min-w-0 space-y-2"><Label htmlFor={`split-${method}-amount`} className="text-xs font-semibold text-slate-600">Amount</Label><div className="relative"><IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /><Input id={`split-${method}-amount`} aria-label={`${option.label} amount`} type="number" min={0} step="0.01" inputMode="decimal" value={amounts[method]} onChange={(event) => setAmounts((current) => ({ ...current, [method]: event.target.value }))} placeholder="0.00" className="h-12 rounded-lg border-slate-200 pl-9 text-base tabular-nums" /></div></div>
            {method !== "CASH" && methodAmount > 0 ? (
              <Field label={`${option.label} collection account *`}>
                <SplitAccountPicker
                  label={`${option.label} collection account`}
                  method={method}
                  accounts={bankAccounts}
                  loading={accountsLoading}
                  selected={getSelectedAccount(method)}
                  onSelect={(account) => {
                    setSelectedAccountDetails((current) => ({ ...current, [method]: account }))
                    setAccounts((current) => ({ ...current, [method]: account.id }))
                  }}
                />
              </Field>
            ) : <div aria-hidden="true" className="hidden sm:block" />}
            {method !== "CASH" && methodAmount > 0 ? <Field label={`${option.label} Transaction ID *`}><Input id={`split-${method}-reference`} value={references[method]} onChange={(event) => setReferences((current) => ({ ...current, [method]: event.target.value }))} placeholder="Enter transaction ID" className="h-12 rounded-lg border-slate-200" /></Field> : <div aria-hidden="true" className="hidden sm:block" />}
            {method === "UPI" && parsed.upi > 0 && selectedUpiAccount && selectedUpiId && <div className="sm:col-span-4"><UpiPaymentQr upiId={selectedUpiId} amount={parsed.upi} payeeName={selectedUpiAccount.name || selectedUpiAccount.bankName || BRAND_NAME} /></div>}
          </div>
        })}
      </div>
      <div role="status" aria-live="polite" className={cn("space-y-2 rounded-xl px-4 py-4 text-sm", valid ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800")}><div className="flex flex-wrap items-center justify-between gap-3"><span className="flex items-center gap-2 font-semibold">{valid && <CheckCircle2 className="h-5 w-5" />}{validationMessage}</span><span className="tabular-nums"><strong>{currency.format(paid)}</strong> / {currency.format(props.total)}</span></div></div>
      <DialogFooter className="gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="button" disabled={!valid} title={!valid ? validationMessage : undefined} onClick={apply} className="bg-violet-700 text-white hover:bg-violet-800">Apply split payment</Button></DialogFooter>
    </DialogContent>
  </Dialog>
}

function SalesRepresentativeSelect({ representatives, value, onChange, loading, error }: { representatives: SalesRepresentative[]; value: string; onChange: (value: string) => void; loading: boolean; error: string | null }) {
  const [open, setOpen] = useState(false)
  const selected = representatives.find((representative) => representative.id === value)
  return <Field label="Sales Representative *"><Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button variant="outline" role="combobox" aria-expanded={open} className="h-9 w-full justify-between font-normal" disabled={loading}><span className={cn("truncate", !selected && "text-muted-foreground")}>{loading ? "Loading representatives..." : selected ? `${selected.fullName} · ${selected.employeeCode}` : "Search sales representative"}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger><PopoverContent align="start" className="z-[220] w-[var(--radix-popover-trigger-width)] p-0"><Command><CommandInput placeholder="Search representative..." /><CommandList><CommandEmpty>{error ? "Unable to load representatives." : "No sales representatives found."}</CommandEmpty><CommandGroup>{representatives.map((representative) => <CommandItem key={representative.id} value={`${representative.fullName} ${representative.employeeCode}`} onSelect={() => { onChange(representative.id); setOpen(false) }}><Check className={cn("h-4 w-4", value === representative.id ? "opacity-100" : "opacity-0")} /><span className="min-w-0"><span className="block truncate font-medium">{representative.fullName}</span><span className="block truncate text-xs text-slate-500">{representative.employeeCode} · {formatAdminPhone(representative.phone, "-")}</span></span></CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover></Field>
}
function SummaryFields({ subtotal, gstAmount = 0, discount, isDiscountEnabled = false, onDiscount, couponCode, appliedCouponCode, onCouponChange, couponDiscount = 0, onVerifyCoupon, couponVerifying = false, onRemoveCoupon, couponRemoving = false, giftWrapAmount = 0, onGiftWrapChange, onApplyGiftWrap, giftWrapApplying = false, total, showTotal = true }: { subtotal: number; gstAmount?: number; discount: number; isDiscountEnabled?: boolean; onDiscount: (value: number) => void; couponCode?: string; appliedCouponCode?: string; onCouponChange?: (value: string) => void; couponDiscount?: number; onVerifyCoupon?: () => void; couponVerifying?: boolean; onRemoveCoupon?: () => void; couponRemoving?: boolean; giftWrap?: boolean; giftWrapAmount?: number; onGiftWrapChange?: (enabled: boolean, amount: number) => void; onApplyGiftWrap?: (amount?: number) => void; giftWrapApplying?: boolean; giftWrapDirty?: boolean; total: number; showTotal?: boolean }) {
  const [discountMode, setDiscountMode] = useState<"percentage" | "amount">("amount")
  const [discountDraft, setDiscountDraft] = useState(discount ? String(discount) : "")
  const [couponOpen, setCouponOpen] = useState(false)
  const [giftWrapOpen, setGiftWrapOpen] = useState(false)
  const [giftWrapDraft, setGiftWrapDraft] = useState("")

  useEffect(() => {
    if (!discount) {
      setDiscountDraft("")
      return
    }

    const displayedDiscount = discountMode === "percentage" && subtotal > 0
      ? Number(((discount / subtotal) * 100).toFixed(2))
      : discount
    setDiscountDraft(String(displayedDiscount))
  }, [discount, discountMode, subtotal])

  useEffect(() => {
    if (appliedCouponCode) setCouponOpen(false)
  }, [appliedCouponCode])

  useEffect(() => {
    if (!isDiscountEnabled) setCouponOpen(false)
  }, [isDiscountEnabled])

  const enteredDiscount = Math.max(0, Number(discountDraft) || 0)
  const discountAmount = discountMode === "percentage"
    ? Number(((subtotal * Math.min(enteredDiscount, 100)) / 100).toFixed(2))
    : enteredDiscount
  const giftWrapDraftAmount = Math.max(0, Number(giftWrapDraft) || 0)
  const openGiftWrapDialog = () => {
    setGiftWrapDraft(giftWrapAmount > 0 ? String(giftWrapAmount) : "")
    setGiftWrapOpen(true)
  }
  const saveGiftWrapAmount = () => {
    onGiftWrapChange?.(giftWrapDraftAmount > 0, giftWrapDraftAmount)
    onApplyGiftWrap?.(giftWrapDraftAmount)
    setGiftWrapOpen(false)
  }
  const removeGiftWrapAmount = () => {
    setGiftWrapDraft("")
    onGiftWrapChange?.(false, 0)
    onApplyGiftWrap?.(0)
    setGiftWrapOpen(false)
  }

  return <div className="space-y-3">
    <div className="flex justify-between text-sm"><span className="text-slate-500">Subtotal</span><span className="font-medium">{currency.format(subtotal)}</span></div>
    <div className="flex justify-between text-sm"><span className="text-slate-500">GST Amount</span><span className="font-medium">{currency.format(gstAmount)}</span></div>
    {isDiscountEnabled && <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        {isDiscountEnabled && <Label className="text-xs font-semibold text-slate-600">Discount</Label>}
        {isDiscountEnabled && onCouponChange && !appliedCouponCode && <button type="button" className="border-b border-dashed border-current pb-0.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-950" onClick={() => setCouponOpen((open) => !open)} aria-expanded={couponOpen}>Coupon?</button>}
      </div>
      {isDiscountEnabled && <>
      <div className="flex gap-2"><div className="flex h-10 min-w-0 flex-1 overflow-hidden rounded-md border border-input bg-background shadow-sm focus-within:ring-1 focus-within:ring-ring"><Input type="number" min={0} max={discountMode === "percentage" ? 100 : undefined} step="0.01" value={discountDraft} onChange={(event) => setDiscountDraft(event.target.value)} className="h-full min-w-0 rounded-none border-0 shadow-none focus-visible:ring-0" placeholder={discountMode === "percentage" ? "Percentage" : "Amount"} /><Select value={discountMode} onValueChange={(value) => setDiscountMode(value as "percentage" | "amount")}><SelectTrigger className="h-full w-[72px] shrink-0 rounded-none border-0 border-l px-2 shadow-none focus:ring-0"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="percentage">%</SelectItem><SelectItem value="amount">₹</SelectItem></SelectContent></Select></div><Button type="button" variant="outline" onClick={() => onDiscount(discountAmount)}>Apply</Button>{discount > 0 && <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label="Remove discount" title="Remove discount" onClick={() => { setDiscountDraft(""); onDiscount(0) }}><X className="h-4 w-4" /></Button>}</div>
      {discountMode === "percentage" && enteredDiscount > 0 && <p className="text-xs text-slate-500">{Math.min(enteredDiscount, 100)}% of the subtotal = {currency.format(discountAmount)}</p>}
      </>}
    </div>}
    {isDiscountEnabled && appliedCouponCode && <div role="status" className="inline-flex max-w-full items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 py-0.5 pl-2.5 pr-0.5 text-emerald-800"><span className="min-w-0 truncate text-xs"><span className="font-medium">Applied:</span> <span className="font-semibold">{appliedCouponCode}</span>{couponDiscount > 0 && <span className="text-emerald-700"> · −{currency.format(couponDiscount)}</span>}</span>{onRemoveCoupon && <Button type="button" variant="ghost" size="icon" className="h-5 w-5 shrink-0 rounded-full text-emerald-800 hover:bg-emerald-100 hover:text-emerald-950" aria-label={`Cancel coupon ${appliedCouponCode}`} title="Cancel coupon" onClick={onRemoveCoupon} disabled={couponRemoving}>{couponRemoving ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3" />}</Button>}</div>}
    {isDiscountEnabled && onCouponChange && couponOpen && !appliedCouponCode && <Field label="Coupon"><div className="flex gap-2"><Input value={couponCode || ""} onChange={(event) => onCouponChange(event.target.value)} placeholder="Enter coupon code" title="Letters, numbers, and symbols are accepted" /><Button type="button" variant="outline" onClick={onVerifyCoupon} disabled={!couponCode?.trim() || couponVerifying}>{couponVerifying ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify"}</Button></div><p className="mt-1 text-xs text-muted-foreground">Letters, numbers, and symbols are accepted.</p></Field>}
    {onGiftWrapChange && <>
      <div className="flex items-center justify-between text-sm"><span className="flex items-center gap-1 text-slate-500">Gift Wrap<Button type="button" variant="ghost" size="icon" className="h-6 w-6" aria-label="Edit Gift Wrap amount" title="Edit Gift Wrap amount" disabled={giftWrapApplying} onClick={openGiftWrapDialog}><Pencil className="h-3.5 w-3.5" /></Button></span><span className="font-medium">{currency.format(giftWrapAmount || 0)}</span></div>
      <Dialog open={giftWrapOpen} onOpenChange={setGiftWrapOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Gift Wrap amount</DialogTitle></DialogHeader>
          <form onSubmit={(event) => { event.preventDefault(); saveGiftWrapAmount() }} className="space-y-4">
            <div className="relative"><IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input aria-label="Gift Wrap amount" type="number" min={0} step="0.01" value={giftWrapDraft} onChange={(event) => setGiftWrapDraft(event.target.value)} className="pl-9" autoFocus /></div>
            <DialogFooter className="gap-2"><Button type="button" variant="destructive" onClick={removeGiftWrapAmount} disabled={giftWrapApplying}>Remove</Button><Button type="submit" disabled={giftWrapApplying}>{giftWrapApplying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Apply amount</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>}
    {showTotal && <div className="flex justify-between border-t border-dashed border-slate-300 pt-3 text-sm font-medium"><span className="text-slate-600">Total</span><span className="tabular-nums text-slate-900">{currency.format(total)}</span></div>}
  </div>
}
function PosCheckoutPanel(props: { customerMode: CustomerMode; onCustomerMode: (value: CustomerMode) => void; customerId: string; onCustomerId: (value: string) => void; name: string; onName: (value: string) => void; mobile: string; onMobile: (value: string) => void; cart: CartLine[]; onQuantity: (id: string, value: number) => void; onRemove: (id: string) => void; subtotal: number; gstAmount?: number; discount: number; isDiscountEnabled?: boolean; onDiscount: (value: number) => void; paymentMethod: PaymentSelection; onPaymentMethod: (value: PaymentSelection) => void; amountPaid: number; onAmountPaid: (value: number) => void; reference: string; onReference: (value: string) => void; total: number; canComplete: boolean; creating: boolean; onComplete: () => void }) {
  const itemCount = props.cart.reduce((sum, line) => sum + line.quantity, 0)
  return <Card className="sticky top-0 flex min-h-0 flex-col overflow-hidden border-slate-300 shadow-md xl:h-full"><div className="shrink-0 border-b p-3"><div className="mb-2 flex items-center justify-between"><h2 className="flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4" /> Customer</h2><Badge variant="secondary">Walk-in default</Badge></div><Tabs value={props.customerMode} onValueChange={(value) => props.onCustomerMode(value as CustomerMode)}><TabsList className="grid h-8 w-full grid-cols-2"><TabsTrigger value="EXISTING" className="text-xs">Existing</TabsTrigger><TabsTrigger value="NEW" className="text-xs">Add New</TabsTrigger></TabsList><TabsContent value="EXISTING" className="mt-2"><Select value={props.customerId} onValueChange={props.onCustomerId}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger><SelectContent>{CUSTOMERS.map((customer) => <SelectItem key={customer.id} value={customer.id}>{customer.name} · {customer.mobile}</SelectItem>)}</SelectContent></Select></TabsContent><TabsContent value="NEW" className="mt-2 grid grid-cols-2 gap-2"><Input className="h-9" value={props.name} onChange={(event) => props.onName(event.target.value)} /><Input className="h-9" value={props.mobile} onChange={(event) => props.onMobile(event.target.value)} /></TabsContent></Tabs></div><div className="flex min-h-32 flex-1 flex-col border-b"><div className="flex shrink-0 items-center justify-between px-3 py-2"><h2 className="flex items-center gap-2 text-sm font-semibold"><ShoppingCart className="h-4 w-4" /> Cart</h2><Badge variant="secondary">{itemCount} items</Badge></div>{props.cart.length === 0 ? <div className="flex flex-1 flex-col items-center justify-center p-4 text-center"><ShoppingCart className="h-7 w-7 text-slate-300" /><p className="mt-2 text-sm font-medium text-slate-600">Cart is empty</p><p className="text-xs text-slate-400">Select a product to begin</p></div> : <div className="space-y-2 overflow-y-auto px-3 pb-3">{props.cart.map((line) => <div key={line.id} className="rounded-md border p-2"><div className="flex justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-medium">{line.name}</p><p className="text-[11px] text-slate-400">{line.sku} · {currency.format(line.unitPrice)}</p></div><Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 text-rose-500" onClick={() => props.onRemove(line.id)}><Trash2 className="h-3.5 w-3.5" /></Button></div><div className="mt-2 flex items-center justify-between"><div className="flex items-center rounded border"><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => props.onQuantity(line.id, line.quantity - 1)}><Minus className="h-3 w-3" /></Button><span className="w-7 text-center text-xs">{line.quantity}</span><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => props.onQuantity(line.id, line.quantity + 1)}><Plus className="h-3 w-3" /></Button></div><p className="text-sm font-semibold">{currency.format(line.quantity * line.unitPrice)}</p></div></div>)}</div>}</div><div className="shrink-0 space-y-3 p-3"><div><h2 className="mb-2 text-sm font-semibold">Billing Summary</h2><SummaryFields subtotal={props.subtotal} gstAmount={props.gstAmount} discount={props.discount} isDiscountEnabled={props.isDiscountEnabled} onDiscount={props.onDiscount} total={props.total} /></div><Separator /><div><h2 className="mb-2 text-sm font-semibold">Payment *</h2><div className="grid grid-cols-2 gap-2"><PaymentFields method={props.paymentMethod} onMethod={props.onPaymentMethod} amountPaid={props.amountPaid} onAmountPaid={props.onAmountPaid} reference={props.reference} onReference={props.onReference} /></div></div><Button size="lg" className="h-11 w-full" disabled={!props.canComplete || props.creating} onClick={props.onComplete}>{props.creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />} Complete Sale</Button></div></Card>
}

type CheckoutPanelProps = { customerMode: CustomerMode; onCustomerMode: (value: CustomerMode) => void; customerId: string; onCustomerId: (value: string) => void; name: string; onName: (value: string) => void; mobile: string; onMobile: (value: string) => void; cart: CartLine[]; onQuantity: (id: string, value: number) => void; onRemove: (id: string) => void; subtotal: number; gstAmount?: number; discount: number; isDiscountEnabled?: boolean; onDiscount: (value: number) => void; couponCode?: string; appliedCouponCode?: string; onCouponChange?: (value: string) => void; couponDiscount?: number; onVerifyCoupon?: () => void; couponVerifying?: boolean; onRemoveCoupon?: () => void; couponRemoving?: boolean; giftWrap?: boolean; giftWrapAmount?: number; onGiftWrapChange?: (enabled: boolean, amount: number) => void; onApplyGiftWrap?: () => void; giftWrapApplying?: boolean; giftWrapDirty?: boolean; cartExpiry?: string | null; onExtendCartExpiry?: () => void; paymentMethod: PaymentSelection; onPaymentMethod: (value: PaymentSelection) => void; amountPaid?: number; onAmountPaid?: (value: number) => void; reference: string; onReference: (value: string) => void; salesRepresentatives: SalesRepresentative[]; salesRepresentativeId: string; onSalesRepresentative: (value: string) => void; representativesLoading: boolean; representativesError: string | null; total: number; canComplete: boolean; creating: boolean; cartBusy?: boolean; onComplete: () => void } & SplitPaymentProps

function PosCheckoutPanelV2(props: CheckoutPanelProps) {
  const [customerOpen, setCustomerOpen] = useState(false)
  const itemCount = props.cart.reduce((sum, line) => sum + line.quantity, 0)
  const selectedCustomer = CUSTOMERS.find((customer) => customer.id === props.customerId)
  const customerLabel = props.customerMode === "NEW"
    ? (props.name || "New Customer")
    : (selectedCustomer?.name || "Walk-in Customer")
  const customerMobile = props.customerMode === "NEW"
    ? props.mobile
    : (selectedCustomer?.mobile || "No customer selected")

  return <>
    <Card className="sticky top-0 flex min-h-0 flex-col overflow-hidden border-slate-300 shadow-md xl:h-full">
      <div className="flex min-h-36 flex-1 flex-col border-b">
        <div className="flex shrink-0 items-center justify-between px-3 py-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><ShoppingCart className="h-4 w-4" /> Cart</h2>
          <Badge variant="secondary">{itemCount} items</Badge>
        </div>
        {props.cart.length === 0 ? <div className="flex flex-1 flex-col items-center justify-center p-4 text-center"><ShoppingCart className="h-7 w-7 text-slate-300" /><p className="mt-2 text-sm font-medium text-slate-600">Cart is empty</p><p className="text-xs text-slate-400">Select a product to begin</p></div> : <div className="space-y-2 overflow-y-auto px-3 pb-3">{props.cart.map((line) => <div key={line.id} className="rounded-md border p-2"><div className="flex justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-medium">{line.name}</p><p className="text-[11px] text-slate-400">{line.sku} · {currency.format(line.unitPrice)}</p></div><Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 text-rose-500" onClick={() => props.onRemove(line.id)}><Trash2 className="h-3.5 w-3.5" /></Button></div><div className="mt-2 flex items-center justify-between"><div className="flex items-center rounded border"><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => props.onQuantity(line.id, line.quantity - 1)}><Minus className="h-3 w-3" /></Button><span className="w-7 text-center text-xs">{line.quantity}</span><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => props.onQuantity(line.id, line.quantity + 1)}><Plus className="h-3 w-3" /></Button></div><p className="text-sm font-semibold">{currency.format(line.quantity * line.unitPrice)}</p></div></div>)}</div>}
      </div>
      <div className="shrink-0 space-y-3 p-3">
        <div><h2 className="mb-2 text-sm font-semibold">Billing Summary</h2><SummaryFields subtotal={props.subtotal} gstAmount={props.gstAmount} discount={props.discount} isDiscountEnabled={props.isDiscountEnabled} onDiscount={props.onDiscount} total={props.total} /></div>
        <button type="button" onClick={() => setCustomerOpen(true)} className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-slate-300 hover:bg-slate-100">
          <span className="flex min-w-0 items-center gap-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm"><Users className="h-4 w-4" /></span><span className="min-w-0"><span className="block text-xs text-slate-400">Customer</span><span className="block truncate text-sm font-medium">{customerLabel}</span></span></span>
          <span className="ml-2 shrink-0 text-xs text-slate-500">{formatAdminPhone(customerMobile, "Add details")}</span>
        </button>
        <Separator />
        <div><h2 className="mb-2 text-sm font-semibold">Payment *</h2><div className="grid grid-cols-2 gap-2"><PaymentFields method={props.paymentMethod} onMethod={props.onPaymentMethod} amountPaid={props.amountPaid} onAmountPaid={props.onAmountPaid} reference={props.reference} onReference={props.onReference} /></div></div>
        <Button size="lg" className="h-11 w-full" disabled={!props.canComplete || props.creating} onClick={() => props.onComplete()}>{props.creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />} Complete Sale</Button>
      </div>
    </Card>

    <Dialog open={customerOpen} onOpenChange={setCustomerOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Select Customer</DialogTitle><DialogDescription>Use a walk-in customer, choose an existing customer, or add a new one.</DialogDescription></DialogHeader>
        <Tabs value={props.customerMode} onValueChange={(value) => props.onCustomerMode(value as CustomerMode)}>
          <TabsList className="grid w-full grid-cols-2"><TabsTrigger value="EXISTING">Existing Customer</TabsTrigger><TabsTrigger value="NEW">New Customer</TabsTrigger></TabsList>
          <TabsContent value="EXISTING" className="mt-4 space-y-3"><Button variant="outline" className="w-full justify-start" onClick={() => props.onCustomerId("")}><Users className="mr-2 h-4 w-4" /> Walk-in Customer</Button><Select value={props.customerId} onValueChange={props.onCustomerId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{CUSTOMERS.map((customer) => <SelectItem key={customer.id} value={customer.id}>{customer.name} · {formatAdminPhone(customer.mobile, "-")}</SelectItem>)}</SelectContent></Select></TabsContent>
          <TabsContent value="NEW" className="mt-4 space-y-3"><Field label="Customer Name"><Input value={props.name} onChange={(event) => props.onName(event.target.value)} /></Field><Field label="Mobile Number"><Input value={props.mobile} onChange={(event) => props.onMobile(event.target.value)} /></Field></TabsContent>
        </Tabs>
        <DialogFooter><Button onClick={() => setCustomerOpen(false)}>Done</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}

function PosCheckoutPanelV3(props: CheckoutPanelProps) {
  const itemCount = props.cart.reduce((sum, line) => sum + line.quantity, 0)
  const paymentValid = props.cart.length > 0 && props.total > 0 && (!props.paymentMethod || props.paymentMethod === "CASH" || props.reference.trim().length > 0)

  return <Card className="sticky top-0 flex min-h-0 flex-col overflow-hidden border-slate-300 shadow-md xl:h-full">
    <div className="flex min-h-36 flex-1 flex-col border-b">
      <div className="flex shrink-0 items-center justify-between px-3 py-2"><h2 className="flex items-center gap-2 text-sm font-semibold"><ShoppingCart className="h-4 w-4" /> Cart</h2><Badge variant="secondary">{itemCount} items</Badge></div>
      {props.cart.length === 0 ? <div className="flex flex-1 flex-col items-center justify-center p-4 text-center"><ShoppingCart className="h-7 w-7 text-slate-300" /><p className="mt-2 text-sm font-medium text-slate-600">Cart is empty</p><p className="text-xs text-slate-400">Select a product to begin</p></div> : <div className="space-y-2 overflow-y-auto px-3 pb-3">{props.cart.map((line) => <div key={line.id} className="rounded-md border p-2"><div className="flex justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-medium">{line.name}</p><p className="text-[11px] text-slate-400">{line.sku} · {currency.format(line.unitPrice)}</p></div><Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 text-rose-500" onClick={() => props.onRemove(line.id)}><Trash2 className="h-3.5 w-3.5" /></Button></div><div className="mt-2 flex items-center justify-between"><div className="flex items-center rounded border"><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => props.onQuantity(line.id, line.quantity - 1)}><Minus className="h-3 w-3" /></Button><span className="w-7 text-center text-xs">{line.quantity}</span><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => props.onQuantity(line.id, line.quantity + 1)}><Plus className="h-3 w-3" /></Button></div><p className="text-sm font-semibold">{currency.format(line.quantity * line.unitPrice)}</p></div></div>)}</div>}
    </div>
    <div className="shrink-0 space-y-3 p-3">
      <div><h2 className="mb-2 text-sm font-semibold">Billing Summary</h2><SummaryFields subtotal={props.subtotal} gstAmount={props.gstAmount} discount={props.discount} isDiscountEnabled={props.isDiscountEnabled} onDiscount={props.onDiscount} total={props.total} /></div>
      <Separator />
      <div><h2 className="mb-2 text-sm font-semibold">Payment *</h2><div className="grid grid-cols-2 gap-2"><PaymentFields method={props.paymentMethod} onMethod={props.onPaymentMethod} amountPaid={props.amountPaid} onAmountPaid={props.onAmountPaid} reference={props.reference} onReference={props.onReference} /></div></div>
      <Popover>
        <PopoverTrigger asChild><Button size="lg" className="h-11 w-full" disabled={!paymentValid || props.creating}>Continue</Button></PopoverTrigger>
<PopoverContent side="top" align="center" sideOffset={10} className="z-[200] w-[var(--radix-popover-trigger-width)] min-w-[360px] max-w-[calc(100vw-2rem)] border-blue-200 bg-white p-4 shadow-[0_0_0_1px_rgba(59,130,246,0.12),0_0_34px_rgba(99,102,241,0.28),0_18px_48px_rgba(15,23,42,0.2)]">
          <div className="mb-3"><h3 className="font-semibold">Select Customer</h3><p className="mt-1 text-xs text-slate-500">Choose a customer before completing the sale.</p></div>
          <Tabs value={props.customerMode} onValueChange={(value) => props.onCustomerMode(value as CustomerMode)}>
            <TabsList className="grid w-full grid-cols-2"><TabsTrigger value="EXISTING">Existing</TabsTrigger><TabsTrigger value="NEW">New Customer</TabsTrigger></TabsList>
            <TabsContent value="EXISTING" className="mt-3 space-y-2"><Button variant="outline" className="w-full justify-start" onClick={() => props.onCustomerId("")}><Users className="mr-2 h-4 w-4" /> Walk-in Customer</Button><Select value={props.customerId} onValueChange={props.onCustomerId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{CUSTOMERS.map((customer) => <SelectItem key={customer.id} value={customer.id}>{customer.name} · {formatAdminPhone(customer.mobile, "-")}</SelectItem>)}</SelectContent></Select></TabsContent>
            <TabsContent value="NEW" className="mt-3 space-y-2"><Input value={props.name} onChange={(event) => props.onName(event.target.value)} /><Input value={props.mobile} onChange={(event) => props.onMobile(event.target.value)} /></TabsContent>
          </Tabs>
          <Button className="mt-4 w-full" disabled={!props.canComplete || props.creating} onClick={() => props.onComplete()}>{props.creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />} Complete Sale</Button>
        </PopoverContent>
      </Popover>
    </div>
  </Card>
}

type SimpleCustomerProps = { customerName: string; onCustomerName: (value: string) => void; customerMobile: string; onCustomerMobile: (value: string) => void; customerEmail: string; onCustomerEmail: (value: string) => void; useCorporateBilling: boolean; onUseCorporateBilling: (value: boolean) => void; gstNumber: string; onGstNumber: (value: string) => void; companyName: string; onCompanyName: (value: string) => void; billingAddress: string; onBillingAddress: (value: string) => void; contactName: string; onContactName: (value: string) => void; contactPhone: string; onContactPhone: (value: string) => void; contactEmail: string; onContactEmail: (value: string) => void; salesNote: string; onSalesNote: (value: string) => void; staffNote: string; onStaffNote: (value: string) => void; leadSourceLabel?: string; leadSourceLabelClassName?: string; leadSourceClassName?: string; customerFieldClassName?: string; customerEmailClassName?: string; showLeadSourceNote?: boolean; leadSources: LeadSourceOption[]; leadSourceIds: string[]; onLeadSourceIds: (value: string[]) => void; leadSourcesLoading?: boolean; leadSourcesError?: string | null; leadSourceNote: string; onLeadSourceNote: (value: string) => void; customerFound?: PosCustomer | null; customerSuggestions?: PosCustomer[]; customerSuggestionsLoading?: boolean; onSelectCustomer?: (customer: PosCustomer) => void; skipCustomer: boolean; onSkipCustomer: (value: boolean) => void; salesRepresentatives?: SalesRepresentative[]; salesRepresentativeId?: string; onSalesRepresentative?: (value: string) => void; representativesLoading?: boolean; representativesError?: string | null }
type CheckoutV4Props = Omit<CheckoutPanelProps, "customerMode" | "onCustomerMode" | "customerId" | "onCustomerId" | "name" | "onName" | "mobile" | "onMobile"> & SimpleCustomerProps & { availableWallet?: number; walletAmount?: number; onWalletAmount?: (value: number) => void; walletBelowMinimum?: boolean; balanceDue?: number; onCreateOrder: (bankAccountId?: string) => void }

function CorporateBillingFormFields(props: SimpleCustomerProps) {
  return <div className="space-y-3"><div className="grid gap-3 sm:grid-cols-2"><Field label="GST Number"><Input value={props.gstNumber} onChange={(event) => props.onGstNumber(event.target.value.toUpperCase())} placeholder="e.g. 29ABCDE1234F1Z5" /></Field><Field label="Company Name"><Input value={props.companyName} onChange={(event) => props.onCompanyName(event.target.value)} /></Field></div><Field label="Billing Address"><Textarea value={props.billingAddress} onChange={(event) => props.onBillingAddress(event.target.value)} rows={3} /></Field><Field label="Contact Name"><Input value={props.contactName} onChange={(event) => props.onContactName(event.target.value)} /></Field><Field label="Contact Phone"><Input value={props.contactPhone} onChange={(event) => props.onContactPhone(event.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="tel" maxLength={10} /></Field><Field label="Contact Email (optional)"><Input type="email" value={props.contactEmail} onChange={(event) => props.onContactEmail(event.target.value)} /></Field></div>
}

function CorporateBillingFields(props: SimpleCustomerProps) {
  return <div className="space-y-3 rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-3">
    <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700"><Checkbox checked={props.useCorporateBilling} onCheckedChange={(checked) => props.onUseCorporateBilling(Boolean(checked))} /><FileText className="h-4 w-4 text-slate-500" /> Corporate Billing</label>
    {props.useCorporateBilling && <div className="mt-3"><CorporateBillingFormFields {...props} /></div>}
  </div>
}

function CustomerInformationForm(props: SimpleCustomerProps) {
  const representativeField = props.salesRepresentatives && props.onSalesRepresentative ? <SalesRepresentativeSelect representatives={props.salesRepresentatives} value={props.salesRepresentativeId || ""} onChange={props.onSalesRepresentative} loading={Boolean(props.representativesLoading)} error={props.representativesError || null} /> : null
  const suggestions = props.customerSuggestions || []
  const [mobileFocused, setMobileFocused] = useState(false)
  const [emailExpanded, setEmailExpanded] = useState(false)
  const showSuggestions = mobileFocused && (suggestions.length > 0 || Boolean(props.customerSuggestionsLoading))
  return <div className="grid gap-3 sm:grid-cols-2">{representativeField}<LeadSourcePicker className={props.leadSourceClassName || "sm:col-span-2"} sources={props.leadSources} selectedIds={props.leadSourceIds} onSelectedIdsChange={props.onLeadSourceIds} note={props.leadSourceNote} onNoteChange={props.showLeadSourceNote === false ? undefined : props.onLeadSourceNote} loading={Boolean(props.leadSourcesLoading)} error={props.leadSourcesError || null} label={props.leadSourceLabel} labelClassName={props.leadSourceLabelClassName} /><div className={cn("space-y-2", props.customerFieldClassName)}><div className="flex h-4 min-w-0 items-center justify-between gap-2"><Label className="min-w-0 truncate text-xs font-semibold text-slate-600">Customer Name *</Label>{props.customerFound && <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-50 px-1.5 text-[10px] font-medium leading-none text-emerald-600">Wallet : {currency.format(props.customerFound.wallet)}</span>}</div><Input value={props.customerName} onChange={(event) => props.onCustomerName(event.target.value)} readOnly={Boolean(props.customerFound)} className={props.customerFound ? "bg-slate-50" : ""} /></div><div className={cn("min-w-0 space-y-2", props.customerFieldClassName)}>
            <div className="flex h-4 items-center justify-between gap-2">
              <Label className="text-xs font-semibold text-slate-600">Mobile Number</Label>
              <button type="button" aria-expanded={emailExpanded} aria-controls="customer-email-field" className="text-xs font-semibold text-primary hover:underline" onClick={() => setEmailExpanded((expanded) => !expanded)}>{emailExpanded ? "− Email" : "+ Email"}</button>
            </div>
            <div className="relative">
              <Input value={props.customerMobile} onChange={(event) => props.onCustomerMobile(event.target.value)} inputMode="tel" maxLength={10} autoFocus onFocus={() => setMobileFocused(true)} onBlur={() => setMobileFocused(false)} />
              {showSuggestions && <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-44 min-w-0 overflow-y-auto overflow-x-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
                {suggestions.map((customer) => <button key={customer.id} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => props.onSelectCustomer?.(customer)} className="flex w-full min-w-0 items-center justify-between gap-2 px-3 py-2 text-left hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-800">{customer.name}</span>
                    <span className="block truncate text-[11px] leading-tight text-slate-500">{formatAdminPhone(customer.mobile, "No mobile number")}{customer.email ? ` · ${customer.email}` : ""}</span>
                  </span>
                  {customer.wallet > 0 && <span className="shrink-0 whitespace-nowrap text-xs font-medium text-emerald-600">Wallet {currency.format(customer.wallet)}</span>}
                </button>)}
                {suggestions.length === 0 && <p className="px-3 py-2 text-xs text-slate-400">Searching customers…</p>}
              </div>}
            </div>
          </div>{emailExpanded && (<div id="customer-email-field" className={cn("space-y-2", props.customerEmailClassName || props.customerFieldClassName)}><div className="flex h-4 min-w-0 items-center"><Label className="min-w-0 truncate text-xs font-semibold text-slate-600">Email Address</Label></div><Input type="email" value={props.customerEmail} onChange={(event) => props.onCustomerEmail(event.target.value)} inputMode="email" autoComplete="email" /></div>)}</div>
}

function CustomerInformationCard(props: SimpleCustomerProps) { return <Card className="border-slate-200 shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4" /> Customer Information</CardTitle></CardHeader><CardContent className="space-y-4"><CustomerInformationForm {...props} /><CorporateBillingFields {...props} /></CardContent></Card> }

function CreateOrderAccountButton({ className, disabled, creating, onSelect, paymentMethod, amount, reference, onReference, canComplete }: { className?: string; disabled: boolean; creating: boolean; onSelect: (accountId: string) => void; paymentMethod: PaymentSelection; amount: number; reference: string; onReference: (value: string) => void; canComplete: boolean }) {
  const [accountPickerOpen, setAccountPickerOpen] = useState(false)
  const [orderAccounts, setOrderAccounts] = useState<BankAccountOption[]>([])
  const [orderAccountsLoading, setOrderAccountsLoading] = useState(false)
  const [orderAccountsError, setOrderAccountsError] = useState<string | null>(null)
  const [accountKeyword, setAccountKeyword] = useState("")
  const accountSearch = accountKeyword.trim()
  const [selectedUpiAccount, setSelectedUpiAccount] = useState<BankAccountOption | null>(null)
  const [upiPaymentOpen, setUpiPaymentOpen] = useState(false)

  useEffect(() => {
    if (!accountPickerOpen) return

    let cancelled = false
    setOrderAccountsLoading(true)
    setOrderAccountsError(null)
    const loadOrderAccounts = async () => {
      try {
        const accounts = await fetchPaymentAccounts(accountSearch)
        if (!cancelled) setOrderAccounts(accounts)
      } catch (error) {
        if (!cancelled) setOrderAccountsError(error instanceof Error ? error.message : "Unable to load accounts.")
      } finally {
        if (!cancelled) setOrderAccountsLoading(false)
      }
    }

    const timer = window.setTimeout(() => void loadOrderAccounts(), accountSearch ? 250 : 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [accountPickerOpen, accountSearch])

  useEffect(() => {
    if (paymentMethod === "UPI") return
    setSelectedUpiAccount(null)
    setUpiPaymentOpen(false)
  }, [paymentMethod])

  const selectAccount = (account: BankAccountOption) => {
    if (paymentMethod !== "UPI") {
      setAccountPickerOpen(false)
      onSelect(account.id)
      return
    }

    if (!shouldShowUpiPaymentQr(reference)) {
      setAccountPickerOpen(false)
      onSelect(account.id)
      return
    }
    setSelectedUpiAccount(account)
    setAccountPickerOpen(false)
    setUpiPaymentOpen(true)
  }

  const selectedUpiId = selectedUpiAccount ? getBankAccountUpiId(selectedUpiAccount) : ""
  const selectedAccountName = selectedUpiAccount?.name || selectedUpiAccount?.ownerName || selectedUpiAccount?.handlerName || selectedUpiAccount?.bankName || BRAND_NAME

  return <>
    <Popover open={accountPickerOpen} onOpenChange={(open) => {
      if (open) {
        setAccountKeyword("")
        setOrderAccountsLoading(true)
      }
      setAccountPickerOpen(open)
    }}>
      <PopoverTrigger asChild><Button size="lg" className={cn("h-11 px-3", className)} disabled={disabled}>{creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />} Choose Account</Button></PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-80 max-w-[calc(100vw-2rem)] p-2">
        <div className="px-2 pb-2 pt-1"><p className="text-sm font-semibold text-slate-900">Choose account</p><p className="text-xs text-slate-500">Select the account for this order.</p></div>
        <Input
          type="search"
          aria-label="Search accounts"
          placeholder="Search accounts"
          className="mb-2"
          maxLength={150}
          value={accountKeyword}
          onChange={(event) => {
            const keyword = event.target.value
            if (keyword.trim() !== accountSearch) setOrderAccountsLoading(true)
            setAccountKeyword(keyword)
          }}
        />
        <div className="max-h-64 overflow-y-auto">
          {orderAccountsLoading ? <div role="status" className="flex items-center justify-center gap-2 px-3 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading accounts...</div> : orderAccountsError ? <div role="alert" className="px-3 py-4 text-sm text-rose-600">{orderAccountsError}</div> : orderAccounts.length === 0 ? <div className="px-3 py-4 text-sm text-slate-500">{accountSearch ? "No accounts match your search." : "No active accounts available."}</div> : orderAccounts.map((account) => {
            const upiId = getBankAccountUpiId(account)
            return <button key={account.id} type="button" className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50" disabled={creating} onClick={() => selectAccount(account)}><Banknote className="h-4 w-4 shrink-0 text-slate-500" /><span className="min-w-0"><span className="block truncate text-sm font-medium text-slate-900">{account.bankName || "Bank account"}</span><span className="block truncate text-xs text-slate-500">{account.name || account.ownerName || account.handlerName || "Unnamed account"}</span>{paymentMethod === "UPI" && <span className={cn("block truncate text-xs", upiId ? "text-emerald-700" : "text-slate-500")}>{upiId || "No QR code"}</span>}</span></button>
          })}
        </div>
      </PopoverContent>
    </Popover>
    <Dialog open={upiPaymentOpen} onOpenChange={setUpiPaymentOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>UPI Payment</DialogTitle>
          <DialogDescription>
            {selectedUpiId ? "Ask the customer to scan the QR code to pay." : "This account has no QR code. Enter the transaction ID after the customer pays by UPI."}
          </DialogDescription>
        </DialogHeader>
        {selectedUpiAccount && <div className="space-y-4">
          {selectedUpiId && <UpiPaymentQr upiId={selectedUpiId} amount={amount} payeeName={selectedAccountName} />}
          <Field label="UPI Transaction ID *"><Input autoFocus value={reference} onChange={(event) => onReference(event.target.value)} placeholder="Enter the UPI transaction ID after payment" /></Field>
        </div>}
        <DialogFooter className="gap-2"><Button type="button" variant="outline" onClick={() => setUpiPaymentOpen(false)}>Cancel</Button><Button type="button" disabled={!canComplete || creating || !selectedUpiAccount} onClick={() => selectedUpiAccount && onSelect(selectedUpiAccount.id)}>{creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Complete Sale</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}

function PosPaymentSubmitButton({ className, paymentMethod, splitPayment, walletCoversTotal, amount, reference, onReference, canComplete, canChooseUpiAccount, creating, cartBusy, onComplete }: { className?: string; paymentMethod: PaymentSelection; splitPayment?: boolean; walletCoversTotal: boolean; amount: number; reference: string; onReference: (value: string) => void; canComplete: boolean; canChooseUpiAccount: boolean; creating: boolean; cartBusy?: boolean; onComplete: (bankAccountId?: string) => void }) {
  const needsAccount = !walletCoversTotal && !splitPayment && (paymentMethod === "UPI" || paymentMethod === "CARD")
  if (needsAccount) {
    return <CreateOrderAccountButton className={className} disabled={(paymentMethod === "UPI" ? !canChooseUpiAccount : !canComplete) || creating || Boolean(cartBusy)} creating={creating} onSelect={onComplete} paymentMethod={paymentMethod} amount={amount} reference={reference} onReference={onReference} canComplete={canComplete} />
  }

  if (!walletCoversTotal && !splitPayment && paymentMethod === "CASH") {
    return <CashPaymentSubmitButton className={className} canComplete={canComplete} creating={creating} cartBusy={cartBusy} onComplete={onComplete} />
  }

  const createsPendingOrder = !walletCoversTotal && !splitPayment && !paymentMethod
  return <Button size="lg" className={cn("h-11 px-3", className)} disabled={!canComplete || creating || Boolean(cartBusy)} onClick={() => onComplete()}>{creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}{createsPendingOrder ? "Create Order" : "Complete Sale"}</Button>
}

function CashPaymentSubmitButton({ className, canComplete, creating, cartBusy, onComplete }: { className?: string; canComplete: boolean; creating: boolean; cartBusy?: boolean; onComplete: (bankAccountId?: string) => void }) {
  const [cashAccountId, setCashAccountId] = useState("")
  const [cashAccountLoading, setCashAccountLoading] = useState(true)
  const [cashAccountError, setCashAccountError] = useState("")

  useEffect(() => {
    let cancelled = false
    const loadCashAccount = async () => {
      setCashAccountLoading(true)
      setCashAccountError("")
      try {
        const query = new URLSearchParams({ mode: "FULL", status: "ACTIVE", page: "1", limit: "100", sort: "newest" })
        const response = await apiFetchDeduped(`${API_ROUTES.bankAccounts.base}?${query.toString()}`)
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.message || data?.error || "Unable to load accounts.")
        const accountId = findCashInHandAccountId(Array.isArray(data?.data) ? data.data : [])
        if (!accountId) throw new Error("Cash in Hand account is unavailable.")
        if (!cancelled) setCashAccountId(accountId)
      } catch (error) {
        if (!cancelled) setCashAccountError(error instanceof Error ? error.message : "Cash in Hand account is unavailable.")
      } finally {
        if (!cancelled) setCashAccountLoading(false)
      }
    }
    void loadCashAccount()
    return () => { cancelled = true }
  }, [])

  return <Button size="lg" className={cn("h-11 px-3", className)} disabled={!canComplete || creating || Boolean(cartBusy) || cashAccountLoading || !cashAccountId} title={cashAccountError || undefined} onClick={() => onComplete(cashAccountId)}>{creating || cashAccountLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}Complete Sale</Button>
}

function PosBillingSummaryPanel(props: CheckoutV4Props) {
  const [corporateDialogOpen, setCorporateDialogOpen] = useState(false)
  const [walletOpen, setWalletOpen] = useState(false)
  const walletApplied = Math.min(props.total, props.availableWallet || 0, Math.max(0, props.walletAmount || 0))
  const walletBelowMinimum = false
  const walletEnabled = props.total > 0 && Boolean(props.paymentMethod || props.splitPayment)
  const balanceDue = Math.max(0, props.total - walletApplied)
  const walletCoversTotal = props.total > 0 && walletApplied >= props.total
  const paymentValid = walletCoversTotal ? true : (props.splitPayment ? isSplitPaymentValid(splitAmountsOf(props.cashAmount || "", props.upiAmount || "", props.cardAmount || ""), { upi: props.upiReference || "", card: props.cardReference || "" }, { upi: props.upiBankAccountId || "", card: props.cardBankAccountId || "" }, balanceDue) : (!props.paymentMethod || props.paymentMethod === "CASH" || props.reference.trim().length > 0))
  const canChooseUpiAccount = props.cart.length > 0 && props.total > 0 && !props.giftWrapDirty && !walletBelowMinimum && props.salesRepresentativeId.trim().length > 0 && props.customerName.trim().length > 0
  const hasCorporateDetails = Boolean(props.gstNumber.trim() || props.companyName.trim() || props.billingAddress.trim() || props.contactName.trim() || props.contactPhone.trim() || props.contactEmail.trim())

  return <Card className="relative flex h-fit max-h-[calc(100dvh-1rem)] flex-col self-start overflow-hidden border-slate-300 shadow-md xl:sticky xl:top-0 xl:h-full">
    <CardHeader className="shrink-0 border-b px-4 py-3"><CardTitle className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold"><span className="whitespace-nowrap">Checkout</span><label className="flex min-w-0 shrink cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-slate-300 bg-slate-50/60 px-2 py-1 text-xs font-medium text-slate-600"><Checkbox checked={props.useCorporateBilling} onCheckedChange={(checked) => { props.onUseCorporateBilling(Boolean(checked)); setCorporateDialogOpen(Boolean(checked)) }} className="shrink-0" /><FileText className="h-3 w-3 shrink-0" /><span className="truncate">Corporate Billing</span></label>{props.useCorporateBilling && hasCorporateDetails && <Button type="button" variant="ghost" size="icon" className="h-6 w-6 rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-50" title="Edit corporate billing details" onClick={() => setCorporateDialogOpen(true)}><Pencil className="h-3 w-3" /></Button>}<span className="ml-auto flex shrink-0"><CartExpiryTimer expiresAt={props.cartExpiry} onExtend={props.onExtendCartExpiry} disabled={props.cartBusy} /></span></CardTitle></CardHeader>
    <CardContent className="flex min-h-0 flex-1 flex-col p-0">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 [&_input]:h-9 [&_textarea]:min-h-[60px]">
        <div>
          <h2 className="mb-2 text-sm font-semibold">Customer Information</h2>
          <CustomerInformationForm {...props} leadSourceLabel="Source" leadSourceLabelClassName="text-xs font-semibold text-slate-600" leadSourceClassName="sm:col-span-1" customerFieldClassName="sm:col-span-1" customerEmailClassName="sm:col-span-2" showLeadSourceNote={false} />
        </div>
        <Separator />
        <div><h2 className="mb-2 text-sm font-semibold">Billing Summary</h2><SummaryFields subtotal={props.subtotal} gstAmount={props.gstAmount} discount={props.discount} isDiscountEnabled={props.isDiscountEnabled} onDiscount={props.onDiscount} couponCode={props.couponCode} appliedCouponCode={props.appliedCouponCode} onCouponChange={props.onCouponChange} couponDiscount={props.couponDiscount} onVerifyCoupon={props.onVerifyCoupon} couponVerifying={props.couponVerifying} onRemoveCoupon={props.onRemoveCoupon} couponRemoving={props.couponRemoving} giftWrap={props.giftWrap} giftWrapAmount={props.giftWrapAmount} onGiftWrapChange={props.onGiftWrapChange} onApplyGiftWrap={props.onApplyGiftWrap} giftWrapApplying={props.giftWrapApplying} giftWrapDirty={props.giftWrapDirty} total={props.total} /></div>
        <Separator />
        <div><h2 className="mb-2 text-sm font-semibold">Payment *</h2><PaymentFields method={props.paymentMethod} onMethod={props.onPaymentMethod} reference={props.reference} onReference={props.onReference} total={balanceDue} splitPayment={props.splitPayment} onSplitPayment={props.onSplitPayment} cashAmount={props.cashAmount} onCashAmount={props.onCashAmount} upiAmount={props.upiAmount} onUpiAmount={props.onUpiAmount} cardAmount={props.cardAmount} onCardAmount={props.onCardAmount} upiReference={props.upiReference} onUpiReference={props.onUpiReference} cardReference={props.cardReference} onCardReference={props.onCardReference} upiBankAccountId={props.upiBankAccountId} onUpiBankAccountId={props.onUpiBankAccountId} cardBankAccountId={props.cardBankAccountId} onCardBankAccountId={props.onCardBankAccountId} /></div>
        <Separator />
        <div><h2 className="mb-2 text-sm font-semibold">Notes</h2><div className="grid gap-3 sm:grid-cols-2"><Field label="Sales Note"><Textarea value={props.salesNote} onChange={(event) => props.onSalesNote(event.target.value)} rows={2} /></Field><Field label="Staff Note"><Textarea value={props.staffNote} onChange={(event) => props.onStaffNote(event.target.value)} rows={2} /></Field></div></div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t bg-white p-4">
        <div className="mr-auto flex min-w-0 flex-wrap items-end gap-x-5 gap-y-2">
          <div className="min-w-0"><p className="text-xs font-medium text-slate-500">Total Payable</p><p className="flex items-baseline gap-2 text-lg font-bold tabular-nums"><span className={cn("text-slate-950", walletApplied > 0 && "line-through text-slate-400")}>{currency.format(props.total)}</span>{walletApplied > 0 && <span className="text-emerald-700">{currency.format(balanceDue)}</span>}</p></div>
          {(props.availableWallet || 0) > 0 && props.onWalletAmount && <Popover open={walletOpen} onOpenChange={setWalletOpen}><PopoverTrigger asChild>{walletApplied > 0 ? <Button type="button" variant="ghost" disabled={!walletEnabled} className="flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800" aria-label={`Edit wallet amount, ${currency.format(walletApplied)}`}><Pencil aria-hidden="true" className="h-3 w-3" /><span>Wallet Used</span><span aria-hidden="true">·</span><span>{currency.format(walletApplied)}</span></Button> : <Button type="button" variant="outline" disabled={!walletEnabled} className="h-9 shrink-0 gap-1.5 border-emerald-200 px-2.5 text-xs text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800" aria-label={`Use wallet, ${currency.format(props.availableWallet || 0)}`}><Wallet className="h-3.5 w-3.5" /><span>Use wallet</span></Button>}</PopoverTrigger><PopoverContent side="top" align="start" className="w-72 max-w-[calc(100vw-2rem)] p-2"><WalletFields balance={props.availableWallet || 0} applied={walletApplied} belowMinimum={walletBelowMinimum} total={props.total} onChange={props.onWalletAmount} onSubmit={() => setWalletOpen(false)} disabled={!walletEnabled} /></PopoverContent></Popover>}
        </div>
        <PosPaymentSubmitButton className="shrink-0" paymentMethod={props.paymentMethod} splitPayment={props.splitPayment} walletCoversTotal={walletCoversTotal} amount={balanceDue} reference={props.reference} onReference={props.onReference} canComplete={props.canComplete} canChooseUpiAccount={canChooseUpiAccount} creating={props.creating} cartBusy={props.cartBusy} onComplete={props.onCreateOrder} />
      </div>
    </CardContent>
    <Dialog open={corporateDialogOpen} onOpenChange={(open) => { setCorporateDialogOpen(open); if (!open && !props.useCorporateBilling) props.onUseCorporateBilling(false) }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><FileText className="h-5 w-5 text-slate-500" /> Corporate Billing Details</DialogTitle><DialogDescription>Enter the company details used on the invoice.</DialogDescription></DialogHeader>
        <CorporateBillingFormFields {...props} />
        <DialogFooter><Button type="button" onClick={() => setCorporateDialogOpen(false)}>Add Details</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </Card>
}

function CartExpiryTimer({ expiresAt, onExtend, disabled = false }: { expiresAt?: string | null; onExtend?: () => void; disabled?: boolean }) {
  const [now, setNow] = useState(Date.now())
  const reloadedRef = useRef(false)

  useEffect(() => {
    if (!expiresAt) return
    setNow(Date.now())
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [expiresAt])

  useEffect(() => {
    if (!expiresAt || reloadedRef.current) return
    if (new Date(expiresAt).getTime() - now > 0) return
    reloadedRef.current = true
    window.location.reload()
  }, [expiresAt, now])

  if (!expiresAt) return null
  const remainingMs = Math.max(0, new Date(expiresAt).getTime() - now)
  const remainingSeconds = Math.ceil(remainingMs / 1000)
  const minutes = Math.floor(remainingSeconds / 60)
  const seconds = remainingSeconds % 60
  const isExpired = remainingMs === 0
  const isExpiringSoon = !isExpired && remainingMs <= 60 * 1000

  return <div title="The cart is held for this long before it is cleared." className={cn("flex shrink-0 items-center gap-2 rounded-full border px-2.5 py-1", isExpired ? "border-rose-300 bg-rose-100" : isExpiringSoon ? "animate-pulse border-rose-200 bg-rose-50" : "border-slate-200 bg-slate-50")}><Clock3 className={cn("h-3.5 w-3.5", isExpired || isExpiringSoon ? "text-rose-500" : "text-slate-400")} /><span className={cn("whitespace-nowrap text-xs font-semibold tabular-nums", isExpired || isExpiringSoon ? "text-rose-600" : "text-slate-600")}>{isExpiringSoon ? `Expires in ${minutes}:${String(seconds).padStart(2, "0")}` : `${minutes}:${String(seconds).padStart(2, "0")}`}</span>{isExpiringSoon && onExtend ? <Button type="button" size="sm" variant="outline" className="h-6 border-rose-200 px-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 hover:text-rose-800" disabled={disabled} onClick={onExtend}>{disabled ? <Loader2 className="h-3 w-3 animate-spin" /> : "Extend 15 min"}</Button> : null}</div>
}

function PosCheckoutPanelV5(props: CheckoutV4Props) {
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const itemCount = props.cart.reduce((sum, line) => sum + line.quantity, 0)
  const paymentValid = props.cart.length > 0 && props.total > 0 && (!props.paymentMethod || props.paymentMethod === "CASH" || props.reference.trim().length > 0)

  return <Card className="sticky top-0 flex min-h-0 flex-col overflow-hidden border-slate-300 shadow-md xl:h-full">
    <div className="flex min-h-36 flex-1 flex-col border-b">
      <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-2"><h2 className="flex items-center gap-2 text-sm font-semibold"><ShoppingCart className="h-4 w-4" /> Cart</h2><div className="flex items-center gap-2"><Badge variant="secondary">{itemCount} items</Badge><CartExpiryTimer expiresAt={props.cartExpiry} onExtend={props.onExtendCartExpiry} disabled={props.cartBusy} /></div></div>
      {props.cart.length === 0 ? <div className="flex flex-1 flex-col items-center justify-center p-4 text-center"><ShoppingCart className="h-7 w-7 text-slate-300" /><p className="mt-2 text-sm font-medium text-slate-600">Cart is empty</p><p className="text-xs text-slate-400">Select a product to begin</p></div> : <div className="space-y-2 overflow-y-auto px-3 pb-3">{props.cart.map((line) => <div key={line.id} className="rounded-md border p-2"><div className="flex justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-medium">{line.name}</p><p className="text-[11px] text-slate-400">{line.sku} · {currency.format(line.unitPrice)}</p></div><Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 text-rose-500" onClick={() => props.onRemove(line.id)}><Trash2 className="h-3.5 w-3.5" /></Button></div><div className="mt-2 flex items-center justify-between"><div className="flex items-center rounded border"><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => props.onQuantity(line.id, line.quantity - 1)}><Minus className="h-3 w-3" /></Button><span className="w-7 text-center text-xs">{line.quantity}</span><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => props.onQuantity(line.id, line.quantity + 1)}><Plus className="h-3 w-3" /></Button></div><p className="text-sm font-semibold">{currency.format(line.quantity * line.unitPrice)}</p></div></div>)}</div>}
    </div>
    <div className="shrink-0 space-y-3 p-3"><div><h2 className="mb-2 text-sm font-semibold">Billing Summary</h2><SummaryFields subtotal={props.subtotal} gstAmount={props.gstAmount} discount={props.discount} isDiscountEnabled={props.isDiscountEnabled} onDiscount={props.onDiscount} couponCode={props.couponCode} onCouponChange={props.onCouponChange} couponDiscount={props.couponDiscount} onVerifyCoupon={props.onVerifyCoupon} couponVerifying={props.couponVerifying} total={props.total} /></div><Separator /><div><h2 className="mb-2 text-sm font-semibold">Payment *</h2><div className="grid grid-cols-2 gap-2"><PaymentFields method={props.paymentMethod} onMethod={props.onPaymentMethod} amountPaid={props.amountPaid} onAmountPaid={props.onAmountPaid} reference={props.reference} onReference={props.onReference} /></div></div><Popover open={checkoutOpen} onOpenChange={setCheckoutOpen}><PopoverTrigger asChild><Button size="lg" className="h-11 w-full" disabled={!paymentValid || props.creating || props.cartBusy}>Continue</Button></PopoverTrigger><PopoverContent side="top" align="end" sideOffset={-44} onInteractOutside={(event) => event.preventDefault()} className="z-[200] w-[var(--radix-popover-trigger-width)] min-w-[360px] max-w-[calc(100vw-2rem)] bg-white p-4 shadow-md"><div className="mb-3 flex items-start justify-between gap-3"><div><h3 className="font-semibold">Customer Information</h3><p className="mt-1 text-xs text-slate-500">Enter a mobile number or continue as walk-in.</p></div><Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Close customer information" title="Close" onClick={() => setCheckoutOpen(false)}><ChevronDown className="h-4 w-4" /></Button></div><CustomerInformationForm {...props} /><Button className="mt-4 w-full" disabled={!props.canComplete || props.creating || props.cartBusy} onClick={props.onComplete}>{props.creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />} Complete Sale</Button></PopoverContent></Popover></div>
  </Card>
}

function PosCheckoutPanelV6(props: CheckoutV4Props) {
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const itemCount = props.cart.reduce((sum, line) => sum + line.quantity, 0)
  const paymentValid = props.cart.length > 0 && props.total > 0 && (!props.paymentMethod || props.paymentMethod === "CASH" || props.reference.trim().length > 0)

  return <Card className="sticky top-0 flex min-h-0 flex-col overflow-hidden border-slate-300 shadow-md xl:h-full">
    <div className="flex min-h-36 flex-1 flex-col border-b">
      <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-2"><h2 className="flex items-center gap-2 text-sm font-semibold"><ShoppingCart className="h-4 w-4" /> Cart</h2><div className="flex items-center gap-2"><Badge variant="secondary">{itemCount} items</Badge><CartExpiryTimer expiresAt={props.cartExpiry} onExtend={props.onExtendCartExpiry} disabled={props.cartBusy} /></div></div>
      {props.cart.length === 0 ? <div className="flex flex-1 flex-col items-center justify-center p-4 text-center"><ShoppingCart className="h-7 w-7 text-slate-300" /><p className="mt-2 text-sm font-medium text-slate-600">Cart is empty</p><p className="text-xs text-slate-400">Select a product to begin</p></div> : <div className="space-y-2 overflow-y-auto px-3 pb-3">{props.cart.map((line) => <div key={line.id} className="rounded-md border p-2"><div className="flex justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-medium">{line.name}</p><p className="text-[11px] text-slate-400">{line.sku} · {currency.format(line.unitPrice)}</p></div><Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 text-rose-500" onClick={() => props.onRemove(line.id)}><Trash2 className="h-3.5 w-3.5" /></Button></div><div className="mt-2 flex items-center justify-between"><div className="flex items-center rounded border"><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => props.onQuantity(line.id, line.quantity - 1)}><Minus className="h-3 w-3" /></Button><span className="w-7 text-center text-xs">{line.quantity}</span><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => props.onQuantity(line.id, line.quantity + 1)}><Plus className="h-3 w-3" /></Button></div><p className="text-sm font-semibold">{currency.format(line.quantity * line.unitPrice)}</p></div></div>)}</div>}
    </div>
    <div className="shrink-0 space-y-3 p-3"><div><h2 className="mb-2 text-sm font-semibold">Billing Summary</h2><SummaryFields subtotal={props.subtotal} gstAmount={props.gstAmount} discount={props.discount} isDiscountEnabled={props.isDiscountEnabled} onDiscount={props.onDiscount} couponCode={props.couponCode} onCouponChange={props.onCouponChange} couponDiscount={props.couponDiscount} onVerifyCoupon={props.onVerifyCoupon} couponVerifying={props.couponVerifying} total={props.total} /></div><Separator /><div><h2 className="mb-2 text-sm font-semibold">Payment *</h2><div className="grid grid-cols-2 gap-2"><PaymentFields method={props.paymentMethod} onMethod={props.onPaymentMethod} amountPaid={props.amountPaid} onAmountPaid={props.onAmountPaid} reference={props.reference} onReference={props.onReference} /></div></div><Button size="lg" className="h-11 w-full" disabled={!paymentValid || props.creating || props.cartBusy} onClick={() => setCheckoutOpen((open) => !open)}>{checkoutOpen ? "Hide customer details" : "Continue"}</Button>{checkoutOpen && <div className="max-h-[min(52vh,380px)] overflow-y-auto rounded-lg border bg-slate-50 p-3"><div className="mb-3 flex items-start justify-between gap-3"><div><h3 className="font-semibold">Customer Information</h3><p className="mt-1 text-xs text-slate-500">Enter the customer details to complete the sale.</p></div><Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Hide customer information" title="Hide customer information" onClick={() => setCheckoutOpen(false)}><ChevronDown className="h-4 w-4" /></Button></div><CustomerInformationForm {...props} /><Button className="mt-4 w-full" disabled={!props.canComplete || props.creating || props.cartBusy} onClick={props.onComplete}>{props.creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />} Complete Sale</Button></div>}</div>
  </Card>
}

function PosCheckoutPanelV4(props: CheckoutV4Props) {
  return <PosCheckoutPanelV6 {...props} />

  function CartExpiryTimerLegacy({ expiresAt, onExtend, disabled = false }: { expiresAt?: string | null; onExtend?: () => void; disabled?: boolean }) {
    const [now, setNow] = useState(Date.now())

    useEffect(() => {
      if (!expiresAt) return
      setNow(Date.now())
      const interval = window.setInterval(() => setNow(Date.now()), 1000)
      return () => window.clearInterval(interval)
    }, [expiresAt])

    if (!expiresAt) return null
    const remainingMs = Math.max(0, new Date(expiresAt).getTime() - now)
    const remainingSeconds = Math.ceil(remainingMs / 1000)
    const minutes = Math.floor(remainingSeconds / 60)
    const seconds = remainingSeconds % 60
    const isExpiringSoon = remainingMs > 0 && remainingMs <= 60 * 1000

    return <div className={cn("flex items-center gap-1.5 text-xs font-medium", remainingMs === 0 || isExpiringSoon ? "text-rose-600" : "text-slate-500")}><Clock3 className="h-3.5 w-3.5" /><span>{remainingMs === 0 ? "Cart expired" : `${minutes}:${String(seconds).padStart(2, "0")}`}</span>{isExpiringSoon && onExtend && <Button type="button" size="sm" variant="outline" className="h-7 border-rose-200 px-2 text-xs text-rose-700 hover:bg-rose-50" disabled={disabled} onClick={onExtend}>{disabled ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Extend 15 min"}</Button>}</div>
  }

  function PosCheckoutPanelV5Legacy(panelProps: CheckoutV4Props) {
    const itemCount = panelProps.cart.reduce((sum, line) => sum + line.quantity, 0)
    const paymentValid = panelProps.cart.length > 0 && panelProps.total > 0 && (!panelProps.paymentMethod || panelProps.paymentMethod === "CASH" || panelProps.reference.trim().length > 0)

    return <Card className="sticky top-0 flex min-h-0 flex-col overflow-hidden border-slate-300 shadow-md xl:h-full">
      <div className="flex min-h-36 flex-1 flex-col border-b">
        <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-2"><h2 className="flex items-center gap-2 text-sm font-semibold"><ShoppingCart className="h-4 w-4" /> Cart</h2><div className="flex items-center gap-2"><Badge variant="secondary">{itemCount} items</Badge><CartExpiryTimerLegacy expiresAt={panelProps.cartExpiry} onExtend={panelProps.onExtendCartExpiry} disabled={panelProps.cartBusy} /></div></div>
        {panelProps.cart.length === 0 ? <div className="flex flex-1 flex-col items-center justify-center p-4 text-center"><ShoppingCart className="h-7 w-7 text-slate-300" /><p className="mt-2 text-sm font-medium text-slate-600">Cart is empty</p><p className="text-xs text-slate-400">Select a product to begin</p></div> : <div className="space-y-2 overflow-y-auto px-3 pb-3">{panelProps.cart.map((line) => <div key={line.id} className="rounded-md border p-2"><div className="flex justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-medium">{line.name}</p><p className="text-[11px] text-slate-400">{line.sku} · {currency.format(line.unitPrice)}</p></div><Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 text-rose-500" onClick={() => panelProps.onRemove(line.id)}><Trash2 className="h-3.5 w-3.5" /></Button></div><div className="mt-2 flex items-center justify-between"><div className="flex items-center rounded border"><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => panelProps.onQuantity(line.id, line.quantity - 1)}><Minus className="h-3 w-3" /></Button><span className="w-7 text-center text-xs">{line.quantity}</span><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => panelProps.onQuantity(line.id, line.quantity + 1)}><Plus className="h-3 w-3" /></Button></div><p className="text-sm font-semibold">{currency.format(line.quantity * line.unitPrice)}</p></div></div>)}</div>}
      </div>
      <div className="shrink-0 space-y-3 p-3"><div><h2 className="mb-2 text-sm font-semibold">Billing Summary</h2><SummaryFields subtotal={panelProps.subtotal} gstAmount={panelProps.gstAmount} discount={panelProps.discount} onDiscount={panelProps.onDiscount} couponCode={panelProps.couponCode} onCouponChange={panelProps.onCouponChange} couponDiscount={panelProps.couponDiscount} onVerifyCoupon={panelProps.onVerifyCoupon} couponVerifying={panelProps.couponVerifying} total={panelProps.total} /></div><Separator /><div><h2 className="mb-2 text-sm font-semibold">Payment *</h2><div className="grid grid-cols-2 gap-2"><PaymentFields method={panelProps.paymentMethod} onMethod={panelProps.onPaymentMethod} amountPaid={panelProps.amountPaid} onAmountPaid={panelProps.onAmountPaid} reference={panelProps.reference} onReference={panelProps.onReference} /></div></div><Popover><PopoverTrigger asChild><Button size="lg" className="h-11 w-full" disabled={!paymentValid || panelProps.creating || panelProps.cartBusy}>Continue</Button></PopoverTrigger><PopoverContent side="top" align="end" sideOffset={-44} className="z-[200] w-[var(--radix-popover-trigger-width)] min-w-[360px] max-w-[calc(100vw-2rem)] bg-white p-4 shadow-md"><div className="mb-3"><h3 className="font-semibold">Customer Information</h3><p className="mt-1 text-xs text-slate-500">Enter a mobile number or continue as walk-in.</p></div><CustomerInformationForm {...panelProps} /><Button className="mt-4 w-full" disabled={!panelProps.canComplete || panelProps.creating || panelProps.cartBusy} onClick={panelProps.onComplete}>{panelProps.creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />} Complete Sale</Button></PopoverContent></Popover></div>
    </Card>
  }

  const itemCount = props.cart.reduce((sum, line) => sum + line.quantity, 0)
  const paymentValid = props.cart.length > 0 && props.total > 0 && (!props.paymentMethod || props.paymentMethod === "CASH" || props.reference.trim().length > 0)
  return <Card className="sticky top-0 flex min-h-0 flex-col overflow-hidden border-slate-300 shadow-md xl:h-full"><div className="flex min-h-36 flex-1 flex-col border-b"><div className="flex shrink-0 items-center justify-between px-3 py-2"><h2 className="flex items-center gap-2 text-sm font-semibold"><ShoppingCart className="h-4 w-4" /> Cart</h2><Badge variant="secondary">{itemCount} items</Badge></div>{props.cart.length === 0 ? <div className="flex flex-1 flex-col items-center justify-center p-4 text-center"><ShoppingCart className="h-7 w-7 text-slate-300" /><p className="mt-2 text-sm font-medium text-slate-600">Cart is empty</p><p className="text-xs text-slate-400">Select a product to begin</p></div> : <div className="space-y-2 overflow-y-auto px-3 pb-3">{props.cart.map((line) => <div key={line.id} className="rounded-md border p-2"><div className="flex justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-medium">{line.name}</p><p className="text-[11px] text-slate-400">{line.sku} · {currency.format(line.unitPrice)}</p></div><Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 text-rose-500" onClick={() => props.onRemove(line.id)}><Trash2 className="h-3.5 w-3.5" /></Button></div><div className="mt-2 flex items-center justify-between"><div className="flex items-center rounded border"><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => props.onQuantity(line.id, line.quantity - 1)}><Minus className="h-3 w-3" /></Button><span className="w-7 text-center text-xs">{line.quantity}</span><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => props.onQuantity(line.id, line.quantity + 1)}><Plus className="h-3 w-3" /></Button></div><p className="text-sm font-semibold">{currency.format(line.quantity * line.unitPrice)}</p></div></div>)}</div>}</div><div className="shrink-0 space-y-3 p-3"><div><h2 className="mb-2 text-sm font-semibold">Billing Summary</h2><SummaryFields subtotal={props.subtotal} gstAmount={props.gstAmount} discount={props.discount} isDiscountEnabled={props.isDiscountEnabled} onDiscount={props.onDiscount} total={props.total} /></div><Separator /><div><h2 className="mb-2 text-sm font-semibold">Payment *</h2><div className="grid grid-cols-2 gap-2"><PaymentFields method={props.paymentMethod} onMethod={props.onPaymentMethod} amountPaid={props.amountPaid} onAmountPaid={props.onAmountPaid} reference={props.reference} onReference={props.onReference} /></div></div><Popover><PopoverTrigger asChild><Button size="lg" className="h-11 w-full" disabled={!paymentValid || props.creating || props.cartBusy}>Continue</Button></PopoverTrigger><PopoverContent side="top" align="end" sideOffset={-44} className="z-[200] w-[var(--radix-popover-trigger-width)] min-w-[360px] max-w-[calc(100vw-2rem)] bg-white p-4 shadow-md"><div className="mb-3"><h3 className="font-semibold">Customer Information</h3><p className="mt-1 text-xs text-slate-500">Enter a mobile number or continue as walk-in.</p></div><CustomerInformationForm {...props} /><Button className="mt-4 w-full" disabled={!props.canComplete || props.creating || props.cartBusy} onClick={props.onComplete}>{props.creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />} Complete Sale</Button></PopoverContent></Popover></div></Card>
}

function InvoicePreview({ open, onClose, source, customer, cart, subtotal, discount, total }: { open: boolean; onClose: () => void; source: Mode; customer: { name: string; mobileNumber: string }; cart: CartLine[]; subtotal: number; discount: number; total: number }) { return <Dialog open={open} onOpenChange={(value) => !value && onClose()}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>Invoice Preview</DialogTitle><DialogDescription>Review the draft invoice before completing the sale.</DialogDescription></DialogHeader><div className="rounded-xl border p-5"><div className="flex justify-between border-b pb-4"><div><p className="font-semibold">LN &amp; Co.</p><p className="text-xs text-slate-500">{source === "POS_BILLING" ? "Offline Sale" : "In-Store Entry"}</p></div><div className="text-right text-sm"><p>{customer.name}</p><p className="text-xs text-slate-500">{formatAdminPhone(customer.mobileNumber, "-")}</p></div></div><div className="space-y-2 py-4">{cart.map((line) => <div key={line.id} className="flex justify-between text-sm"><span>{line.name} × {line.quantity}</span><span>{currency.format(line.quantity * line.unitPrice)}</span></div>)}</div><Separator /><div className="mt-4 space-y-2 text-sm"><div className="flex justify-between"><span>Subtotal</span><span>{currency.format(subtotal)}</span></div><div className="flex justify-between text-slate-500"><span>Discount</span><span>−{currency.format(discount)}</span></div><div className="flex justify-between text-lg font-semibold"><span>Total</span><span>{currency.format(total)}</span></div></div></div><DialogFooter><Button onClick={onClose}>Done</Button></DialogFooter></DialogContent></Dialog> }
