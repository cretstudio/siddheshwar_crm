import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    const handleKeyDown: React.KeyboardEventHandler<HTMLInputElement> = (event) => {
      if (type === "number" && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        event.preventDefault()
      }
      props.onKeyDown?.(event)
    }

    const handleWheel: React.WheelEventHandler<HTMLInputElement> = (event) => {
      if (type === "number") event.currentTarget.blur()
      props.onWheel?.(event)
    }

    return (
      <input
        type={type}
        suppressHydrationWarning
        className={cn(
          "flex h-10 w-full rounded-md border border-input bg-white px-3 py-2 text-sm text-foreground ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-foreground/5 disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
        onKeyDown={handleKeyDown}
        onWheel={handleWheel}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
