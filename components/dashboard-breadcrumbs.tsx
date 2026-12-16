import Link from "next/link"
import { ChevronRight } from "lucide-react"

export function DashboardBreadcrumbs({ current }: { current: string }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-xs text-slate-500">
      <Link href="/dashboard" className="transition-colors hover:text-slate-900">Dashboard</Link>
      <ChevronRight className="h-3.5 w-3.5" />
      <span>Sales</span>
      <ChevronRight className="h-3.5 w-3.5" />
      <span className="font-medium text-slate-800" aria-current="page">{current}</span>
    </nav>
  )
}
