"use client"

import { DateRangeFilter } from "@/components/date-range-filter"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DATE_RANGE_PRESET_OPTIONS, type DateRangePreset } from "@/lib/date-range-presets"
import { cn } from "@/lib/utils"

type DatePresetControlProps = {
  preset: DateRangePreset
  onPresetChange: (preset: DateRangePreset) => void
  startDate: string
  endDate: string
  onRangeChange: (startDate: string, endDate: string) => void
  min?: string
  max?: string
  disabled?: boolean
  id?: string
  className?: string
  selectClassName?: string
  pickerClassName?: string
  options?: ReadonlyArray<{ value: DateRangePreset; label: string }>
}

export function DatePresetControl({
  preset,
  onPresetChange,
  startDate,
  endDate,
  onRangeChange,
  min,
  max,
  disabled = false,
  id = "date-range-preset",
  className,
  selectClassName,
  pickerClassName,
  options = DATE_RANGE_PRESET_OPTIONS,
}: DatePresetControlProps) {
  const singleDay = preset === "singleDay"
  const customRange = preset === "customRange"

  return (
    <div className={cn("flex flex-col gap-2 sm:flex-row sm:items-center", className)}>
      <Select value={preset} onValueChange={(value) => onPresetChange(value as DateRangePreset)} disabled={disabled}>
        <SelectTrigger id={id} className={cn("h-9 w-full bg-white sm:w-44", selectClassName)} aria-label="Date range">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {singleDay || customRange ? (
        <DateRangeFilter
          from={startDate}
          to={singleDay ? startDate : endDate}
          onChange={(from, to) => onRangeChange(from, singleDay ? from : to)}
          min={min}
          max={max}
          selectionMode={singleDay ? "single" : "range"}
          months={singleDay ? 1 : 2}
          placeholder={singleDay ? "Select day" : "Date Range"}
          className={cn("h-9 bg-white sm:w-64", pickerClassName)}
        />
      ) : null}
    </div>
  )
}
