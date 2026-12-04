import type { ApiTokenScope } from './api-tokens'

export const OAUTH_SCOPES = { read: 'mcp:read', write: 'mcp:read mcp:write' } as const satisfies Record<ApiTokenScope, string>
export const OAUTH_ACCESS_TTL_SECONDS = 60 * 60
export const OAUTH_REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60
export const OAUTH_CODE_TTL_SECONDS = 10 * 60
export const OAUTH_MAX_CLIENTS = 500

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Redirect URIs a client may register: https, or http on the loopback interface (native apps, MCP inspector).
 * No fragments, no credentials, nothing like javascript: or data:.
 */
export function validRedirectUri(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2000) return false
  let url: URL
  try { url = new URL(value) } catch { return false }
  if (url.hash || url.username || url.password) return false
  if (url.protocol === 'https:') return true
  return url.protocol === 'http:' && LOOPBACK.has(url.hostname)
}

/** Which scope the user is asked about: write only when the client asked for it, otherwise read. */
export function requestedApiScope(scope: string | undefined): ApiTokenScope {
  return scope?.split(/\s+/).includes('mcp:write') ? 'write' : 'read'
}
