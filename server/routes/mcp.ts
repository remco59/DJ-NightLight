import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { bearerToken } from '../utils/api-token-core'
import { resolveApiToken } from '../utils/api-token'
import { recordAudit } from '../utils/audit'
import { createMcpServer, type ApiCall } from '../utils/mcp'
import { assertRateLimit } from '../utils/rate-limit'

/**
 * MCP endpoint (Streamable HTTP, stateless) for AI agents: `POST /mcp` with `Authorization: Bearer nlk_…`.
 * Tokens are created by the owner under Instellingen → API-tokens.
 */
export default defineEventHandler(async (event) => {
  const token = bearerToken(getRequestHeader(event, 'authorization'))
  if (!token) {
    setResponseHeader(event, 'WWW-Authenticate', 'Bearer realm="DJ NightLight MCP"')
    throw createError({ statusCode: 401, statusMessage: 'API-token vereist' })
  }
  const auth = await resolveApiToken(token)
  assertRateLimit(event, 'mcp', auth.tokenId)

  // Stateless mode only supports POST; the server never pushes anything to the client.
  if (event.method !== 'POST') {
    setResponseHeader(event, 'Allow', 'POST')
    throw createError({ statusCode: 405, statusMessage: 'Gebruik POST' })
  }

  const authorization = `Bearer ${token}`
  // Typed loosely on purpose: the generated route typings blow up on a dynamic path.
  const localFetch = $fetch as unknown as (url: string, options: Record<string, unknown>) => Promise<unknown>
  const api: ApiCall = (method, path, options) => localFetch(path, {
    method,
    query: options?.query,
    body: options?.body,
    headers: { authorization },
  })

  const server = createMcpServer(api, {
    scope: auth.scope,
    onWrite: tool => recordAudit({ userId: auth.user.id, entityType: 'api_token', entityId: auth.tokenId, action: 'mcp_tool_called', metadata: { tool } }),
  })
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  await server.connect(transport)

  const request = toWebRequest(event)
  try {
    return await transport.handleRequest(request)
  } finally {
    // The response is fully buffered (enableJsonResponse), so the per-request server can go.
    await server.close()
  }
})
