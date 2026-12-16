import { formatDisplayDate } from "@/lib/date"

const timeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
})

export function IstTimestamp({ value, fallback = "-" }: { value?: string | null; fallback?: string }) {
  const timestamp = value ? new Date(value) : null
  if (!timestamp || Number.isNaN(timestamp.getTime())) return fallback

  return (
    <time dateTime={timestamp.toISOString()} className="block">
      <span className="block">{formatDisplayDate(timestamp)}</span>
      <span className="block text-xs text-muted-foreground">{timeFormatter.format(timestamp)}</span>
    </time>
  )
}
