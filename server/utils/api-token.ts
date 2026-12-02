import { and, eq, isNull } from 'drizzle-orm'
import { apiTokens, users } from '../../db/schema'
import { API_TOKEN_PREFIX, type ApiTokenScope } from '../../shared/api-tokens'
import { hashApiToken } from './api-token-core'
import { db } from './db'

export type ApiTokenAuth = {
  tokenId: string
  scope: ApiTokenScope
  user: typeof users.$inferSelect
}

/** Looks up a presented token. Throws 401 for unknown, revoked, expired tokens and inactive owners. */
export async function resolveApiToken(token: string, now = new Date()): Promise<ApiTokenAuth> {
  const invalid = () => createError({ statusCode: 401, statusMessage: 'Ongeldige of verlopen API-token' })
  if (!token.startsWith(API_TOKEN_PREFIX)) throw invalid()

  const [row] = await db
    .select({ token: apiTokens, user: users })
    .from(apiTokens)
    .innerJoin(users, eq(apiTokens.userId, users.id))
    .where(and(eq(apiTokens.tokenHash, hashApiToken(token)), isNull(apiTokens.revokedAt)))
    .limit(1)

  if (!row || !row.user.active || (row.token.expiresAt && row.token.expiresAt <= now)) throw invalid()

  // Only touch the row about once a minute; this is bookkeeping for the settings page, not security.
  if (!row.token.lastUsedAt || now.getTime() - row.token.lastUsedAt.getTime() > 60_000) {
    await db.update(apiTokens).set({ lastUsedAt: now }).where(eq(apiTokens.id, row.token.id)).catch(() => {})
  }

  return { tokenId: row.token.id, scope: row.token.scope, user: row.user }
}

declare module 'h3' {
  interface H3EventContext {
    apiToken?: ApiTokenAuth
  }
}
