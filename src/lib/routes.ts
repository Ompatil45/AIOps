export const dashboardSections = [
  'machines',
  'logs',
  'anomalies',
  'incidents',
  'maintenance',
  'alerts',
  'system',
  'settings',
] as const

type DashboardSection = (typeof dashboardSections)[number]
export type DashboardRoute =
  | { screen: 'overview' | DashboardSection }
  | { screen: 'machine' | 'incident'; id: string }

export const authSteps = [
  'login',
  'signup',
  'forgot-password',
  'verify-code',
  'reset-password',
  'verify-email',
] as const

export type AuthStep = (typeof authSteps)[number]

export function parseAuthStep(step?: string) {
  return authSteps.find((candidate) => step === candidate)
}

export function parseDashboardRoute(segments: string[]): DashboardRoute | undefined {
  if (segments.length === 0) return { screen: 'overview' }

  const [section, id] = segments
  if (segments.length === 1) {
    const screen = dashboardSections.find((candidate) => candidate === section)
    return screen ? { screen } : undefined
  }

  if (segments.length !== 2 || !id) return
  if (section === 'machines') return { screen: 'machine', id }
  if (section === 'incidents') return { screen: 'incident', id }
}

export function parseDashboardPath(pathname: string) {
  const [, group, ...segments] = pathname.replace(/\/$/, '').split('/')
  if (group !== 'dashboard') return
  try {
    return parseDashboardRoute(segments.map(decodeURIComponent))
  } catch {
    return undefined
  }
}

function routeGroup(pathname: string) {
  const [, group, ...segments] = pathname.replace(/\/$/, '').split('/')
  if (group === 'dashboard' && parseDashboardPath(pathname)) return group
  if (group === 'auth' && segments.length === 1 && parseAuthStep(segments[0])) return group
}

// The App Router's native History API integration updates usePathname and useSearchParams.
export function navigateLocally(href: string, replace = false) {
  const target = new URL(href, window.location.href)
  const group = routeGroup(window.location.pathname)
  if (target.origin !== window.location.origin || !group || routeGroup(target.pathname) !== group) return false
  if (window.location.href === target.href) return true

  if (replace) window.history.replaceState(null, '', target)
  else window.history.pushState(null, '', target)
  window.scrollTo({ top: 0, behavior: 'instant' })
  window.requestAnimationFrame(() => document.getElementById('main')?.focus({ preventScroll: true }))
  return true
}
