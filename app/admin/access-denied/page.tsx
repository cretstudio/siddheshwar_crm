"use client"

import { useRouter } from "next/navigation"
import { LockKeyhole } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useAuth } from "@/hooks/use-auth"

export default function AccessDeniedPage() {
  const router = useRouter()
  const { logout } = useAuth()

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-md rounded-xl border-slate-200 text-center shadow-sm">
        <CardHeader>
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
            <LockKeyhole className="h-8 w-8 text-destructive" />
          </div>
          <CardTitle className="text-2xl font-bold">Access Denied</CardTitle>
          <CardDescription>You do not have permission to access this module.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 sm:flex-row">
          <Button className="flex-1" onClick={() => router.push("/admin/dashboard")}>
            Go To Dashboard
          </Button>
          <Button className="flex-1" variant="outline" onClick={logout}>
            Logout
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
