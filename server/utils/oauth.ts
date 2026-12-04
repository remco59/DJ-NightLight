import { eq } from 'drizzle-orm'
import { apiTokens, oauthClients, users } from '../../db/schema'
import type { ApiTokenScope } from '../../shared/api-tokens'
import { OAUTH_ACCESS_TTL_SECONDS, OAUTH_REFRESH_TTL_SECONDS, OAUTH_SCOPES } from '../../shared/oauth'
import { generateApiToken, generateOAuthSecret } from './api-token-core'
import { db } from './db'

type OAuthEvent = Parameters<typeof getRequestURL>[0]

/** Public origin of this site, used in metadata and the WWW-Authenticate header. */
export function siteOrigin(event: OAuthEvent) {
  const configured = String(useRuntimeConfig().public.siteUrl || '').replace(/\/$/, '')
  return configured || getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin
}

export function resourceMetadataUrl(event: OAuthEvent) {
  return `${siteOrigin(event)}/.well-known/oauth-protected-resource`
}

/** RFC 6749 error response; never cached. */
export function oauthError(event: OAuthEvent, status: number, error: string, description: string) {
  event.node.res.statusCode = status
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return { error, error_description: description }
}

export async function findOAuthClient(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const [client] = await db.select().from(oauthClients).where(eq(oauthClients.id, id)).limit(1)
  return client ?? null
}

/** Issues an access token (1 hour) and a rotating refresh token (30 days) for a connector. */
export async function issueOAuthTokens(input: { userId: string, clientId: string, clientName: string, scope: ApiTokenScope }) {
  const [user] = await db.select({ active: users.active }).from(users).where(eq(users.id, input.userId)).limit(1)
  if (!user?.active) return null

  const access = generateApiToken()
  const refresh = generateOAuthSecret('nlr_')
  const now = Date.now()
  await db.insert(apiTokens).values({
    userId: input.userId,
    name: `Connector: ${input.clientName}`.slice(0, 120),
    tokenHash: access.hash,
    tokenPrefix: access.prefix,
    scope: input.scope,
    expiresAt: new Date(now + OAUTH_ACCESS_TTL_SECONDS * 1000),
    clientId: input.clientId,
    refreshHash: refresh.hash,
    refreshExpiresAt: new Date(now + OAUTH_REFRESH_TTL_SECONDS * 1000),
  })

  return {
    access_token: access.token,
    token_type: 'Bearer',
    expires_in: OAUTH_ACCESS_TTL_SECONDS,
    refresh_token: refresh.value,
    scope: OAUTH_SCOPES[input.scope],
  }
}
