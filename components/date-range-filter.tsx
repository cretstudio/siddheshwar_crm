"use client"

import * as React from "react"
import { CalendarDays } from "lucide-react"
import type { DateRange } from "react-day-picker"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatDisplayDate, parseISODate, startOfMonth, startOfToday, toISODate } from "@/lib/date"
import { cn } from "@/lib/utils"
import { useMediaQuery } from "@/hooks/use-media-query"

interface DateRangeFilterProps {
  /** ID of the calendar trigger, for an associated label. */
  id?: string
  /** Accessible label for the trigger when no visible label is associated. */
  ariaLabel?: string
  /** The currently applied range, as `YYYY-MM-DD` strings. */
  from: string
  to: string
  /** Called with the finished range. Single-day mode applies immediately; ranges apply from the footer. */
  onChange: (from: string, to: string) => void
  /** Earliest selectable date as `YYYY-MM-DD`. Defaults to 10 years back. */
  min?: string
  /** Latest selectable date as `YYYY-MM-DD`. Defaults to today, so future dates are always blocked. */
  max?: string
  /** Label shown when no range is applied. */
  placeholder?: string
  /** Months visible side by side. Defaults to 2. */
  months?: number
  /** Require the end date to fall after the start date, so a single day is not a valid range. */
  requireDistinctDays?: boolean
  /** Select one calendar day and return it as both range boundaries. */
  selectionMode?: "range" | "single"
  /** Show a year dropdown in the calendar caption for faster year navigation. Defaults to true. */
  showYearDropdown?: boolean
  className?: string
}

const RANGE_START_YEARS = 10

export function DateRangeFilter({
  id,
  ariaLabel,
  from,
  to,
  onChange,
  min,
  max,
  placeholder = "Date Range",
  months = 2,
  requireDistinctDays = false,
  selectionMode = "range",
  showYearDropdown = true,
  className,
}: DateRangeFilterProps) {
  const today = useToday()
  // Two months side by side are wider than a phone, and the popover has no scroll of
  // its own, so fall back to a single month until there is room for both.
  const hasRoomForTwoMonths = useMediaQuery("(min-width: 640px)")
  const visibleMonths = hasRoomForTwoMonths ? Math.max(months, 1) : 1
  const latest = React.useMemo(() => (max ? parseISODate(max) ?? today : today), [max, today])
  const earliest = React.useMemo(() => {
    const parsed = min ? parseClamped(min, latest) : undefined
    const defaultAnchor = latest < today ? latest : today
    return parsed ?? new Date(defaultAnchor.getFullYear() - RANGE_START_YEARS, defaultAnchor.getMonth(), defaultAnchor.getDate())
  }, [latest, min, today])

  const [open, setOpen] = React.useState(false)
  // Range dates are drafted here and only handed to the parent on Apply, so an
  // unfinished range never triggers a refetch. Single-day mode commits immediately.
  // Re-opening discards any range draft and shows the applied value again.
  const [draftFrom, setDraftFrom] = React.useState(from)
  const [draftTo, setDraftTo] = React.useState(to)
  const [month, setMonth] = React.useState(() =>
    startOfMonth(clampToBounds(parseClamped(from, latest) ?? today, earliest, latest)),
  )

  const selected = React.useMemo<DateRange | undefined>(
    () => buildRange(draftFrom, draftTo, earliest, latest),
    [draftFrom, draftTo, earliest, latest],
  )
  const selectedSingle = React.useMemo(
    () => {
      const parsed = parseClamped(draftFrom, latest)
      return parsed ? clampToBounds(parsed, earliest, latest) : undefined
    },
    [draftFrom, earliest, latest],
  )

  const hasStart = Boolean(draftFrom)
  const hasEnd = Boolean(draftTo)
  const isComplete = hasStart && hasEnd && (!requireDistinctDays || draftTo !== draftFrom)

  // DayPicker only applies `range_start` once a range has *both* ends, so a waiting
  // start date would render unhighlighted exactly when the user most needs to see it.
  // This modifier keeps it a filled pill for as long as the end date is outstanding.
  const awaitingEndDate = hasStart && !hasEnd
  const pendingStart = React.useMemo(() => {
    if (!awaitingEndDate) return undefined
    const start = parseClamped(draftFrom, latest)
    return start ? { pending_start: start } : undefined
  }, [awaitingEndDate, draftFrom, latest])

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) return
    setDraftFrom(from)
    setDraftTo(to)
    setMonth(startOfMonth(clampToBounds(parseClamped(from, latest) ?? today, earliest, latest)))
  }

  const handleSelect = (range: DateRange | undefined, triggerDate: Date) => {
    // Re-clicking the start day clears the range in DayPicker: treat it as a single day.
    if (!range) {
      setDraftFrom(toISODate(triggerDate))
      setDraftTo(toISODate(triggerDate))
      return
    }
    // First click of a new range: drop the stale end date so the two cannot combine
    // into a different (swapped) range than the one being picked.
    if (!range.from || !range.to) {
      setDraftFrom(range.from ? toISODate(range.from) : "")
      setDraftTo("")
      return
    }
    setDraftFrom(toISODate(range.from))
    setDraftTo(toISODate(range.to))
  }

  const handleSingleSelect = (date: Date | undefined, triggerDate: Date) => {
    // DayPicker reports `undefined` when an already-selected day is clicked again.
    // Keep that click as the selected day so one click always completes single-day mode.
    const value = toISODate(date ?? triggerDate)
    setDraftFrom(value)
    setDraftTo(value)
    onChange(value, value)
    setOpen(false)
  }

  const handleApply = () => {
    if (!isComplete) return
    onChange(draftFrom, draftTo)
    setOpen(false)
  }

  const label = from && to
    ? selectionMode === "single" && from === to
      ? formatDisplayDate(from)
      : `${formatDisplayDate(from)} - ${formatDisplayDate(to)}`
    : from
      ? `From ${formatDisplayDate(from)}`
      : to
        ? `Until ${formatDisplayDate(to)}`
        : placeholder

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button id={id} aria-label={ariaLabel} variant="outline" className={cn("w-full justify-start font-normal", className)}>
          <CalendarDays className="h-4 w-4 text-muted-foreground" />
          <span className={cn("min-w-0 truncate", from || to ? "text-foreground" : "text-muted-foreground")}>{label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-3">
        {selectionMode === "single" ? (
          <Calendar
            mode="single"
            required
            numberOfMonths={visibleMonths}
            month={month}
            onMonthChange={setMonth}
            selected={selectedSingle}
            onSelect={handleSingleSelect}
            disabled={[{ before: earliest }, { after: latest }]}
            startMonth={startOfMonth(earliest)}
            endMonth={latest}
            captionLayout={showYearDropdown ? "dropdown-years" : "label"}
            showOutsideDays={false}
          />
        ) : (
          <Calendar
            mode="range"
            min={1}
            resetOnSelect
            numberOfMonths={visibleMonths}
            month={month}
            onMonthChange={setMonth}
            selected={selected}
            modifiers={pendingStart}
            onSelect={handleSelect}
            disabled={[{ before: earliest }, { after: latest }]}
            startMonth={startOfMonth(earliest)}
            endMonth={latest}
            captionLayout={showYearDropdown ? "dropdown-years" : "label"}
            showOutsideDays={false}
          />
        )}
        {selectionMode === "range" ? (
          <div className="mt-3 flex items-center justify-between gap-3 border-t pt-3">
            <RangeStatus
              hasStart={hasStart}
              hasEnd={hasEnd}
              isComplete={isComplete}
              draftFrom={draftFrom}
              draftTo={draftTo}
            />
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                disabled={!from && !to && !draftFrom && !draftTo}
                // Clearing keeps the popover open so a new range can be picked straight
                // away; the draft is emptied too so the grid drops the old highlight.
                onClick={() => {
                  onChange("", "")
                  setDraftFrom("")
                  setDraftTo("")
                }}
              >
                Clear
              </Button>
              <Button type="button" size="sm" className="h-7 px-3 text-xs" onClick={handleApply} disabled={!isComplete}>
                Apply
              </Button>
            </div>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

/**
 * Describes where the user is in the two-step selection. While a start date is waiting
 * for its end date this is the prompt that has to stand out.
 */
export function rangeStatusText(state: {
  hasStart: boolean
  hasEnd: boolean
  isComplete: boolean
  draftFrom: string
  draftTo: string
}) {
  const { hasStart, hasEnd, isComplete, draftFrom, draftTo } = state
  if (!hasStart) return "Select a start date to begin."
  if (!hasEnd) return `Start date set to ${formatDisplayDate(draftFrom)}. Now pick the end date.`
  if (!isComplete) return "The end date must come after the start date."
  return `${formatDisplayDate(draftFrom)} – ${formatDisplayDate(draftTo)} selected. Press Apply to load it.`
}

/**
 * Tells the user exactly where they are in the two-step selection. While a start date
 * is waiting for its end date the message is highlighted so the next action is obvious.
 */
function RangeStatus(props: {
  hasStart: boolean
  hasEnd: boolean
  isComplete: boolean
  draftFrom: string
  draftTo: string
}) {
  const awaitingEndDate = props.hasStart && !props.hasEnd

  if (awaitingEndDate) {
    return (
      <p className="flex items-center gap-1.5 text-xs font-medium text-primary">
        <span className="relative flex h-1.5 w-1.5 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
        </span>
        <span>{rangeStatusText(props)}</span>
      </p>
    )
  }

  return (
    <p className={cn("text-xs", props.isComplete ? "text-muted-foreground" : "text-destructive")}>
      {rangeStatusText(props)}
    </p>
  )
}

/**
 * Keeps `today` correct across midnight for long-running dashboards. The identity is
 * preserved while the day is unchanged so DayPicker does not recompute on every render.
 */
function useToday() {
  const [today, setToday] = React.useState(startOfToday)
  React.useEffect(() => {
    const id = window.setInterval(() => {
      setToday((previous) => {
        const next = startOfToday()
        return toISODate(next) === toISODate(previous) ? previous : next
      })
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])
  return today
}

/** Parses a `YYYY-MM-DD` string and clamps it into `max`, so a stale value can never escape the grid. */
function parseClamped(value: string, max: Date) {
  const date = parseISODate(value)
  return date && date > max ? max : date
}

function clampToBounds(date: Date, min: Date, max: Date) {
  return date < min ? min : date > max ? max : date
}

/**
 * Builds the selected range from the draft strings, clamping both ends into the
 * selectable bounds so a stale value (e.g. an older URL filter) can never render as a
 * selected-but-disabled day.
 */
function buildRange(from: string, to: string, min: Date, max: Date): DateRange | undefined {
  const start = parseClamped(from, max)
  const end = parseClamped(to, max)
  const clampedStart = start ? clampToBounds(start, min, max) : undefined
  const clampedEnd = end ? clampToBounds(end, min, max) : undefined
  if (!clampedStart && !clampedEnd) return undefined
  if (clampedStart && clampedEnd && clampedEnd < clampedStart) return { from: clampedEnd, to: clampedStart }
  return { from: clampedStart, to: clampedEnd }
}
