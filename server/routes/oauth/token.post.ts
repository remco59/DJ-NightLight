import { and, eq, gt, isNull, lt } from 'drizzle-orm'
import type { oauthClients} from '../../../db/schema';
import { apiTokens, oauthCodes } from '../../../db/schema'
import { hashApiToken, pkceMatches } from '../../utils/api-token-core'
import { db } from '../../utils/db'
import { findOAuthClient, issueOAuthTokens, oauthError } from '../../utils/oauth'
import { assertRateLimit, requestClientKey } from '../../utils/rate-limit'

const str = (value: unknown) => typeof value === 'string' ? value : ''

export default defineEventHandler(async (event) => {
  assertRateLimit(event, 'oauthToken', requestClientKey(event))
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const body = (await readBody(event).catch(() => null)) as Record<string, unknown> | null ?? {}
  const clientId = str(body.client_id)
  const client = await findOAuthClient(clientId)
  if (!client) return oauthError(event, 401, 'invalid_client', 'Onbekende client_id.')

  // Expired codes are useless; drop them while we are here.
  await db.delete(oauthCodes).where(lt(oauthCodes.expiresAt, new Date())).catch(() => {})

  const grant = str(body.grant_type)
  if (grant === 'authorization_code') return exchangeCode(event, body, client)
  if (grant === 'refresh_token') return refresh(event, body, client)
  return oauthError(event, 400, 'unsupported_grant_type', 'Gebruik authorization_code of refresh_token.')
})

type Client = typeof oauthClients.$inferSelect

async function exchangeCode(event: Parameters<typeof oauthError>[0], body: Record<string, unknown>, client: Client) {
  // Single use: the delete only returns the row for the first request that presents the code.
  const [code] = await db.delete(oauthCodes)
    .where(and(eq(oauthCodes.codeHash, hashApiToken(str(body.code))), eq(oauthCodes.clientId, client.id), gt(oauthCodes.expiresAt, new Date())))
    .returning()
  if (!code) return oauthError(event, 400, 'invalid_grant', 'Ongeldige of verlopen code.')
  if (code.redirectUri !== str(body.redirect_uri)) return oauthError(event, 400, 'invalid_grant', 'redirect_uri komt niet overeen.')
  if (!pkceMatches(str(body.code_verifier), code.codeChallenge)) return oauthError(event, 400, 'invalid_grant', 'PKCE-controle mislukt.')

  const tokens = await issueOAuthTokens({ userId: code.userId, clientId: client.id, clientName: client.clientName, scope: code.scope })
  return tokens ?? oauthError(event, 400, 'invalid_grant', 'Dit account is niet meer actief.')
}

async function refresh(event: Parameters<typeof oauthError>[0], body: Record<string, unknown>, client: Client) {
  const [row] = await db.select().from(apiTokens)
    .where(and(eq(apiTokens.refreshHash, hashApiToken(str(body.refresh_token))), eq(apiTokens.clientId, client.id)))
    .limit(1)
  if (!row || !row.refreshExpiresAt || row.refreshExpiresAt <= new Date()) {
    return oauthError(event, 400, 'invalid_grant', 'Ongeldig of verlopen refresh-token.')
  }
  if (row.revokedAt) {
    // A rotated (or revoked) refresh token came back: assume it leaked and end the whole connection.
    await db.update(apiTokens).set({ revokedAt: new Date() })
      .where(and(eq(apiTokens.userId, row.userId), eq(apiTokens.clientId, client.id), isNull(apiTokens.revokedAt)))
    return oauthError(event, 400, 'invalid_grant', 'Refresh-token is al gebruikt. Verbind opnieuw.')
  }

  // Rotate: the old pair stops working the moment the new one exists.
  const [revoked] = await db.update(apiTokens).set({ revokedAt: new Date() })
    .where(and(eq(apiTokens.id, row.id), isNull(apiTokens.revokedAt))).returning({ id: apiTokens.id })
  if (!revoked) return oauthError(event, 400, 'invalid_grant', 'Refresh-token is al gebruikt.')
  const tokens = await issueOAuthTokens({ userId: row.userId, clientId: client.id, clientName: client.clientName, scope: row.scope })
  return tokens ?? oauthError(event, 400, 'invalid_grant', 'Dit account is niet meer actief.')
}
