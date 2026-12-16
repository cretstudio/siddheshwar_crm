"use client"

import { useState } from "react"
import { ChevronsUpDown, X } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Textarea } from "@/components/ui/textarea"
import { sortLeadSourcesSelectedFirst, type LeadSourceOption } from "@/lib/lead-source"
import { cn } from "@/lib/utils"

export function LeadSourcePicker({
  sources,
  selectedIds,
  onSelectedIdsChange,
  note = "",
  onNoteChange,
  loading = false,
  error = null,
  disabled = false,
  label = "Lead Sources",
  optionLabel = "source",
  labelClassName,
  className,
}: {
  sources: LeadSourceOption[]
  selectedIds: string[]
  onSelectedIdsChange: (ids: string[]) => void
  note?: string
  onNoteChange?: (note: string) => void
  loading?: boolean
  error?: string | null
  disabled?: boolean
  label?: string
  optionLabel?: string
  labelClassName?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const selected = selectedIds.map((id) => sources.find((source) => source.id === id) || {
    id,
    name: `Previously selected ${optionLabel}`,
    slug: "",
  })

  const toggle = (id: string) => {
    onSelectedIdsChange(
      selectedIds.includes(id)
        ? selectedIds.filter((value) => value !== id)
        : [...selectedIds, id],
    )
  }

  return (
    <div className={cn("space-y-2", className)}>
      <Label className={labelClassName}>{label}</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" role="combobox" aria-expanded={open} disabled={disabled || loading} className="h-auto min-h-10 w-full justify-between gap-2 py-1.5 font-normal">
            <span className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-hidden text-left">
              {loading ? (
                <span className="text-muted-foreground">Loading {optionLabel}s...</span>
              ) : selected.length ? (
                selected.slice(0, 2).map((source) => (
                  <Badge
                    key={source.id}
                    variant="outline"
                    aria-label={`Remove ${source.name}`}
                    className="min-w-0 max-w-24 shrink gap-1 border-orange-500 bg-white pr-1 font-normal text-orange-600 hover:bg-orange-50"
                    onClick={(event) => {
                      event.stopPropagation()
                      if (!disabled) toggle(source.id)
                    }}
                  >
                    <span className="min-w-0 truncate">{source.name}</span>
                    {!disabled && <X className="h-3 w-3 shrink-0" />}
                  </Badge>
                ))
              ) : (
                <span className="text-muted-foreground">Select {optionLabel}s</span>
              )}
              {!loading && selected.length > 2 && <span className="shrink-0 text-sm text-muted-foreground" title={selected.slice(2).map((source) => source.name).join(", ")} aria-label={`${selected.length - 2} more selected ${optionLabel}s`}>...</span>}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="z-[240] w-[var(--radix-popover-trigger-width)] p-0">
          <Command>
            <CommandInput placeholder={`Search ${optionLabel}s...`} />
            <CommandList>
              <CommandEmpty>No active {optionLabel}s found.</CommandEmpty>
              <CommandGroup>
                {sortLeadSourcesSelectedFirst(sources, selectedIds).map((source) => (
                  <CommandItem key={source.id} value={`${source.name} ${source.slug}`} onSelect={() => toggle(source.id)}>
                    <Checkbox
                      checked={selectedIds.includes(source.id)}
                      onCheckedChange={() => toggle(source.id)}
                      onClick={(event) => event.stopPropagation()}
                      aria-label={`Select ${source.name}`}
                    />
                    <span className="min-w-0 truncate font-medium">{source.name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {onNoteChange && <Textarea value={note} maxLength={5000} rows={2} disabled={disabled} onChange={(event) => onNoteChange(event.target.value)} placeholder="Optional attribution note" />}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
