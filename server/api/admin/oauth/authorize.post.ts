import { z } from 'zod'
import { oauthCodes } from '../../../../db/schema'
import { OAUTH_CODE_TTL_SECONDS } from '../../../../shared/oauth'
import { generateOAuthSecret } from '../../../utils/api-token-core'
import { recordAudit } from '../../../utils/audit'
import { db } from '../../../utils/db'
import { findOAuthClient } from '../../../utils/oauth'
import { requireStaff } from '../../../utils/require-staff'

const schema = z.object({
  client_id: z.string(),
  redirect_uri: z.string(),
  state: z.string().max(2000).optional(),
  code_challenge: z.string().regex(/^[A-Za-z0-9\-._~]{43,128}$/),
  code_challenge_method: z.literal('S256'),
  decision: z.enum(['allow', 'deny']),
  scope: z.enum(['read', 'write']).default('read'),
})

/** The owner's answer on the consent page. Returns the URL to send the browser back to the client with. */
export default defineEventHandler(async (event) => {
  const user = await requireStaff(event, ['owner'])
  const input = await readValidatedBody(event, schema.parse)
  const client = await findOAuthClient(input.client_id)
  if (!client || !client.redirectUris.includes(input.redirect_uri)) {
    throw createError({ statusCode: 400, statusMessage: 'Onbekende app of ongeldige redirect-URL' })
  }

  const target = new URL(input.redirect_uri)
  if (input.state) target.searchParams.set('state', input.state)

  if (input.decision === 'deny') {
    target.searchParams.set('error', 'access_denied')
    return { redirectTo: target.toString() }
  }

  const code = generateOAuthSecret('nlc_')
  await db.insert(oauthCodes).values({
    codeHash: code.hash,
    clientId: client.id,
    userId: user.id,
    redirectUri: input.redirect_uri,
    codeChallenge: input.code_challenge,
    scope: input.scope,
    expiresAt: new Date(Date.now() + OAUTH_CODE_TTL_SECONDS * 1000),
  })
  await recordAudit({
    userId: user.id,
    entityType: 'oauth_client',
    entityId: client.id,
    action: 'oauth_authorized',
    metadata: { clientName: client.clientName, scope: input.scope },
  })

  target.searchParams.set('code', code.value)
  return { redirectTo: target.toString() }
})
