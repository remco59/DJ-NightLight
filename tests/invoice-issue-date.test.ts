import { describe, expect, it } from 'vitest'
import { addDaysToDateOnly, invoiceIssueDate } from '../shared/dates'

const now = new Date('2026-12-10T10:00:00Z')

describe('invoiceIssueDate', () => {
  it('uses today when the gig is already over', () => {
    expect(invoiceIssueDate('2026-11-01T20:00:00Z', now)).toBe('2026-12-10')
  })
  it('keeps the gig date for a gig in the future', () => {
    expect(invoiceIssueDate('2026-12-20T20:00:00Z', now)).toBe('2026-12-20')
  })
  it('uses today without a gig date', () => {
    expect(invoiceIssueDate(null, now)).toBe('2026-12-10')
  })
  it('adds payment term days to a date', () => {
    expect(addDaysToDateOnly('2026-12-10', 14)).toBe('2026-12-24')
    expect(addDaysToDateOnly('2026-12-25', 14)).toBe('2027-01-08')
  })
})
