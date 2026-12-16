import {
  BarChart3,
  Barcode,
  Bell,
  BookOpen,
  Boxes,
  Calculator,
  GalleryVerticalEnd,
  GitBranch,
  BadgePercent,
  ClipboardCheck,
  FileBarChart,
  ImageIcon,
  Landmark,
  MapPin,
  MessageSquare,
  FileText,
  Home,
  Menu,
  Newspaper,
  Package,
  PackageCheck,
  PanelsTopLeft,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Star,
  Tags,
  Truck,
  UploadCloud,
  UserCheck,
  Users,
  Video,
  Wallet,
  Warehouse,
  XCircle,
} from "lucide-react"
import type React from "react"
import { getAuthPermissions, getAuthUserType, isSuperAdminUser, type AuthUser } from "@/lib/store/auth-slice"

export type NavigationItem = {
  title: string
  url: string
  icon: React.ComponentType<{ className?: string }>
  roles?: string[]
  accessElement?: string
  accessElements?: string[]
  routeAliases?: string[]
  reloadDocument?: boolean
  canAccess?: (user: AuthUser | null | undefined) => boolean
}

export type NavigationGroup = {
  title: string
  icon: React.ComponentType<{ className?: string }>
  items: NavigationItem[]
  roles?: string[]
  accessElement?: string
}

export const navigationConfig: { groups: NavigationGroup[] } = {
  groups: [
    {
      title: "Main",
      accessElement: "Dashboard",
      icon: Home,
      items: [
        {
          title: "Dashboard",
          accessElement: "Dashboard",
          url: "/dashboard",
          icon: Home,
        },
      ],
    },
    {
      title: "Offline Sale",
      accessElement: "Offline Sale",
      icon: Calculator,
      items: [
        {
          title: "Offline Sale",
          url: "/offlinesale",
          icon: Calculator,
        },
      ],
    },
    {
      title: "Media Library",
      accessElement: "Media Library",
      icon: ImageIcon,
      items: [
        {
          title: "Media Library",
          url: "/media",
          icon: ImageIcon,
        },
      ],
    },
    {
      title: "Products",
      accessElement: "Products",
      icon: Package,
      items: [
        {
          title: "Products",
          url: "/products",
          icon: Package,
        },
        {
          title: "Bulk Upload",
          url: "/products/bulk-upload",
          icon: UploadCloud,
        },
        {
          title: "Categories",
          url: "/categories",
          icon: FileText,
        },
        {
          title: "Tags",
          url: "/tags",
          icon: Tags,
        },
        {
          title: "Custom Collections",
          url: "/collections",
          icon: GalleryVerticalEnd,
        },
        {
          title: "Reviews",
          url: "/reviews",
          icon: Star,
        },
        {
          title: "Barcodes",
          url: "/dashboard/barcodes",
          icon: Barcode,
        },
      ],
    },
    {
      title: "Sales",
      accessElement: "Sales",
      icon: ShoppingCart,
      items: [
        {
          title: "Orders",
          url: "/orders",
          icon: ShoppingCart,
        },
        {
          title: "Cancellation Requests",
          url: "/orders/cancellation-requests",
          icon: XCircle,
        },
        {
          title: "Returns",
          url: "/returns",
          icon: RotateCcw,
        },
        {
          title: "Sales Performance",
          url: "/sales-performance",
          icon: BarChart3,
          routeAliases: ["/reports"],
          reloadDocument: true,
        },
      ],
    },
    {
      title: "Lead Sources",
      accessElement: "Sales",
      icon: GitBranch,
      items: [
        {
          title: "Lead Sources",
          url: "/lead-sources",
          icon: GitBranch,
          accessElements: ["Sales", "Lead Sources"],
        },
        {
          title: "Source Performance",
          url: "/lead-sources/performance",
          icon: BarChart3,
          accessElements: ["Sales", "Lead Sources"],
          reloadDocument: true,
        },
      ],
    },
    {
      title: "Self Delivery",
      accessElement: "Shipping",
      icon: PackageCheck,
      items: [
        {
          title: "Self Delivery",
          url: "/self-delivery",
          icon: PackageCheck,
        },
      ],
    },
    {
      title: "Inventory",
      accessElement: "Inventory",
      icon: Warehouse,
      items: [
        {
          title: "Inventory",
          url: "/inventory",
          icon: Warehouse,
        },
        {
          title: "Stock Adjustments",
          url: "/stock-adjustments",
          icon: Boxes,
        },
        {
          title: "Stock Audits",
          url: "/stock-audits",
          icon: ClipboardCheck,
        },
      ],
    },
    {
      title: "Customers",
      accessElement: "Customers",
      icon: Users,
      items: [
        {
          title: "Customers",
          url: "/customers",
          icon: Users,
        },
        {
          title: "Wallet",
          url: "/wallet",
          icon: Wallet,
        },
      ],
    },
    {
      title: "Bank Accounts",
      accessElement: "Bank Accounts",
      icon: Landmark,
      items: [
        {
          title: "Bank Accounts",
          url: "/bank-accounts",
          icon: Landmark,
          accessElements: ["bank-account-read", "Bank Accounts"],
        },
      ],
    },
    {
      title: "Expenses",
      accessElement: "Expenses",
      icon: Calculator,
      items: [
        {
          title: "Expenses",
          url: "/expenses",
          icon: Calculator,
          accessElements: ["expense-read", "Expenses"],
        },
        {
          title: "Expense Categories",
          url: "/expenses/categories",
          icon: Tags,
          accessElements: ["expense-category-read", "Expenses"],
        },
      ],
    },
    {
      title: "Marketing",
      accessElement: "Marketing",
      icon: BadgePercent,
      items: [
        {
          title: "Coupons",
          url: "/coupons",
          icon: BadgePercent,
        },
        {
          title: "Referrals",
          url: "/referrals",
          icon: UserCheck,
        },
      ],
    },
    {
      title: "Operations",
      accessElement: "Operations",
      icon: Truck,
      items: [
        {
          title: "Video Consultation",
          url: "/video-consultations",
          icon: Video,
        },
        {
          title: "Try At Home",
          url: "/try-at-home",
          icon: Home,
        },
        {
          title: "Contact Requests",
          url: "/contact-requests",
          icon: MessageSquare,
        },
        {
          title: "Restock Requests",
          url: "/notify-me",
          icon: Bell,
        },
        {
          title: "Abandoned Carts",
          url: "/abandoned-carts",
          icon: ShoppingCart,
          accessElements: ["Operations", "abandoned-cart-view"],
        },
      ],
    },
    {
      title: "Notifications",
      accessElement: "Notifications",
      icon: Bell,
      items: [
        {
          title: "Notifications",
          url: "/notifications",
          icon: Bell,
        },
      ],
    },
    {
      title: "Shipping",
      accessElement: "Shipping",
      icon: Truck,
      items: [
        {
          title: "Shipping",
          url: "/shipping",
          icon: Truck,
        },
      ],
    },
    {
      title: "Reports",
      accessElement: "Reports",
      icon: BarChart3,
      items: [
        {
          title: "Sales Reports",
          url: "/reports/sales",
          icon: FileBarChart,
        },
        {
          title: "Customer Reports",
          url: "/reports/customers",
          icon: FileBarChart,
        },
      ],
    },
    {
      title: "Page Builder",
      accessElement: "Page Builder",
      icon: Newspaper,
      items: [
        {
          title: "Homepage Builder",
          url: "/page-builder",
          icon: PanelsTopLeft,
          accessElements: ["Page Builder", "cms"],
        },
        {
          title: "Static Pages",
          url: "/static-pages",
          icon: FileText,
          accessElements: ["Page Builder", "cms"],
        },
        {
          title: "Blogs",
          url: "/blogs",
          icon: BookOpen,
          accessElements: ["Blogs", "Blog", "Page Builder", "cms"],
        },
        {
          title: "Header Navigation",
          url: "/page-builder/header-navigation",
          icon: Menu,
          accessElements: ["Page Builder", "cms"],
        },
        {
          title: "Legal Documents",
          url: "/page-builder/legal-document",
          icon: FileText,
          accessElements: ["static-page-view"],
          canAccess: canViewLegalDocuments,
        },
      ],
    },
    {
      title: "App",
      accessElement: "App",
      icon: Smartphone,
      items: [
        {
          title: "Versions",
          url: "/app/versions",
          icon: Smartphone,
        },
      ],
    },
    {
      title: "Administration",
      accessElement: "Administration",
      icon: Settings,
      items: [
        {
          title: "Employees",
          url: "/employees",
          icon: UserCheck,
        },
        {
          title: "Roles & Permissions",
          url: "/roles-permissions",
          icon: ShieldCheck,
        },
        {
          title: "Store Settings",
          url: "/settings/store",
          icon: Settings,
        },
        {
          title: "GST",
          url: "/gst",
          icon: BadgePercent,
        },
        {
          title: "Service Areas",
          url: "/service-areas",
          icon: MapPin,
        },
      ],
    },
  ],
}

export const filterNavigationByRole = (role: string) => {
  const isAllowed = (itemRoles?: string[]) => {
    if (!itemRoles) return true
    return itemRoles.includes(role)
  }

  const groups = navigationConfig.groups
    .filter((group) => isAllowed(group.roles))
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => isAllowed(item.roles)),
    }))
    .filter((group) => group.items.length > 0)

  return { groups }
}

const normalizeAccessElement = (value: string) => value.trim().toLowerCase()

export const getAuthAccessElements = (user: AuthUser | null | undefined): Set<string> =>
  new Set(
    getAuthPermissions(user)
      .map((permission) => permission.accessElement)
      .filter((accessElement): accessElement is string => Boolean(accessElement))
      .map(normalizeAccessElement),
  )

export const canAccessAccessElement = (
  user: AuthUser | null | undefined,
  accessElement?: string,
  accessibleElements: Set<string> = getAuthAccessElements(user),
): boolean => {
  if (!accessElement) return false
  const normalizedAccessElement = normalizeAccessElement(accessElement)
  return accessibleElements.has(normalizedAccessElement)
    || (normalizedAccessElement === "offline sale" && accessibleElements.has("pos billing"))
}

const getItemAccessElements = (group: NavigationGroup, item: NavigationItem): string[] =>
  Array.from(new Set([
    ...(item.accessElements ?? []),
    ...(item.accessElement ? [item.accessElement] : []),
    group.accessElement || group.title,
  ].map(normalizeAccessElement)))

export function canViewLegalDocuments(user: AuthUser | null | undefined) {
  return isSuperAdminUser(user) || getAuthUserType(user)?.trim().toLowerCase() === "admin"
    || canAccessAccessElement(user, "static-page-view")
}

export function canEditLegalDocuments(user: AuthUser | null | undefined) {
  return canViewLegalDocuments(user) && (
    isSuperAdminUser(user) || getAuthUserType(user)?.trim().toLowerCase() === "admin"
    || canAccessAccessElement(user, "static-page-update")
  )
}

export const filterNavigationByUser = (user: AuthUser | null | undefined) => {
  if (isSuperAdminUser(user)) {
    return { groups: navigationConfig.groups }
  }

  const accessibleElements = getAuthAccessElements(user)
  const canAccess = (accessElement?: string) => canAccessAccessElement(user, accessElement, accessibleElements)
  const groups = navigationConfig.groups
    .map((group) => {
      const items = group.items.filter((item) =>
        item.canAccess ? item.canAccess(user) : getItemAccessElements(group, item).some(canAccess),
      )
      if (items.length === 0) return null
      const groupAccessible = canAccess(group.accessElement || group.title)
      return groupAccessible ? { ...group, items } : { ...group, items, accessElement: undefined }
    })
    .filter((group): group is NavigationGroup => group !== null)

  return { groups }
}

type RouteAccessEntry = { path: string; accessElements: string[]; exact?: boolean; canAccess?: NavigationItem["canAccess"] }

export const normalizeRoutePath = (path: string) => {
  let normalized = path.trim()
  if (!normalized.startsWith("/")) normalized = `/${normalized}`
  if (normalized.length > 1) normalized = normalized.replace(/\/+$/, "")
  return normalized
}

const getPathname = (pathname: string) => {
  const raw = (pathname || "").split("?")[0].split("#")[0]
  return normalizeRoutePath(raw)
}

/**
 * Whether a path belongs to a nav item's url. Dashboard needs its own rule so
 * /dashboard/barcodes cannot light up Dashboard as well, and Barcodes is also
 * reachable at the bare /barcodes path.
 */
export const matchesNavUrl = (url: string, path: string) => {
  if (url === "/dashboard") return path === url
  if (url === "/dashboard/barcodes") {
    return path === "/dashboard/barcodes" || path === "/barcodes"
  }
  return path === url || path.startsWith(`${url}/`)
}

/**
 * The single nav item to highlight for a pathname, or null when nothing matches.
 *
 * Prefix matching means a sub-page matches its parent too, so both would light
 * up at once. The deepest match wins instead: on /products/bulk-upload that is
 * Bulk Upload and not Products, on /page-builder/header-navigation it is Header
 * Navigation and not Homepage Builder. Pages nested under an item with no nav
 * entry of its own, such as /page-builder/header-navigation/add, fall back to
 * the nearest item above them.
 */
export const activeNavUrl = (pathname: string, items: NavigationItem[]) => {
  const path = getPathname(pathname)
  let best: NavigationItem | undefined
  for (const item of items) {
    if (!matchesNavUrl(item.url, path)) continue
    if (!best || item.url.length > best.url.length) best = item
  }
  return best?.url ?? null
}

const buildRouteAccessMap = (): RouteAccessEntry[] => {
  const entries: RouteAccessEntry[] = []
  for (const group of navigationConfig.groups) {
    for (const item of group.items) {
      const accessElements = getItemAccessElements(group, item)
      entries.push({ path: normalizeRoutePath(item.url), accessElements, canAccess: item.canAccess })
      for (const alias of item.routeAliases ?? []) {
        entries.push({ path: normalizeRoutePath(alias), accessElements, exact: true, canAccess: item.canAccess })
      }
    }
  }
  return entries
}

const ROUTE_ACCESS_ENTRIES = buildRouteAccessMap()
const DASHBOARD_HOME_PATH = normalizeRoutePath("/dashboard")

/**
 * Resolves the access elements that guard a dashboard path by matching it
 * against the navigation configuration. Static module URLs take precedence
 * over the dashboard home, so nested pages under a module (e.g. details or
 * add/edit pages) inherit the module's access elements instead of the
 * dashboard's. Unlisted paths return `null`.
 */
const getRouteAccessEntry = (pathname: string): RouteAccessEntry | null => {
  const path = getPathname(pathname)
  if (!path) return null

  const matches: RouteAccessEntry[] = []
  for (const entry of ROUTE_ACCESS_ENTRIES) {
    if (entry.path === path) {
      matches.push(entry)
    } else if (!entry.exact && entry.path !== DASHBOARD_HOME_PATH && path.startsWith(`${entry.path}/`)) {
      matches.push(entry)
    }
  }

  if (matches.length === 0) return null
  return matches.reduce((mostSpecific, entry) =>
    entry.path.length > mostSpecific.path.length ? entry : mostSpecific,
  )
}

export const getRouteAccessElements = (pathname: string): string[] | null =>
  getRouteAccessEntry(pathname)?.accessElements ?? null

/**
 * Primary access element guarding a dashboard path. Kept for convenience;
 * use `getRouteAccessElements` when a route accepts more than one element.
 */
export const getRouteAccessElement = (pathname: string): string | null =>
  getRouteAccessElements(pathname)?.[0] ?? null

/**
 * Whether a user may open a dashboard path directly, ignoring how they arrived
 * (sidebar, bookmark, or URL). Super admins always pass. Module routes match
 * the navigation configuration; users must hold the matching access element.
 * The `/dashboard` home is itself a module route and therefore requires the
 * "Dashboard" access element; unlisted helper pages stay reachable by any
 * authenticated user so nothing else gets locked out.
 */
export const canAccessRouteByUser = (
  user: AuthUser | null | undefined,
  pathname: string,
): boolean => {
  if (isSuperAdminUser(user)) return true

  const path = getPathname(pathname)
  const entry = getRouteAccessEntry(path)
  if (!entry) return true
  if (entry.canAccess) return entry.canAccess(user)

  const accessibleElements = getAuthAccessElements(user)
  if (accessibleElements.size === 0) return false

  return entry.accessElements.some((element) => canAccessAccessElement(user, element, accessibleElements))
}

/**
 * First nav item the user may open. Used as the landing target when a user
 * without the "Dashboard" module tries to open the dashboard home.
 */
export const getFirstAccessibleRoute = (user: AuthUser | null | undefined): string | null => {
  if (isSuperAdminUser(user)) return DASHBOARD_HOME_PATH
  const firstItem = filterNavigationByUser(user).groups[0]?.items?.[0]
  return firstItem?.url ?? null
}
