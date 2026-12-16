import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// Define role-based route access
const rolePermissions: Record<string, string[]> = {
  // Admin has access to all routes
  admin: ['*'],

  // Manager has access to everything except POS and employee management
  manager: [
    '/dashboard',
    '/dashboard/products',
    '/dashboard/inventory',
    '/dashboard/categories',
    '/dashboard/sales',
    '/dashboard/customers',
    '/dashboard/suppliers',
    '/dashboard/reports',
    '/dashboard/profit',
  ],

  // Cashier has limited access
  cashier: [
    '/dashboard',
    '/dashboard/pos',
    '/dashboard/sales',
  ],
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Nested static "add" routes are shadowed by the dashboard placeholder
  // catch-all. Resolve this URL through the existing dynamic product route.
  if (pathname === '/dashboard/products/add') {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard/products/add-product'
    return NextResponse.rewrite(url)
  }

  if (pathname === '/dashboard/categories/add') {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard/categories/new-category'
    return NextResponse.rewrite(url)
  }

  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/static/') ||
    pathname.startsWith('/auth/') ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next()
  }

  // Auth is handled client-side by AuthProvider because tokens are stored for
  // calls to the external Express API.
  return NextResponse.next()
}

// Configure which paths the proxy will run on
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - auth (authentication pages)
     */
    '/((?!api|_next/static|_next/image|favicon.ico|auth).*)',
  ],
}
