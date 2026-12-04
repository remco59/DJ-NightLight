import { z } from 'zod'
import { requestedApiScope } from '../../../../shared/oauth'
import { findOAuthClient } from '../../../utils/oauth'
import { requireStaff } from '../../../utils/require-staff'

const query = z.object({ client_id: z.string(), redirect_uri: z.string(), scope: z.string().optional() })

/** Shown on the consent page. The redirect_uri must be one the client registered, or we refuse to continue. */
export default defineEventHandler(async (event) => {
  await requireStaff(event, ['owner'])
  const input = await getValidatedQuery(event, query.parse)
  const client = await findOAuthClient(input.client_id)
  if (!client || !client.redirectUris.includes(input.redirect_uri)) {
    throw createError({ statusCode: 400, statusMessage: 'Onbekende app of ongeldige redirect-URL' })
  }
  return {
    clientName: client.clientName,
    redirectHost: new URL(input.redirect_uri).host,
    requestedScope: requestedApiScope(input.scope),
  }
})
