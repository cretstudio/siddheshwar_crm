"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Edit, ImageOff, Loader2 } from "lucide-react"

import { Blog, normalizeApiBlog } from "../blog-data"
import { BlogStatusBadge } from "../components/blog-status-badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { formatDisplayDate } from "@/lib/date"

const formatDate = (value: string) =>
  formatDisplayDate(value, "Not scheduled")

export default function ViewBlogPage() {
  const params = useParams<{ id: string }>()
  const [blog, setBlog] = useState<Blog | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true

    const loadBlog = async () => {
      setIsLoading(true)
      setError("")

      try {
        const response = await apiFetchDeduped(`${API_ROUTES.blogs.base}/${encodeURIComponent(params.id)}`)
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.message || data?.error || "Blog not found")
        if (active) setBlog(normalizeApiBlog(data.blog || data.data || data))
      } catch (error) {
        if (active) {
          setBlog(null)
          setError(error instanceof Error ? error.message : "Blog not found")
        }
      } finally {
        if (active) setIsLoading(false)
      }
    }

    void loadBlog()
    return () => { active = false }
  }, [params.id])

  if (isLoading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!blog) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <CardContent className="pt-6">
          <p className="font-medium">{error || "Blog not found."}</p>
          <Button asChild className="mt-4">
            <Link href="/blogs">Back to Blogs</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-3">
          <Link href="/blogs">
            <ArrowLeft className="h-4 w-4" />
            Back to Blogs
          </Link>
        </Button>
        <Button asChild>
          <Link href={`/blogs/${blog.id}/edit`}>
            <Edit className="h-4 w-4" />
            Edit Blog
          </Link>
        </Button>
      </div>

      {blog.coverImage ? (
        <img src={blog.coverImage} alt={blog.title} className="aspect-[16/7] w-full rounded-xl border object-cover shadow-sm" />
      ) : (
        <div className="flex aspect-[16/7] w-full items-center justify-center rounded-xl border bg-muted">
          <ImageOff className="h-8 w-8 text-muted-foreground" />
        </div>
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <BlogStatusBadge isActive={blog.isActive} />
          <span className="text-sm text-muted-foreground">{formatDate(blog.publishDate)}</span>
        </div>
        <h1 className="text-3xl font-bold">{blog.title}</h1>
        <p className="text-lg text-muted-foreground">{blog.shortDescription}</p>
      </div>

      <Card className="rounded-xl border-slate-200 shadow-sm">
        <CardContent className="prose max-w-none pt-6">
          <div dangerouslySetInnerHTML={{ __html: blog.content }} />
        </CardContent>
      </Card>
    </div>
  )
}
