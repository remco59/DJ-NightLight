import { describe, expect, it } from 'vitest'
import { gigBillingState, isFreeGig, type GigBillingInput } from '../shared/gig-billing'

const today = '2026-12-09'
const base: GigBillingInput = { gigStatus: 'booked', gigPassed: false, quotes: [], invoices: [] }
const quote = (status: GigBillingInput['quotes'][number]['status'], extra: Partial<GigBillingInput['quotes'][number]> = {}) =>
  ({ status, validUntil: '2026-12-20', reservationPaidAt: null, createdAt: '2026-12-01T10:00:00Z', ...extra })
const invoice = (status: GigBillingInput['invoices'][number]['status'], paymentStatus: GigBillingInput['invoices'][number]['paymentStatus'] = 'unpaid', dueDate = '2026-12-31') =>
  ({ status, paymentStatus, dueDate })

describe('gigBillingState', () => {
  it('shows that nothing has been sent yet', () => {
    expect(gigBillingState(base, today)).toBe('none')
  })

  it('follows the quote while there is no invoice', () => {
    expect(gigBillingState({ ...base, quotes: [quote('draft')] }, today)).toBe('quote_draft')
    expect(gigBillingState({ ...base, quotes: [quote('sent')] }, today)).toBe('quote_sent')
    expect(gigBillingState({ ...base, quotes: [quote('sent', { validUntil: '2026-12-01' })] }, today)).toBe('quote_expired')
    expect(gigBillingState({ ...base, quotes: [quote('accepted')] }, today)).toBe('quote_accepted')
    expect(gigBillingState({ ...base, quotes: [quote('accepted', { reservationPaidAt: '2026-12-02T10:00:00Z' })] }, today)).toBe('deposit_paid')
    expect(gigBillingState({ ...base, quotes: [quote('void')] }, today)).toBe('none')
  })

  it('prefers an accepted quote over a newer draft', () => {
    const quotes = [quote('accepted'), quote('draft', { createdAt: '2026-12-05T10:00:00Z' })]
    expect(gigBillingState({ ...base, quotes }, today)).toBe('quote_accepted')
  })

  it('lets the invoice win over the quote, and payment win over the invoice', () => {
    const quotes = [quote('accepted')]
    expect(gigBillingState({ ...base, quotes, invoices: [invoice('draft')] }, today)).toBe('invoice_draft')
    expect(gigBillingState({ ...base, quotes, invoices: [invoice('finalized')] }, today)).toBe('invoice_open')
    expect(gigBillingState({ ...base, quotes, invoices: [invoice('finalized', 'unpaid', '2026-12-01')] }, today)).toBe('invoice_overdue')
    expect(gigBillingState({ ...base, quotes, invoices: [invoice('finalized', 'paid', '2026-12-01')] }, today)).toBe('paid')
  })

  it('ignores void invoices and needs every invoice paid', () => {
    expect(gigBillingState({ ...base, invoices: [invoice('void'), invoice('finalized', 'paid')] }, today)).toBe('paid')
    expect(gigBillingState({ ...base, invoices: [invoice('finalized', 'paid'), invoice('draft')] }, today)).toBe('invoice_draft')
  })

  it('flags a booked gig that has taken place without an invoice', () => {
    expect(gigBillingState({ ...base, gigPassed: true, quotes: [quote('accepted')] }, today)).toBe('to_invoice')
    expect(gigBillingState({ ...base, gigStatus: 'lead', gigPassed: true }, today)).toBe('none')
  })

  it('counts a gig that was settled outside NightLight as done, unless it has an invoice here', () => {
    const settled = { ...base, gigPassed: true, settledExternally: true }
    expect(gigBillingState(settled, today)).toBe('settled_externally')
    expect(gigBillingState({ ...settled, invoices: [invoice('void')] }, today)).toBe('settled_externally')
    expect(gigBillingState({ ...settled, invoices: [invoice('finalized')] }, today)).toBe('invoice_open')
    expect(gigBillingState({ ...settled, gigStatus: 'cancelled' }, today)).toBeNull()
  })

  it('never asks for an invoice when the fee is 0', () => {
    const free = { ...base, fee: '0.00' }
    expect(gigBillingState({ ...free, gigPassed: true }, today)).toBe('no_fee')
    expect(gigBillingState(free, today)).toBe('no_fee')
    expect(gigBillingState({ ...free, gigPassed: true, quotes: [quote('sent')] }, today)).toBe('no_fee')
    expect(gigBillingState({ ...free, gigPassed: true, quotes: [quote('accepted')] }, today)).toBe('quote_accepted')
    expect(gigBillingState({ ...free, gigPassed: true, invoices: [invoice('finalized')] }, today)).toBe('invoice_open')
    expect(gigBillingState({ ...free, gigStatus: 'cancelled' }, today)).toBeNull()
  })

  it('still asks for an invoice when the fee is not filled in', () => {
    expect(gigBillingState({ ...base, gigPassed: true, fee: null }, today)).toBe('to_invoice')
    expect(gigBillingState({ ...base, gigPassed: true, fee: '0.50' }, today)).toBe('to_invoice')
    expect(isFreeGig('')).toBe(false)
    expect(isFreeGig('0')).toBe(true)
  })

  it('stays quiet for declined or cancelled gigs without an invoice', () => {
    expect(gigBillingState({ ...base, gigStatus: 'cancelled', quotes: [quote('sent')] }, today)).toBeNull()
    expect(gigBillingState({ ...base, gigStatus: 'declined' }, today)).toBeNull()
    expect(gigBillingState({ ...base, gigStatus: 'cancelled', invoices: [invoice('finalized')] }, today)).toBe('invoice_open')
  })
})
