"use client"

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Loader2, MessageSquareText, PhoneCall, ShieldCheck } from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { useAuth } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"

const firstResendSeconds = 30
const subsequentResendSeconds = 60

export default function VerifyOtpPage() {
  const router = useRouter()
  const { toast } = useToast()
  const { resendLoginOtp, verifyLoginOtp } = useAuth()
  const otpRef = useRef<HTMLInputElement>(null)
  const [contact, setContact] = useState("")
  const [otpToken, setOtpToken] = useState("")
  const [otp, setOtp] = useState("")
  const [status, setStatus] = useState<"idle" | "verifying" | "invalid" | "resending" | "success" | "error">("idle")
  const [error, setError] = useState("")
  const [countdown, setCountdown] = useState(firstResendSeconds)
  const [resendType, setResendType] = useState<"text" | "voice" | null>(null)

  useEffect(() => {
    const readStored = (key: string) => {
      // sessionStorage holds the live OTP challenge; legacy localStorage
      // entries from an older version are migrated and then removed.
      const value = window.sessionStorage.getItem(key) ?? window.localStorage.getItem(key)
      if (window.localStorage.getItem(key)) window.localStorage.removeItem(key)
      return value
    }
    const storedContact = readStored("admin_otp_contact")
    const storedOtpToken = readStored("admin_otp_token")
    const storedOtp = readStored("admin_otp_code")
    if (!storedContact || !storedOtpToken) {
      router.replace("/admin/login")
      return
    }
    setContact(storedContact)
    setOtpToken(storedOtpToken)
    setOtp(storedOtp?.slice(0, 6) || "")
    window.setTimeout(() => otpRef.current?.focus(), 100)
  }, [router])

  useEffect(() => {
    if (countdown <= 0) return
    const timer = window.setTimeout(() => setCountdown((current) => current - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [countdown])

  const timerLabel = useMemo(() => {
    const seconds = String(countdown).padStart(2, "0")
    return `00:${seconds}`
  }, [countdown])

  const verifyOtp = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()
    setStatus("idle")
    setError("")

    if (otp.length !== 6) {
      setStatus("invalid")
      return
    }

    if (!contact || !otpToken) {
      setError("OTP session expired. Please request a new OTP.")
      setStatus("error")
      return
    }

    try {
      setStatus("verifying")
      const result = await verifyLoginOtp(contact, otp, otpToken)

      if (!result.ok) {
        setError(result.error || "Invalid OTP. Please check the code and try again.")
        setStatus("invalid")
        return
      }

      setStatus("success")
      toast({
        title: "Success",
        description: "Admin verified successfully.",
      })
      router.push("/admin/dashboard")
    } catch {
      setError("Unable to verify OTP. Please check your connection and try again.")
      setStatus("error")
    }
  }

  const resendOtp = async (retryType: "text" | "voice") => {
    if (countdown > 0) return
    setError("")

    try {
      setStatus("resending")
      setResendType(retryType)
      const result = await resendLoginOtp(contact, otpToken, retryType)

      if (!result.ok || !result.otpToken) {
        setError(result.error || "Failed to resend OTP. Please try again.")
        setStatus("error")
        setResendType(null)
        return
      }

      setOtpToken(result.otpToken)
      setOtp(result.otp?.slice(0, 6) || "")
      setCountdown(subsequentResendSeconds)
      setStatus("idle")
      setResendType(null)
      toast({
        title: retryType === "voice" ? "Voice OTP Requested" : "OTP Sent",
        description: retryType === "voice" ? `You will receive an OTP call on ${contact}.` : `A new OTP was sent to ${contact}.`,
      })
    } catch {
      setError("Failed to resend OTP. Please check your connection and try again.")
      setStatus("error")
      setResendType(null)
    }
  }

  const errorMessage =
    status === "invalid"
      ? error || "Invalid OTP. Enter the 6 digit code sent to you."
      : status === "error"
        ? error || "Something went wrong. Please try again."
        : ""

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-md rounded-xl border-slate-200 shadow-sm">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
            <ShieldCheck className="h-8 w-8 text-primary" />
          </div>
          <CardTitle className="text-2xl font-bold">Verify OTP</CardTitle>
          <CardDescription>Enter the 6 digit OTP sent to {contact || "your mobile number"}.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {errorMessage && (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}
          <form onSubmit={(event) => void verifyOtp(event)} className="space-y-4">
            <InputOTP
              ref={otpRef}
              maxLength={6}
              value={otp}
              onChange={setOtp}
              containerClassName="justify-center"
            >
              <InputOTPGroup>
                {Array.from({ length: 6 }).map((_, index) => (
                  <InputOTPSlot key={index} index={index} className="h-12 w-12 text-lg" />
                ))}
              </InputOTPGroup>
            </InputOTP>
            <Button type="submit" className="w-full" disabled={status === "verifying" || status === "success"}>
              {status === "verifying" && <Loader2 className="h-4 w-4 animate-spin" />}
              Verify OTP
            </Button>
          </form>
          <div className="flex flex-col gap-3 text-center text-sm">
            {countdown > 0 && <p className="text-muted-foreground">Resend available in {timerLabel}</p>}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => resendOtp("text")} disabled={countdown > 0 || status === "resending"}>
                {resendType === "text" ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquareText className="h-4 w-4" />}
                Resend OTP
              </Button>
              <Button variant="outline" onClick={() => resendOtp("voice")} disabled={countdown > 0 || status === "resending"}>
                {resendType === "voice" ? <Loader2 className="h-4 w-4 animate-spin" /> : <PhoneCall className="h-4 w-4" />}
                Resend Voice
              </Button>
            </div>
            <Link href="/admin/login" className="font-medium text-primary underline-offset-4 hover:underline">
              Change Mobile Number
            </Link>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}
