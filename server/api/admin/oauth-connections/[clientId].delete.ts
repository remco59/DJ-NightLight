import { and, eq, isNull } from 'drizzle-orm'
import { apiTokens, oauthClients } from '../../../../db/schema'
import { recordAudit } from '../../../utils/audit'
import { db } from '../../../utils/db'
import { requireStaff } from '../../../utils/require-staff'
import { requireUuidParam } from '../../../utils/route-params'

/** Disconnects an app: all its access and refresh tokens stop working at once. */
export default defineEventHandler(async (event) => {
  const user = await requireStaff(event, ['owner'])
  const clientId = requireUuidParam(event, 'clientId')
  const revoked = await db.update(apiTokens).set({ revokedAt: new Date() })
    .where(and(eq(apiTokens.userId, user.id), eq(apiTokens.clientId, clientId), isNull(apiTokens.revokedAt)))
    .returning({ id: apiTokens.id })
  if (!revoked.length) throw createError({ statusCode: 404, statusMessage: 'Verbinding niet gevonden' })

  const [client] = await db.select({ name: oauthClients.clientName }).from(oauthClients).where(eq(oauthClients.id, clientId)).limit(1)
  await recordAudit({ userId: user.id, entityType: 'oauth_client', entityId: clientId, action: 'oauth_disconnected', metadata: { clientName: client?.name } })
  return { ok: true }
})
