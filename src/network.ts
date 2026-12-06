/**
 * Small, defensive helpers for the engine's optional backend calls.
 */

export const DEFAULT_TIMEOUT_MS = 5000

/**
 * A bearer token may only travel over HTTPS (or to a same-origin relative
 * path, or loopback during development). Anything else would leak it in
 * clear text or to an unexpected host.
 */
export function canSendCredentials(endpoint: string): boolean {
  if (endpoint.startsWith('/') && !endpoint.startsWith('//')) return true
  try {
    const url = new URL(endpoint)
    if (url.protocol === 'https:') return true
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  } catch {
    return false
  }
}

export function buildHeaders(endpoint: string, authToken?: string): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (authToken && canSendCredentials(endpoint)) headers.Authorization = `Bearer ${authToken}`
  return headers
}

/** fetch() that aborts after `timeoutMs` so a slow backend can never hang the engine. */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

/** Accepts the `{ normalized: string[] }` payload only if it is exactly shaped as expected. */
export function parseNormalizedTitles(data: unknown, expectedLength: number): string[] | null {
  if (typeof data !== 'object' || data === null) return null
  const normalized = (data as { normalized?: unknown }).normalized
  if (!Array.isArray(normalized) || normalized.length !== expectedLength) return null
  if (!normalized.every(t => typeof t === 'string' && t.length <= 500)) return null
  return normalized as string[]
}
