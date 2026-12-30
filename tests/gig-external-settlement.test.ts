import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoices } from '../db/schema'

let gig: { status: string, deletedAt: Date | null, settledExternallyAt: Date | null } | undefined
let invoiceRows: Array<{ id: string }> = []
let updated: Record<string, unknown> | null = null
const audits: Array<Record<string, unknown>> = []

vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
vi.stubGlobal('readValidatedBody', async (event: { body: unknown }, parse: (value: unknown) => unknown) => parse(event.body))
vi.stubGlobal('createError', (input: { statusCode: number, statusMessage: string }) => Object.assign(new Error(input.statusMessage), input))
vi.mock('../server/utils/require-staff', () => ({ requireStaff: async () => ({ id: 'u1', role: 'owner' }) }))
vi.mock('../server/utils/route-params', () => ({ requireUuidParam: () => '11111111-1111-4111-8111-111111111111' }))
vi.mock('../server/utils/audit', () => ({ recordAudit: async (entry: Record<string, unknown>) => { audits.push(entry) } }))
// Only select and update on purpose: creating an invoice or queueing an email would need an insert and fail here.
vi.mock('../server/utils/db', () => ({
  db: {
    select: () => ({ from: (table: unknown) => ({ where: () => ({ limit: async () => table === invoices ? invoiceRows : gig ? [gig] : [] }) }) }),
    update: () => ({
      set: (values: Record<string, unknown>) => ({
        where: () => ({ returning: async () => { updated = values; return [{ id: 'g1', ...values }] } }),
      }),
    }),
  },
}))

const handler = (await import('../server/api/admin/gigs/[id]/external-settlement.put')).default as unknown as (event: { body: unknown }) => Promise<{ gig: { settledExternallyAt: Date | null } }>

describe('settle a gig outside NightLight', () => {
  beforeEach(() => {
    gig = { status: 'booked', deletedAt: null, settledExternallyAt: null }
    invoiceRows = []
    updated = null
    audits.length = 0
  })

  it('only sets the mark and logs it', async () => {
    const { gig: result } = await handler({ body: { settled: true } })
    expect(result.settledExternallyAt).toBeInstanceOf(Date)
    expect(Object.keys(updated!)).toEqual(['settledExternallyAt'])
    expect(audits).toMatchObject([{ action: 'settled_externally', entityType: 'gig' }])
  })

  it('can be undone', async () => {
    gig!.settledExternallyAt = new Date()
    expect((await handler({ body: { settled: false } })).gig.settledExternallyAt).toBeNull()
    expect(audits).toMatchObject([{ action: 'external_settlement_undone' }])
  })

  it('does nothing when the mark is already right', async () => {
    gig!.settledExternallyAt = new Date()
    await handler({ body: { settled: true } })
    expect(updated).toBeNull()
    expect(audits).toHaveLength(0)
  })

  it('refuses gigs with an invoice, gigs that are not booked and unknown gigs', async () => {
    invoiceRows = [{ id: 'i1' }]
    await expect(handler({ body: { settled: true } })).rejects.toMatchObject({ statusCode: 409 })
    invoiceRows = []
    gig!.status = 'lead'
    await expect(handler({ body: { settled: true } })).rejects.toMatchObject({ statusCode: 409 })
    gig = undefined
    await expect(handler({ body: { settled: true } })).rejects.toMatchObject({ statusCode: 404 })
    expect(updated).toBeNull()
  })
})
