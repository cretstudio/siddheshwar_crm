"use client"

import { statusClassName, statusLabel } from "../blog-data"

export function BlogStatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${statusClassName(isActive)}`}>
      {statusLabel(isActive)}
    </span>
  )
}