/**
 * One compact billing status per gig for the gig list. The furthest step wins:
 * once there is an invoice the quote no longer matters, and once it is paid the
 * invoice being open no longer matters.
 */

export type GigBillingState =
  | 'paid'
  | 'settled_externally'
  | 'invoice_overdue'
  | 'invoice_open'
  | 'invoice_draft'
  | 'to_invoice'
  | 'deposit_paid'
  | 'quote_accepted'
  | 'quote_sent'
  | 'quote_expired'
  | 'quote_declined'
  | 'quote_draft'
  | 'none'

export type GigBillingTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

export const gigBillingLabels: Record<GigBillingState, string> = {
  paid: 'Betaald',
  settled_externally: 'Elders afgerekend',
  invoice_overdue: 'Factuur verlopen',
  invoice_open: 'Factuur open',
  invoice_draft: 'Factuurconcept',
  to_invoice: 'Nog factureren',
  deposit_paid: 'Aanbetaald',
  quote_accepted: 'Offerte akkoord',
  quote_sent: 'Offerte verstuurd',
  quote_expired: 'Offerte verlopen',
  quote_declined: 'Offerte afgewezen',
  quote_draft: 'Offerteconcept',
  none: 'Geen offerte',
}

export const gigBillingTones: Record<GigBillingState, GigBillingTone> = {
  paid: 'success',
  settled_externally: 'success',
  invoice_overdue: 'danger',
  invoice_open: 'warning',
  invoice_draft: 'neutral',
  to_invoice: 'warning',
  deposit_paid: 'info',
  quote_accepted: 'info',
  quote_sent: 'info',
  quote_expired: 'warning',
  quote_declined: 'danger',
  quote_draft: 'neutral',
  none: 'neutral',
}

export type GigBillingInput = {
  gigStatus: 'lead' | 'booked' | 'declined' | 'cancelled'
  /** The gig has taken place (its start lies before today). */
  gigPassed: boolean
  /** Invoiced and paid outside NightLight. An invoice in NightLight still wins. */
  settledExternally?: boolean
  quotes: { status: 'draft' | 'sent' | 'accepted' | 'declined' | 'void', validUntil: string, reservationPaidAt: Date | string | null, createdAt: Date | string }[]
  invoices: { status: 'draft' | 'finalized' | 'void', paymentStatus: 'unpaid' | 'pending' | 'paid' | 'failed', dueDate: string }[]
}

/** Returns null when there is nothing worth showing (a declined or cancelled gig without paperwork). */
export function gigBillingState(input: GigBillingInput, today: string): GigBillingState | null {
  const invoices = input.invoices.filter(invoice => invoice.status !== 'void')
  if (invoices.length) {
    const unpaid = invoices.filter(invoice => invoice.paymentStatus !== 'paid')
    if (!unpaid.length) return 'paid'
    const finalized = unpaid.filter(invoice => invoice.status === 'finalized')
    if (finalized.some(invoice => invoice.dueDate < today)) return 'invoice_overdue'
    if (finalized.length) return 'invoice_open'
    return 'invoice_draft'
  }

  const inactive = input.gigStatus === 'declined' || input.gigStatus === 'cancelled'
  if (!inactive && input.settledExternally) return 'settled_externally'
  if (!inactive && input.gigStatus === 'booked' && input.gigPassed) return 'to_invoice'

  const quotes = input.quotes
    .filter(quote => quote.status !== 'void')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  const accepted = quotes.find(quote => quote.status === 'accepted')
  const quote = accepted ?? quotes[0]

  if (inactive) return null
  if (!quote) return 'none'
  if (quote.status === 'accepted') return quote.reservationPaidAt ? 'deposit_paid' : 'quote_accepted'
  if (quote.status === 'sent') return quote.validUntil < today ? 'quote_expired' : 'quote_sent'
  if (quote.status === 'declined') return 'quote_declined'
  return 'quote_draft'
}
