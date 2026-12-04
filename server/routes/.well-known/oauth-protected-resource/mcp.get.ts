import { siteOrigin } from '../../../utils/oauth'

// RFC 9728: tells an MCP client which authorization server protects /mcp.
export default defineEventHandler((event) => {
  const origin = siteOrigin(event)
  return {
    resource: `${origin}/mcp`,
    authorization_servers: [origin],
    bearer_methods_supported: ['header'],
    scopes_supported: ['mcp:read', 'mcp:write'],
    resource_name: 'DJ NightLight',
  }
})
