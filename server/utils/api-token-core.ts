import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { API_TOKEN_PREFIX } from '../../shared/api-tokens'

export function hashApiToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export function generateApiToken() {
  const token = `${API_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`
  return { token, hash: hashApiToken(token), prefix: token.slice(0, API_TOKEN_PREFIX.length + 4) }
}

export function bearerToken(header: string | null | undefined) {
  const match = /^Bearer\s+(\S+)$/i.exec(header?.trim() ?? '')
  return match?.[1] ?? null
}

/** RFC 7636, S256 only: base64url(sha256(verifier)) must equal the challenge from the authorize request. */
export function pkceMatches(verifier: string, challenge: string) {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false
  const computed = createHash('sha256').update(verifier).digest('base64url')
  const a = Buffer.from(computed)
  const b = Buffer.from(challenge)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function generateOAuthSecret(prefix: string) {
  const value = `${prefix}${randomBytes(32).toString('base64url')}`
  return { value, hash: hashApiToken(value) }
}
