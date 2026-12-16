"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { Loader2 } from "lucide-react"

import { Blog, normalizeApiBlog } from "../../blog-data"
import { BlogForm } from "../../components/blog-form"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"

export default function EditBlogPage() {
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

  return <BlogForm mode="edit" blog={blog} />
}
