"use client"

import type React from "react"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2, ShieldCheck } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"
import { BRAND_NAME } from "@/lib/brand"

const mobilePattern = /^\d{10}$/

const normalizeMobile = (value: string) => value.replace(/\D/g, "").slice(0, 10)

const isValidMobile = (value: string) => mobilePattern.test(normalizeMobile(value))

export default function AdminLoginPage() {
  const router = useRouter()
  const { toast } = useToast()
  const { requestLoginOtp } = useAuth()
  const [mobileNumber, setMobileNumber] = useState("")
  const [error, setError] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [authNotice, setAuthNotice] = useState<{ title: string; description: string } | null>(null)

  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get("reason")
    if (reason === "session-expired" || reason === "login-required") {
      setAuthNotice({
        title: reason === "session-expired" ? "Session expired" : "Login required",
        description: "Your session has expired or you are not logged in. Please log in again to continue.",
      })
    }
  }, [])

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError("")

    if (!mobileNumber.trim()) {
      setError("Mobile number is required.")
      return
    }

    if (!isValidMobile(mobileNumber)) {
      setError("Enter a valid 10 digit mobile number.")
      return
    }

    const normalized = normalizeMobile(mobileNumber)

    try {
      setIsSending(true)
      const result = await requestLoginOtp(normalized)

      if (!result.ok) {
        setError(result.error || "Failed to send OTP. Please try again.")
        return
      }

      toast({
        title: "OTP Sent",
        description: `Verification code sent to ${normalized}.`,
      })

      router.push("/admin/verify-otp")
    } catch {
      setError("Failed to send OTP. Please check your connection and try again.")
    } finally {
      setIsSending(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-md rounded-xl border-slate-200 shadow-sm">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
            <ShieldCheck className="h-8 w-8 text-primary" />
          </div>
          <CardTitle className="text-2xl font-bold">{BRAND_NAME} Admin</CardTitle>
          <CardDescription>Welcome Back. Enter your authorized mobile number to receive an OTP.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {authNotice && (
              <Alert>
                <AlertTitle>{authNotice.title}</AlertTitle>
                <AlertDescription>{authNotice.description}</AlertDescription>
              </Alert>
            )}
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <Label htmlFor="mobile-number">Mobile Number</Label>
              <Input
                id="mobile-number"
                value={mobileNumber}
                onChange={(event) => setMobileNumber(normalizeMobile(event.target.value))}
                inputMode="numeric"
                maxLength={10}
                autoComplete="tel"
                aria-invalid={!!error}
              />
            </div>
            <Button type="submit" className="w-full" disabled={isSending}>
              {isSending && <Loader2 className="h-4 w-4 animate-spin" />}
              Send OTP
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
