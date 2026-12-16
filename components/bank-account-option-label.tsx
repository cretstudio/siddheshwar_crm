import { cn } from "@/lib/utils"

export type BankAccountOption = {
  name?: string | null
  bankName?: string | null
  accountNumber?: string | null
}

export function BankAccountOptionLabel({
  account,
  className,
}: {
  account: BankAccountOption
  className?: string
}) {
  const name = account.name?.trim() || "Unnamed account"
  const bankName = account.bankName?.trim()
  const accountSuffix = account.accountNumber?.slice(-2)
  const bankDetail = [bankName, accountSuffix ? `··${accountSuffix}` : ""].filter(Boolean).join(" ")

  return (
    <span className={cn("inline-flex min-w-0 max-w-full items-baseline gap-1.5", className)}>
      <span className="truncate">{name}</span>
      {bankDetail ? <span className="shrink-0 text-xs text-muted-foreground">({bankDetail})</span> : null}
    </span>
  )
}
