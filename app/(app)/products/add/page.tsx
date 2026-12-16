"use client"

import { DragEvent, FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import {
  Camera,
  GripVertical,
  ImagePlus,
  Info,
  Loader2,
  Pencil,
  Plus,
  Save,
  Send,
  Trash2,
  Video,
  X,
} from "lucide-react"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { RichTextEditor, trimRichTextHtml } from "@/components/ui/rich-text-editor"
import { CameraCaptureDialog, type CameraCaptureMode } from "@/components/camera-capture-dialog"
import { useToast } from "@/hooks/use-toast"
import { useConfirmationDialog } from "@/hooks/use-confirmation-dialog"
import { useMediaQuery } from "@/hooks/use-media-query"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { uploadMediaFile } from "@/lib/media-upload"
import { compressImageToWebP } from "@/lib/image-compression"
import { checkSkuAvailability } from "@/lib/sku-availability"
import { fetchAllPages } from "@/lib/fetch-all-pages"
import { deleteVariantImages, getVariantImageDeletions } from "@/lib/product-variant-images"

interface MediaImage {
  id: string
  name: string
  url: string
  mediaType: "image" | "video"
  altText: string
  isPrimary: boolean
  mediaId: string
}

interface VariantRow {
  id: string
  optionValue: string
  optionValues: Record<string, string>
  sku: string
  image: string
  mediaType: "image" | "video"
  media: MediaImage[]
  mediaIds: string[]
  price: number
  compareAtPrice: number
  costPrice: number
  stock: number
  lowStockAlert: number
  weight: number
  length: number
  width: number
  height: number
  barcodeMode: "UNIQUE" | "SHARED"
}

interface VariantOption {
  id: string
  name: string
  values: string
}

interface CategoryOption {
  id: string
  name: string
  categoryId: string
  categoryName: string
}

interface TagOption {
  id: string
  name: string
}

interface CollectionOption {
  id: string
  name: string
}

interface GstOption {
  id: string
  name: string
  gstPercentage: number
}

const createId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`

const parseOptionValues = (values: string) =>
  Array.from(new Set(values.split(",").map((value) => value.trim()).filter(Boolean)))

const parseFocusKeywords = (value: string) =>
  Array.from(new Set(value.split(",").map((keyword) => keyword.trim()).filter(Boolean)))

const buildCombinations = (options: Array<{ name: string; values: string[] }>) =>
  options.reduce<Array<Record<string, string>>>(
    (combinations, option) =>
      combinations.flatMap((combination) =>
        option.values.map((value) => ({
          ...combination,
          [option.name]: value,
        }))
      ),
    [{}]
  )

const cardClass = "rounded-xl border border-slate-300 bg-slate-50/70 shadow-sm"
const actionButtonClass = "h-10 min-h-10 leading-none"
const productMediaAccept = ".jpg,.jpeg,.png,.webp,.mp4,image/jpeg,image/png,image/webp,video/mp4"
type ProductSaveMode = "draft" | "publish"
const PRODUCT_DESCRIPTION_MAX_LENGTH = 10_000
const productUnitOptions = [
  { value: "WEIGHT", label: "WEIGHT" },
  { value: "COUNT", label: "COUNT" },
  { value: "LENGTH", label: "LENGTH" },
]

const unitKeyOptions = [
  { value: "CARATE", label: "CARATE", unitType: "WEIGHT" },
  { value: "GRAMS", label: "GRAMS", unitType: "WEIGHT" },
  { value: "LINE", label: "LINE", unitType: "LENGTH" },
  { value: "PAIR", label: "PAIR", unitType: "COUNT" },
  { value: "PIECES", label: "PIECES", unitType: "COUNT" },
]

const normalizeUnitType = (unitType?: unknown) => {
  const value = String(unitType ?? "").trim().toUpperCase()
  return productUnitOptions.some((option) => option.value === value) ? value : "WEIGHT"
}

const normalizeUnitKey = (unit?: unknown) => {
  const value = String(unit ?? "").trim().toUpperCase()
  return unitKeyOptions.some((option) => option.value === value) ? value : ""
}

const unitPlaceholder = (unit?: string) => (unit ? `In ${unit}` : "In unit")

const getMediaType = (mimeType?: string, url?: string): "image" | "video" =>
  mimeType?.startsWith("video/") || Boolean(url && /\.mp4(?:[?#]|$)/i.test(url)) ? "video" : "image"

const toDimensionPayload = ({ weight, length, width, height }: { weight: number; length: number; width: number; height: number }) => ({
  ...(weight ? { weight } : {}),
  ...(length ? { length } : {}),
  ...(width ? { width } : {}),
  ...(height ? { height } : {}),
})

function MediaPreview({
  src,
  name,
  mediaType,
  className,
  controls = false,
}: {
  src: string
  name: string
  mediaType: "image" | "video"
  className: string
  controls?: boolean
}) {
  return mediaType === "video" ? (
    <video src={src} title={name} className={className} muted playsInline controls={controls} preload="metadata" />
  ) : (
    <img src={src} alt={name} className={className} />
  )
}

export default function AddProductPage() {
  const router = useRouter()
  const params = useParams<{ id?: string }>()
  const productId = Array.isArray(params.id) ? params.id[0] : params.id
  const isEditMode = Boolean(productId) && productId !== "add-product"
  const { toast } = useToast()
  const { confirm, confirmationDialog } = useConfirmationDialog()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const imageUrlsRef = useRef<string[]>([])
  const originalImageIdsRef = useRef<string[]>([])
  const originalImagesRef = useRef<MediaImage[]>([])
  const originalVariantsRef = useRef<VariantRow[]>([])
  const originalShippingRef = useRef({ weight: 0, length: 0, width: 0, height: 0 })
  const [submittingMode, setSubmittingMode] = useState<ProductSaveMode | null>(null)
  const [uploadingImages, setUploadingImages] = useState(0)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [isMetaTitleCustomized, setIsMetaTitleCustomized] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [skuChecks, setSkuChecks] = useState<Record<string, { checking: boolean; error: string }>>({})
  const skuCheckRequests = useRef<Record<string, number>>({})
  const skuDebounceTimeout = useRef<NodeJS.Timeout | null>(null)
  const [images, setImages] = useState<MediaImage[]>([])
  const [draggingImageId, setDraggingImageId] = useState<string | null>(null)
  const [variantMediaDialogId, setVariantMediaDialogId] = useState<string | null>(null)
  const [draggingVariantMediaId, setDraggingVariantMediaId] = useState<string | null>(null)
  const [cameraDialog, setCameraDialog] = useState<{ open: boolean; mode: CameraCaptureMode; variantId: string | null }>({ open: false, mode: "photo", variantId: null })
  const isTouchDevice = useMediaQuery("(pointer: coarse)")
  const [enableVariants, setEnableVariants] = useState(false)
  const [uniqueBarcodePerUnit, setUniqueBarcodePerUnit] = useState(false)
  const [variantOptions, setVariantOptions] = useState<VariantOption[]>([
    { id: createId(), name: "Size", values: "" },
  ])
  const [variants, setVariants] = useState<VariantRow[]>([])
  const [editingVariantOptions, setEditingVariantOptions] = useState(false)
  const [categories, setCategories] = useState<CategoryOption[]>([])
  const [categoriesLoading, setCategoriesLoading] = useState(true)
  const [categoriesError, setCategoriesError] = useState("")
  const [tags, setTags] = useState<TagOption[]>([])
  const [tagsLoading, setTagsLoading] = useState(true)
  const [tagsError, setTagsError] = useState("")
  const [collections, setCollections] = useState<CollectionOption[]>([])
  const [collectionsLoading, setCollectionsLoading] = useState(true)
  const [collectionsError, setCollectionsError] = useState("")
  const [gsts, setGsts] = useState<GstOption[]>([])
  const [gstsLoading, setGstsLoading] = useState(true)
  const [gstsLoadingMore, setGstsLoadingMore] = useState(false)
  const [gstsPage, setGstsPage] = useState(1)
  const [gstsPages, setGstsPages] = useState(1)
  const [gstsError, setGstsError] = useState("")
  const [subcategoryPickerOpen, setSubcategoryPickerOpen] = useState(false)
  const [subcategorySearch, setSubcategorySearch] = useState("")
  const [pendingCategoryIds, setPendingCategoryIds] = useState<string[]>([])
  const [pendingSubCategoryIds, setPendingSubCategoryIds] = useState<string[]>([])
  const [tagPickerOpen, setTagPickerOpen] = useState(false)
  const [collectionPickerOpen, setCollectionPickerOpen] = useState(false)
  const [productLoading, setProductLoading] = useState(isEditMode)

  const [form, setForm] = useState({
    name: "",
    productDetails: "",
    shortDescription: "",
    description: "",
    gstId: "",
    categoryIds: [] as string[],
    subCategoryIds: [] as string[],
    tagIds: [] as string[],
    collectionIds: [] as string[],
    sku: "",
    status: "active",
    sellingPrice: 0,
    costPrice: 0,
    discountPrice: 0,
    currentStock: 0,
    minStockLevel: 0,
    weight: 0,
    length: 0,
    width: 0,
    height: 0,
    showOnWebsite: false,
    showInPos: false,
    metaTitle: "",
    metaDescription: "",
    focusKeywords: "",
    HSN: "",
    unitType: "WEIGHT",
    unit: "",
  })

  const activeVariantMedia = variants.find((variant) => variant.id === variantMediaDialogId)
  const loadCategories = useCallback(async () => {
      setCategoriesLoading(true)
      setCategoriesError("")

      try {
        const allCategories = await fetchAllPages<CategoryOption>(async (page) => {
          const params = new URLSearchParams({
            page: String(page),
            itemPerPage: "100",
            sortBy: "createdAt",
            order: "desc",
          })
          const response = await apiFetchDeduped(`${API_ROUTES.categories.base}/subcategories?${params.toString()}`)
          const data = await response.json().catch(() => ({}))

          if (!response.ok) {
            throw new Error(data?.message || data?.error || "Failed to load categories")
          }

          const categoryList = Array.isArray(data.subCategories) ? data.subCategories : []
          const items = categoryList
            .filter((category: { subCategoryId?: string }) => Boolean(category.subCategoryId))
            .map((category: { subCategoryId: string; subCategoryName?: string; categoryId?: string; categoryName?: string }) => ({
              id: category.subCategoryId,
              name: category.subCategoryName?.trim() || "Unnamed subcategory",
              categoryId: category.categoryId || "",
              categoryName: category.categoryName?.trim() || "Unnamed category",
            }))

          return { items, pages: Math.max(1, Number(data.pages) || 1) }
        })

        setCategories(Array.from(new Map(allCategories.map((item) => [item.id, item])).values()))
      } catch (error) {
        setCategories([])
        setCategoriesError(error instanceof Error ? error.message : "Failed to load categories")
      } finally { setCategoriesLoading(false) }
    }, [])

  useEffect(() => { void loadCategories() }, [loadCategories])

  useEffect(() => {
    if (!categories.length) return
    setForm((current) => {
      const parentIds = categories
        .filter((subcategory) => current.subCategoryIds.includes(subcategory.id))
        .map((subcategory) => subcategory.categoryId)
        .filter(Boolean)
      const categoryIds = Array.from(new Set([...current.categoryIds, ...parentIds]))
      return categoryIds.length === current.categoryIds.length ? current : { ...current, categoryIds }
    })
  }, [categories, form.subCategoryIds])

  useEffect(() => {
    if (!isEditMode || !productId) return
    let active = true

    const loadProduct = async () => {
      setProductLoading(true)
      try {
        const response = await apiFetchDeduped(`${API_ROUTES.products.base}/${encodeURIComponent(productId)}`)
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.message || data?.error || "Failed to load product")
        if (!active) return
        const product = data.product || data.data || data
        const productVariants = Array.isArray(product.variants) ? product.variants : []
        const firstVariant = productVariants[0]
        const nextForm = {
          name: String(product.name || "").slice(0, 40),
          productDetails: String(product.details ?? product.productDetails ?? "").slice(0, 40),
          shortDescription: product.shortDescription || "",
          description: product.description || "",
          gstId: product.gstId || product.gst?.id || "",
          categoryIds: Array.from(new Set([
            ...(Array.isArray(product.categoryIds) ? product.categoryIds : []),
            ...(Array.isArray(product.categories) ? product.categories.map((category: { id?: string }) => category.id).filter(Boolean) : []),
            product.categoryId || product.category?.id,
            product.subCategory?.categoryId,
          ].filter(Boolean))),
          subCategoryIds: Array.from(new Set([
            ...(Array.isArray(product.subCategoryIds) ? product.subCategoryIds : []),
            ...(Array.isArray(product.subCategories) ? product.subCategories.map((category: { id?: string }) => category.id).filter(Boolean) : []),
            product.subCategoryId || product.subCategory?.id,
          ].filter(Boolean))),
          tagIds: Array.isArray(product.productTags) ? product.productTags.map((tag: { id?: string }) => tag.id).filter((id: string | undefined): id is string => Boolean(id)) : [],
          collectionIds: Array.from(new Set([
            ...(Array.isArray(product.collectionIds) ? product.collectionIds : []),
            ...(Array.isArray(product.collections) ? product.collections.map((collection: { collectionId?: string; id?: string }) => collection.collectionId || collection.id).filter(Boolean) : []),
          ].filter(Boolean))),
          sku: firstVariant?.sku || "",
          status: String(product.status || "ACTIVE").toLowerCase(),
          sellingPrice: Number(firstVariant?.sellingPrice) || 0,
          costPrice: Number(firstVariant?.costPrice) || 0,
          discountPrice: Number(firstVariant?.compareAtPrice) || 0,
          currentStock: Number(firstVariant?.inventory?.availableQuantity) || 0,
          minStockLevel: Number(firstVariant?.inventory?.reorderLevel) || 0,
          weight: Number(firstVariant?.weight) || 0,
          length: Number(firstVariant?.length) || 0,
          width: Number(firstVariant?.width) || 0,
          height: Number(firstVariant?.height) || 0,
          showOnWebsite: product.salesChannels?.includes("website") || false,
          showInPos: product.salesChannels?.includes("pos") || false,
          metaTitle: product.metaTitle || "",
          metaDescription: product.metaDescription || "",
          focusKeywords: Array.isArray(product.focusKeywords)
            ? product.focusKeywords.join(", ")
            : Array.isArray(product.seo?.focusKeywords)
              ? product.seo.focusKeywords.join(", ")
              : product.focusKeywords || product.seo?.focusKeywords || "",
          HSN: String(product.HSN ?? product.hsn ?? ""),
          unitType: normalizeUnitType(firstVariant?.unitType ?? product.unitType),
          unit: normalizeUnitKey(firstVariant?.unit ?? product.unit ?? product.units) || String(firstVariant?.unit ?? product.unit ?? product.units ?? ""),
        }
        setForm(nextForm)
        setIsMetaTitleCustomized(Boolean(product.metaTitle && product.metaTitle !== product.name))
        const loadedImages = (product.media || product.images || []).map((image: { id?: string; mediaId?: string; mediaUrl?: string; imageUrl?: string; url?: string; publicUrl?: string; mimeType?: string; mediaType?: string; type?: string; altText?: string; alt?: string; isThumbnail?: boolean }, index: number) => {
          const url = image.mediaUrl || image.imageUrl || image.url || image.publicUrl || ""
          const mediaType = getMediaType(image.mimeType || image.mediaType || image.type, url)
          return { id: image.id || image.mediaId || createId(), mediaId: image.mediaId || image.id || "", name: `Product ${mediaType} ${index + 1}`, url, mediaType, altText: image.altText || image.alt || "", isPrimary: Boolean(image.isThumbnail) }
        }).filter((image: MediaImage) => Boolean(image.url))
        setImages(loadedImages)
        originalImageIdsRef.current = loadedImages.map((image: MediaImage) => image.mediaId).filter(Boolean)
        originalImagesRef.current = loadedImages.map((image: MediaImage) => ({ ...image }))
        setEnableVariants(productVariants.length > 1 || productVariants.some((variant: { name?: string }) => String(variant.name).toLowerCase() !== "standard"))
        const loadedVariants = productVariants.map((variant: any) => {
          const variantMedia = Array.isArray(variant.mediaVarient || variant.media)
            ? (variant.mediaVarient || variant.media).map((media: { id?: string; mediaId?: string; mediaUrl?: string; imageUrl?: string; url?: string; publicUrl?: string; filename?: string; name?: string; mimeType?: string; mediaType?: string; type?: string; altText?: string; alt?: string; isThumbnail?: boolean }, index: number) => {
                const url = media.mediaUrl || media.imageUrl || media.url || media.publicUrl || ""
                const mediaType = getMediaType(media.mimeType || media.mediaType || media.type, url)
                return { id: media.id || media.mediaId || createId(), mediaId: media.mediaId || media.id || "", name: media.name || media.filename || `Variant ${mediaType} ${index + 1}`, url, mediaType, altText: media.altText || media.alt || "", isPrimary: index === 0 || Boolean(media.isThumbnail) }
              }).filter((media: MediaImage) => Boolean(media.url))
            : (variant.imageUrls || []).map((url: string, index: number) => {
                const mediaType = getMediaType(variant.mimeType || variant.mediaType || variant.type, url)
                return { id: variant.mediaIds?.[index] || createId(), mediaId: variant.mediaIds?.[index] || "", name: `Variant ${mediaType} ${index + 1}`, url, mediaType, altText: "", isPrimary: index === 0 }
              })
          const firstMedia = variantMedia.find((media: MediaImage) => media.isPrimary) || variantMedia[0]
          return {
            id: variant.id || createId(),
            optionValue: variant.value || "standard",
            optionValues: { [variant.name || "Variant"]: variant.value || "standard" },
            sku: variant.sku || "",
            image: firstMedia?.url || "",
            mediaType: firstMedia?.mediaType || "image",
            media: variantMedia,
            mediaIds: variantMedia.map((media: MediaImage) => media.mediaId).filter(Boolean),
            price: Number(variant.sellingPrice) || 0,
            compareAtPrice: Number(variant.compareAtPrice) || 0,
            costPrice: Number(variant.costPrice) || 0,
            stock: Number(variant.inventory?.availableQuantity) || 0,
            lowStockAlert: Number(variant.inventory?.reorderLevel) || 0,
            weight: Number(variant.weight) || 0,
            length: Number(variant.length) || 0,
            width: Number(variant.width) || 0,
            height: Number(variant.height) || 0,
            barcodeMode: variant.barcodeMode === "SHARED" ? "SHARED" : "UNIQUE",
          }
        })
        setVariants(loadedVariants)
        setUniqueBarcodePerUnit(!loadedVariants.some((variant: VariantRow) => variant.barcodeMode === "SHARED"))
        const firstLoadedVariant = loadedVariants[0]
        originalShippingRef.current = {
          weight: Number(firstLoadedVariant?.weight) || 0,
          length: Number(firstLoadedVariant?.length) || 0,
          width: Number(firstLoadedVariant?.width) || 0,
          height: Number(firstLoadedVariant?.height) || 0,
        }
        originalVariantsRef.current = loadedVariants.map((variant: VariantRow) => ({ ...variant, optionValues: { ...variant.optionValues }, media: variant.media.map((media) => ({ ...media })), mediaIds: [...variant.mediaIds] }))
        setHasUnsavedChanges(false)
      } catch (error) {
        toast({ title: "Unable to load product", description: error instanceof Error ? error.message : "Failed to load product", variant: "destructive" })
        router.push("/products")
      } finally { if (active) setProductLoading(false) }
    }
    void loadProduct()
    return () => { active = false }
  }, [isEditMode, productId, router, toast])

  const loadTags = useCallback(async () => {
      setTagsLoading(true)
      setTagsError("")

      try {
        const allTags = await fetchAllPages<TagOption>(async (page) => {
          const params = new URLSearchParams({
            page: String(page),
            itemPerPage: "100",
            sortBy: "createdAt",
            order: "desc",
          })
          const response = await apiFetchDeduped(`${API_ROUTES.tags.base}?${params.toString()}`)
          const data = await response.json().catch(() => ({}))

          if (!response.ok) {
            throw new Error(data?.message || data?.error || "Failed to load tags")
          }

          return {
            items: (Array.isArray(data.tags) ? data.tags : [])
              .filter((tag: { id?: string; isDeleted?: boolean }) => Boolean(tag.id) && !tag.isDeleted)
              .map((tag: { id: string; name?: string }) => ({
                id: tag.id,
                name: tag.name?.trim() || "Unnamed tag",
              })),
            pages: Math.max(1, Number(data.pages) || 1),
          }
        })
        setTags(Array.from(new Map(allTags.map((tag) => [tag.id, tag])).values()))
      } catch (error) {
        setTags([])
        setTagsError(error instanceof Error ? error.message : "Failed to load tags")
      } finally { setTagsLoading(false) }
    }, [])

  useEffect(() => { void loadTags() }, [loadTags])

  const loadCollections = useCallback(async () => {
      setCollectionsLoading(true)
      setCollectionsError("")

      try {
        const allCollections = await fetchAllPages<CollectionOption>(async (page) => {
          const params = new URLSearchParams({
            page: String(page),
            limit: "100",
            status: "all",
            sortBy: "a_to_z",
          })
          const response = await apiFetchDeduped(`${API_ROUTES.collections.base}/list?${params.toString()}`)
          const data = await response.json().catch(() => ({}))

          if (!response.ok) {
            throw new Error(data?.message || data?.error || "Failed to load collections")
          }

          return {
            items: (Array.isArray(data.collections) ? data.collections : [])
              .filter((collection: { id?: string }) => Boolean(collection.id))
              .map((collection: { id: string; name?: string }) => ({
                id: collection.id,
                name: collection.name?.trim() || "Unnamed collection",
              })),
            pages: Math.max(1, Number(data.pagination?.totalPages ?? data.pages) || 1),
          }
        })
        setCollections(Array.from(new Map(allCollections.map((collection) => [collection.id, collection])).values()))
      } catch (error) {
        setCollections([])
        setCollectionsError(error instanceof Error ? error.message : "Failed to load collections")
      } finally { setCollectionsLoading(false) }
    }, [])

  useEffect(() => { void loadCollections() }, [loadCollections])

  const loadGsts = useCallback(async (page: number, append = false) => {
    if (append) setGstsLoadingMore(true)
    else setGstsLoading(true)
    setGstsError("")

    try {
      const params = new URLSearchParams({
        page: String(page),
        itemPerPage: "10",
        sortBy: "name",
        order: "asc",
      })
      const response = await apiFetchDeduped(`${API_ROUTES.gst.base}?${params.toString()}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.message || data?.error || "Failed to load GST rates")

      const nextGsts = (Array.isArray(data.gsts) ? data.gsts : [])
        .filter((gst: { id?: string; isDeleted?: boolean }) => Boolean(gst.id) && !gst.isDeleted)
        .map((gst: { id: string; name?: string; gstPercentage?: number | string }) => ({
          id: gst.id,
          name: gst.name?.trim() || "Unnamed GST rate",
          gstPercentage: Number(gst.gstPercentage) || 0,
        }))
      setGsts((current) => append ? [...current, ...nextGsts.filter((item: GstOption) => !current.some((existing) => existing.id === item.id))] : nextGsts)
      setGstsPage(Number(data.currentPage) || page)
      setGstsPages(Math.max(1, Number(data.pages) || 1))
    } catch (error) {
      if (!append) setGsts([])
      setGstsError(error instanceof Error ? error.message : "Failed to load GST rates")
    } finally {
      setGstsLoading(false)
      setGstsLoadingMore(false)
    }
  }, [])

  useEffect(() => { void loadGsts(1) }, [loadGsts])

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges) return
      event.preventDefault()
      event.returnValue = ""
    }

    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [hasUnsavedChanges])

  useEffect(() => {
    imageUrlsRef.current = [
      ...images.map((image) => image.url),
      ...variants.map((variant) => variant.image),
      ...variants.flatMap((variant) => variant.media.map((media) => media.url)),
    ].filter((url) => url.startsWith("blob:"))
  }, [images, variants])

  useEffect(() => {
    return () => {
      imageUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [])

  useEffect(() => {
    return () => {
      if (skuDebounceTimeout.current) {
        clearTimeout(skuDebounceTimeout.current)
      }
    }
  }, [])

  const updateForm = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setHasUnsavedChanges(true)
    setForm((current) => ({
      ...current,
      [key]: value,
      ...(key === "name" && !isMetaTitleCustomized ? { metaTitle: String(value) } : {}),
    }))
    setErrors((current) => ({ ...current, [key]: "", ...((key === "showOnWebsite" || key === "showInPos") ? { salesChannels: "" } : {}) }))
  }

  const unitOptions = unitKeyOptions.some((option) => option.value === form.unit)
    ? unitKeyOptions
    : form.unit
      ? [...unitKeyOptions, { value: form.unit, label: form.unit, unitType: normalizeUnitType(form.unitType) }]
      : unitKeyOptions

  const handleUnitChange = (value: string) => {
    updateForm("unit", value)
    const derivedType = unitKeyOptions.find((option) => option.value === value)?.unitType
    if (derivedType) updateForm("unitType", derivedType)
  }

  const toggleTag = (tagId: string) => {
    updateForm("tagIds", form.tagIds.includes(tagId) ? form.tagIds.filter((id) => id !== tagId) : [...form.tagIds, tagId])
  }

  const toggleCollection = (collectionId: string) => {
    updateForm("collectionIds", form.collectionIds.includes(collectionId) ? form.collectionIds.filter((id) => id !== collectionId) : [...form.collectionIds, collectionId])
  }

  const togglePendingCategory = (categoryId: string) => {
    setPendingCategoryIds((current) =>
      current.includes(categoryId)
        ? current.filter((id) => id !== categoryId)
        : [...current, categoryId]
    )
  }

  const togglePendingSubcategory = (subcategory: CategoryOption) => {
    const isSelected = pendingSubCategoryIds.includes(subcategory.id)
    setPendingSubCategoryIds((current) =>
      isSelected
        ? current.filter((id) => id !== subcategory.id)
        : [...current, subcategory.id]
    )
    // Selecting a child always associates its parent; unselecting a child
    // deliberately leaves the parent choice intact.
    if (!isSelected && subcategory.categoryId && !pendingCategoryIds.includes(subcategory.categoryId)) {
      setPendingCategoryIds((current) => [...current, subcategory.categoryId as string])
    }
  }

  const applySelectedCategories = () => {
    const parentIds = categories
      .filter((subcategory) => pendingSubCategoryIds.includes(subcategory.id))
      .map((subcategory) => subcategory.categoryId)
      .filter(Boolean) as string[]
    updateForm("categoryIds", Array.from(new Set([...pendingCategoryIds, ...parentIds])))
    updateForm("subCategoryIds", pendingSubCategoryIds)
    setErrors((current) => ({ ...current, category: "" }))
    setSubcategoryPickerOpen(false)
  }

  const categoryGroupMap = new Map<string, { id: string; name: string; subcategories: CategoryOption[] }>()
  categories.forEach((subcategory) => {
      const id = subcategory.categoryId || "uncategorized"
      const existing = categoryGroupMap.get(id) || {
        id,
        name: subcategory.categoryName || "Uncategorized",
        subcategories: [] as CategoryOption[],
      }
      existing.subcategories.push(subcategory)
      categoryGroupMap.set(id, existing)
  })
  const categoryGroups = Array.from(categoryGroupMap.values())
  const visibleCategoryGroups = categoryGroups.map((category) => ({ ...category, subcategories: category.subcategories.filter((subcategory) => !subcategorySearch.trim() || category.name.toLowerCase().includes(subcategorySearch.trim().toLowerCase()) || subcategory.name.toLowerCase().includes(subcategorySearch.trim().toLowerCase())) })).filter((category) => !subcategorySearch.trim() || category.name.toLowerCase().includes(subcategorySearch.trim().toLowerCase()) || category.subcategories.length)

  const isSubmitting = Boolean(submittingMode)

  const clearSkuCheck = (field: string) => {
    skuCheckRequests.current[field] = (skuCheckRequests.current[field] || 0) + 1
    setSkuChecks((current) => ({ ...current, [field]: { checking: false, error: "" } }))
  }

  const debounceSkuCheck = (sku: string, field: string, variantId?: string) => {
    clearSkuCheck(field)
    if (skuDebounceTimeout.current) {
      clearTimeout(skuDebounceTimeout.current)
    }
    const timeout = setTimeout(() => {
      validateSkuField(sku, field, variantId)
    }, 500)
    skuDebounceTimeout.current = timeout
  }

  const validateSkuField = async (sku: string, field: string, variantId?: string) => {
    const requestId = (skuCheckRequests.current[field] || 0) + 1
    skuCheckRequests.current[field] = requestId
    setSkuChecks((current) => ({ ...current, [field]: { checking: true, error: "" } }))
    const duplicateVariant = enableVariants && sku.trim() && variants.some((variant) =>
      variant.id !== field && variant.sku.trim().toLowerCase() === sku.trim().toLowerCase())
    const error = duplicateVariant
      ? "This SKU is already used by another variant. Please enter a unique SKU."
      : await checkSkuAvailability(sku, (body) => apiFetch(`${API_ROUTES.products.base}/validate-sku`, {
          method: "POST", body: JSON.stringify(body), cache: "no-store",
        }), variantId)
    if (skuCheckRequests.current[field] === requestId) {
      setSkuChecks((current) => ({ ...current, [field]: { checking: false, error } }))
    }
    return error
  }

  const validate = (mode: ProductSaveMode) => {
    const nextErrors: Record<string, string> = {}
    if (!form.name.trim()) nextErrors.name = "Product name is required."
    if (mode === "publish" && !form.showOnWebsite && !form.showInPos) nextErrors.salesChannels = "Select at least one sales channel."
    if (form.HSN && !/^\d{6}$/.test(form.HSN)) nextErrors.HSN = "HSN must contain exactly 6 digits."
    if (form.description.length > PRODUCT_DESCRIPTION_MAX_LENGTH) nextErrors.description = "Description must be 10,000 saved characters or fewer."
    if (form.shortDescription.length > PRODUCT_DESCRIPTION_MAX_LENGTH) nextErrors.shortDescription = "Short description must be 10,000 saved characters or fewer."
    const invalidSku = enableVariants
      ? variants.find((variant) => !variant.sku.trim())
      : !form.sku.trim()
    if (invalidSku) nextErrors.variants = "SKU is required for every product."

    if (mode === "publish" && !isEditMode && enableVariants) {
      if (variants.length === 0) nextErrors.variants = "Generate variants before saving."
      const invalidVariant = variants.find((variant) => variant.price <= 0 || variant.stock < 0 || variant.lowStockAlert < 0)
      if (invalidVariant) nextErrors.variants = "Each variant needs a selling price greater than 0 and valid stock values."
    } else if (mode === "publish" && !isEditMode) {
      if (form.sellingPrice <= 0) nextErrors.sellingPrice = "Selling price must be greater than 0."
      if (form.currentStock < 0) nextErrors.currentStock = "Stock cannot be negative."
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleFiles = async (files: FileList | File[]) => {
    const selectedFiles = Array.from(files)
    if (!selectedFiles.length) return
    setUploadingImages((count) => count + selectedFiles.length)
    await Promise.all(selectedFiles.map(async (file) => {
      try {
        const upload = await compressImageToWebP(file)
        const uploaded = await uploadMediaFile(upload)
        const url = uploaded.publicUrl || URL.createObjectURL(uploaded.file)
        setImages((current) => [...current, { id: createId(), name: uploaded.file.name, url, mediaType: getMediaType(uploaded.file.type, url), altText: "", isPrimary: current.length === 0, mediaId: uploaded.mediaId }])
        setHasUnsavedChanges(true)
      } catch (error) {
        toast({ title: "Media upload failed", description: error instanceof Error ? error.message : `Failed to upload ${file.name}`, variant: "destructive" })
      } finally { setUploadingImages((count) => Math.max(0, count - 1)) }
    }))
  }

  const setVariantMedia = (variantId: string, media: MediaImage[]) => {
    const normalized = media.map((item, index) => ({ ...item, isPrimary: index === 0 }))
    const primary = normalized[0]
    setVariants((current) => current.map((variant) => variant.id === variantId ? {
      ...variant,
      media: normalized,
      image: primary?.url || "",
      mediaType: primary?.mediaType || "image",
      mediaIds: normalized.map((item) => item.mediaId).filter(Boolean),
    } : variant))
  }

  const handleVariantFiles = async (variantId: string, files: FileList | File[]) => {
    const selectedFiles = Array.from(files)
    if (!selectedFiles.length) return
    setUploadingImages((count) => count + selectedFiles.length)
    await Promise.all(selectedFiles.map(async (file) => {
      try {
        const upload = await compressImageToWebP(file)
        const uploaded = await uploadMediaFile(upload)
        const url = uploaded.publicUrl || URL.createObjectURL(uploaded.file)
        const mediaItem: MediaImage = { id: createId(), name: uploaded.file.name, url, mediaType: getMediaType(uploaded.file.type, url), altText: "", isPrimary: false, mediaId: uploaded.mediaId }
        setHasUnsavedChanges(true)
        setVariants((current) => current.map((variant) => {
          if (variant.id !== variantId) return variant
          const nextMedia = [...variant.media, mediaItem].map((item, index) => ({ ...item, isPrimary: index === 0 }))
          const primary = nextMedia[0]
          return { ...variant, media: nextMedia, image: primary?.url || "", mediaType: primary?.mediaType || "image", mediaIds: nextMedia.map((item) => item.mediaId).filter(Boolean) }
        }))
      } catch (error) {
        toast({ title: "Variant media upload failed", description: error instanceof Error ? error.message : `Failed to upload ${file.name}`, variant: "destructive" })
      } finally { setUploadingImages((count) => Math.max(0, count - 1)) }
    }))
  }

  const uploadCapturedFile = async (variantId: string | null, file: File) => {
    setUploadingImages((count) => count + 1)
    try {
      const uploaded = await uploadMediaFile(file)
      const url = uploaded.publicUrl || URL.createObjectURL(uploaded.file)
      const mediaItem: MediaImage = { id: createId(), name: uploaded.file.name, url, mediaType: getMediaType(uploaded.file.type, url), altText: "", isPrimary: false, mediaId: uploaded.mediaId }
      setHasUnsavedChanges(true)
      if (variantId) {
        setVariants((current) => current.map((variant) => {
          if (variant.id !== variantId) return variant
          const nextMedia = [...variant.media, mediaItem].map((item, index) => ({ ...item, isPrimary: index === 0 }))
          const primary = nextMedia[0]
          return { ...variant, media: nextMedia, image: primary?.url || "", mediaType: primary?.mediaType || "image", mediaIds: nextMedia.map((item) => item.mediaId).filter(Boolean) }
        }))
      } else {
        setImages((current) => [...current, { ...mediaItem, isPrimary: current.length === 0 }])
      }
    } catch (error) {
      toast({ title: "Camera upload failed", description: error instanceof Error ? error.message : `Failed to upload ${file.name}`, variant: "destructive" })
    } finally { setUploadingImages((count) => Math.max(0, count - 1)) }
  }

  const removeVariantMedia = (variantId: string, mediaId: string) => {
    setHasUnsavedChanges(true)
    const variant = variants.find((item) => item.id === variantId)
    const target = variant?.media.find((item) => item.id === mediaId)
    if (target?.url.startsWith("blob:")) URL.revokeObjectURL(target.url)
    setVariantMedia(variantId, (variant?.media || []).filter((item) => item.id !== mediaId))
  }

  const updateVariantMediaAltText = (variantId: string, mediaId: string, altText: string) => {
    setHasUnsavedChanges(true)
    const variant = variants.find((item) => item.id === variantId)
    if (!variant) return
    setVariantMedia(variantId, variant.media.map((item) => item.id === mediaId ? { ...item, altText } : item))
  }

  const reorderVariantMedia = (variantId: string, targetMediaId: string) => {
    if (!draggingVariantMediaId || draggingVariantMediaId === targetMediaId) return
    const variant = variants.find((item) => item.id === variantId)
    if (!variant) return
    const fromIndex = variant.media.findIndex((item) => item.id === draggingVariantMediaId)
    const toIndex = variant.media.findIndex((item) => item.id === targetMediaId)
    if (fromIndex < 0 || toIndex < 0) return
    const reordered = [...variant.media]
    const [item] = reordered.splice(fromIndex, 1)
    reordered.splice(toIndex, 0, item)
    setHasUnsavedChanges(true)
    setVariantMedia(variantId, reordered)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    handleFiles(event.dataTransfer.files)
  }

  const updateImageAltText = (imageId: string, altText: string) => {
    setHasUnsavedChanges(true)
    setImages((current) => current.map((image) => (image.id === imageId ? { ...image, altText } : image)))
  }

  const reorderImage = (targetImageId: string) => {
    if (!draggingImageId || draggingImageId === targetImageId) return
    setHasUnsavedChanges(true)
    setImages((current) => {
      const fromIndex = current.findIndex((image) => image.id === draggingImageId)
      const toIndex = current.findIndex((image) => image.id === targetImageId)
      if (fromIndex < 0 || toIndex < 0) return current
      const reordered = [...current]
      const [item] = reordered.splice(fromIndex, 1)
      reordered.splice(toIndex, 0, item)
      return reordered.map((image, index) => ({ ...image, isPrimary: index === 0 }))
    })
  }

  const removeImage = (imageId: string) => {
    setHasUnsavedChanges(true)
    setImages((current) => {
      const target = current.find((image) => image.id === imageId)
      if (target?.url.startsWith("blob:")) URL.revokeObjectURL(target.url)
      const remaining = current.filter((image) => image.id !== imageId)
      if (remaining.length > 0 && !remaining.some((image) => image.isPrimary)) {
        return remaining.map((image, index) => ({ ...image, isPrimary: index === 0 }))
      }
      return remaining
    })
  }

  const clearGeneratedVariants = () => {
    setVariants([])
    setErrors((current) => ({ ...current, variants: "" }))
  }

  const addVariantOption = () => {
    setHasUnsavedChanges(true)
    setVariantOptions((current) => [...current, { id: createId(), name: "", values: "" }])
    clearGeneratedVariants()
  }

  const updateVariantOption = <K extends keyof VariantOption>(id: string, key: K, value: VariantOption[K]) => {
    setHasUnsavedChanges(true)
    setVariantOptions((current) => current.map((option) => (option.id === id ? { ...option, [key]: value } : option)))
    clearGeneratedVariants()
  }

  const removeVariantOption = (id: string) => {
    setHasUnsavedChanges(true)
    setVariantOptions((current) => (current.length > 1 ? current.filter((option) => option.id !== id) : current))
    clearGeneratedVariants()
  }

  const generateVariants = () => {
    const options = variantOptions
      .map((option) => ({
        name: option.name.trim(),
        values: parseOptionValues(option.values),
      }))
      .filter((option) => option.name && option.values.length > 0)

    if (options.length === 0 || options.length !== variantOptions.length) {
      setErrors((current) => ({ ...current, variants: "Add a name and comma-separated values for each option." }))
      return
    }

    const combinations = buildCombinations(options)

    setHasUnsavedChanges(true)
    setVariants(
      combinations.map((optionValues) => {
        const optionValue = options.map((option) => optionValues[option.name]).join(" / ")
        return {
        id: createId(),
        optionValue,
        optionValues,
        sku: "",
        image: "",
        mediaType: "image",
        media: [],
        mediaIds: [],
        price: form.sellingPrice,
        compareAtPrice: form.discountPrice,
        costPrice: form.costPrice,
        stock: 0,
        lowStockAlert: 0,
        weight: 0,
        length: 0,
        width: 0,
        height: 0,
        barcodeMode: uniqueBarcodePerUnit ? "UNIQUE" as const : "SHARED" as const,
      }})
    )
    setErrors((current) => ({ ...current, variants: "" }))
    setEditingVariantOptions(false)
  }

  const updateVariant = <K extends keyof VariantRow>(id: string, key: K, value: VariantRow[K]) => {
    setHasUnsavedChanges(true)
    setVariants((current) => current.map((variant) => (variant.id === id ? { ...variant, [key]: value } : variant)))
  }

  const setUniqueBarcodeMode = (checked: boolean) => {
    const barcodeMode: VariantRow["barcodeMode"] = checked ? "UNIQUE" : "SHARED"
    setHasUnsavedChanges(true)
    setUniqueBarcodePerUnit(checked)
    setVariants((current) => current.map((variant) => ({ ...variant, barcodeMode })))
  }

  const navigateBack = async () => {
    if (hasUnsavedChanges && !await confirm({ title: "Discard changes?", description: "Your unsaved product changes will be lost.", confirmLabel: "Discard", destructive: true })) return
    router.push("/products")
  }

  const handleSave = async (mode: ProductSaveMode) => {
    if (uploadingImages > 0) {
      toast({ title: "Media is still uploading", description: "Wait for all media uploads to complete before saving." })
      return
    }
    if (mode === "publish" && !form.showOnWebsite && !form.showInPos) {
      setErrors((current) => ({
        ...current,
        salesChannels: "Select at least one sales channel.",
      }))
      toast({
        title: "Sales channel required",
        description: "Select Website or Offline before adding or updating the product.",
        variant: "destructive",
      })
      window.requestAnimationFrame(() => {
        document.getElementById("product-sales-channels")?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        })
      })
      return
    }
    if (!validate(mode)) {
      const missingSku = enableVariants
        ? variants.some((variant) => !variant.sku.trim())
        : !form.sku.trim()
      toast({
        title: isEditMode ? "Unable to update product" : "Unable to save product",
        description: missingSku ? "SKU is required for every product." : "Review the highlighted fields before continuing.",
        variant: "destructive",
      })
      return
    }

    setSubmittingMode(mode)

    try {
      const skuErrors = enableVariants
        ? await Promise.all(variants.map((variant) => validateSkuField(variant.sku, variant.id, isEditMode ? variant.id : undefined)))
        : [await validateSkuField(form.sku, "sku", isEditMode ? variants[0]?.id : undefined)]
      const skuError = skuErrors.find(Boolean)
      if (skuError) {
        toast({ title: "Check product SKU", description: skuError, variant: "destructive" })
        return
      }
      const editablePayload = {
        categoryIds: form.categoryIds,
        subCategoryIds: form.subCategoryIds,
        name: form.name.trim(),
        details: form.productDetails.trim(),
        shortDescription: trimRichTextHtml(form.shortDescription),
        description: trimRichTextHtml(form.description),
        gstId: form.gstId || null,
        status: mode === "draft" ? "DRAFT" : form.status.toUpperCase(),
        salesChannels: [
          ...(form.showOnWebsite ? ["website"] : []),
          ...(form.showInPos ? ["pos"] : []),
        ],
        metaTitle: form.metaTitle.trim(),
        metaDescription: form.metaDescription.trim(),
        focusKeywords: parseFocusKeywords(form.focusKeywords),
        ...(form.HSN.trim() ? { HSN: form.HSN.trim() } : {}),
        tagIds: form.tagIds,
        collectionIds: form.collectionIds,
      }
      const payload = isEditMode
        ? editablePayload
        : {
        ...editablePayload,
        media: images.map((image, index) => ({
          mediaId: image.mediaId,
          isThumbnail: image.isPrimary,
          sortOrder: index,
          altText: image.altText.trim(),
        })),
        variants: enableVariants
          ? variants.map((variant) => ({
              name: Object.keys(variant.optionValues).join(" / ") || "standard",
              value: variant.optionValue || "standard",
              costPrice: variant.costPrice,
              sellingPrice: variant.price,
              compareAtPrice: variant.compareAtPrice,
              ...(variant.sku.trim() ? { sku: variant.sku.trim() } : {}),
              mediaVarient: variant.media.filter((media) => Boolean(media.mediaId)).map((media) => ({ id: media.mediaId, altText: media.altText.trim() })),
              availableQuantity: variant.stock,
              reorderLevel: variant.lowStockAlert,
              ...toDimensionPayload(form),
              barcodeMode: variant.barcodeMode,
              unitType: form.unitType,
              unit: form.unit,
            }))
          : [
              {
                name: "standard",
                value: "standard",
                ...(form.sku.trim() ? { sku: form.sku.trim() } : {}),
                costPrice: form.costPrice,
                sellingPrice: form.sellingPrice,
                compareAtPrice: form.discountPrice,
                availableQuantity: form.currentStock,
                reorderLevel: form.minStockLevel,
                ...toDimensionPayload(form),
                barcodeMode: uniqueBarcodePerUnit ? "UNIQUE" : "SHARED",
                unitType: form.unitType,
                unit: form.unit,
              },
            ],
      }

      if (isEditMode) {
        const productEndpoint = `${API_ROUTES.products.base}/${encodeURIComponent(productId || "")}`
        const productImagesEndpoint = `${API_ROUTES.products.base}/${encodeURIComponent(productId || "")}/images`
        const productVariantsEndpoint = `${API_ROUTES.products.base}/${encodeURIComponent(productId || "")}/variants`
        const originalImageIds = originalImageIdsRef.current
        const currentImageIds = images.map((image) => image.mediaId).filter(Boolean)
        const addedImages = images.filter((image) => image.mediaId && !originalImageIds.includes(image.mediaId))
        const removedImageIds = originalImageIds.filter((id) => !currentImageIds.includes(id))
        const imageLayoutChanged = JSON.stringify(images.map((image) => ({ mediaId: image.mediaId, isPrimary: image.isPrimary, altText: image.altText }))) !== JSON.stringify(originalImagesRef.current.map((image) => ({ mediaId: image.mediaId, isPrimary: image.isPrimary, altText: image.altText })))
        const imagesToUpsert = imageLayoutChanged ? images.filter((image) => Boolean(image.mediaId)) : addedImages
        const originalVariantIds = originalVariantsRef.current.map((variant) => variant.id)
        const variantsForUpdate = enableVariants ? variants : variants.length ? [{ ...variants[0], sku: form.sku, price: form.sellingPrice, costPrice: form.costPrice, compareAtPrice: form.discountPrice, stock: form.currentStock, lowStockAlert: form.minStockLevel, weight: form.weight, length: form.length, width: form.width, height: form.height, barcodeMode: uniqueBarcodePerUnit ? "UNIQUE" as const : "SHARED" as const }] : []
        const toVariantPayload = (variant: VariantRow) => {
          return {
            ...(originalVariantIds.includes(variant.id) ? { id: variant.id } : {}),
            name: Object.keys(variant.optionValues).join(" / ") || "standard",
            value: variant.optionValue || "standard",
            costPrice: variant.costPrice,
            sellingPrice: variant.price,
            compareAtPrice: variant.compareAtPrice,
            ...(variant.sku.trim() ? { sku: variant.sku.trim() } : {}),
            mediaVarient: variant.media.filter((media) => Boolean(media.mediaId)).map((media) => ({ id: media.mediaId, altText: media.altText.trim() })),
            reorderLevel: variant.lowStockAlert,
            ...toDimensionPayload(form),
            barcodeMode: variant.barcodeMode,
            unitType: form.unitType,
            unit: form.unit,
          }
        }
        const changedVariants: Array<ReturnType<typeof toVariantPayload> | { id: string; weight?: number; length?: number; width?: number; height?: number }> = variantsForUpdate.filter((variant) => {
          const original = originalVariantsRef.current.find((item) => item.id === variant.id)
          return !original || JSON.stringify(toVariantPayload(variant)) !== JSON.stringify(toVariantPayload(original))
        }).map(toVariantPayload)
        const removedVariantImages = getVariantImageDeletions(originalVariantsRef.current, variantsForUpdate)
        const removedVariantIds = originalVariantIds.filter((id) => !variantsForUpdate.some((variant) => variant.id === id))
        const shippingChanged = JSON.stringify(toDimensionPayload(form)) !== JSON.stringify(originalShippingRef.current)
        const patchableVariantIds = new Set(changedVariants.map((variant) => variant.id).filter(Boolean))
        if (shippingChanged) {
          variantsForUpdate
            .filter((variant) => originalVariantIds.includes(variant.id) && !patchableVariantIds.has(variant.id))
            .forEach((variant) => changedVariants.push({ id: variant.id, ...toDimensionPayload(form) }))
        }
        const hasChanges = Object.keys(payload).length > 0 || imagesToUpsert.length > 0 || removedImageIds.length > 0 || removedVariantImages.length > 0 || changedVariants.length > 0 || removedVariantIds.length > 0

        if (!hasChanges) {
          toast({ title: "No changes", description: "There are no product changes to save." })
          return
        }

        const sendUpdate = async (url: string, method: "POST" | "PATCH" | "DELETE", body: unknown) => {
          const response = await apiFetch(url, { method, body: JSON.stringify(body) })
          const data = await response.json().catch(() => ({}))
          if (!response.ok) throw new Error(data?.message || data?.error || "Failed to update product")
        }
        // The product and its variants have separate update endpoints. Keep the
        // product mutation first so variant changes are never applied to a
        // product whose own update was rejected.
        if (Object.keys(payload).length) await sendUpdate(productEndpoint, "PATCH", payload)
        if (removedImageIds.length) await sendUpdate(productImagesEndpoint, "DELETE", { mediaIds: removedImageIds })
        if (imagesToUpsert.length) await sendUpdate(productImagesEndpoint, "POST", { media: imagesToUpsert.map((image) => ({ mediaId: image.mediaId, isThumbnail: image.isPrimary, sortOrder: images.indexOf(image), altText: image.altText.trim() })) })
        await deleteVariantImages({
          base: API_ROUTES.products.base,
          productId: productId || "",
          deletions: removedVariantImages,
          send: sendUpdate,
        })
        if (removedVariantIds.length) await sendUpdate(productVariantsEndpoint, "DELETE", { variantIds: removedVariantIds })
        if (changedVariants.length) await sendUpdate(productVariantsEndpoint, "PATCH", { variants: changedVariants })
      } else {
        const response = await apiFetch(API_ROUTES.products.base, { method: "POST", body: JSON.stringify(payload) })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.message || data?.error || "Failed to save product")
      }

      setHasUnsavedChanges(false)
      toast({
        title: "Success",
        description: mode === "draft"
          ? "Product draft saved successfully."
          : isEditMode
            ? "Product updated successfully."
            : "Product published successfully.",
      })
      router.push(isEditMode && productId ? `/products/${encodeURIComponent(productId)}` : "/products")
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save product",
        variant: "destructive",
      })
    } finally {
      setSubmittingMode(null)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void handleSave("publish")
  }

  const handlePublishClick = () => {
    void handleSave("publish")
  }

  const handleFormKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== "Enter" || event.defaultPrevented || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
    const target = event.target as HTMLElement
    const tagName = target.tagName.toLowerCase()
    if (tagName === "textarea" || target.isContentEditable) return
    if (tagName === "input") event.preventDefault()
  }

  const FieldError = ({ name }: { name: string }) =>
    errors[name] ? <p className="text-xs font-medium text-destructive">{errors[name]}</p> : null

  if (productLoading) return <div className="flex min-h-[420px] items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading product...</div>

  return (
    <form onSubmit={handleSubmit} onKeyDown={handleFormKeyDown} className="mx-auto max-w-[1280px] space-y-6 px-4 pb-24 sm:px-6 md:pb-6 xl:px-0">
      {confirmationDialog}
      <CameraCaptureDialog
        open={cameraDialog.open}
        mode={cameraDialog.mode}
        onOpenChange={(open) => setCameraDialog((current) => (open ? current : { ...current, open: false }))}
        onCapture={(file) => {
          void uploadCapturedFile(cameraDialog.variantId, file)
          setCameraDialog((current) => ({ ...current, open: false }))
        }}
      />
      <Dialog open={Boolean(activeVariantMedia)} onOpenChange={(open) => {
        if (!open) {
          setVariantMediaDialogId(null)
          setDraggingVariantMediaId(null)
        }
      }}>
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
          {activeVariantMedia && (
            <>
              <DialogHeader>
                <DialogTitle>{activeVariantMedia.optionValue} Media</DialogTitle>
                <DialogDescription>Upload and arrange media for this variant.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <input
                  id={`variant-media-upload-${activeVariantMedia.id}`}
                  type="file"
                  multiple
                  accept={productMediaAccept}
                  className="hidden"
                  onChange={(event) => {
                    if (event.target.files) void handleVariantFiles(activeVariantMedia.id, event.target.files)
                    event.target.value = ""
                  }}
                />
                <div
                  role="button"
                  tabIndex={0}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault()
                    void handleVariantFiles(activeVariantMedia.id, event.dataTransfer.files)
                  }}
                  onClick={() => document.getElementById(`variant-media-upload-${activeVariantMedia.id}`)?.click()}
                  className="flex min-h-20 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 text-center transition hover:border-primary hover:bg-primary/5"
                >
                  {uploadingImages > 0 ? <><Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" /><p className="text-sm font-medium">Uploading media…</p><p className="text-sm text-muted-foreground">Your image or video will appear here when ready.</p></> : <><ImagePlus className="mb-3 h-8 w-8 text-muted-foreground" /><p className="text-sm font-medium">Drag and drop variant media</p><p className="text-sm text-muted-foreground">JPG, PNG, WebP, or MP4.</p></>}
                </div>

                {isTouchDevice && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => document.getElementById(`variant-media-upload-${activeVariantMedia.id}`)?.click()}><ImagePlus className="mr-1.5 h-4 w-4" />Upload</Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => setCameraDialog({ open: true, mode: "photo", variantId: activeVariantMedia.id })}><Camera className="mr-1.5 h-4 w-4" />Take photo</Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => setCameraDialog({ open: true, mode: "video", variantId: activeVariantMedia.id })}><Video className="mr-1.5 h-4 w-4" />Record video</Button>
                  </div>
                )}

                {activeVariantMedia.media.length > 0 && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                      {activeVariantMedia.media.map((media, index) => (
                        <div
                          key={media.id}
                          className="cursor-grab overflow-hidden rounded-xl border bg-white shadow-sm active:cursor-grabbing"
                          draggable
                          onDragStart={() => setDraggingVariantMediaId(media.id)}
                          onDragEnd={() => setDraggingVariantMediaId(null)}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={() => {
                            reorderVariantMedia(activeVariantMedia.id, media.id)
                            setDraggingVariantMediaId(null)
                          }}
                        >
                          <div className="relative aspect-[4/3] bg-muted">
                            <MediaPreview src={media.url} name={media.name} mediaType={media.mediaType} className="h-full w-full object-cover" controls={media.mediaType === "video"} />
                            {media.isPrimary && (
                              <span className="absolute left-2 top-2 rounded-full bg-emerald-600 px-2 py-1 text-xs font-medium text-white">
                                Primary
                              </span>
                            )}
                            <div className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full border border-white/60 bg-white/75 px-2 py-1 text-slate-700 shadow-sm backdrop-blur-md">
                              <GripVertical className="h-3.5 w-3.5" />
                              <span className="text-xs font-semibold tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                            </div>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="absolute right-2 top-2 h-8 w-8 rounded-full border border-white/60 bg-white/70 text-slate-700 shadow-sm backdrop-blur-md hover:bg-white/90 hover:text-destructive"
                              aria-label={`Remove ${media.name}`}
                              onClick={() => removeVariantMedia(activeVariantMedia.id, media.id)}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                          <div className="space-y-2 p-3">
                            <p className="truncate text-sm font-medium">{media.name}</p>
                            <div className="relative cursor-auto" draggable={false} onDragStart={(event) => event.stopPropagation()}>
                              <Input
                                id={`variant-media-alt-${media.id}`}
                                value={media.altText}
                                placeholder="Alt Text"
                                className="pr-11"
                                onChange={(event) => updateVariantMediaAltText(activeVariantMedia.id, media.id, event.target.value)}
                                onKeyDown={(event) => {
                                  if (event.key !== "Enter") return
                                  event.preventDefault()
                                  document.getElementById(`variant-media-alt-action-${media.id}`)?.click()
                                }}
                              />
                              <Button
                                id={`variant-media-alt-action-${media.id}`}
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="absolute right-1.5 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                                aria-label={`Add alt text for ${media.name}`}
                                onClick={() => document.getElementById(`variant-media-alt-${media.id}`)?.focus()}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">Drag media cards to arrange their display order. The first item is used as the primary media.</p>
                  </div>
                )}
                <DialogFooter>
                  <Button
                    type="button"
                    onClick={() => {
                      setVariantMediaDialogId(null)
                      setDraggingVariantMediaId(null)
                    }}
                  >
                    Proceed
                  </Button>
                </DialogFooter>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{isEditMode ? "Edit Product" : "Add Product"}</h1>
        </div>
        <div className="hidden items-center gap-2 md:flex">
          <Button type="button" variant="outline" className={actionButtonClass} onClick={navigateBack}>
            Cancel
          </Button>
          <Button type="button" variant="outline" className={actionButtonClass} onClick={() => handleSave("draft")} disabled={isSubmitting || uploadingImages > 0}>
            {submittingMode === "draft" || uploadingImages > 0 ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {uploadingImages > 0 ? `Uploading ${uploadingImages}` : "Save Draft"}
          </Button>
          <Button type="button" className={actionButtonClass} onClick={handlePublishClick} disabled={isSubmitting || uploadingImages > 0}>
            {submittingMode === "publish" || uploadingImages > 0 ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {uploadingImages > 0 ? `Uploading ${uploadingImages}` : isEditMode ? "Update Product" : "Publish"}
          </Button>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <Card className={cardClass}>
            <CardHeader className="pb-3">
              <CardTitle>Basic Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="name">Product Name *</Label>
                    <span className="text-xs text-muted-foreground">{form.name.length}/40</span>
                  </div>
                  <Input
                    id="name"
                    value={form.name}
                    maxLength={40}
                    onChange={(event) => updateForm("name", event.target.value.slice(0, 40))}
                    className={errors.name ? "border-destructive" : ""}
                  />
                  <FieldError name="name" />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="product-details">Product Details</Label>
                    <span className="text-xs text-muted-foreground">{form.productDetails.length}/40</span>
                  </div>
                  <Input
                    id="product-details"
                    value={form.productDetails}
                    maxLength={40}
                    placeholder="A short detail shown with the product"
                    onChange={(event) => updateForm("productDetails", event.target.value.slice(0, 40))}
                  />
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
                      <Checkbox checked={uniqueBarcodePerUnit} onCheckedChange={(checked) => setUniqueBarcodeMode(checked === true)} disabled={isEditMode} />
                      Unique barcode per unit
                    </label>
                    <TooltipProvider delayDuration={200}><Tooltip><TooltipTrigger asChild><button type="button" className="text-slate-400 transition-colors hover:text-slate-700" aria-label="About unique barcodes"><Info className="h-4 w-4" /></button></TooltipTrigger><TooltipContent className="max-w-60">Each physical unit of this product will have its own barcode.</TooltipContent></Tooltip></TooltipProvider>
                  </div>
                  <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
                    <div className="flex w-full items-center gap-2 sm:w-auto">
                      <Label htmlFor="unit" className="whitespace-nowrap">Unit</Label>
                      <Select value={form.unit} onValueChange={handleUnitChange} disabled={isEditMode}>
                        <SelectTrigger id="unit" className="w-full sm:w-40"><SelectValue placeholder="Select unit" /></SelectTrigger>
                        <SelectContent>
                          {unitOptions.map((option) => (
                            <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3"><Label>Short Description</Label><span className="text-xs text-muted-foreground">Up to 10,000 characters</span></div>
                <RichTextEditor
                  value={form.shortDescription}
                  onChange={(value) => updateForm("shortDescription", value)}
                  maxLength={PRODUCT_DESCRIPTION_MAX_LENGTH}
                  editorClassName="min-h-28 max-h-72 overflow-y-auto"
                  aria-label="Product short description"
                />
                <FieldError name="shortDescription" />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3"><Label>Description</Label><span className="text-xs text-muted-foreground">Up to 10,000 characters</span></div>
                <RichTextEditor
                  value={form.description}
                  onChange={(value) => updateForm("description", value)}
                  maxLength={PRODUCT_DESCRIPTION_MAX_LENGTH}
                  editorClassName="min-h-36 max-h-96 overflow-y-auto"
                  aria-label="Product description"
                />
                <FieldError name="description" />
              </div>
            </CardContent>
          </Card>

          <Card className={cardClass}>
            <CardHeader className="pb-3">
              <CardTitle>Default Media</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={productMediaAccept}
                className="hidden"
                onChange={(event) => event.target.files && handleFiles(event.target.files)}
              />
              <div
                role="button"
                tabIndex={0}
                onDragOver={(event) => event.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-20 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 text-center transition hover:border-primary hover:bg-primary/5"
              >
                {uploadingImages > 0 ? <><Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" /><p className="text-sm font-medium">Uploading media…</p><p className="text-sm text-muted-foreground">Your image or video will appear here when ready.</p></> : <><ImagePlus className="mb-3 h-8 w-8 text-muted-foreground" /><p className="text-sm font-medium">Drag and drop product media</p><p className="text-sm text-muted-foreground">JPG, PNG, WebP, or MP4.</p></>}
              </div>

              {isTouchDevice && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}><ImagePlus className="mr-1.5 h-4 w-4" />Upload</Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setCameraDialog({ open: true, mode: "photo", variantId: null })}><Camera className="mr-1.5 h-4 w-4" />Take photo</Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setCameraDialog({ open: true, mode: "video", variantId: null })}><Video className="mr-1.5 h-4 w-4" />Record video</Button>
                </div>
              )}

              {images.length > 0 && (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                    {images.map((image, index) => (
                      <div
                        key={image.id}
                        className="cursor-grab overflow-hidden rounded-xl border bg-white shadow-sm active:cursor-grabbing"
                        draggable
                        onDragStart={() => setDraggingImageId(image.id)}
                        onDragEnd={() => setDraggingImageId(null)}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={() => {
                          reorderImage(image.id)
                          setDraggingImageId(null)
                        }}
                      >
                        <div className="relative aspect-[4/3] bg-muted">
                          <MediaPreview src={image.url} name={image.name} mediaType={image.mediaType} className="h-full w-full object-cover" controls={image.mediaType === "video"} />
                          {image.isPrimary && (
                            <span className="absolute left-2 top-2 rounded-full bg-emerald-600 px-2 py-1 text-xs font-medium text-white">
                              Primary
                            </span>
                          )}
                          <div className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full border border-white/60 bg-white/75 px-2 py-1 text-slate-700 shadow-sm backdrop-blur-md">
                            <GripVertical className="h-3.5 w-3.5" />
                            <span className="text-xs font-semibold tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                          </div>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="absolute right-2 top-2 h-8 w-8 rounded-full border border-white/60 bg-white/70 text-slate-700 shadow-sm backdrop-blur-md hover:bg-white/90 hover:text-destructive"
                            aria-label={`Remove ${image.name}`}
                            onClick={() => removeImage(image.id)}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                        <div className="space-y-2 p-3">
                          <p className="truncate text-sm font-medium">{image.name}</p>
                          <div className="relative cursor-auto" draggable={false} onDragStart={(event) => event.stopPropagation()}>
                            <Input
                              id={`media-alt-${image.id}`}
                              value={image.altText}
                              placeholder="Alt Text"
                              className="pr-11"
                              onChange={(event) => updateImageAltText(image.id, event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key !== "Enter") return
                                event.preventDefault()
                                document.getElementById(`media-alt-action-${image.id}`)?.click()
                              }}
                            />
                            <Button
                              id={`media-alt-action-${image.id}`}
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="absolute right-1.5 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                              aria-label={`Add alt text for ${image.name}`}
                              onClick={() => document.getElementById(`media-alt-${image.id}`)?.focus()}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">Drag media cards to arrange their display order. The first item is used as the primary media.</p>
                </div>
              )}
            </CardContent>
          </Card>

          {!isEditMode && <Card className={cardClass}>
            <CardContent className="flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
              <Label>Does this product have variants?</Label>
              <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-2">
                <Button
                  type="button"
                  variant={!enableVariants ? "default" : "outline"}
                  aria-pressed={!enableVariants}
                  onClick={() => setEnableVariants(false)}
                >
                  No
                </Button>
                <Button
                  type="button"
                  variant={enableVariants ? "default" : "outline"}
                  aria-pressed={enableVariants}
                  onClick={() => setEnableVariants(true)}
                >
                  Yes
                </Button>
              </div>
            </CardContent>
          </Card>}

          {!enableVariants && (
            <>
              <Card className={cardClass}>
                <CardHeader className="pb-3">
                  <CardTitle>Pricing & Inventory</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
                  <div className="space-y-2 xl:col-span-2">
                    <Label htmlFor="sku">SKU</Label>
                    <Input
                      id="sku"
                      value={form.sku}
placeholder="SKU"
                      onChange={(event) => { debounceSkuCheck(event.target.value, "sku", isEditMode ? variants[0]?.id : undefined); updateForm("sku", event.target.value) }}
                      onBlur={(event) => void validateSkuField(event.target.value, "sku", isEditMode ? variants[0]?.id : undefined)}
                      aria-invalid={Boolean(skuChecks.sku?.error)}
                      aria-describedby="sku-feedback"
                    />
                    <p id="sku-feedback" aria-live="polite" className={`text-xs ${skuChecks.sku?.error ? "text-destructive" : "text-muted-foreground"}`}>
                      {skuChecks.sku?.checking ? "Checking SKU…" : skuChecks.sku?.error}
                    </p>
                    <FieldError name="variants" />
                  </div>
                  <div className="space-y-2 xl:col-span-2">
                    <Label htmlFor="compare-at-price">Original price</Label>
                    <Input
                      id="compare-at-price"
                      type="number"
                      step="0.01"
                      value={form.discountPrice || ""}
                      onChange={(event) => updateForm("discountPrice", Number.parseFloat(event.target.value) || 0)}
                    />
                  </div>
                  <div className="space-y-2 xl:col-span-2">
                    <Label htmlFor="selling-price">Selling price *</Label>
                    <Input
                      id="selling-price"
                      type="number"
                      step="0.01"
                      value={form.sellingPrice || ""}
                      onChange={(event) => updateForm("sellingPrice", Number.parseFloat(event.target.value) || 0)}
                      className={errors.sellingPrice ? "border-destructive" : ""}
                    />
                    <FieldError name="sellingPrice" />
                  </div>
                  <div className="space-y-2 xl:col-span-2">
                    <div className="flex items-center gap-1.5">
                      <Label htmlFor="cost-price">Cost</Label>
                      <TooltipProvider delayDuration={200}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button type="button" className="text-slate-400 transition-colors hover:text-slate-700" aria-label="About cost visibility">
                              <Info className="h-4 w-4" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-60">This will only be visible to you, not customers.</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </div>
                    <Input
                      id="cost-price"
                      type="number"
                      step="0.01"
                      value={form.costPrice || ""}
                      onChange={(event) => updateForm("costPrice", Number.parseFloat(event.target.value) || 0)}
                    />
                  </div>
                  <div className="space-y-2 xl:col-span-2">
                    <Label htmlFor="stock-quantity">Stock quantity</Label>
                    <Input
                      id="stock-quantity"
                      type="number"
                      step="0.01"
                      value={isEditMode ? form.currentStock : form.currentStock || ""}
                      placeholder={unitPlaceholder(form.unit)}
                      onChange={(event) => updateForm("currentStock", Number.parseFloat(event.target.value) || 0)}
                      className={errors.currentStock ? "border-destructive" : ""}
                      disabled={isEditMode}
                    />
                    {isEditMode && <p className="text-xs text-muted-foreground">Manage stock from the Inventory section.</p>}
                    <FieldError name="currentStock" />
                  </div>
                  <div className="space-y-2 xl:col-span-2">
                    <Label htmlFor="low-stock-alert">Low stock alert quantity</Label>
                    <Input
                      id="low-stock-alert"
                      type="number"
                      value={form.minStockLevel || ""}
                      placeholder={unitPlaceholder(form.unit)}
                      onChange={(event) => updateForm("minStockLevel", Number.parseInt(event.target.value) || 0)}
                    />
                  </div>
                </CardContent>
              </Card>
            </>
          )}

          {enableVariants && (
            <Card className={cardClass}>
              <CardHeader className="pb-3">
              <CardTitle>Variants</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
                {!isEditMode && (variants.length > 0 && !editingVariantOptions ? (
                  <div className="flex flex-col items-center justify-between gap-3 rounded-xl border bg-slate-50/60 p-3 sm:flex-row">
                    <p className="text-sm font-medium">Options are set.</p>
                    <p className="text-sm text-muted-foreground">Edit options to change variant names and regenerate.</p>
                    <Button type="button" variant="outline" onClick={() => setEditingVariantOptions(true)}>
                      <Pencil className="h-4 w-4" />
                      Edit Options
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {variantOptions.map((option, index) => (
                      <div key={option.id} className="grid gap-3 rounded-xl border bg-slate-50/60 p-3 md:grid-cols-[1fr_2fr_auto]">
                        <div className="space-y-2">
                          <Label htmlFor={`option-name-${option.id}`}>Option Name</Label>
                          <Input
                            id={`option-name-${option.id}`}
                            value={option.name}
                            onChange={(event) => updateVariantOption(option.id, "name", event.target.value)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor={`option-values-${option.id}`}>Option Values</Label>
                          <Input
                            id={`option-values-${option.id}`}
                            value={option.values}
                            onChange={(event) => updateVariantOption(option.id, "values", event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key !== "Enter") return
                              event.preventDefault()
                              generateVariants()
                            }}
                          />
                        </div>
                        <div className="flex items-end">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            aria-label="Remove option"
                            onClick={() => removeVariantOption(option.id)}
                            disabled={variantOptions.length === 1}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" onClick={addVariantOption}>
                        Add Option
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="border-primary/30 bg-primary/10 text-primary hover:bg-primary/15"
                        onClick={generateVariants}
                      >
                        Generate Variants
                      </Button>
                    </div>
                  </div>
                ))}
                <FieldError name="variants" />
                {variants.length > 0 && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-slate-50/70 px-3 py-2.5">
                      <p className="text-sm font-medium">{variants.length} generated variant{variants.length === 1 ? "" : "s"}</p>
                    </div>
                    <div className="overflow-x-auto rounded-xl border">
                      <div className="min-w-[1054px]">
                        <div className="grid grid-cols-[72px_100px_200px_repeat(3,105px)_repeat(2,110px)] items-center gap-3 border-b bg-slate-50 px-4 py-3 text-xs font-medium text-muted-foreground">
                          <span>Image</span>
                          <span>Variant</span>
                          <span>SKU</span>
                          <span>Original price</span>
                          <span>Selling price</span>
                          <span>Cost</span>
                          <span>Stock</span>
                          <span>Low alert</span>
                        </div>
                        {variants.map((variant) => (
                          <div key={variant.id} className="grid grid-cols-[72px_100px_200px_repeat(3,105px)_repeat(2,110px)] items-center gap-3 border-b px-4 py-3 last:border-b-0">
                            <div className="relative h-16 w-16 overflow-hidden rounded-md border bg-slate-50">
                              {variant.image ? <MediaPreview src={variant.image} name={variant.optionValue} mediaType={variant.mediaType} className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center"><ImagePlus className="h-5 w-5 text-muted-foreground" /></div>}
                              {variant.media.length > 1 && <span className="absolute bottom-1 left-1 rounded-full bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">{variant.media.length}</span>}
                              <Button type="button" size="icon" variant="ghost" className="absolute right-1 top-1 h-7 w-7 rounded-full border border-white/60 bg-white/75 text-slate-700 shadow-sm backdrop-blur-md hover:bg-white/90" aria-label={`Edit media for ${variant.optionValue}`} onClick={() => setVariantMediaDialogId(variant.id)}><Pencil className="h-3.5 w-3.5" /></Button>
                            </div>
                            <p className="truncate text-sm font-semibold">{variant.optionValue}</p>
                            <div className="space-y-1">
                              <Input value={variant.sku} placeholder="SKU" onChange={(event) => { debounceSkuCheck(event.target.value, variant.id, isEditMode ? variant.id : undefined); updateVariant(variant.id, "sku", event.target.value) }} onBlur={(event) => void validateSkuField(event.target.value, variant.id, isEditMode ? variant.id : undefined)} aria-invalid={Boolean(skuChecks[variant.id]?.error)} aria-describedby={`sku-feedback-${variant.id}`} />
                              <p id={`sku-feedback-${variant.id}`} aria-live="polite" className={`text-xs ${skuChecks[variant.id]?.error ? "text-destructive" : "text-muted-foreground"}`}>
                                {skuChecks[variant.id]?.checking ? "Checking SKU…" : skuChecks[variant.id]?.error}
                              </p>
                            </div>
                            <Input type="number" step="0.01" value={variant.compareAtPrice || ""} onChange={(event) => updateVariant(variant.id, "compareAtPrice", Number.parseFloat(event.target.value) || 0)} />
                            <Input type="number" step="0.01" value={variant.price || ""} onChange={(event) => updateVariant(variant.id, "price", Number.parseFloat(event.target.value) || 0)} />
                            <Input type="number" step="0.01" value={variant.costPrice || ""} onChange={(event) => updateVariant(variant.id, "costPrice", Number.parseFloat(event.target.value) || 0)} />
                            <Input type="number" step="0.01" value={isEditMode ? variant.stock : variant.stock || ""} placeholder={unitPlaceholder(form.unit)} onChange={(event) => updateVariant(variant.id, "stock", Number.parseFloat(event.target.value) || 0)} disabled={isEditMode} title={isEditMode ? "Manage stock from the Inventory section" : undefined} />
                            <Input type="number" value={variant.lowStockAlert || ""} placeholder={unitPlaceholder(form.unit)} onChange={(event) => updateVariant(variant.id, "lowStockAlert", Number.parseInt(event.target.value) || 0)} />
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          <Card className={cardClass}>
            <CardHeader className="pb-3">
              <CardTitle>Shipping Details</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="space-y-2">
                <Label htmlFor="weight">Weight</Label>
                <Input id="weight" type="number" min="0" step="0.01" value={form.weight || ""} placeholder="Grams" onChange={(event) => updateForm("weight", Number.parseFloat(event.target.value) || 0)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="length">Length</Label>
                <Input id="length" type="number" min="0" step="0.01" value={form.length || ""} placeholder="Centimetres (cm)" onChange={(event) => updateForm("length", Number.parseFloat(event.target.value) || 0)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="width">Width</Label>
                <Input id="width" type="number" min="0" step="0.01" value={form.width || ""} placeholder="Centimetres (cm)" onChange={(event) => updateForm("width", Number.parseFloat(event.target.value) || 0)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="height">Height</Label>
                <Input id="height" type="number" min="0" step="0.01" value={form.height || ""} placeholder="Centimetres (cm)" onChange={(event) => updateForm("height", Number.parseFloat(event.target.value) || 0)} />
              </div>
              <p className="text-xs text-muted-foreground sm:col-span-2 xl:col-span-4">Shipping details apply to every variant of this product.</p>
            </CardContent>
          </Card>

          <Card className={cardClass}>
            <Accordion type="single" collapsible defaultValue="seo">
              <AccordionItem value="seo" className="border-0">
                <AccordionTrigger className="px-6 py-5 text-base font-semibold hover:no-underline">SEO</AccordionTrigger>
                <AccordionContent className="px-6 pb-6">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="meta-title">Meta Title</Label>
                      <Input
                        id="meta-title"
                        value={form.metaTitle}
                        onChange={(event) => {
                          setIsMetaTitleCustomized(true)
                          updateForm("metaTitle", event.target.value)
                        }}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="focus-keywords">Focus Keywords</Label>
                      <Input
                        id="focus-keywords"
                        value={form.focusKeywords}
                        placeholder="e.g. pearl necklace, bridal jewellery"
                        onChange={(event) => updateForm("focusKeywords", event.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">Separate keywords with commas.</p>
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="meta-description">Meta Description</Label>
                      <Textarea
                        id="meta-description"
                        value={form.metaDescription}
                        onChange={(event) => updateForm("metaDescription", event.target.value)}
                        rows={3}
                      />
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </Card>

        </div>
        <aside className="space-y-5">
          <Card className={cardClass}>
            <CardHeader className="pb-3">
              <CardTitle>Product Status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Select value={form.status} onValueChange={(value) => updateForm("status", value)}>
                <SelectTrigger className="border-slate-300 bg-white shadow-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="draft">Drafted</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="out_of_stock">Out of Stock</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          <Card className={cardClass}>
            <CardHeader className="pb-3">
              <CardTitle>GST Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="hsn">HSN</Label>
                <Input
                  id="hsn"
                  value={form.HSN}
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="6-digit code"
                  onChange={(event) => updateForm("HSN", event.target.value.replace(/\D/g, "").slice(0, 6))}
                  className={errors.HSN ? "border-destructive" : ""}
                  aria-describedby={errors.HSN ? "hsn-error" : undefined}
                />
                <FieldError name="HSN" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="gst">GST rate</Label>
                <Select value={form.gstId || "none"} onValueChange={(value) => updateForm("gstId", value === "none" ? "" : value)} disabled={gstsLoading}>
                  <SelectTrigger id="gst" className="border-slate-300 bg-white shadow-sm">
                    <SelectValue placeholder={gstsLoading ? "Loading GST rates…" : "Select GST rate"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No GST rate</SelectItem>
                    {gsts.map((gst) => <SelectItem key={gst.id} value={gst.id}>{gst.name} ({gst.gstPercentage}%)</SelectItem>)}
                  </SelectContent>
                </Select>
                {gstsError ? <p className="text-xs text-destructive">{gstsError}</p> : gstsPage < gstsPages ? (
                  <Button type="button" variant="link" className="h-auto px-0 text-xs" onClick={() => void loadGsts(gstsPage + 1, true)} disabled={gstsLoadingMore}>
                    {gstsLoadingMore ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
                    {gstsLoadingMore ? "Loading more GST rates…" : "Load more GST rates"}
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card className={cardClass}>
            <CardHeader className="pb-3">
              <CardTitle>Product Organization</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="space-y-2">
                <Label htmlFor="category">Categories</Label>
                <Popover open={subcategoryPickerOpen} onOpenChange={(open) => {
                    setSubcategoryPickerOpen(open)
                    if (open) {
                      setPendingCategoryIds(form.categoryIds)
                      setPendingSubCategoryIds(form.subCategoryIds)
                    }
                  }}>
                  <PopoverTrigger asChild>
                    <Button id="category" type="button" variant="outline" role="combobox" className="w-full justify-between border-slate-300 bg-white font-normal shadow-sm hover:bg-slate-50" disabled={categoriesLoading}>
                      {form.categoryIds.length || form.subCategoryIds.length
                        ? `${form.categoryIds.length} ${form.categoryIds.length === 1 ? "category" : "categories"}, ${form.subCategoryIds.length} ${form.subCategoryIds.length === 1 ? "subcategory" : "subcategories"}`
                        : "Select categories or subcategories"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[min(420px,calc(100vw-2rem))] border-slate-300 bg-white p-0 shadow-lg">
                    <div className="border-b border-slate-200 p-2">
                      <Input
                        value={subcategorySearch}
                        onChange={(event) => setSubcategorySearch(event.target.value)}
                        placeholder="Search categories or subcategories"
                        className="h-9 border-slate-300 shadow-none"
                      />
                    </div>
                    <div className="max-h-72 overflow-y-auto">
                      {visibleCategoryGroups.map((category, index) => (
                        <div key={category.id} className={index ? "border-t border-slate-200" : ""}>
                          <label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold hover:bg-slate-50">
                            <Checkbox checked={pendingCategoryIds.includes(category.id)} onCheckedChange={() => togglePendingCategory(category.id)} />
                            {category.name}
                          </label>
                          {category.subcategories.length ? (
                            <div className="pb-2 pl-9">
                              {category.subcategories.map((subcategory) => (
                                <label key={subcategory.id} className="flex cursor-pointer items-center gap-2 py-1.5 pr-3 text-sm hover:bg-slate-50">
                                  <Checkbox checked={pendingSubCategoryIds.includes(subcategory.id)} onCheckedChange={() => togglePendingSubcategory(subcategory)} />
                                  {subcategory.name}
                                </label>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ))}
                      {!categoriesLoading && visibleCategoryGroups.length === 0 && <p className="px-3 py-2 text-sm text-muted-foreground">No categories or subcategories found.</p>}
                    </div>
                    <div className="sticky bottom-0 flex gap-2 border-t border-slate-200 bg-white p-2">
                      <Button type="button" size="sm" className="flex-1" disabled={!pendingCategoryIds.length && !pendingSubCategoryIds.length} onClick={applySelectedCategories}>
                        Add selected{pendingCategoryIds.length || pendingSubCategoryIds.length ? ` (${pendingCategoryIds.length + pendingSubCategoryIds.length})` : ""}
                      </Button>
                    </div>
                  </PopoverContent>
                </Popover>
                {categoriesError && <p className="text-xs font-medium text-destructive">{categoriesError}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="tag">Tags{form.tagIds.length ? ` (${form.tagIds.length} selected)` : ""}</Label>
                <Popover open={tagPickerOpen} onOpenChange={setTagPickerOpen}>
                  <PopoverTrigger asChild>
                    <Button id="tag" type="button" variant="outline" role="combobox" className="w-full justify-between border-slate-300 bg-white font-normal shadow-sm hover:bg-slate-50" disabled={tagsLoading}>
                      {form.tagIds.length ? `${form.tagIds.length} tag${form.tagIds.length === 1 ? "" : "s"} selected` : "Select one or more tags"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[min(360px,calc(100vw-2rem))] border-slate-300 bg-white p-0 shadow-lg">
                    <div className="max-h-60 overflow-y-auto p-1">
                      {tags.map((tag) => (
                        <label key={tag.id} className="flex cursor-pointer items-center gap-2 rounded-sm px-3 py-2 text-sm hover:bg-accent">
                          <Checkbox checked={form.tagIds.includes(tag.id)} onCheckedChange={() => toggleTag(tag.id)} />
                          {tag.name}
                        </label>
                      ))}
                      {!tagsLoading && tags.length === 0 && <p className="px-3 py-2 text-sm text-muted-foreground">No tags found.</p>}
                    </div>
                    <div className="sticky bottom-0 flex gap-2 border-t bg-popover p-2">
                      <Button type="button" size="sm" className="flex-1" onClick={() => setTagPickerOpen(false)}>
                        Add selected tags
                      </Button>
                    </div>
                  </PopoverContent>
                </Popover>
                {tagsError && <p className="text-xs font-medium text-destructive">{tagsError}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="collection">Collections{form.collectionIds.length ? ` (${form.collectionIds.length} selected)` : ""}</Label>
                <Popover open={collectionPickerOpen} onOpenChange={setCollectionPickerOpen}>
                  <PopoverTrigger asChild>
                    <Button id="collection" type="button" variant="outline" role="combobox" className="w-full justify-between border-slate-300 bg-white font-normal shadow-sm hover:bg-slate-50" disabled={collectionsLoading}>
                      {form.collectionIds.length ? `${form.collectionIds.length} collection${form.collectionIds.length === 1 ? "" : "s"} selected` : "Select one or more collections"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[min(360px,calc(100vw-2rem))] border-slate-300 bg-white p-0 shadow-lg">
                    <div className="max-h-60 overflow-y-auto p-1">
                      {collections.map((collection) => (
                        <label key={collection.id} className="flex cursor-pointer items-center gap-2 rounded-sm px-3 py-2 text-sm hover:bg-accent">
                          <Checkbox checked={form.collectionIds.includes(collection.id)} onCheckedChange={() => toggleCollection(collection.id)} />
                          {collection.name}
                        </label>
                      ))}
                      {!collectionsLoading && collections.length === 0 && <p className="px-3 py-2 text-sm text-muted-foreground">No collections found.</p>}
                    </div>
                    <div className="sticky bottom-0 flex gap-2 border-t bg-popover p-2">
                      <Button type="button" size="sm" className="flex-1" onClick={() => setCollectionPickerOpen(false)}>
                        Add selected collections
                      </Button>
                    </div>
                  </PopoverContent>
                </Popover>
                {collectionsError && <p className="text-xs font-medium text-destructive">{collectionsError}</p>}
              </div>
            </CardContent>
          </Card>

          <Card
            id="product-sales-channels"
            className={`${cardClass} ${errors.salesChannels ? "border-destructive" : ""}`}
          >
            <CardHeader className="pb-3">
              <CardTitle>Sales Channels</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center justify-between rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium shadow-sm">
                  Website
                  <Checkbox checked={form.showOnWebsite} onCheckedChange={(checked) => updateForm("showOnWebsite", checked === true)} />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium shadow-sm">
                  Offline
                  <Checkbox checked={form.showInPos} onCheckedChange={(checked) => updateForm("showInPos", checked === true)} />
                </label>
              </div>
              <FieldError name="salesChannels" />
            </CardContent>
          </Card>

        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-white/95 p-3 shadow-lg backdrop-blur md:hidden">
        <div className="grid grid-cols-3 gap-2">
          <Button type="button" variant="outline" className={actionButtonClass} onClick={navigateBack}>
            Cancel
          </Button>
          <Button type="button" variant="outline" className={actionButtonClass} onClick={() => handleSave("draft")} disabled={isSubmitting || uploadingImages > 0}>
            {submittingMode === "draft" ? "Saving" : "Draft"}
          </Button>
          <Button type="button" className={actionButtonClass} onClick={handlePublishClick} disabled={isSubmitting || uploadingImages > 0}>
            {submittingMode === "publish" ? "Publishing" : isEditMode ? "Update" : "Publish"}
          </Button>
        </div>
      </div>
    </form>
  )
}
