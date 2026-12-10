import { MODULE_TITLES } from '@/lib/courseData'

const FALLBACK = '/dashboard'
const MAX_LENGTH = 256

/** Student routes that exist today. Module routes are validated against the existing catalogue. */
const STUDENT_PATHS = new Set(['/dashboard', '/courses', '/progress', '/certificate', '/front-matter'])

/**
 * Post-login destination for the DESKTOP app.
 *
 * Only an allowlisted student route survives; anything else becomes /dashboard. Only the path is
 * kept: the existing flows never carry a query string or hash through `redirectTo` (middleware
 * sets it from the pathname alone, and the front-matter anchors are in-page links), so both are
 * dropped rather than trusted. The website login keeps its own redirect handling.
 */
export function safeStudentRedirect(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_LENGTH) return FALLBACK

  // Single leading slash only; no backslashes, whitespace or control characters anywhere.
  if (!raw.startsWith('/') || raw.startsWith('//')) return FALLBACK
  if (/[\\\s\u0000-\u001f\u007f]/.test(raw)) return FALLBACK
  // No percent-encoding at all: legitimate student routes never need it, and it is how encoded
  // dots, slashes and backslashes slip past naive checks.
  if (raw.includes('%')) return FALLBACK

  let url: URL
  try {
    url = new URL(raw, 'http://app.invalid')
  } catch {
    return FALLBACK
  }
  if (url.origin !== 'http://app.invalid') return FALLBACK

  // URL has resolved any dot segments; drop one trailing slash before matching.
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/$/, '') : url.pathname
  if (STUDENT_PATHS.has(path)) return path

  const module = /^\/course\/(m\d+)$/.exec(path)?.[1]
  if (module && Object.prototype.hasOwnProperty.call(MODULE_TITLES, module)) return path

  return FALLBACK
}
