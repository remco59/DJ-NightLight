import { and, eq, isNull } from 'drizzle-orm'
import { apiTokens } from '../../../../db/schema'
import { recordAudit } from '../../../utils/audit'
import { db } from '../../../utils/db'
import { requireStaff } from '../../../utils/require-staff'
import { requireUuidParam } from '../../../utils/route-params'

/** Revokes a token. The row stays so the audit trail still points at something. */
export default defineEventHandler(async (event) => {
  const user = await requireStaff(event, ['owner'])
  const id = requireUuidParam(event, 'id')
  const [row] = await db.update(apiTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiTokens.id, id), eq(apiTokens.userId, user.id), isNull(apiTokens.revokedAt)))
    .returning({ id: apiTokens.id, name: apiTokens.name })
  if (!row) throw createError({ statusCode: 404, statusMessage: 'API-token niet gevonden' })

  await recordAudit({ userId: user.id, entityType: 'api_token', entityId: row.id, action: 'api_token_revoked', metadata: { name: row.name } })
  return { ok: true }
})
