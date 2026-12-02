# MCP server (AI agents)

The back-office exposes a [Model Context Protocol](https://modelcontextprotocol.io) server so AI agents (Claude Desktop, Claude Code, other MCP clients) can read and edit gigs, clients and venues and start video projects.

- Endpoint: `POST /mcp` (Streamable HTTP, stateless, JSON responses).
- Auth: `Authorization: Bearer nlk_…` — an API token, not a login session.
- Code: `server/routes/mcp.ts` (transport + auth), `server/utils/mcp.ts` (tools), `shared/api-tokens.ts` (token route allowlist).

## Getting a token

Owner only: **Instellingen → Team → AI-agents (MCP)**. Choose a name, *Alleen lezen* or *Lezen en schrijven*, and an expiry. The token is shown once; only its SHA-256 hash is stored. Tokens can be revoked at any time and stop working immediately (also when the owner account is disabled).

Client configuration (e.g. `.mcp.json`):

```json
{ "mcpServers": { "nightlight": { "type": "http", "url": "https://<your-domain>/mcp", "headers": { "Authorization": "Bearer nlk_…" } } } }
```

## Tools

| Tool | Scope | What it does |
| --- | --- | --- |
| `list_gigs`, `get_gig` | read | Search/filter gigs; one gig with contacts, run-of-show and recent activity (no invoices or quotes). |
| `list_clients`, `list_venues` | read | Look up ids to link to a gig. |
| `get_client`, `get_venue` | read | All fields of one client/venue plus its gig history. |
| `create_client`, `update_client`, `create_venue`, `update_venue` | write | The routes replace the whole record, so `update_*` merges into the current one first; `null`/`""` clears a field. A client's email-automation opt-outs are left unchanged. Export and anonymization (AVG) stay session-only. |
| `list_video_projects`, `get_video_project`, `list_video_renders` | read | Browse video projects, read the timeline JSON, check export progress. |
| `create_gig`, `update_gig` | write | `update_gig` merges into the current gig, uses the gig's version check (a concurrent edit is rejected) and does **not** email the client unless `notifyClient` is true. |
| `create_video_project`, `update_video_project`, `duplicate_video_project`, `start_video_render` | write | Create/rename/replace a project's timeline (revision-checked), copy it, queue an export. |

A read-only token does not even list the write tools.

## Security model

- Every tool calls the existing admin routes, so validation, role checks, the audit log, calendar sync and email automation behave exactly as in the admin panel. Tokens act with the creating owner's role.
- A token only reaches the routes in `API_TOKEN_ROUTES` (`shared/api-tokens.ts`), enforced in `server/middleware/admin-rbac.ts` — also when called directly over REST. Users, finance, invoices, settings, integrations and token management stay session-only.
- No `DELETE` is reachable with a token.
- Rate limit: 600 requests per 10 minutes per token (`RATE_LIMITS.mcp`).
- Write tool calls are recorded in the audit log (`api_token` / `mcp_tool_called`), next to the normal audit entry of the action itself. Token creation and revocation are audited too.
- Treat a write token like a password: an agent can create and change gigs and queue renders. Prefer read-only tokens unless you need writes, and set an expiry.

## Adding a tool

1. Make sure the admin route it needs exists, and add it to `API_TOKEN_ROUTES` (with the right method).
2. Register the tool in `createMcpServer` (`read(...)` or `write(...)`) and call the route via `api(...)`; never query the database from a tool.
3. Add a case to `tests/mcp-tools.test.ts` and run `npm run docs:openapi` if you added a route.
