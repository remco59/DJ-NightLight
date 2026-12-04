import { and, desc, eq, gt, isNotNull, isNull } from 'drizzle-orm'
import { apiTokens, oauthClients } from '../../../../db/schema'
import { db } from '../../../utils/db'
import { requireStaff } from '../../../utils/require-staff'

export default defineEventHandler(async (event) => {
  const user = await requireStaff(event, ['owner'])
  const rows = await db
    .select({
      id: apiTokens.id,
      name: apiTokens.name,
      tokenPrefix: apiTokens.tokenPrefix,
      scope: apiTokens.scope,
      expiresAt: apiTokens.expiresAt,
      lastUsedAt: apiTokens.lastUsedAt,
      revokedAt: apiTokens.revokedAt,
      createdAt: apiTokens.createdAt,
    })
    .from(apiTokens)
    .where(and(eq(apiTokens.userId, user.id), isNull(apiTokens.clientId)))
    .orderBy(desc(apiTokens.createdAt))

  // Connected apps (OAuth): one entry per app, not one per hourly access token.
  const live = await db
    .select({
      clientId: apiTokens.clientId,
      clientName: oauthClients.clientName,
      scope: apiTokens.scope,
      lastUsedAt: apiTokens.lastUsedAt,
      createdAt: apiTokens.createdAt,
    })
    .from(apiTokens)
    .innerJoin(oauthClients, eq(apiTokens.clientId, oauthClients.id))
    .where(and(eq(apiTokens.userId, user.id), isNotNull(apiTokens.clientId), isNull(apiTokens.revokedAt), gt(apiTokens.refreshExpiresAt, new Date())))
    .orderBy(desc(apiTokens.createdAt))
  const connections = [...new Map(live.map(row => [row.clientId, row])).values()]
  return { tokens: rows, connections }
})
