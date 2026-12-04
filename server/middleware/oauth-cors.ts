// Browser-based MCP clients (e.g. the MCP inspector) call the metadata, registration, token and MCP
// endpoints cross-origin. These endpoints use bearer tokens / PKCE, never cookies, so "*" is safe here.
const CORS_PATHS = ['/.well-known/', '/oauth/', '/mcp']

export default defineEventHandler((event) => {
  const pathname = getRequestURL(event).pathname
  if (!CORS_PATHS.some(prefix => pathname === prefix || pathname.startsWith(prefix))) return

  setResponseHeader(event, 'Access-Control-Allow-Origin', '*')
  setResponseHeader(event, 'Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  setResponseHeader(event, 'Access-Control-Allow-Headers', 'authorization, content-type, mcp-protocol-version, mcp-session-id')
  setResponseHeader(event, 'Access-Control-Expose-Headers', 'www-authenticate, mcp-session-id')
  if (event.method === 'OPTIONS') {
    setResponseStatus(event, 204)
    return ''
  }
})
