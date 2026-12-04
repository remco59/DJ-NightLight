import { count, eq } from 'drizzle-orm'
import { z } from 'zod'
import { oauthClients } from '../../../db/schema'
import { OAUTH_MAX_CLIENTS, validRedirectUri } from '../../../shared/oauth'
import { db } from '../../utils/db'
import { oauthError } from '../../utils/oauth'
import { assertRateLimit, requestClientKey } from '../../utils/rate-limit'

const schema = z.object({
  client_name: z.string().trim().min(1).max(200).default('MCP client'),
  redirect_uris: z.array(z.string()).min(1).max(5),
})

/** RFC 7591 dynamic client registration. Anyone may register; nothing is granted until the owner approves. */
export default defineEventHandler(async (event) => {
  assertRateLimit(event, 'oauthRegister', requestClientKey(event))
  const parsed = schema.safeParse(await readBody(event).catch(() => null))
  if (!parsed.success || !parsed.data.redirect_uris.every(validRedirectUri)) {
    return oauthError(event, 400, 'invalid_redirect_uri', 'Geef 1 tot 5 geldige redirect_uris op (https, of http op localhost).')
  }
  const { client_name: clientName, redirect_uris: redirectUris } = parsed.data

  // The same app registering again gets its existing client back instead of growing the table.
  const sameName = await db.select().from(oauthClients).where(eq(oauthClients.clientName, clientName)).limit(20)
  let client = sameName.find(row => JSON.stringify(row.redirectUris) === JSON.stringify(redirectUris))
  if (!client) {
    const [{ value: total } = { value: 0 }] = await db.select({ value: count() }).from(oauthClients)
    if (total >= OAUTH_MAX_CLIENTS) return oauthError(event, 429, 'temporarily_unavailable', 'Te veel geregistreerde apps.')
    ;[client] = await db.insert(oauthClients).values({ clientName, redirectUris }).returning()
  }
  if (!client) return oauthError(event, 500, 'server_error', 'Registreren is niet gelukt.')

  event.node.res.statusCode = 201
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return {
    client_id: client.id,
    client_name: client.clientName,
    redirect_uris: client.redirectUris,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
  }
})
