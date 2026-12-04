-- OAuth 2.1 (authorization code + PKCE) so claude.ai and other MCP clients can connect as a connector.
-- Clients register themselves (RFC 7591); access/refresh tokens live in api_tokens, tied to a client.
CREATE TABLE "oauth_clients" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "client_name" varchar(200) NOT NULL,
  "redirect_uris" jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE "oauth_codes" (
  "code_hash" varchar(64) PRIMARY KEY NOT NULL,
  "client_id" uuid NOT NULL REFERENCES "oauth_clients"("id") ON DELETE cascade,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "redirect_uri" text NOT NULL,
  "code_challenge" varchar(128) NOT NULL,
  "scope" varchar(8) NOT NULL CHECK ("scope" IN ('read', 'write')),
  "expires_at" timestamptz NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE "api_tokens" ADD COLUMN "client_id" uuid REFERENCES "oauth_clients"("id") ON DELETE cascade;
ALTER TABLE "api_tokens" ADD COLUMN "refresh_hash" varchar(64) UNIQUE;
ALTER TABLE "api_tokens" ADD COLUMN "refresh_expires_at" timestamptz;
CREATE INDEX "api_tokens_client_id_idx" ON "api_tokens" ("client_id");
