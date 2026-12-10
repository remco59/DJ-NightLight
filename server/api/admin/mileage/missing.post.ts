import { and, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { expenses, gigs } from '../../../../db/schema'
import { MILEAGE_CATEGORY, mileageAmountCents } from '../../../../shared/finance'
import { recordAudit } from '../../../utils/audit'
import { db } from '../../../utils/db'
import { requireStaff } from '../../../utils/require-staff'

const bodySchema = z.object({
  kmRateCents: z.number().int().min(0).max(500),
  items: z.array(z.object({
    gigId: z.uuid(),
    spentOn: z.iso.date(),
    kilometers: z.number().min(0.1, 'Vul het aantal kilometers in').max(5000),
    description: z.string().trim().max(300).default(''),
  })).min(1, 'Kies minstens één gig').max(500),
})

/** Registers the checked trips from the proposal in one go. A gig that has a trip by now is skipped, so nothing is counted twice. */
export default defineEventHandler(async (event) => {
  const user = await requireStaff(event, ['owner', 'manager'])
  const parsed = bodySchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 422, statusMessage: parsed.error.issues[0]?.message || 'Ongeldige invoer' })
  const { items, kmRateCents } = parsed.data
  const ids = [...new Set(items.map(item => item.gigId))]

  const result = await db.transaction(async (tx) => {
    const existing = await tx.select({ id: gigs.id }).from(gigs).where(inArray(gigs.id, ids))
    const withTrip = await tx.select({ gigId: expenses.gigId }).from(expenses).where(and(inArray(expenses.gigId, ids), eq(expenses.kind, 'mileage')))
    const valid = new Set(existing.map(row => row.id))
    const taken = new Set(withTrip.map(row => row.gigId))
    const todo = items.filter((item, index) => valid.has(item.gigId) && !taken.has(item.gigId) && items.findIndex(other => other.gigId === item.gigId) === index)
    if (!todo.length) return []
    return tx.insert(expenses).values(todo.map(item => ({
      kind: 'mileage' as const, gigId: item.gigId, spentOn: item.spentOn, category: MILEAGE_CATEGORY,
      description: item.description || 'Kilometers', amountCents: mileageAmountCents(item.kilometers, kmRateCents), vatCents: 0,
      kilometers: item.kilometers.toFixed(1), kmRateCents, billable: false, createdByUserId: user.id,
    }))).returning({ id: expenses.id, gigId: expenses.gigId, amountCents: expenses.amountCents })
  })

  for (const created of result) {
    await recordAudit({ userId: user.id, entityType: 'expense', entityId: created.id, action: 'created', metadata: { kind: 'mileage', amountCents: created.amountCents, gigId: created.gigId, source: 'route' } })
  }
  return { created: result.length, skipped: items.length - result.length }
})
