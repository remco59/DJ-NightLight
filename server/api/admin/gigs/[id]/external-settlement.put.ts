import { and, eq, ne } from 'drizzle-orm'
import { z } from 'zod'
import { gigs, invoices } from '../../../../../db/schema'
import { recordAudit } from '../../../../utils/audit'
import { db } from '../../../../utils/db'
import { requireStaff } from '../../../../utils/require-staff'
import { requireUuidParam } from '../../../../utils/route-params'

const bodySchema = z.object({ settled: z.boolean() })

/**
 * Records that a gig was invoiced and paid outside NightLight, or takes that back.
 * It only sets a mark on the gig: no invoice, no email and nothing in the VAT return.
 */
export default defineEventHandler(async (event) => {
  const user = await requireStaff(event, ['owner', 'manager'])
  const id = requireUuidParam(event, 'id')
  const { settled } = await readValidatedBody(event, bodySchema.parse)

  const [existing] = await db.select({ status: gigs.status, deletedAt: gigs.deletedAt, settledExternallyAt: gigs.settledExternallyAt })
    .from(gigs).where(eq(gigs.id, id)).limit(1)
  if (!existing || existing.deletedAt) throw createError({ statusCode: 404, statusMessage: 'Gig niet gevonden' })
  if (settled === Boolean(existing.settledExternallyAt)) return { gig: { id, settledExternallyAt: existing.settledExternallyAt } }

  if (settled) {
    if (existing.status !== 'booked') throw createError({ statusCode: 409, statusMessage: 'Alleen een geboekte gig kan als afgerekend worden gemarkeerd.' })
    const [invoice] = await db.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.gigId, id), ne(invoices.status, 'void'))).limit(1)
    if (invoice) throw createError({ statusCode: 409, statusMessage: 'Deze gig heeft al een factuur in NightLight. Registreer de betaling op die factuur.' })
  }

  // updatedAt stays as it is: this is not an edit of the gig itself, so an open form can still be saved.
  const [gig] = await db.update(gigs).set({ settledExternallyAt: settled ? new Date() : null }).where(eq(gigs.id, id))
    .returning({ id: gigs.id, settledExternallyAt: gigs.settledExternallyAt })

  await recordAudit({
    userId: user.id,
    entityType: 'gig',
    entityId: id,
    action: settled ? 'settled_externally' : 'external_settlement_undone',
    metadata: {},
  })
  return { gig }
})
