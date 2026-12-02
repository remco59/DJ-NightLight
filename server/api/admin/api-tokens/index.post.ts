import { z } from 'zod'
import { apiTokens } from '../../../../db/schema'
import { apiTokenScopes } from '../../../../shared/api-tokens'
import { generateApiToken } from '../../../utils/api-token-core'
import { recordAudit } from '../../../utils/audit'
import { db } from '../../../utils/db'
import { requireStaff } from '../../../utils/require-staff'

const schema = z.object({
  name: z.string().trim().min(1).max(120),
  scope: z.enum(apiTokenScopes),
  /** Days until the token stops working; omit for a token that never expires. */
  expiresInDays: z.number().int().min(1).max(730).nullable().optional(),
})

export default defineEventHandler(async (event) => {
  const user = await requireStaff(event, ['owner'])
  const input = await readValidatedBody(event, schema.parse)
  const generated = generateApiToken()
  const expiresAt = input.expiresInDays ? new Date(Date.now() + input.expiresInDays * 86_400_000) : null

  const [row] = await db.insert(apiTokens).values({
    userId: user.id,
    name: input.name,
    tokenHash: generated.hash,
    tokenPrefix: generated.prefix,
    scope: input.scope,
    expiresAt,
  }).returning({ id: apiTokens.id, createdAt: apiTokens.createdAt })
  if (!row) throw createError({ statusCode: 500, statusMessage: 'API-token aanmaken is niet gelukt' })

  await recordAudit({
    userId: user.id,
    entityType: 'api_token',
    entityId: row.id,
    action: 'api_token_created',
    metadata: { name: input.name, scope: input.scope, expiresAt },
  })

  event.node.res.statusCode = 201
  // The only time the plain token is ever returned.
  return { token: generated.token, id: row.id, name: input.name, scope: input.scope, expiresAt, createdAt: row.createdAt }
})
