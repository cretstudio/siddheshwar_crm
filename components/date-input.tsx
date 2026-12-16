"use client"

import { DateRangeFilter } from "@/components/date-range-filter"

type DateInputProps = {
  value: string
  onChange: (value: string) => void
  id?: string
  ariaLabel?: string
  min?: string
  max?: string
  placeholder?: string
  showYearDropdown?: boolean
  className?: string
}

/** Calendar-backed date field with a stable `DD/MM/YYYY` visual format. */
export function DateInput({
  value,
  onChange,
  id,
  ariaLabel,
  min,
  max,
  placeholder = "DD/MM/YYYY",
  showYearDropdown = true,
  className,
}: DateInputProps) {
  return (
    <DateRangeFilter
      id={id}
      ariaLabel={ariaLabel}
      from={value}
      to={value}
      onChange={(from) => onChange(from)}
      min={min}
      max={max}
      selectionMode="single"
      months={1}
      placeholder={placeholder}
      showYearDropdown={showYearDropdown}
      className={className}
    />
  )
}
