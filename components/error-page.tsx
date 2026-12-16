import Link from "next/link"
import type { LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

interface ErrorPageProps {
  code: string
  title: string
  description: string
  icon: LucideIcon
  primaryHref?: string
  primaryLabel?: string
}

export function ErrorPage({
  code,
  title,
  description,
  icon: Icon,
  primaryHref = "/dashboard",
  primaryLabel = "Go To Dashboard",
}: ErrorPageProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-lg rounded-xl border-slate-200 shadow-sm">
        <CardContent className="p-8 text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
            <Icon className="h-8 w-8 text-primary" />
          </div>
          <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{code}</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mt-3 text-muted-foreground">{description}</p>
          <div className="mt-6 flex justify-center">
            <Button asChild>
              <Link href={primaryHref}>{primaryLabel}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}
