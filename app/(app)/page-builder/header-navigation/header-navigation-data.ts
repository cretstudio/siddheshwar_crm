export type HeaderNavigationType = "CATEGORY" | "COLLECTION" | "CUSTOM"

export const HEADER_NAVIGATION_TYPE_OPTIONS: {
  value: HeaderNavigationType
  label: string
}[] = [
  { value: "CATEGORY", label: "Category" },
  { value: "COLLECTION", label: "Collection" },
  { value: "CUSTOM", label: "Custom" },
]

export const headerNavigationTypeLabel = (type: HeaderNavigationType) =>
  HEADER_NAVIGATION_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type

export type HeaderNavigationSource = {
  id: string
  name: string
  slug: string
  status?: string
}

export type HeaderNavigationItem = {
  id: string
  type: HeaderNavigationType
  categoryId: string | null
  collectionId: string | null
  label: string | null
  imageUrl: string | null
  customUrl: string | null
  resolvedLabel: string | null
  resolvedUrl: string | null
  resolvedImageUrl: string | null
  displayOrder: number
  isVisible: boolean
  openInNewTab: boolean
  createdAt: string
  updatedAt: string
  createdBy?: { id: string; fullName?: string } | null
  updatedBy?: { id: string; fullName?: string } | null
  category?: HeaderNavigationSource | null
  collection?: HeaderNavigationSource | null
}

export type HeaderNavigationListResponse = {
  message: string
  data: HeaderNavigationItem[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export type HeaderNavigationDetailResponse = {
  message: string
  navigationItem: HeaderNavigationItem
}

export type HeaderNavigationMutationResponse = {
  message: string
  navigationItem: HeaderNavigationItem
}