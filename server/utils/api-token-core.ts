import { createHash, randomBytes } from 'node:crypto'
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
