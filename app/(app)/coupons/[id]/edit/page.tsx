"use client"

import { useParams } from "next/navigation"

import { CouponForm } from "../../coupon-form"

export default function EditCouponPage() {
  const params = useParams<{ id: string }>()
  const couponId = Array.isArray(params.id) ? params.id[0] : params.id

  return <CouponForm couponId={couponId} />
}
