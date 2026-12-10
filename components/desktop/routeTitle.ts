import { ALL_MODULE_TITLES, getModuleCode } from '@/lib/courses'

/** Title shown in the desktop top bar for a dashboard-shell route. */
export function routeTitle(pathname: string, nav: ReadonlyArray<{ href: string; label: string }>): string {
  const primary = nav.find(item => item.href === pathname)
  if (primary) return primary.label
  if (pathname === '/front-matter') return 'Front matter'
  const moduleId = pathname.match(/^\/course\/((?:m\d+|f\d+|a(?:3a|\d+)|b\d+))/)?.[1]
  if (moduleId) return `${getModuleCode(moduleId)} · ${ALL_MODULE_TITLES[moduleId] ?? 'Module'}`
  return 'UKATI'
}
