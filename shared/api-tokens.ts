/**
 * API tokens for AI agents (MCP). A token acts as the staff member who created it, but is deliberately
 * narrower than a login session: it only reaches the routes listed here, never deletes anything and can
 * be limited to read-only. Everything else (users, finance, settings, ...) stays session-only.
 */
export const API_TOKEN_PREFIX = 'nlk_'
export const apiTokenScopes = ['read', 'write'] as const
export type ApiTokenScope = typeof apiTokenScopes[number]

type TokenRoute = { method: 'GET' | 'POST' | 'PUT', pattern: RegExp }

const UUID = '[0-9a-fA-F-]{36}'
export const API_TOKEN_ROUTES: readonly TokenRoute[] = [
  { method: 'GET', pattern: /^\/api\/admin\/gigs$/ },
  { method: 'POST', pattern: /^\/api\/admin\/gigs$/ },
  { method: 'GET', pattern: new RegExp(`^/api/admin/gigs/${UUID}$`) },
  { method: 'PUT', pattern: new RegExp(`^/api/admin/gigs/${UUID}$`) },
  { method: 'GET', pattern: /^\/api\/admin\/clients$/ },
  { method: 'POST', pattern: /^\/api\/admin\/clients$/ },
  { method: 'GET', pattern: new RegExp(`^/api/admin/clients/${UUID}$`) },
  { method: 'PUT', pattern: new RegExp(`^/api/admin/clients/${UUID}$`) },
  { method: 'GET', pattern: /^\/api\/admin\/venues$/ },
  { method: 'POST', pattern: /^\/api\/admin\/venues$/ },
  { method: 'GET', pattern: new RegExp(`^/api/admin/venues/${UUID}$`) },
  { method: 'PUT', pattern: new RegExp(`^/api/admin/venues/${UUID}$`) },
  { method: 'GET', pattern: /^\/api\/admin\/video-projects$/ },
  { method: 'POST', pattern: /^\/api\/admin\/video-projects$/ },
  { method: 'GET', pattern: /^\/api\/admin\/video-projects\/gigs$/ },
  { method: 'GET', pattern: new RegExp(`^/api/admin/video-projects/${UUID}$`) },
  { method: 'PUT', pattern: new RegExp(`^/api/admin/video-projects/${UUID}$`) },
  { method: 'POST', pattern: new RegExp(`^/api/admin/video-projects/${UUID}/duplicate$`) },
  { method: 'POST', pattern: new RegExp(`^/api/admin/video-projects/${UUID}/render$`) },
  { method: 'GET', pattern: new RegExp(`^/api/admin/video-projects/${UUID}/renders$`) },
]

/** Returns null when the token may make this request, otherwise a (Dutch) reason for the 403. */
export function apiTokenDenial(scope: ApiTokenScope, method: string, pathname: string): string | null {
  const verb = method.toUpperCase()
  const route = API_TOKEN_ROUTES.find(item => item.method === verb && item.pattern.test(pathname))
  if (!route) return 'Deze API-token heeft geen toegang tot deze route'
  if (route.method !== 'GET' && scope !== 'write') return 'Deze API-token is alleen-lezen'
  return null
}
