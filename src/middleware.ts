import { NextResponse, type NextRequest } from 'next/server'

const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/

function redirect(request: NextRequest, path: string) {
  const destination = new URL(path, request.url)
  const host = request.headers.get('host')
  // Preserve the browser's loopback host even when the server binds to another alias.
  if (host && loopback.test(destination.host) && loopback.test(host)) {
    destination.host = host
  }
  return NextResponse.redirect(destination)
}

export function middleware(request: NextRequest) {
  const demo = process.env.NEXT_PUBLIC_DATA_MODE !== 'api'
  const hasSession = demo
    ? request.cookies.get('aiops_demo')?.value === '1'
    : request.cookies.has('aiops_access') ||
      request.cookies.has('aiops_refresh')
  const { pathname, search } = request.nextUrl
  if (pathname.startsWith('/dashboard') && !hasSession) {
    return redirect(
      request,
      '/auth/login?' + new URLSearchParams({ next: pathname + search }),
    )
  }
  if (
    pathname.startsWith('/auth') &&
    hasSession &&
    request.nextUrl.searchParams.get('reason') !== 'expired'
  ) {
    return redirect(request, '/dashboard')
  }
  return NextResponse.next()
}

export const config = { matcher: ['/dashboard/:path*', '/auth/:path*'] }
