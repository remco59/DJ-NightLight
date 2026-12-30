# MCP server (AI agents)

The back-office exposes a [Model Context Protocol](https://modelcontextprotocol.io) server so AI agents (Claude Desktop, Claude Code, other MCP clients) can read and edit gigs, clients, venues, website copy and video projects, check availability, and prepare quotes and social posts as drafts.

- Endpoint: `POST /mcp` (Streamable HTTP, stateless, JSON responses).
- Auth: `Authorization: Bearer nlk_…` — an API token (created by hand, or issued through OAuth, see below), not a login session.
- Code: `server/routes/mcp.ts` (transport + auth), `server/utils/mcp.ts` (tools), `shared/api-tokens.ts` (token route allowlist).

## Getting a token

Owner only: **Instellingen → Team → AI-agents (MCP)**. Choose a name, *Alleen lezen* or *Lezen en schrijven*, and an expiry. The token is shown once; only its SHA-256 hash is stored. Tokens can be revoked at any time and stop working immediately (also when the owner account is disabled).

Client configuration (e.g. `.mcp.json`):

```json
{ "mcpServers": { "nightlight": { "type": "http", "url": "https://<your-domain>/mcp", "headers": { "Authorization": "Bearer nlk_…" } } } }
```

## Connecting as a connector (OAuth, e.g. claude.ai and the phone app)

claude.ai's *aangepaste connector* only asks for a URL, so the server speaks OAuth 2.1 (authorization code + PKCE S256, public clients):

1. In Claude: Instellingen → Connectors → aangepaste connector → `https://<your-domain>/mcp` → Verbinden.
2. Claude finds the OAuth endpoints through the `401` + `WWW-Authenticate: …resource_metadata` answer of `/mcp` and `/.well-known/oauth-protected-resource`, registers itself (`POST /oauth/register`, RFC 7591) and sends you to `/admin/oauth/authorize`.
3. You log in (owner only) and choose *Alleen lezen* or *Lezen en schrijven*. A client can only ask for `mcp:write`; the choice is yours and defaults to read-only.
4. Claude exchanges the code at `POST /oauth/token`. Access tokens last 1 hour, refresh tokens 30 days and rotate on every use; a refresh token that is presented twice ends the whole connection.

Connected apps are listed under Instellingen → AI-agents → Verbonden apps and can be disconnected there; their tokens stop working at once. A connector token has exactly the same limits as a hand-made one (route allowlist, no deletes).

| Endpoint | Purpose |
| --- | --- |
| `/.well-known/oauth-protected-resource` (also `/mcp` suffix) | RFC 9728 resource metadata |
| `/.well-known/oauth-authorization-server` | RFC 8414 server metadata |
| `POST /oauth/register` | Dynamic client registration. https or loopback-http redirect URIs only; rate limited |
| `/admin/oauth/authorize` | Consent page (session login, owner only) |
| `POST /oauth/token` | `authorization_code` and `refresh_token` grants |

The site origin in the metadata comes from `NUXT_PUBLIC_SITE_URL`; it must be the public https URL.

## Tools

| Tool | Scope | What it does |
| --- | --- | --- |
| `list_gigs`, `get_gig` | read | Search/filter gigs; one gig with contacts, run-of-show and recent activity (no invoices or quotes). |
| `list_clients`, `list_venues` | read | Look up ids to link to a gig. |
| `get_client`, `get_venue` | read | All fields of one client/venue plus its gig history. |
| `create_client`, `update_client`, `create_venue`, `update_venue` | write | The routes replace the whole record, so `update_*` merges into the current one first; `null`/`""` clears a field. A client's email-automation opt-outs are left unchanged. Export and anonymization (AVG) stay session-only. |
| `list_video_projects`, `get_video_project`, `list_video_renders` | read | Browse video projects, read the timeline JSON, check export progress. |
| `create_gig`, `update_gig` | write | `update_gig` merges into the current gig, uses the gig's version check (a concurrent edit is rejected) and does **not** email the client unless `notifyClient` is true. |
| `set_gig_settled_externally` | write | Mark a booked gig as invoiced and paid outside NightLight, or undo it. Creates no invoice, sends no email, stays out of the VAT return; refused when the gig has an invoice. |
| `create_video_project`, `update_video_project`, `duplicate_video_project`, `start_video_render` | write | Create/rename/replace a project's timeline (revision-checked), copy it, queue an export. |
| `check_availability`, `list_calendar` | read | Overlapping leads/booked gigs for a time slot (`free: true` when none); all gigs in a period. |
| `duplicate_gig` | write | Copy a gig as a new private lead. |
| `get_gig_client_input`, `list_gig_emails` | read | Client-portal answers and music wishes plus the booking form; planned/sent/failed emails (no invoice data or email variables). Sending stays session-only. |
| `get_dashboard` | read | The dashboard overview, including revenue and unpaid-invoice totals. |
| `create_quote_draft`, `get_quote` | write / read | Start a draft quote from a gig and read it. Editing, sending and invoicing stay session-only. |
| `list_reviews`, `set_review_published` | read / write | Reviews with average rating; show or hide one on the website (consent is still checked). |
| `list_media`, `browse_media_folder` | read | Search the media library; list the server media folder. |
| `list_post_exports`, `list_social_posts`, `create_social_draft` | read / write | `create_social_draft` only saves concepts: the route refuses any other `mode` for a token, so publishing and scheduling stay with a person. |
| `get_site_content`, `update_site_content` | read / write | Homepage copy; changes merge into the current content and are live immediately. |
| `list_landing_pages`, `get_landing_page`, `update_landing_page` | read / write | Landing-page text and sections; slug, publishing and navigation are kept as they are by the tool. |

A read-only token does not even list the write tools.

## Security model

- Every tool calls the existing admin routes, so validation, role checks, the audit log, calendar sync and email automation behave exactly as in the admin panel. Tokens act with the creating owner's role.
- A token only reaches the routes in `API_TOKEN_ROUTES` (`shared/api-tokens.ts`), enforced in `server/middleware/admin-rbac.ts` — also when called directly over REST. Users, finance, invoices, settings, integrations and token management stay session-only.
- No `DELETE` is reachable with a token.
- OAuth: codes live 10 minutes and are single use, redirect URIs must match a registered one exactly, PKCE is mandatory, only SHA-256 hashes of codes and tokens are stored, and the OAuth endpoints are rate limited per IP.
- Rate limit: 600 requests per 10 minutes per token (`RATE_LIMITS.mcp`).
- Write tool calls are recorded in the audit log (`api_token` / `mcp_tool_called`), next to the normal audit entry of the action itself. Token creation and revocation are audited too.
- Treat a write token like a password: an agent can create and change gigs and queue renders. Prefer read-only tokens unless you need writes, and set an expiry.

## Adding a tool

1. Make sure the admin route it needs exists, and add it to `API_TOKEN_ROUTES` (with the right method).
2. Register the tool in `createMcpServer` (`read(...)` or `write(...)`) and call the route via `api(...)`; never query the database from a tool.
3. Add a case to `tests/mcp-tools.test.ts` and run `npm run docs:openapi` if you added a route.
