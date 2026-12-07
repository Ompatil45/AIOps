import { NextResponse, type NextRequest } from 'next/server'

export function middleware(request: NextRequest) {
  const demo = process.env.NEXT_PUBLIC_DATA_MODE !== 'api'
  const hasSession = demo ? request.cookies.get('aiops_demo')?.value === '1' : request.cookies.has('aiops_access') || request.cookies.has('aiops_refresh')
  const { pathname, search } = request.nextUrl
  if (pathname.startsWith('/dashboard') && !hasSession) {
    const url = new URL('/auth/login', request.url)
    url.searchParams.set('next', pathname + search)
    return NextResponse.redirect(url)
  }
  if (pathname.startsWith('/auth') && hasSession && request.nextUrl.searchParams.get('reason') !== 'expired') {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }
  return NextResponse.next()
}

export const config = { matcher: ['/dashboard/:path*', '/auth/:path*'] }

