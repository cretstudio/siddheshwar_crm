"use client"

import { useEffect, useState } from "react"
import { Check, ChevronsUpDown } from "lucide-react"

import { LeadSourcePicker } from "@/components/lead-source-picker"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useLeadSourceDropdown } from "@/hooks/use-lead-source-dropdown"
import { apiFetch, apiFetchDeduped } from "@/lib/api-client"
import { API_ROUTES } from "@/lib/api-routes"
import { cn } from "@/lib/utils"

type SalesRepresentative = {
  id: string
  fullName: string
  employeeCode?: string | null
}

type BankAccount = {
  id: string
  name?: string | null
  bankName?: string | null
  handlerName?: string | null
  accountNumber?: string | null
}

function CodCollectionAccountLabel({ account }: { account: BankAccount }) {
  const handlerName = account.handlerName?.trim() || account.name?.trim() || "Unassigned handler"
  const accountSuffix = account.accountNumber?.slice(-4)

  return (
    <span className="inline-flex min-w-0 items-baseline gap-1.5 whitespace-nowrap text-left">
      <span className="truncate font-medium">{handlerName}</span>
      {accountSuffix ? <span className="shrink-0 font-mono text-xs text-muted-foreground">(••••{accountSuffix})</span> : null}
    </span>
  )
}

export function FulfillmentAssignmentFields({
  open,
  salesRepresentativeId,
  onSalesRepresentativeIdChange,
  leadSourceIds,
  onLeadSourceIdsChange,
  bankAccountId,
  onBankAccountIdChange,
  requireBankAccount = false,
  disabled = false,
}: {
  open: boolean
  salesRepresentativeId: string
  onSalesRepresentativeIdChange: (value: string) => void
  leadSourceIds: string[]
  onLeadSourceIdsChange: (value: string[]) => void
  bankAccountId: string
  onBankAccountIdChange: (value: string) => void
  requireBankAccount?: boolean
  disabled?: boolean
}) {
  const [representatives, setRepresentatives] = useState<SalesRepresentative[]>([])
  const [representativesLoading, setRepresentativesLoading] = useState(false)
  const [representativesError, setRepresentativesError] = useState("")
  const [representativeOpen, setRepresentativeOpen] = useState(false)
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([])
  const [accountsLoading, setAccountsLoading] = useState(false)
  const [accountsError, setAccountsError] = useState("")
  const [bankPickerOpen, setBankPickerOpen] = useState(false)
  const [accountKeyword, setAccountKeyword] = useState("")
  const [chosenBankAccount, setChosenBankAccount] = useState<BankAccount | null>(null)
  const [accountSearchResult, setAccountSearchResult] = useState<{ keyword: string; rows: BankAccount[]; error?: string } | null>(null)
  const accountSearch = accountKeyword.trim()
  const leadSources = useLeadSourceDropdown(open)
  const selectedRepresentative = representatives.find((item) => item.id === salesRepresentativeId)
  const selectedBankAccount = bankAccounts.find((item) => item.id === bankAccountId)
    ?? (chosenBankAccount?.id === bankAccountId ? chosenBankAccount : undefined)
  const currentSearch = accountSearchResult?.keyword === accountSearch ? accountSearchResult : null
  const visibleBankAccounts = accountSearch ? currentSearch?.rows ?? [] : bankAccounts
  const bankPickerLoading = accountSearch ? !currentSearch : accountsLoading
  const bankPickerError = accountSearch ? currentSearch?.error : accountsError

  function changeBankPickerOpen(next: boolean) {
    setBankPickerOpen(next)
    if (!next) {
      setAccountKeyword("")
      setAccountSearchResult(null)
    }
  }

  useEffect(() => {
    if (!open) return
    let cancelled = false

    const loadRepresentatives = async () => {
      setRepresentativesLoading(true)
      setRepresentativesError("")
      try {
        const response = await apiFetch(`${API_ROUTES.users.base}/admins/sales-representatives?page=1&itemPerPage=100&sortBy=createdAt&order=desc`)
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.message || data?.error || "Unable to load sales representatives.")
        const rows = Array.isArray(data?.admins) ? data.admins : Array.isArray(data?.data?.admins) ? data.data.admins : []
        if (!cancelled) setRepresentatives(rows)
      } catch (error) {
        if (!cancelled) {
          setRepresentatives([])
          setRepresentativesError(error instanceof Error ? error.message : "Unable to load sales representatives.")
        }
      } finally {
        if (!cancelled) setRepresentativesLoading(false)
      }
    }

    void loadRepresentatives()
    return () => { cancelled = true }
  }, [open])

  useEffect(() => {
    if (!open || !requireBankAccount) return
    let cancelled = false

    const loadAccounts = async () => {
      setAccountsLoading(true)
      setAccountsError("")
      try {
        const query = new URLSearchParams({ mode: "FULL", status: "ACTIVE", page: "1", limit: "100", sort: "newest" })
        const response = await apiFetchDeduped(`${API_ROUTES.bankAccounts.base}?${query.toString()}`)
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.message || data?.error || "Unable to load bank accounts.")
        if (!cancelled) setBankAccounts(Array.isArray(data?.data) ? data.data : [])
      } catch (error) {
        if (!cancelled) {
          setBankAccounts([])
          setAccountsError(error instanceof Error ? error.message : "Unable to load bank accounts.")
        }
      } finally {
        if (!cancelled) setAccountsLoading(false)
      }
    }

    void loadAccounts()
    return () => { cancelled = true }
  }, [open, requireBankAccount])

  useEffect(() => {
    if (!open || !requireBankAccount || !bankPickerOpen || !accountSearch) return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      try {
        const query = new URLSearchParams({ mode: "DROPDOWN", keyword: accountSearch, sort: "newest", page: "1", limit: "100" })
        const response = await apiFetchDeduped(`${API_ROUTES.bankAccounts.base}?${query}`)
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.message || data?.error || "Unable to search bank accounts.")
        if (!cancelled) setAccountSearchResult({ keyword: accountSearch, rows: Array.isArray(data?.data) ? data.data : [] })
      } catch (error) {
        if (!cancelled) setAccountSearchResult({
          keyword: accountSearch,
          rows: [],
          error: error instanceof Error ? error.message : "Unable to search bank accounts.",
        })
      }
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [open, requireBankAccount, bankPickerOpen, accountSearch])

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2">
        <Label>Sales Representative</Label>
        <Popover open={representativeOpen} onOpenChange={setRepresentativeOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" role="combobox" aria-expanded={representativeOpen} className="w-full justify-between font-normal" disabled={disabled || representativesLoading}>
              <span className={cn("truncate", !selectedRepresentative && "text-muted-foreground")}>
                {representativesLoading ? "Loading representatives..." : selectedRepresentative ? `${selectedRepresentative.fullName}${selectedRepresentative.employeeCode ? ` · ${selectedRepresentative.employeeCode}` : ""}` : "Unassigned"}
              </span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="z-[260] w-[var(--radix-popover-trigger-width)] p-0">
            <Command>
              <CommandInput placeholder="Search representative..." />
              <CommandList>
                <CommandEmpty>No sales representatives found.</CommandEmpty>
                <CommandGroup>
                  <CommandItem value="Unassigned" onSelect={() => { onSalesRepresentativeIdChange(""); setRepresentativeOpen(false) }}>
                    <Check className={cn("h-4 w-4", !salesRepresentativeId ? "opacity-100" : "opacity-0")} />
                    <span>Unassigned</span>
                  </CommandItem>
                  {representatives.map((representative) => (
                    <CommandItem key={representative.id} value={`${representative.fullName} ${representative.employeeCode || ""}`} onSelect={() => { onSalesRepresentativeIdChange(representative.id); setRepresentativeOpen(false) }}>
                      <Check className={cn("h-4 w-4", salesRepresentativeId === representative.id ? "opacity-100" : "opacity-0")} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{representative.fullName}</span>
                        {representative.employeeCode ? <span className="block truncate text-xs text-muted-foreground">Employee code: {representative.employeeCode}</span> : null}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        {representativesError ? <p className="text-xs text-destructive">{representativesError}</p> : null}
      </div>

      <LeadSourcePicker
        className="min-w-0"
        label="Lead Sources"
        sources={leadSources.data}
        selectedIds={leadSourceIds}
        onSelectedIdsChange={onLeadSourceIdsChange}
        loading={leadSources.loading}
        error={leadSources.error}
        disabled={disabled}
      />

      {requireBankAccount ? (
        <div className="space-y-2 sm:col-span-2">
          <Label>COD Collection Account *</Label>
          <Popover open={open && !disabled && bankPickerOpen} onOpenChange={changeBankPickerOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" role="combobox" aria-label="COD collection account" aria-expanded={open && !disabled && bankPickerOpen} disabled={disabled} className="w-full justify-between font-normal">
                {selectedBankAccount ? <CodCollectionAccountLabel account={selectedBankAccount} /> : "Choose collection account"}
                <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="z-[260] w-[var(--radix-popover-trigger-width)] p-0">
              <Command shouldFilter={false}>
                <CommandInput
                  aria-label="Search collection accounts"
                  placeholder="Search accounts"
                  maxLength={150}
                  value={accountKeyword}
                  onValueChange={(keyword) => {
                    if (keyword.trim() !== accountSearch) setAccountSearchResult(null)
                    setAccountKeyword(keyword)
                  }}
                />
                <CommandList>
                  {bankPickerLoading ? (
                    <p role="status" className="px-3 py-3 text-sm text-muted-foreground">Loading accounts...</p>
                  ) : bankPickerError ? (
                    <p role="alert" className="px-3 py-3 text-sm text-destructive">{bankPickerError}</p>
                  ) : (
                    <>
                      <CommandEmpty>{accountSearch ? "No accounts match your search." : "No active accounts available."}</CommandEmpty>
                      <CommandGroup>
                        {visibleBankAccounts.map((result) => {
                          const account = bankAccounts.find((item) => item.id === result.id) ?? result
                          return (
                            <CommandItem key={account.id} value={account.id} onSelect={() => {
                              setChosenBankAccount(account)
                              onBankAccountIdChange(account.id)
                              changeBankPickerOpen(false)
                            }}>
                              <Check className={cn("h-4 w-4 shrink-0", account.id !== bankAccountId && "opacity-0")} />
                              <CodCollectionAccountLabel account={account} />
                            </CommandItem>
                          )
                        })}
                      </CommandGroup>
                    </>
                  )}
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        </div>
      ) : null}
    </div>
  )
}
