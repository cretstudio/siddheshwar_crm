"use client"

import { useEffect, useMemo, useState } from "react"
import Image from "next/image"
import QRCode from "qrcode"

import { buildUpiPaymentUri } from "@/lib/upi-payment"
import { BRAND_NAME } from "@/lib/brand"

const amountFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
})

export function UpiPaymentQr({ upiId, amount, payeeName = BRAND_NAME }: { upiId: string; amount: number; payeeName?: string }) {
  const [qrCode, setQrCode] = useState("")
  const [error, setError] = useState(false)
  const paymentUri = useMemo(() => buildUpiPaymentUri({ upiId, amount, payeeName }), [amount, payeeName, upiId])
  const formattedAmount = amountFormatter.format(amount)

  useEffect(() => {
    let cancelled = false
    setQrCode("")
    setError(false)
    if (!paymentUri) return

    void QRCode.toDataURL(paymentUri, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 280,
      color: { dark: "#020617", light: "#ffffff" },
    }).then((value) => {
      if (!cancelled) setQrCode(value)
    }).catch(() => {
      if (!cancelled) setError(true)
    })

    return () => { cancelled = true }
  }, [paymentUri])

  if (!paymentUri) return null

  return (
    <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
      {error ? (
        <div className="flex h-56 w-56 items-center justify-center rounded-lg bg-white px-5 text-sm text-rose-600">Unable to generate the payment QR code.</div>
      ) : qrCode ? (
        <Image src={qrCode} width={224} height={224} unoptimized alt={`Scan to pay ${formattedAmount} with UPI`} className="h-56 w-56 rounded-lg bg-white" />
      ) : (
        <div className="flex h-56 w-56 animate-pulse items-center justify-center rounded-lg bg-white text-sm text-slate-500">Generating QR code...</div>
      )}
      <p className="mt-3 text-xl font-bold tabular-nums text-slate-950">{formattedAmount}</p>
      <p className="mt-1 break-all text-sm font-medium text-slate-700">{upiId}</p>
      <p className="mt-1 text-xs text-slate-500">Scan with any UPI app to pay the grand total.</p>
    </div>
  )
}
