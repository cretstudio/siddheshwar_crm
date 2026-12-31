"use client"

import type * as React from "react"
import { useEffect, useState } from "react"
import { ChevronRight, Loader2 } from "lucide-react"
import Image from "next/image"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import Link, { useLinkStatus } from "next/link"
import { usePathname } from "next/navigation"
import { useSession } from "@/hooks/use-auth"
import { useAppSelector } from "@/hooks/use-redux"
import { activeNavUrl, filterNavigationByUser } from "@/lib/navigation"
import { useNotificationCenter } from "@/components/notification-listener"
import {
  formatNeedsActionCount,
  needsActionCountForGroup,
  needsActionCountForUrl,
} from "@/lib/needs-action-counts"
import { cn } from "@/lib/utils"
import { BRAND_NAME } from "@/lib/brand"

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()
  const { data: session } = useSession()
  const authUser = useAppSelector((state) => state.auth.user)
  
  // Get navigation items filtered by API userType and role permissions.
  const currentUser = authUser || session?.user
  const { groups: visibleGroups } = filterNavigationByUser(currentUser)
  const { needsActionCounts } = useNotificationCenter()
  // Only the deepest matching item is highlighted, so a sub-page such as Bulk
  // Upload or Header Navigation lights up on its own without its parent module
  // lighting up too. See activeNavUrl.
  const activeUrl = activeNavUrl(
    pathname,
    visibleGroups.flatMap((group) => group.items),
  )
  const isActiveUrl = (url: string) => activeUrl === url
  const activeGroupTitle = visibleGroups.find(
    (group) => group.title !== "Main" && group.items.some((item) => isActiveUrl(item.url))
  )?.title
  const [openGroups, setOpenGroups] = useState<string[]>(activeGroupTitle ? [activeGroupTitle] : [])
  const handleNavigationClick = () => {
    if (isMobile) setOpenMobile(false)
  }

  useEffect(() => {
    if (activeGroupTitle) setOpenGroups([activeGroupTitle])
  }, [activeGroupTitle])

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/dashboard" className="rounded-md" onClick={handleNavigationClick}>
                <div className="flex aspect-square size-8 items-center justify-center overflow-hidden rounded-md bg-white">
                  <Image src="/ln.png" alt={`${BRAND_NAME} logo`} width={32} height={32} className="h-full w-full object-contain" priority />
                </div>

                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold text-slate-950">{BRAND_NAME}</span>
                  <span className="truncate text-xs font-medium text-slate-600">Enterprise</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {visibleGroups.map((group) => {
          if (group.title === "Main") {
            return (
              <SidebarGroup key={group.title} className="px-1 py-0.5">
                <SidebarGroupContent>
                  <SidebarMenu>
                    {group.items.map((item) => {
                      const actionCount = needsActionCountForUrl(needsActionCounts, item.url)
                      return <SidebarMenuItem key={item.title}>
                        <SidebarMenuButton asChild isActive={isActiveUrl(item.url)} className={actionCount ? "pr-10" : undefined}>
                          <Link href={item.url} onClick={handleNavigationClick}>
                            <SidebarLinkIcon icon={item.icon} />
                            <span>{item.title}</span>
                          </Link>
                        </SidebarMenuButton>
                        <NeedsActionBadge count={actionCount} />
                      </SidebarMenuItem>
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            )
          }

          const groupActive = group.items.some((item) => isActiveUrl(item.url))
          const groupActionCount = needsActionCountForGroup(needsActionCounts, group.items.map((item) => item.url))
          const singleDirectItem = group.items.length === 1 && group.items[0].title === group.title ? group.items[0] : null

          if (singleDirectItem) {
            const actionCount = needsActionCountForUrl(needsActionCounts, singleDirectItem.url)
            return (
              <SidebarGroup key={group.title} className="px-1 py-0.5">
                <SidebarGroupContent>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        isActive={isActiveUrl(singleDirectItem.url)}
                        className={cn("h-9 gap-2.5 px-3 text-sm font-semibold data-[active=true]:bg-slate-100 data-[active=true]:text-slate-950 data-[active=true]:[&>svg]:text-slate-950 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0", actionCount && "pr-14")}
                      >
                        <Link href={singleDirectItem.url} onClick={handleNavigationClick}>
                          <SidebarLinkIcon icon={singleDirectItem.icon} />
                          <span>{singleDirectItem.title}</span>
                        </Link>
                      </SidebarMenuButton>
                      <NeedsActionBadge count={actionCount} className="right-8" />
                    </SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            )
          }

          return (
            <Collapsible
              key={group.title}
              open={openGroups.includes(group.title)}
              onOpenChange={(open) => setOpenGroups((current) =>
                open
                  ? current.includes(group.title) ? current : [...current, group.title]
                  : current.filter((title) => title !== group.title)
              )}
              className="group/collapsible"
            >
              <SidebarGroup className="px-1 py-0.5">
                <CollapsibleTrigger asChild>
                  <button
                    className={cn(
                      "flex h-9 w-full items-center gap-2.5 rounded-md px-3 text-left text-sm font-semibold text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0",
                      groupActive && "bg-slate-100 text-slate-950 [&>svg]:text-slate-950"
                    )}
                  >
                    <group.icon className="h-4 w-4 shrink-0" />
                    <span className="flex-1 truncate group-data-[collapsible=icon]:hidden">
                      {group.title}
                    </span>
                    {groupActionCount > 0 && <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-red-700 group-data-[collapsible=icon]:hidden">{formatNeedsActionCount(groupActionCount)}</span>}
                    <ChevronRight className="h-4 w-4 transition-transform group-data-[state=open]/collapsible:rotate-90 group-data-[collapsible=icon]:hidden" />
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <SidebarGroupContent className="pt-1.5">
                    <SidebarMenu className="space-y-0.5">
                      {group.items.map((item) => {
                        const actionCount = needsActionCountForUrl(needsActionCounts, item.url)
                        const ItemLink = item.reloadDocument ? "a" : Link
                        return <SidebarMenuItem key={item.title}>
                          <SidebarMenuButton
                            asChild
                            isActive={isActiveUrl(item.url)}
                            className={cn("h-8 pl-7 data-[active=true]:bg-slate-200/90 data-[active=true]:font-semibold data-[active=true]:text-slate-950 data-[active=true]:[&>svg]:text-slate-950 group-data-[collapsible=icon]:pl-2", actionCount && "pr-10")}
                          >
                            <ItemLink href={item.url} onClick={item.reloadDocument ? undefined : () => {
                              setOpenGroups([group.title])
                              handleNavigationClick()
                            }}>
                              {item.reloadDocument ? <item.icon className="h-4 w-4" /> : <SidebarLinkIcon icon={item.icon} />}
                              <span>{item.title}</span>
                            </ItemLink>
                          </SidebarMenuButton>
                          <NeedsActionBadge count={actionCount} />
                        </SidebarMenuItem>
                      })}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </CollapsibleContent>
              </SidebarGroup>
            </Collapsible>
          )
        })}
      </SidebarContent>
      <SidebarFooter />
      <SidebarRail />
    </Sidebar>
  )
}

function SidebarLinkIcon({ icon: Icon }: { icon: React.ComponentType<{ className?: string }> }) {
  const { pending } = useLinkStatus()

  return (
    <>
      {pending ? <Loader2 aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" /> : <Icon className="h-4 w-4" />}
      <span role="status" className="sr-only">{pending ? "Loading page…" : ""}</span>
    </>
  )
}

function NeedsActionBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null
  return <SidebarMenuBadge className={cn("rounded-full bg-red-100 text-red-700", className)}>{formatNeedsActionCount(count)}</SidebarMenuBadge>
}
