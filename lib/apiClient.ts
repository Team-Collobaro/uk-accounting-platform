import { createClientComponentClient } from '@/lib/supabase'
import { isTauri, getClientKind } from './platform'

/**
 * Base URL for API requests.
 * In development / web browser, relative URLs (/api/...) hit the local dev server.
 * In a packaged Tauri app (tauri://localhost), relative calls need an absolute base.
 */
export function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_BASE) {
    return process.env.NEXT_PUBLIC_API_BASE.replace(/\/$/, '')
  }
  if (typeof window !== 'undefined' && isTauri()) {
    const origin = window.location.origin
    if (origin.startsWith('tauri://') || origin.startsWith('http://tauri.')) {
      return process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
    }
  }
  return ''
}

/**
 * Centralized authenticated fetch wrapper for the student journey.
 * Automatically injects the user's Supabase bearer token and client-kind metadata.
 */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const baseUrl = getApiBaseUrl()
  const url = input.startsWith('http://') || input.startsWith('https://')
    ? input
    : `${baseUrl}${input.startsWith('/') ? input : `/${input}`}`

  const headers = new Headers(init.headers || {})

  // Attach X-Client-Kind
  if (!headers.has('X-Client-Kind')) {
    headers.set('X-Client-Kind', getClientKind())
  }

  // Attach Bearer token if not already explicitly supplied
  if (!headers.has('Authorization')) {
    try {
      const supabase = createClientComponentClient()
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.access_token) {
        headers.set('Authorization', `Bearer ${session.access_token}`)
      }
    } catch {
      // Non-blocking in server or unauthenticated contexts
    }
  }

  return fetch(url, {
    ...init,
    headers,
  })
}
