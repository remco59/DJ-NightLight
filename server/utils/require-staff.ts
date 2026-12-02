import { eq } from 'drizzle-orm'
import { users } from '../../db/schema'
import type { StaffRole } from '../../shared/auth'
import { roleAllowed } from '../../shared/auth'
import type { ApiTokenAuth } from './api-token'
import { db } from './db'

type SessionEvent = Parameters<typeof requireUserSession>[0]
type ClearSessionEvent = Parameters<typeof clearUserSession>[0]

export async function requireStaff(event: unknown, allowed?: readonly StaffRole[]) {
  // The admin middleware authenticates API tokens (and checks their route allowlist) before any handler runs.
  const tokenAuth = (event as { context?: { apiToken?: ApiTokenAuth } }).context?.apiToken
  if (tokenAuth) {
    if (!roleAllowed(tokenAuth.user.role, allowed)) {
      throw createError({ statusCode: 403, statusMessage: 'Onvoldoende rechten' })
    }
    return tokenAuth.user
  }

  const sessionEvent = event as SessionEvent
  const session = await requireUserSession(sessionEvent)
  const sessionUser = session.user

  if (!sessionUser?.id) {
    throw createError({ statusCode: 401, statusMessage: 'Je moet ingelogd zijn' })
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, sessionUser.id))
    .limit(1)

  if (!user || !user.active || user.sessionVersion !== sessionUser.sessionVersion) {
    await clearUserSession(event as ClearSessionEvent)
    throw createError({ statusCode: 401, statusMessage: 'Je sessie is niet meer geldig' })
  }

  if (!roleAllowed(user.role, allowed)) {
    throw createError({ statusCode: 403, statusMessage: 'Onvoldoende rechten' })
  }

  return user
}
