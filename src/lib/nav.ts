/** Which bottom tab a route belongs to – used for highlighting and "remember where I was". */
export const TAB_ROOTS = ['/training', '/nutrition', '/history', '/stats', '/profile'] as const
export type TabRoot = (typeof TAB_ROOTS)[number]

export function tabFor(pathname: string): TabRoot {
  if (pathname.startsWith('/workout') || pathname.startsWith('/routines') || pathname.startsWith('/programs') || pathname.startsWith('/exercises') || pathname.startsWith('/onboarding'))
    return '/training'
  return TAB_ROOTS.find((t) => pathname === t || pathname.startsWith(`${t}/`)) ?? '/training'
}

/** Last visited path (incl. search) per tab, for the session. */
export const lastPathByTab = new Map<TabRoot, string>()

/** Sensible "up" target when there is no in-app history (e.g. app opened on a deep link). */
export function parentOf(pathname: string): string {
  if (pathname.startsWith('/workout')) return '/training'
  if (/^\/history\/[^/]+\/edit$/.test(pathname)) return pathname.replace(/\/edit$/, '')
  if (/^\/exercises\/[^/]+\/edit$/.test(pathname)) return pathname.replace(/\/edit$/, '')
  return tabFor(pathname)
}
