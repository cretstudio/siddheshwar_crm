"use client"
import { useParams } from "next/navigation"
import { Loader2 } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { API_ROUTES } from "@/lib/api-routes"
import { StaticPage, StaticPageForm } from "../../static-page-form"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export default function EditStaticPage() { const params = useParams<{ id: string }>(); const id = Array.isArray(params.id) ? params.id[0] : params.id; const { data, loading, error, refetch } = useApi<{ staticPage?: StaticPage } | StaticPage>(`${API_ROUTES.staticPages.base}/${encodeURIComponent(id)}`); const response = data as { staticPage?: StaticPage } | null; const page = response?.staticPage || data as StaticPage | null; if(loading) return <div className="flex min-h-96 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>; if(error || !page) return <Card className="mx-auto mt-12 max-w-md"><CardContent className="p-8 text-center"><p>{error || "Static page not found."}</p><Button className="mt-4" onClick={refetch}>Retry</Button></CardContent></Card>; return <StaticPageForm page={page} /> }
