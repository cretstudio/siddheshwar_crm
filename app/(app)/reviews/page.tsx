"use client"

import { useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  ImageIcon,
  Loader2,
  MessageSquare,
  MoreHorizontal,
  Package,
  Search,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UserRound,
  X,
  ZoomIn,
} from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { useToast } from "@/hooks/use-toast"
import { useFilterPrefs } from "@/hooks/use-filter-prefs"
import { apiCall, useApi } from "@/hooks/use-api"
import { API_ROUTES } from "@/lib/api-routes"
import { formatAdminPhone } from "@/lib/admin-phone-display"
import { formatDisplayDate } from "@/lib/date"
import { TablePagination } from "@/components/table-pagination"

type ReviewStatus = "PENDING" | "APPROVED" | "REJECTED"

interface Review {
  id: string
  customerName: string
  customerAvatar: string
  productName: string
  productImage: string
  rating: number
  review: string
  reviewImages: string[]
  mediaIds?: string[]
  status: ReviewStatus
  submittedAt: string
  updatedAt?: string | null
  approvedAt: string | null
  rejectedAt: string | null
  deletedAt?: string | null
  isDeleted?: boolean
  customerId?: string
  productId?: string
  updatedById?: string | null
  repliedById?: string | null
  deletedById?: string | null
  rejectionReason?: string
  reply?: string | null
  repliedAt?: string | null
  customerEmail?: string
  customerPhone?: string
  updatedBy?: { fullName?: string; email?: string; phone?: string } | null
  repliedBy?: { fullName?: string; email?: string; phone?: string } | null
  deletedBy?: { fullName?: string; email?: string; phone?: string } | null
}

interface ApiReview {
  id: string
  review?: string
  rating?: number
  images?: string[]
  mediaIds?: string[]
  status?: ReviewStatus
  rejectionReason?: string | null
  reply?: string | null
  repliedAt?: string | null
  submittedAt?: string
  approvedAt?: string | null
  rejectedAt?: string | null
  createdAt?: string
  updatedAt?: string | null
  deletedAt?: string | null
  isDeleted?: boolean
  customerId?: string
  productId?: string
  updatedById?: string | null
  repliedById?: string | null
  deletedById?: string | null
  customer?: { id?: string; fullName?: string; email?: string | null; phone?: string | null } | null
  product?: { id?: string; name?: string } | null
  updatedBy?: { id?: string; fullName?: string; email?: string; phone?: string } | null
  repliedBy?: { id?: string; fullName?: string; email?: string; phone?: string } | null
  deletedBy?: { id?: string; fullName?: string; email?: string; phone?: string } | null
}

interface ReviewsResponse {
  reviews?: ApiReview[]
  counts?: { pendingApprovalCount?: number; approvedCount?: number; rejectedCount?: number }
  total?: number
  pages?: number
  currentPage?: number
  itemPerPage?: number
}

interface ReviewDetailResponse {
  message?: string
  review?: ApiReview
  data?: ApiReview
}

interface DeleteReviewResponse {
  message?: string
}

interface BulkReviewActionResponse {
  message?: string
  updatedCount?: number
}

const normalizeReview = (review: ApiReview): Review => ({
  id: review.id,
  customerName: review.customer?.fullName || "Unknown customer",
  customerAvatar: "",
  customerEmail: review.customer?.email || "",
  customerPhone: review.customer?.phone || "",
  productName: review.product?.name || "Unknown product",
  productImage: "",
  rating: Number(review.rating || 0),
  review: review.review || "",
  reviewImages: review.images || [],
  mediaIds: review.mediaIds || [],
  status: review.status || "PENDING",
  rejectionReason: review.rejectionReason || "",
  reply: review.reply || null,
  repliedAt: review.repliedAt || null,
  submittedAt: review.submittedAt || review.createdAt || "",
  updatedAt: review.updatedAt || null,
  approvedAt: review.approvedAt || null,
  rejectedAt: review.rejectedAt || null,
  deletedAt: review.deletedAt || null,
  isDeleted: review.isDeleted || false,
  customerId: review.customerId || review.customer?.id || "",
  productId: review.productId || review.product?.id || "",
  updatedBy: review.updatedBy,
  repliedBy: review.repliedBy,
  deletedBy: review.deletedBy,
})

const initialReviews: Review[] = [
  {
    id: "rev-1001",
    customerName: "Aarav Mehta",
    customerAvatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=96&q=80",
    productName: "Premium Basmati Rice 5kg",
    productImage: "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=120&q=80",
    rating: 5,
    review:
      "Excellent rice quality. The grains are long, fragrant, and cooked evenly. Packaging arrived clean and sealed.",
    reviewImages: [
      "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=900&q=80",
      "https://images.unsplash.com/photo-1536304929831-ee1ca9d44906?auto=format&fit=crop&w=900&q=80",
    ],
    status: "PENDING",
    submittedAt: "2026-06-16T10:35:00.000Z",
    approvedAt: null,
    rejectedAt: null,
  },
  {
    id: "rev-1002",
    customerName: "Priya Nair",
    customerAvatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=96&q=80",
    productName: "Cold Pressed Coconut Oil",
    productImage: "https://images.unsplash.com/photo-1621506289937-a8e4df240d0b?auto=format&fit=crop&w=120&q=80",
    rating: 4,
    review: "Good aroma and texture. I would prefer a better cap seal, but the product itself is very good.",
    reviewImages: [],
    status: "APPROVED",
    submittedAt: "2026-06-14T16:20:00.000Z",
    approvedAt: "2026-06-15T09:10:00.000Z",
    rejectedAt: null,
  },
  {
    id: "rev-1003",
    customerName: "Kabir Sharma",
    customerAvatar: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=96&q=80",
    productName: "Organic Turmeric Powder",
    productImage: "https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=120&q=80",
    rating: 2,
    review:
      "The packet was damaged and powder leaked inside the delivery bag. Product may be fine but cannot recommend this shipment.",
    reviewImages: ["https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=900&q=80"],
    status: "PENDING",
    submittedAt: "2026-06-17T08:05:00.000Z",
    approvedAt: null,
    rejectedAt: null,
  },
  {
    id: "rev-1004",
    customerName: "Meera Iyer",
    customerAvatar: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=96&q=80",
    productName: "Assam Tea 500g",
    productImage: "https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?auto=format&fit=crop&w=120&q=80",
    rating: 5,
    review: "Strong flavor, fresh leaves, and great value. This is now my regular tea order.",
    reviewImages: [],
    status: "APPROVED",
    submittedAt: "2026-06-11T12:44:00.000Z",
    approvedAt: "2026-06-12T10:30:00.000Z",
    rejectedAt: null,
  },
  {
    id: "rev-1005",
    customerName: "Rohan Das",
    customerAvatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=96&q=80",
    productName: "Fresh Almonds 1kg",
    productImage: "https://images.unsplash.com/photo-1508061253366-f7da158b6d46?auto=format&fit=crop&w=120&q=80",
    rating: 1,
    review: "Spam review with unrelated promotional links and repeated text.",
    reviewImages: [],
    status: "REJECTED",
    submittedAt: "2026-06-09T17:55:00.000Z",
    approvedAt: null,
    rejectedAt: "2026-06-10T09:15:00.000Z",
  },
  {
    id: "rev-1006",
    customerName: "Ananya Rao",
    customerAvatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=96&q=80",
    productName: "Natural Honey 500g",
    productImage: "https://images.unsplash.com/photo-1587049352851-8d4e89133924?auto=format&fit=crop&w=120&q=80",
    rating: 4,
    review: "Tastes natural and not overly sweet. The bottle label was slightly scratched but acceptable.",
    reviewImages: ["https://images.unsplash.com/photo-1587049352851-8d4e89133924?auto=format&fit=crop&w=900&q=80"],
    status: "PENDING",
    submittedAt: "2026-06-18T07:30:00.000Z",
    approvedAt: null,
    rejectedAt: null,
  },
  {
    id: "rev-1007",
    customerName: "Dev Patel",
    customerAvatar: "https://images.unsplash.com/photo-1507591064344-4c6ce005b128?auto=format&fit=crop&w=96&q=80",
    productName: "Whole Wheat Atta 10kg",
    productImage: "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=120&q=80",
    rating: 3,
    review: "Average quality. Fine for daily use, but the flour felt a little coarse for soft chapatis.",
    reviewImages: [],
    status: "PENDING",
    submittedAt: "2026-06-15T11:20:00.000Z",
    approvedAt: null,
    rejectedAt: null,
  },
]

const statusStyles: Record<ReviewStatus, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  REJECTED: "border-red-200 bg-red-50 text-red-700",
}

const formatDate = (value?: string | null) => formatDisplayDate(value, "Not recorded")

function RatingStars({ rating, size = "h-4 w-4" }: { rating: number; size?: string }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, index) => (
        <Star
          key={index}
          className={`${size} ${index < rating ? "fill-amber-400 text-amber-400" : "text-slate-300"}`}
        />
      ))}
    </div>
  )
}

export default function ReviewManagementPage() {
  const { toast } = useToast()
  const [reviews, setReviews] = useState<Review[]>([])
  const route = "/reviews"
  const [searchQuery, setSearchQuery] = useFilterPrefs(route, "searchQuery", "")
  const [statusFilter, setStatusFilter] = useFilterPrefs(route, "statusFilter", "ALL")
  const [ratingFilter, setRatingFilter] = useFilterPrefs(route, "ratingFilter", "ALL")
  const [selectedReviewIds, setSelectedReviewIds] = useState<string[]>([])
  const [selectedReview, setSelectedReview] = useState<Review | null>(null)
  const [loadingReviewId, setLoadingReviewId] = useState("")
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [replyReview, setReplyReview] = useState<Review | null>(null)
  const [replyText, setReplyText] = useState("")
  const [confirmAction, setConfirmAction] = useState<{
    type: "reject" | "bulkReject" | "delete"
    reviewId?: string
    reviewIds?: string[]
  } | null>(null)
  const [rejectionReason, setRejectionReason] = useState("")
  const [processingAction, setProcessingAction] = useState<{
    type: "approve" | "reject" | "bulkApprove" | "bulkReject" | "delete" | "reply"
    id: string
  } | null>(null)
  const [page, setPage] = useFilterPrefs(route, "page", 1)
  const [pageSize, setPageSize] = useFilterPrefs(route, "pageSize", 10)
  const query = new URLSearchParams({ page: String(page), itemPerPage: String(pageSize), sortBy: "createdAt", order: "desc" })
  if (searchQuery.trim()) query.set("search", searchQuery.trim())
  if (statusFilter !== "ALL") query.set("status", statusFilter)
  if (ratingFilter !== "ALL") query.set("rating", ratingFilter)
  const { data: reviewsResponse, loading: isLoading, error, refetch } = useApi<ReviewsResponse>(`${API_ROUTES.reviews.base}?${query.toString()}`)

  useEffect(() => {
    setReviews((reviewsResponse?.reviews || []).map(normalizeReview))
  }, [reviewsResponse])

  const openReviewDetails = async (reviewId: string) => {
    setLoadingReviewId(reviewId)
    const { data: detailResponse, error: detailError } = await apiCall<ReviewDetailResponse>(
      `${API_ROUTES.reviews.base}/${encodeURIComponent(reviewId)}`
    )
    setLoadingReviewId("")
    if (detailError || !detailResponse) {
      toast({ title: "Unable to load review", description: detailError || "Review details were not returned.", variant: "destructive" })
      return
    }
    const detail = detailResponse.review || detailResponse.data
    if (!detail?.id) {
      toast({ title: "Unable to load review", description: "Invalid review response.", variant: "destructive" })
      return
    }
    setSelectedReview(normalizeReview(detail))
  }

  const filteredReviews = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return reviews.filter((review) => {
      const matchesSearch =
        !query ||
        review.customerName.toLowerCase().includes(query) ||
        review.productName.toLowerCase().includes(query) ||
        review.review.toLowerCase().includes(query)
      const matchesStatus = statusFilter === "ALL" || review.status === statusFilter
      const matchesRating = ratingFilter === "ALL" || review.rating === Number(ratingFilter)
      return matchesSearch && matchesStatus && matchesRating
    })
  }, [ratingFilter, reviews, searchQuery, statusFilter])

  const paginatedReviews = filteredReviews
  const visibleReviewIds = paginatedReviews.map((review) => review.id)
  const allVisibleSelected =
    visibleReviewIds.length > 0 && visibleReviewIds.every((reviewId) => selectedReviewIds.includes(reviewId))

  const stats = useMemo(() => {
    const total = Number(reviewsResponse?.total || 0)
    const pending = Number(reviewsResponse?.counts?.pendingApprovalCount || 0)
    const approved = Number(reviewsResponse?.counts?.approvedCount || 0)
    const rejected = Number(reviewsResponse?.counts?.rejectedCount || 0)
    const average = total ? reviews.reduce((sum, review) => sum + review.rating, 0) / total : 0
    return { total, pending, approved, rejected, average }
  }, [reviews, reviewsResponse])

  useEffect(() => {
    setPage(1)
  }, [ratingFilter, searchQuery, statusFilter])

  const resetFilters = () => {
    setSearchQuery("")
    setStatusFilter("ALL")
    setRatingFilter("ALL")
  }

  const openReplyDialog = (review: Review) => {
    setReplyReview(review)
    setReplyText(review.reply || "")
  }

  const submitReply = async () => {
    if (!replyReview || !replyText.trim()) {
      toast({ title: "Reply required", description: "Enter a reply before sending it.", variant: "destructive" })
      return
    }

    setProcessingAction({ type: "reply", id: replyReview.id })
    const { data: replyResponse, error: replyError } = await apiCall<ReviewDetailResponse>(
      `${API_ROUTES.reviews.base}/${encodeURIComponent(replyReview.id)}/reply`,
      { method: "POST", body: JSON.stringify({ reply: replyText.trim() }) },
    )
    setProcessingAction(null)

    const updatedReview = replyResponse?.data || replyResponse?.review
    if (replyError || !updatedReview) {
      toast({ title: "Unable to save reply", description: replyError || "The reply was not returned.", variant: "destructive" })
      return
    }

    if (selectedReview?.id === updatedReview.id) {
      setSelectedReview(normalizeReview(updatedReview))
    }
    setReplyReview(null)
    setReplyText("")
    refetch()
    toast({
      title: replyReview.reply ? "Reply updated" : "Reply sent",
      description: replyResponse.message || "The review reply was saved successfully.",
    })
  }

  const updateReviewStatus = async (reviewIds: string[], status: ReviewStatus, actionType: "approve" | "reject" | "bulkApprove" | "bulkReject") => {
    if (reviewIds.length === 0) {
      toast({ title: "Select reviews", description: "Select at least one review before using a bulk action.", variant: "destructive" })
      return
    }
    const actionId = reviewIds.join(",")
    setProcessingAction({ type: actionType, id: actionId })
    const isBulk = actionType === "bulkApprove" || actionType === "bulkReject"
    const endpoint = isBulk
      ? `${API_ROUTES.reviews.base}/bulk/${status === "APPROVED" ? "approve" : "reject"}`
      : `${API_ROUTES.reviews.base}/${encodeURIComponent(reviewIds[0])}`
    const body = isBulk
      ? { reviewIds, ...(status === "REJECTED" ? { rejectionReason: rejectionReason.trim() || null } : {}) }
      : { status, ...(status === "REJECTED" ? { rejectionReason: rejectionReason.trim() || null } : {}) }
    const { data: actionResponse, error: actionError } = isBulk
      ? await apiCall<BulkReviewActionResponse>(endpoint, { method: "PATCH", body: JSON.stringify(body) })
      : await apiCall<ReviewDetailResponse>(endpoint, { method: "PATCH", body: JSON.stringify(body) })
    if (actionError) {
      setProcessingAction(null)
      toast({ title: "Unable to update reviews", description: actionError, variant: "destructive" })
      return
    }
    setSelectedReviewIds((current) => current.filter((reviewId) => !reviewIds.includes(reviewId)))
    if (selectedReview && reviewIds.includes(selectedReview.id)) setSelectedReview(null)
    setProcessingAction(null)
    setRejectionReason("")
    refetch()
    const bulkMessage = isBulk && actionResponse && "message" in actionResponse ? actionResponse.message : undefined
    const updatedCount = isBulk && actionResponse && "updatedCount" in actionResponse ? actionResponse.updatedCount : undefined
    toast({
      title: "Success",
      description:
        bulkMessage
          ? typeof updatedCount === "number"
            ? `${bulkMessage} (${updatedCount} updated.)`
            : bulkMessage
          : status === "APPROVED"
          ? `${reviewIds.length} review${reviewIds.length > 1 ? "s" : ""} approved.`
          : `${reviewIds.length} review${reviewIds.length > 1 ? "s" : ""} rejected.`,
    })
  }

  const deleteReview = async (reviewId: string) => {
    setProcessingAction({ type: "delete", id: reviewId })
    const { data: deleteResponse, error: deleteError } = await apiCall<DeleteReviewResponse>(
      `${API_ROUTES.reviews.base}/${encodeURIComponent(reviewId)}`,
      { method: "DELETE" },
    )
    setProcessingAction(null)
    if (deleteError) {
      toast({ title: "Unable to delete review", description: deleteError, variant: "destructive" })
      return
    }
    setSelectedReviewIds((current) => current.filter((id) => id !== reviewId))
    if (selectedReview?.id === reviewId) setSelectedReview(null)
    toast({
      title: "Review removed",
      description: deleteResponse?.message || "The review was soft-deleted successfully.",
    })
    refetch()
  }

  const emptyTitle =
    statusFilter === "PENDING" && !searchQuery
      ? "No Pending Reviews"
      : searchQuery
        ? "No Search Results"
        : "No Reviews Found"

  if (isLoading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <div className="text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
          <p className="mt-3 text-sm text-muted-foreground">Loading reviews...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <Card className="max-w-md text-center">
          <CardContent className="pt-6">
            <AlertCircle className="mx-auto h-10 w-10 text-destructive" />
            <h2 className="mt-3 text-lg font-semibold">Unable to load reviews</h2>
            <p className="mt-1 text-sm text-muted-foreground">{error}</p>
            <Button className="mt-4" onClick={refetch}>
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Review Management</h1>
          <p className="text-sm text-muted-foreground">Moderate product reviews before they appear on the Website and app.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            disabled={selectedReviewIds.length === 0 || !!processingAction}
            onClick={() => updateReviewStatus(selectedReviewIds, "APPROVED", "bulkApprove")}
          >
            {processingAction?.type === "bulkApprove" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ThumbsUp className="h-4 w-4" />}
            Bulk Approve
          </Button>
          <Button
            variant="outline"
            disabled={selectedReviewIds.length === 0 || !!processingAction}
            onClick={() => {
              setRejectionReason("")
              setConfirmAction({ type: "bulkReject", reviewIds: [...selectedReviewIds] })
            }}
          >
            <ThumbsDown className="h-4 w-4" />
            Bulk Reject
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Reviews", value: stats.total, icon: ImageIcon },
          { label: "Pending Approval", value: stats.pending, icon: AlertCircle },
          { label: "Approved Reviews", value: stats.approved, icon: CheckCircle2 },
          { label: "Rejected Reviews", value: stats.rejected, icon: X },
        ].map((stat) => (
          <Card key={stat.label} className="rounded-xl border-slate-200 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{stat.label}</CardTitle>
              <stat.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stat.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="rounded-xl border-slate-200 shadow-sm">
        <CardContent className="pt-6">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
            <div className="relative min-w-[260px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full xl:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Status</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="APPROVED">Approved</SelectItem>
                <SelectItem value="REJECTED">Rejected</SelectItem>
              </SelectContent>
            </Select>
            <Select value={ratingFilter} onValueChange={setRatingFilter}>
              <SelectTrigger className="w-full xl:w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Ratings</SelectItem>
                {[5, 4, 3, 2, 1].map((rating) => (
                  <SelectItem key={rating} value={String(rating)}>
                    {rating} Stars
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={resetFilters}>
              Reset Filters
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden rounded-xl border-slate-200 shadow-sm">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">
                  <Checkbox
                    checked={allVisibleSelected}
                    onCheckedChange={(checked) =>
                      setSelectedReviewIds((current) =>
                        checked
                          ? Array.from(new Set([...current, ...visibleReviewIds]))
                          : current.filter((reviewId) => !visibleReviewIds.includes(reviewId))
                      )
                    }
                    aria-label="Select visible reviews"
                  />
                </TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead>Review</TableHead>
                <TableHead className="text-center">Images</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedReviews.length > 0 ? (
                paginatedReviews.map((review) => {
                  const isProcessing = processingAction?.id.includes(review.id)
                  return (
                    <TableRow key={review.id} className={review.status === "PENDING" ? "bg-amber-50/40" : ""}>
                      <TableCell>
                        <Checkbox
                          checked={selectedReviewIds.includes(review.id)}
                          onCheckedChange={(checked) =>
                            setSelectedReviewIds((current) =>
                              checked === true
                                ? Array.from(new Set([...current, review.id]))
                                : current.filter((reviewId) => reviewId !== review.id)
                            )
                          }
                          aria-label={`Select review by ${review.customerName}`}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-muted">
                            {review.customerAvatar ? <img src={review.customerAvatar} alt={review.customerName} className="h-full w-full object-cover" /> : <UserRound className="h-5 w-5 text-muted-foreground" />}
                          </div>
                          <div className="min-w-36">
                            <p className="font-medium">{review.customerName}</p>
                            <p className="text-xs text-muted-foreground">{review.id}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-md border bg-muted">
                            {review.productImage ? <img src={review.productImage} alt={review.productName} className="h-full w-full object-cover" /> : <Package className="h-5 w-5 text-muted-foreground" />}
                          </div>
                          <p className="min-w-40 font-medium">{review.productName}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <RatingStars rating={review.rating} />
                      </TableCell>
                      <TableCell>
                        <p className="max-w-xs truncate text-sm">{review.review}</p>
                      </TableCell>
                      <TableCell className="text-center">
                        <span className="inline-flex items-center justify-center rounded-full border px-2.5 py-1 text-xs font-medium">
                          {review.reviewImages.length}
                        </span>
                      </TableCell>
                      <TableCell>{formatDate(review.submittedAt)}</TableCell>
                      <TableCell className="text-center">
                        <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${statusStyles[review.status]}`}>
                          {review.status === "PENDING" ? "Pending" : review.status === "APPROVED" ? "Approved" : "Rejected"}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openReviewDetails(review.id)} disabled={loadingReviewId === review.id} aria-label="View review">
                            {loadingReviewId === review.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Actions for review ${review.id}`}>
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuItem
                                onClick={() => updateReviewStatus([review.id], "APPROVED", "approve")}
                                disabled={review.status === "APPROVED" || !!processingAction}
                              >
                                {isProcessing && processingAction?.type === "approve" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ThumbsUp className="mr-2 h-4 w-4" />}
                                Approve
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => openReplyDialog(review)}
                                disabled={!!processingAction}
                              >
                                <MessageSquare className="mr-2 h-4 w-4" />
                                {review.reply ? "Edit reply" : "Reply"}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => setConfirmAction({ type: "reject", reviewId: review.id })}
                                disabled={review.status === "REJECTED" || !!processingAction}
                              >
                                <ThumbsDown className="mr-2 h-4 w-4" />
                                Reject
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => setConfirmAction({ type: "delete", reviewId: review.id })}
                                disabled={!!processingAction}
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Remove
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={9} className="py-14 text-center">
                    <ImageIcon className="mx-auto h-10 w-10 text-muted-foreground" />
                    <h3 className="mt-3 text-lg font-semibold">{emptyTitle}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">Try adjusting the filters or search terms.</p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <TablePagination
          page={page}
          totalItems={Number(reviewsResponse?.total || 0)}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="reviews"
        />
      </Card>

      <Dialog open={!!selectedReview} onOpenChange={(open) => !open && setSelectedReview(null)}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          {selectedReview && (
            <>
              <DialogHeader>
                <DialogTitle>Review Details</DialogTitle>
                <DialogDescription>
                  Review ID: {selectedReview.id} · Submitted on {formatDate(selectedReview.submittedAt)}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
                <div className="space-y-4">
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Customer Information</CardTitle>
                    </CardHeader>
                    <CardContent className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-muted">
                        {selectedReview.customerAvatar ? <img src={selectedReview.customerAvatar} alt={selectedReview.customerName} className="h-full w-full object-cover" /> : <UserRound className="h-6 w-6 text-muted-foreground" />}
                      </div>
                      <div>
                        <p className="font-medium">{selectedReview.customerName}</p>
                        <p className="text-sm text-muted-foreground">{selectedReview.customerEmail || "-"}</p>
                        <p className="text-sm text-muted-foreground">{formatAdminPhone(selectedReview.customerPhone, "-")}</p>
                        <p className="text-xs text-muted-foreground">Customer ID: {selectedReview.customerId || "-"}</p>
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Product Information</CardTitle>
                    </CardHeader>
                    <CardContent className="flex items-center gap-3">
                      <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-md border bg-muted">
                        {selectedReview.productImage ? <img src={selectedReview.productImage} alt={selectedReview.productName} className="h-full w-full object-cover" /> : <Package className="h-6 w-6 text-muted-foreground" />}
                      </div>
                      <div>
                        <p className="font-medium">{selectedReview.productName}</p>
                        <p className="text-sm text-muted-foreground">Product ID: {selectedReview.productId || "-"}</p>
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Moderation History</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                      <p>Status: {selectedReview.status}</p>
                      <p>Submitted: {formatDate(selectedReview.submittedAt)}</p>
                      <p>Last updated: {formatDate(selectedReview.updatedAt)}</p>
                      <p>Rejected: {formatDate(selectedReview.rejectedAt)}</p>
                      <p>Replied: {formatDate(selectedReview.repliedAt)}</p>
                      <p>Deleted: {selectedReview.isDeleted ? `Yes · ${formatDate(selectedReview.deletedAt)}` : "No"}</p>
                      <p>Rejection reason: {selectedReview.rejectionReason || "-"}</p>
                      <p>Updated by: {selectedReview.updatedBy?.fullName || "-"}</p>
                      <p>Deleted by: {selectedReview.deletedBy?.fullName || "-"}</p>
                    </CardContent>
                  </Card>
                </div>
                <div className="space-y-4">
                  <div className="rounded-xl border p-4">
                    <RatingStars rating={selectedReview.rating} size="h-5 w-5" />
                    <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{selectedReview.review}</p>
                  </div>
                  {selectedReview.reply && (
                    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-semibold">Admin reply</h3>
                        <span className="text-xs text-muted-foreground">{formatDate(selectedReview.repliedAt)}</span>
                      </div>
                      <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{selectedReview.reply}</p>
                      {selectedReview.repliedBy?.fullName && (
                        <p className="mt-3 text-xs text-muted-foreground">By {selectedReview.repliedBy.fullName}</p>
                      )}
                    </div>
                  )}
                  <div>
                    <h3 className="mb-3 font-semibold">Uploaded Images Gallery ({selectedReview.reviewImages.length})</h3>
                    {selectedReview.reviewImages.length > 0 ? (
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {selectedReview.reviewImages.map((image) => (
                          <button
                            key={image}
                            type="button"
                            onClick={() => setPreviewImage(image)}
                            className="group relative aspect-square overflow-hidden rounded-xl border bg-muted"
                          >
                            <img src={image} alt="Review upload" className="h-full w-full object-cover transition group-hover:scale-105" />
                            <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white transition group-hover:bg-black/30">
                              <ZoomIn className="h-6 w-6 opacity-0 transition group-hover:opacity-100" />
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No images uploaded.</div>
                    )}
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setSelectedReview(null)}>
                  Close
                </Button>
                <Button
                  variant="outline"
                  onClick={() => openReplyDialog(selectedReview)}
                  disabled={!!processingAction}
                >
                  <MessageSquare className="mr-2 h-4 w-4" />
                  {selectedReview.reply ? "Edit reply" : "Reply"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => selectedReview && setConfirmAction({ type: "reject", reviewId: selectedReview.id })}
                  disabled={selectedReview.status === "REJECTED" || !!processingAction}
                >
                  Reject Review
                </Button>
                <Button
                  onClick={() => updateReviewStatus([selectedReview.id], "APPROVED", "approve")}
                  disabled={selectedReview.status === "APPROVED" || !!processingAction}
                >
                  Approve Review
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!replyReview}
        onOpenChange={(open) => {
          if (!open && processingAction?.type !== "reply") {
            setReplyReview(null)
            setReplyText("")
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{replyReview?.reply ? "Edit reply" : "Reply to review"}</DialogTitle>
            <DialogDescription>
              This reply will be visible with {replyReview?.customerName || "this customer"}&apos;s review.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={replyText}
            onChange={(event) => setReplyText(event.target.value)}
            placeholder="Write your reply…"
            disabled={processingAction?.type === "reply"}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setReplyReview(null)
                setReplyText("")
              }}
              disabled={processingAction?.type === "reply"}
            >
              Cancel
            </Button>
            <Button onClick={() => void submitReply()} disabled={!replyText.trim() || processingAction?.type === "reply"}>
              {processingAction?.type === "reply" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {replyReview?.reply ? "Update reply" : "Send reply"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!previewImage} onOpenChange={(open) => !open && setPreviewImage(null)}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>Image Preview</DialogTitle>
            <DialogDescription>Click outside the image to close the preview.</DialogDescription>
          </DialogHeader>
          {previewImage && (
            <div className="max-h-[72vh] overflow-auto rounded-xl bg-slate-950 p-3">
              <img src={previewImage} alt="Full review upload" className="mx-auto max-h-none w-full min-w-[700px] rounded-lg object-contain" />
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmAction?.type === "delete" ? "Remove review?" : "Reject review?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.type === "delete"
                ? "This is a soft delete. The review will be hidden from review management but retained in the system."
                : "Rejected reviews will not appear on the Website or app. This moderation action can be changed later."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {confirmAction?.type !== "delete" && (
            <Textarea
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
            />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (!confirmAction) return
                if (confirmAction.type === "delete" && confirmAction.reviewId) {
                  deleteReview(confirmAction.reviewId)
                } else if (confirmAction.type === "bulkReject") {
                  updateReviewStatus(confirmAction.reviewIds || [], "REJECTED", "bulkReject")
                } else if (confirmAction.reviewId) {
                  updateReviewStatus([confirmAction.reviewId], "REJECTED", "reject")
                }
                setConfirmAction(null)
              }}
            >
              {confirmAction?.type === "delete" ? "Remove review" : "Reject"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
