import { beforeEach, describe, expect, it, vi } from 'vitest'
import { emailJobs, emailTemplates, gigEmailSuppressions, gigs, invoices } from '../db/schema'

const DAY = 24 * 60 * 60 * 1000
const inDays = (days: number) => new Date(Date.now() + days * DAY)
const dateInDays = (days: number) => inDays(days).toISOString().slice(0, 10)

let rows: Map<unknown, unknown[]>
let updates: Array<Record<string, unknown>> = []

/** Stands in for a drizzle select: every step returns itself and awaiting it gives the table's rows. */
function select() {
  let table: unknown
  const query = {
    from: (value: unknown) => { table = value; return query },
    innerJoin: () => query,
    leftJoin: () => query,
    where: () => query,
    limit: () => query,
    then: (resolve: (value: unknown[]) => unknown) => resolve(rows.get(table) || []),
  }
  return query
}

vi.mock('../server/utils/db', () => ({
  db: {
    select,
    update: () => ({ set: (values: Record<string, unknown>) => ({ where: () => ({ returning: async () => { updates.push(values); return [{ id: 'job' }] } }) }) }),
  },
}))

const { reconcileScheduledEmailJobs } = await import('../server/utils/email-automation')

function job(values: Record<string, unknown>) {
  rows.set(emailJobs, [{ id: 'job', gigId: 'gig', invoiceId: null, dedupeKey: 'key', variables: {}, status: 'pending', lastError: null, manual: false, runAt: inDays(30), ...values }])
}

async function reconcile() {
  updates = []
  const changed = await reconcileScheduledEmailJobs()
  expect(changed).toBe(updates.length)
  return updates[0] && { status: updates[0].status, reason: updates[0].lastError }
}

function template(key: string, scheduleAnchor: string, offsetDays: number, enabled = true) {
  return { key, enabled, scheduleAnchor, offsetMinutes: offsetDays * 24 * 60 }
}

describe('scheduled email queue', () => {
  beforeEach(() => {
    rows = new Map<unknown, unknown[]>([
      [emailTemplates, [
        template('pre_gig_reminder', 'gig_start', -7),
        template('review_request', 'gig_end', 2),
        template('portal_reminder', 'gig_start', -14),
        template('payment_reminder', 'invoice_due', -7),
        template('overdue_reminder', 'invoice_due', 1),
      ]],
      // Read for the gig's status and dates and for its client's switches.
      [gigs, [{ status: 'booked', disabled: [] }]],
      [invoices, [{ status: 'finalized', paymentStatus: 'unpaid', dueDate: dateInDays(29) }]],
    ])
  })

  it('leaves mail that will go out alone', async () => {
    job({ templateKey: 'pre_gig_reminder' })
    expect(await reconcile()).toBeUndefined()
  })

  it('takes mail out of the queue when it is switched off for the client, the gig or everyone', async () => {
    job({ templateKey: 'pre_gig_reminder' })
    rows.set(gigs, [{ status: 'booked', disabled: ['pre_gig_reminder'] }])
    expect(await reconcile()).toEqual({ status: 'suppressed', reason: 'Automatisch versturen staat uit voor deze klant' })
    rows.set(gigEmailSuppressions, [{ id: 's' }])
    expect(await reconcile()).toEqual({ status: 'suppressed', reason: 'Automatisering is uitgeschakeld voor deze gig' })
    rows.set(emailTemplates, [template('pre_gig_reminder', 'gig_start', -7, false)])
    expect(await reconcile()).toEqual({ status: 'suppressed', reason: 'Het template is uitgeschakeld' })
  })

  it('drops reminders once the invoice is paid and restores them when the payment is undone', async () => {
    job({ templateKey: 'payment_reminder', invoiceId: 'invoice' })
    rows.set(invoices, [{ status: 'finalized', paymentStatus: 'paid', dueDate: dateInDays(37) }])
    const paid = { status: 'suppressed', reason: 'De factuur is al betaald' }
    expect(await reconcile()).toEqual(paid)

    job({ templateKey: 'payment_reminder', invoiceId: 'invoice', status: 'suppressed', lastError: paid.reason })
    expect(await reconcile()).toBeUndefined()
    rows.set(invoices, [{ status: 'finalized', paymentStatus: 'unpaid', dueDate: dateInDays(37) }])
    expect(await reconcile()).toEqual({ status: 'pending', reason: null })
  })

  it('does not call an overdue reminder too early while it waits for its day', async () => {
    job({ templateKey: 'overdue_reminder', invoiceId: 'invoice' })
    expect(await reconcile()).toBeUndefined()
  })

  it('drops mail for the old date of a moved gig and restores it when the gig moves back', async () => {
    const [start, end, newStart, newEnd] = [inDays(40), inDays(40.2), inDays(50), inDays(50.2)]
    const reminderKey = `scheduled:pre_gig_reminder:gig:${start.toISOString()}`
    const reviewKey = `scheduled:review_request:gig:${end.toISOString()}`
    const moved = { status: 'suppressed', reason: 'De gig is verplaatst' }

    rows.set(gigs, [{ status: 'booked', disabled: [], startsAt: start, endsAt: end }])
    job({ templateKey: 'pre_gig_reminder', dedupeKey: reminderKey })
    expect(await reconcile()).toBeUndefined()
    job({ templateKey: 'review_request', dedupeKey: reviewKey })
    expect(await reconcile()).toBeUndefined()

    rows.set(gigs, [{ status: 'booked', disabled: [], startsAt: newStart, endsAt: newEnd }])
    expect(await reconcile()).toEqual(moved)
    job({ templateKey: 'pre_gig_reminder', dedupeKey: reminderKey })
    expect(await reconcile()).toEqual(moved)

    rows.set(gigs, [{ status: 'booked', disabled: [], startsAt: start, endsAt: end }])
    job({ templateKey: 'pre_gig_reminder', dedupeKey: reminderKey, status: 'suppressed', lastError: moved.reason })
    expect(await reconcile()).toEqual({ status: 'pending', reason: null })
  })

  it('moves the portal reminder along with the gig, unless its new moment has passed', async () => {
    job({ templateKey: 'portal_reminder', variables: { portalUrl: 'https://example.com/client', gigDate: 'eerder' } })
    const startsAt = inDays(50)
    rows.set(gigs, [{ status: 'booked', disabled: [], startsAt, endsAt: null }])
    expect(await reconcile()).toEqual({ status: 'pending', reason: null })
    expect(updates[0]!.runAt).toEqual(new Date(startsAt.getTime() - 14 * DAY))
    const variables = updates[0]!.variables as Record<string, string>
    expect(variables.portalUrl).toBe('https://example.com/client')

    job({ templateKey: 'portal_reminder', variables })
    expect(await reconcile()).toBeUndefined()

    rows.set(gigs, [{ status: 'booked', disabled: [], startsAt: inDays(10), endsAt: null }])
    expect(await reconcile()).toEqual({ status: 'suppressed', reason: 'De gig is verplaatst' })
    expect(updates[0]).not.toHaveProperty('runAt')
  })

  it('never revives mail of a deleted gig or invoice', async () => {
    job({ templateKey: 'pre_gig_reminder', gigId: null, status: 'suppressed', lastError: 'De gig is niet meer geboekt' })
    expect(await reconcile()).toEqual({ status: 'suppressed', reason: 'De gig is verwijderd' })
    job({ templateKey: 'payment_reminder', invoiceId: null })
    expect(await reconcile()).toEqual({ status: 'suppressed', reason: 'De factuur is verwijderd' })
  })
})
