import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-ring/20 focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-green-600 bg-green-50 text-green-700 hover:bg-green-50",
        secondary:
          "border-orange-500 bg-orange-50 text-orange-600 hover:bg-orange-50",
        destructive:
          "border-red-600 bg-red-50 text-red-700 hover:bg-red-50",
        outline: "border-border bg-white text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
