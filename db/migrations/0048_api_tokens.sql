-- API tokens let AI agents (through the MCP endpoint) act as the staff member who created the token.
-- Only a SHA-256 hash is stored; the token itself is shown once, when it is created.
CREATE TABLE "api_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "name" varchar(120) NOT NULL,
  "token_hash" varchar(64) NOT NULL UNIQUE,
  "token_prefix" varchar(16) NOT NULL,
  "scope" varchar(8) NOT NULL CHECK ("scope" IN ('read', 'write')),
  "expires_at" timestamptz,
  "last_used_at" timestamptz,
  "revoked_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX "api_tokens_user_id_idx" ON "api_tokens" ("user_id");
