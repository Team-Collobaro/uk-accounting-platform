/**
 * CORS policy for the Tauri desktop client.
 *
 * Edge-safe (no Node APIs) because it is used from middleware.ts.
 *
 * Rules:
 * - Only exact, allow-listed origins receive CORS headers. No wildcard, no
 *   reflection of arbitrary origins, and `null` is never accepted.
 * - Only endpoints the desktop student client actually needs are exposed.
 *   Inngest, superadmin, employer and auth callback routes are deliberately
 *   excluded.
 * - Credentials are NOT allowed: desktop authenticates with bearer tokens,
 *   never with cross-origin cookies.
 * - CORS is not authentication. Every exposed route still verifies the caller.
 */

/**
 * Default Tauri v2 production origins.
 * - macOS / Linux: tauri://localhost
 * - Windows (WebView2, default http scheme): http://tauri.localhost
 * Measure the real packaged origins per OS and override via
 * DESKTOP_ALLOWED_ORIGINS if the app enables `useHttpsScheme` or similar.
 */
const DEFAULT_DESKTOP_ORIGINS = ['tauri://localhost', 'http://tauri.localhost']

/** Default `tauri dev` (Vite) origin; only allowed outside production. */
const DEFAULT_DEV_ORIGINS = ['http://localhost:1420']

/** API endpoints the desktop student client is allowed to call cross-origin. */
export const DESKTOP_API_PATHS = [
  '/api/analyze-section',
  '/api/certificate',
  '/api/chat',
  '/api/check-answer',
  '/api/dev-config',
  '/api/heygen-token',
  '/api/module-meta',
  '/api/notes',
  '/api/proctor-session', // includes /event and /workspace-profile
  '/api/progress',
  '/api/quiz', // includes /submit
  '/api/register',
  '/api/section-content',
  '/api/sections',
  '/api/session/eligibility',
  '/api/session/heartbeat',
  '/api/session/register',
  '/api/teaching-points',
  '/api/visual',
] as const

export const CORS_ALLOWED_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
export const CORS_ALLOWED_HEADERS =
  'Authorization, Content-Type, Idempotency-Key, X-Client-Kind, X-Client-Version'
export const CORS_MAX_AGE_SECONDS = '600'

function parseOriginList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map(origin => origin.trim())
    .filter(origin => origin.length > 0 && origin !== 'null' && origin !== '*')
}

export function getAllowedDesktopOrigins(env: Record<string, string | undefined> = process.env): Set<string> {
  const configured = parseOriginList(env.DESKTOP_ALLOWED_ORIGINS)
  const origins = new Set(configured.length > 0 ? configured : DEFAULT_DESKTOP_ORIGINS)

  if (env.NODE_ENV !== 'production') {
    const devOrigins = parseOriginList(env.DESKTOP_DEV_ORIGINS)
    for (const origin of devOrigins.length > 0 ? devOrigins : DEFAULT_DEV_ORIGINS) {
      origins.add(origin)
    }
  }
  return origins
}

export function isDesktopApiPath(pathname: string): boolean {
  return DESKTOP_API_PATHS.some(path => pathname === path || pathname.startsWith(`${path}/`))
}

export function isAllowedDesktopOrigin(
  origin: string | null,
  env: Record<string, string | undefined> = process.env
): origin is string {
  if (!origin) return false
  return getAllowedDesktopOrigins(env).has(origin)
}

/**
 * Applies CORS headers in place when the request origin and path are allowed.
 * Always appends `Vary: Origin` for desktop API paths so caches never serve a
 * response carrying another origin's CORS headers.
 */
export function applyCorsHeaders(
  headers: Headers,
  origin: string | null,
  pathname: string,
  env: Record<string, string | undefined> = process.env
): void {
  if (!isDesktopApiPath(pathname)) return

  const vary = headers.get('Vary')
  if (!vary) {
    headers.set('Vary', 'Origin')
  } else if (!vary.split(',').map(v => v.trim().toLowerCase()).includes('origin')) {
    headers.set('Vary', `${vary}, Origin`)
  }

  if (!isAllowedDesktopOrigin(origin, env)) return

  headers.set('Access-Control-Allow-Origin', origin)
  headers.set('Access-Control-Allow-Methods', CORS_ALLOWED_METHODS)
  headers.set('Access-Control-Allow-Headers', CORS_ALLOWED_HEADERS)
  headers.set('Access-Control-Max-Age', CORS_MAX_AGE_SECONDS)
}
