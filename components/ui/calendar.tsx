"use client"

import * as React from "react"
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react"
import { ChevronProps, DayPicker } from "react-day-picker"

import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"

export type CalendarProps = React.ComponentProps<typeof DayPicker>

/**
 * DayPicker renders the day modifiers on the `<td>` cell, while the interactive
 * `<button>` sits inside it. Colors are therefore declared on the cell (modifiers)
 * and inherited by the button through Tailwind's preflight (`color: inherit`),
 * which keeps a single source of truth per day and avoids specificity clashes
 * between `selected` and `range_start`/`range_end`.
 */
function Calendar({
  className,
  classNames,
  modifiersClassNames,
  showOutsideDays = true,
  components,
  ...props
}: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("p-3", className)}
      classNames={{
        months: "relative flex flex-col gap-4 sm:flex-row sm:gap-6",
        month: "flex flex-col gap-4",
        month_caption: "flex h-9 items-center justify-center",
        caption_label: "inline-flex items-center gap-1 whitespace-nowrap text-sm font-medium capitalize",
        dropdowns: "flex items-center gap-2",
        dropdown_root: "relative inline-flex h-8 shrink-0 items-center rounded-md border border-input bg-background px-2",
        dropdown: "absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0",
        years_dropdown: "cursor-pointer",
        nav: "absolute inset-x-0 top-0 flex items-center justify-between",
        button_previous: cn(
          buttonVariants({ variant: "outline" }),
          "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100"
        ),
        button_next: cn(
          buttonVariants({ variant: "outline" }),
          "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100"
        ),
        chevron: "h-4 w-4",
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday: "w-9 rounded-md text-[0.8rem] font-normal text-muted-foreground",
        weeks: "flex w-full flex-col gap-1",
        week: "flex w-full",
        day: "relative h-9 w-9 p-0 text-center text-sm transition-colors hover:bg-accent/60 focus-within:z-20",
        day_button:
          "inline-flex h-9 w-9 select-none items-center justify-center rounded-md text-sm font-normal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none",
        // In range mode DayPicker marks *every* in-range day as `selected`, so the
        // three `range_*` classes own the visuals. Leaving `selected` unstyled keeps
        // the endpoint pills from picking up a stray accent background underneath.
        selected: "",
        range_middle: "bg-accent text-accent-foreground",
        range_start: "rounded-l-md [&>button]:bg-primary [&>button]:text-primary-foreground",
        range_end: "rounded-r-md [&>button]:bg-primary [&>button]:text-primary-foreground",
        today: "font-semibold",
        outside: "text-muted-foreground opacity-60",
        disabled: "text-muted-foreground opacity-40",
        hidden: "invisible",
        ...classNames,
      }}
      // DayPicker reads custom modifier styling from a separate prop, so a caller-supplied
      // modifier (e.g. a start date still waiting for its end date) needs it declared here.
      modifiersClassNames={{
        pending_start: "rounded-md [&>button]:bg-primary [&>button]:text-primary-foreground",
        ...modifiersClassNames,
      }}
      components={{
        Chevron: ({ orientation, ...rest }: ChevronProps) => {
          if (orientation === "left") {
            return <ChevronLeft className="h-4 w-4" {...rest} />
          }
          if (orientation === "right") {
            return <ChevronRight className="h-4 w-4" {...rest} />
          }
          if (orientation === "up") {
            return <ChevronUp className="h-4 w-4" {...rest} />
          }
          return <ChevronDown className="h-4 w-4" {...rest} />
        },
        ...components,
      }}
      {...props}
    />
  )
}
Calendar.displayName = "Calendar"

export { Calendar }
