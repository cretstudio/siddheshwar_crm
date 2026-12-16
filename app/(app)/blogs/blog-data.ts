export type BlogStatus = "ACTIVE" | "INACTIVE"

export interface RelatedProduct {
  id: string
  name: string
  image?: string
}

export interface Blog {
  id: string
  title: string
  slug: string
  shortDescription: string
  metaTitle: string
  metaDescription: string
  coverImage: string
  mediaIds: string[]
  imageUrls: string[]
  content: string
  relatedProducts: RelatedProduct[]
  publishDate: string
  isActive: boolean
}

export interface ApiBlog {
  id?: string
  title?: string
  subtitle?: string
  description?: string
  metaTitle?: string | null
  metaDescription?: string | null
  content?: string
  publishDate?: string | null
  status?: BlogStatus
  isActive?: boolean
  coverImage?: string
  image?: string
  mediaId?: string | null
  mediaIds?: string[]
  images?: Array<{ id?: string; mediaId?: string; publicUrl?: string; imageUrl?: string; isThumbnail?: boolean; sortOrder?: number }>
  productId?: string | null
  slug?: string
  product?: {
    id?: string
    name?: string
  } | null
}

export const normalizeApiBlog = (blog: ApiBlog): Blog => {
  const images = [...(blog.images || [])]
    .sort((first, second) => (first.sortOrder || 0) - (second.sortOrder || 0))
  const imageUrls = images
    .map((image) => image.publicUrl || image.imageUrl || "")
    .filter(Boolean)
  const coverImage = blog.image || blog.coverImage || imageUrls[0] || ""
  const mediaIds = [
    ...(Array.isArray(blog.mediaIds) ? blog.mediaIds : []),
    ...(images.map((image) => image.mediaId || image.id || "")),
    blog.mediaId || "",
  ].filter((id, index, all): id is string => Boolean(id) && all.indexOf(id) === index)
  const status = (blog.status || "").toUpperCase()
  const isActive = typeof blog.isActive === "boolean" ? blog.isActive : status === "PUBLISHED"

  return {
  id: blog.id || "",
  title: blog.title || "Untitled blog",
  slug: blog.slug || "",
  shortDescription: blog.subtitle || blog.description || "",
  metaTitle: blog.metaTitle || "",
  metaDescription: blog.metaDescription || "",
  coverImage,
  mediaIds,
  imageUrls: imageUrls.length ? imageUrls : coverImage ? [coverImage] : [],
  content: blog.content || "",
  relatedProducts: blog.product?.id
    ? [{ id: blog.product.id, name: blog.product.name || "Related product" }]
    : [],
  publishDate: blog.publishDate || "",
  isActive,
  }
}

const storageKey = "admin_blogs_v1"

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

export const createBlogId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `blog-${Date.now()}-${Math.random().toString(36).slice(2)}`

export const seedBlogs: Blog[] = [
  {
    id: "blog-1001",
    title: "How to Choose Fresh Grocery Staples",
    slug: "how-to-choose-fresh-grocery-staples",
    shortDescription: "A simple guide for selecting everyday grocery staples with better freshness and shelf life.",
    metaTitle: "How to Choose Fresh Grocery Staples",
    metaDescription: "Learn how to select fresh everyday grocery staples for better quality and shelf life.",
    coverImage: "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=80",
    mediaIds: [],
    imageUrls: ["https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=80"],
    content:
      "<p>Choosing fresh grocery staples starts with checking packaging, color, aroma, and storage dates. For grains, look for clean sealed bags. For oils and spices, prefer airtight containers and recent packing dates.</p><p>Small checks before purchase help customers avoid waste and improve their cooking experience.</p>",
    relatedProducts: [
      { id: "prd-rice", name: "Premium Rice 5kg", image: "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=120&q=80" },
    ],
    publishDate: "2026-06-12",
    isActive: true,
  },
  {
    id: "blog-1002",
    title: "Storage Tips for Tea, Spices, and Dry Fruits",
    slug: "storage-tips-for-tea-spices-and-dry-fruits",
    shortDescription: "Keep pantry items fresh longer with practical storage habits.",
    metaTitle: "Storage Tips for Tea, Spices, and Dry Fruits",
    metaDescription: "Practical storage tips to keep tea, spices, and dry fruits fresh for longer.",
    coverImage: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=1200&q=80",
    mediaIds: [],
    imageUrls: ["https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=1200&q=80"],
    content:
      "<p>Tea, spices, and dry fruits retain quality longer when stored away from light, moisture, and heat. Use clean airtight jars and label purchase dates for easy rotation.</p>",
    relatedProducts: [],
    publishDate: "",
    isActive: false,
  },
]

export const statusLabel = (isActive: boolean) => (isActive ? "Active" : "Inactive")

export const statusClassName = (isActive: boolean) =>
  isActive ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-600"
