import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { requestedApiScope, validRedirectUri } from '../shared/oauth'
import { generateOAuthSecret, hashApiToken, pkceMatches } from '../server/utils/api-token-core'

describe('PKCE', () => {
  const verifier = 'a'.repeat(43) + 'B-._~9'
  const challenge = createHash('sha256').update(verifier).digest('base64url')

  it('accepts the matching verifier', () => expect(pkceMatches(verifier, challenge)).toBe(true))
  it('rejects another verifier, a short one and a plain challenge', () => {
    expect(pkceMatches('b'.repeat(50), challenge)).toBe(false)
    expect(pkceMatches('short', 'short')).toBe(false)
    expect(pkceMatches(verifier, verifier)).toBe(false)
  })
})

describe('redirect URI validation', () => {
  it('accepts https and loopback http', () => {
    for (const uri of ['https://claude.ai/api/mcp/auth_callback', 'http://localhost:6274/oauth/callback', 'http://127.0.0.1:33418/cb']) {
      expect(validRedirectUri(uri), uri).toBe(true)
    }
  })
  it('rejects everything else', () => {
    for (const uri of ['http://evil.example/cb', 'javascript:alert(1)', 'data:text/html,x', 'https://a.example/cb#frag', 'https://user:pw@a.example/cb', 'claude://callback', 'not a url', '', 5, null]) {
      expect(validRedirectUri(uri), String(uri)).toBe(false)
    }
  })
})

describe('requested scope', () => {
  it('defaults to read and only offers write when asked', () => {
    expect(requestedApiScope(undefined)).toBe('read')
    expect(requestedApiScope('mcp:read')).toBe('read')
    expect(requestedApiScope('mcp:read mcp:write')).toBe('write')
  })
})

describe('OAuth secrets', () => {
  it('are random, prefixed and stored hashed', () => {
    const a = generateOAuthSecret('nlr_')
    expect(a.value).toMatch(/^nlr_/)
    expect(a.hash).toBe(hashApiToken(a.value))
    expect(generateOAuthSecret('nlr_').value).not.toBe(a.value)
  })
})
