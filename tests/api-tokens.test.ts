import { describe, expect, it } from 'vitest'
import { apiTokenDenial } from '../shared/api-tokens'
import { bearerToken, generateApiToken, hashApiToken } from '../server/utils/api-token-core'

const id = '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e'

describe('API token generation', () => {
  it('creates unique prefixed tokens and stores only a hash', () => {
    const a = generateApiToken()
    const b = generateApiToken()
    expect(a.token).toMatch(/^nlk_[A-Za-z0-9_-]{43}$/)
    expect(a.token).not.toBe(b.token)
    expect(a.hash).toBe(hashApiToken(a.token))
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(a.hash).not.toContain(a.token)
    expect(a.token.startsWith(a.prefix)).toBe(true)
  })

  it('reads bearer headers strictly', () => {
    expect(bearerToken('Bearer nlk_abc')).toBe('nlk_abc')
    expect(bearerToken('bearer nlk_abc')).toBe('nlk_abc')
    expect(bearerToken('Basic abc')).toBeNull()
    expect(bearerToken('Bearer a b')).toBeNull()
    expect(bearerToken(undefined)).toBeNull()
  })
})

describe('API token route allowlist', () => {
  it('lets a read token read gigs and video projects', () => {
    expect(apiTokenDenial('read', 'GET', '/api/admin/gigs')).toBeNull()
    expect(apiTokenDenial('read', 'GET', `/api/admin/gigs/${id}`)).toBeNull()
    expect(apiTokenDenial('read', 'GET', `/api/admin/video-projects/${id}/renders`)).toBeNull()
  })

  it('keeps a read token from writing', () => {
    expect(apiTokenDenial('read', 'POST', '/api/admin/gigs')).toMatch(/alleen-lezen/)
    expect(apiTokenDenial('read', 'PUT', `/api/admin/gigs/${id}`)).toMatch(/alleen-lezen/)
    expect(apiTokenDenial('read', 'POST', `/api/admin/video-projects/${id}/render`)).toMatch(/alleen-lezen/)
  })

  it('lets a write token create and edit', () => {
    expect(apiTokenDenial('write', 'POST', '/api/admin/gigs')).toBeNull()
    expect(apiTokenDenial('write', 'PUT', `/api/admin/gigs/${id}`)).toBeNull()
    expect(apiTokenDenial('write', 'POST', `/api/admin/video-projects/${id}/render`)).toBeNull()
    expect(apiTokenDenial('write', 'POST', '/api/admin/clients')).toBeNull()
    expect(apiTokenDenial('write', 'PUT', `/api/admin/clients/${id}`)).toBeNull()
    expect(apiTokenDenial('write', 'POST', '/api/admin/venues')).toBeNull()
    expect(apiTokenDenial('write', 'PUT', `/api/admin/venues/${id}`)).toBeNull()
    expect(apiTokenDenial('read', 'PUT', `/api/admin/venues/${id}`)).toMatch(/alleen-lezen/)
    expect(apiTokenDenial('write', 'PATCH', `/api/admin/reviews/${id}`)).toBeNull()
    expect(apiTokenDenial('read', 'PATCH', `/api/admin/reviews/${id}`)).toMatch(/alleen-lezen/)
    expect(apiTokenDenial('read', 'GET', '/api/admin/gigs/conflicts')).toBeNull()
    expect(apiTokenDenial('write', 'POST', `/api/admin/gigs/${id}/quote`)).toBeNull()
  })

  it('keeps sending, publishing and finance actions session-only', () => {
    for (const [method, path] of [
      ['POST', `/api/admin/quotes/${id}/send`],
      ['PUT', `/api/admin/quotes/${id}`],
      ['POST', `/api/admin/quotes/${id}/invoice`],
      ['POST', `/api/admin/gigs/${id}/emails`],
      ['PATCH', `/api/admin/social/posts/${id}`],
      ['POST', `/api/admin/social/posts/${id}/retry`],
      ['POST', '/api/admin/landing-pages'],
      ['PUT', '/api/admin/business-settings'],
    ] as const) {
      expect(apiTokenDenial('write', method, path), `${method} ${path}`).not.toBeNull()
    }
  })

  it('never allows deletes or routes outside the allowlist', () => {
    expect(apiTokenDenial('write', 'DELETE', `/api/admin/gigs/${id}`)).not.toBeNull()
    expect(apiTokenDenial('write', 'DELETE', `/api/admin/clients/${id}`)).not.toBeNull()
    // Personal-data export and anonymization stay session-only.
    expect(apiTokenDenial('write', 'GET', `/api/admin/clients/${id}/export`)).not.toBeNull()
    expect(apiTokenDenial('write', 'POST', `/api/admin/clients/${id}/anonymize`)).not.toBeNull()
    expect(apiTokenDenial('write', 'DELETE', `/api/admin/video-projects/${id}`)).not.toBeNull()
    for (const path of [
      '/api/admin/users',
      '/api/admin/api-tokens',
      '/api/admin/invoices',
      '/api/admin/finance/overview',
      '/api/admin/business-settings',
      '/api/admin/stripe/settings',
      `/api/admin/gigs/${id}/invoice`,
      `/api/admin/gigs/${id}/email-plan`,
      '/api/admin/session/revoke-all',
    ]) {
      expect(apiTokenDenial('write', 'GET', path), path).not.toBeNull()
      expect(apiTokenDenial('write', 'POST', path), path).not.toBeNull()
    }
  })

  it('does not accept path tricks', () => {
    expect(apiTokenDenial('write', 'GET', '/api/admin/gigs/../users')).not.toBeNull()
    expect(apiTokenDenial('write', 'GET', '/api/admin/gigs/not-a-uuid/extra')).not.toBeNull()
  })
})
