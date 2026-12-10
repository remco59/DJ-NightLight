import { beforeEach, describe, expect, it, vi } from 'vitest'

const g1 = '11111111-1111-4111-8111-111111111111'
const g2 = '22222222-2222-4222-8222-222222222222'
let selects: unknown[][] = []
let inserted: Array<Record<string, unknown>> = []
let body: unknown = {}

vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
vi.stubGlobal('createError', (input: { statusCode: number, statusMessage: string }) => Object.assign(new Error(input.statusMessage), input))
vi.stubGlobal('readBody', async () => body)
vi.mock('../server/utils/require-staff', () => ({ requireStaff: async () => ({ id: 'u1', role: 'owner' }) }))
vi.mock('../server/utils/audit', () => ({ recordAudit: async () => {} }))
vi.mock('../server/utils/db', () => {
  const tx = {
    select: () => ({ from: () => ({ where: async () => selects.shift() ?? [] }) }),
    insert: () => ({ values: (values: Array<Record<string, unknown>>) => ({ returning: async () => { inserted = values; return values.map((value, index) => ({ id: `e${index}`, gigId: value.gigId, amountCents: value.amountCents })) } }) }),
  }
  return { db: { transaction: async (run: (t: typeof tx) => unknown) => run(tx) } }
})

const register = (await import('../server/api/admin/mileage/missing.post')).default as unknown as () => Promise<{ created: number, skipped: number }>

describe('registering trips for gigs without kilometres', () => {
  beforeEach(() => { selects = []; inserted = [] })

  it('registers the checked trips at the given rate and skips gigs that already have one', async () => {
    selects = [[{ id: g1 }, { id: g2 }], [{ gigId: g2 }]]
    body = { kmRateCents: 23, items: [
      { gigId: g1, spentOn: '2026-11-07', kilometers: 84.7, description: 'Heen en terug naar Zwolle' },
      { gigId: g2, spentOn: '2026-11-14', kilometers: 20 },
    ] }
    expect(await register()).toEqual({ created: 1, skipped: 1 })
    expect(inserted).toEqual([expect.objectContaining({ kind: 'mileage', gigId: g1, kilometers: '84.7', kmRateCents: 23, amountCents: 1948, description: 'Heen en terug naar Zwolle', billable: false, category: 'kilometers' })])
  })

  it('refuses an empty list or a missing distance', async () => {
    body = { kmRateCents: 23, items: [] }
    await expect(register()).rejects.toMatchObject({ statusCode: 422 })
    body = { kmRateCents: 23, items: [{ gigId: g1, spentOn: '2026-11-07', kilometers: 0 }] }
    await expect(register()).rejects.toMatchObject({ statusCode: 422 })
    expect(inserted).toEqual([])
  })
})
