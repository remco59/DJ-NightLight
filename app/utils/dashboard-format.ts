import type { DashboardGig } from '~~/shared/dashboard'

// Formatting for the dashboard. Everything is pinned to the DJ's time zone so the server render
// and the browser agree, and a 00:30 gig keeps its own date.
const TIME_ZONE = 'Europe/Amsterdam'

export type DashboardDate = string | Date | null

export function asDate(value: DashboardDate) {
  return value ? new Date(value) : null
}

export function dayOfMonth(value: DashboardDate) {
  const date = asDate(value)
  return date ? date.toLocaleDateString('nl-NL', { day: 'numeric', timeZone: TIME_ZONE }) : '—'
}

export function weekdayShort(value: DashboardDate) {
  return asDate(value)?.toLocaleDateString('nl-NL', { weekday: 'short', timeZone: TIME_ZONE }).replace('.', '').toUpperCase() ?? ''
}

export function monthShort(value: DashboardDate) {
  return asDate(value)?.toLocaleDateString('nl-NL', { month: 'short', timeZone: TIME_ZONE }).replace('.', '').toUpperCase() ?? ''
}

/** "Di 9 dec" */
export function formatShortDate(value: DashboardDate) {
  const date = asDate(value)
  if (!date) return ''
  const weekday = date.toLocaleDateString('nl-NL', { weekday: 'short', timeZone: TIME_ZONE }).replace('.', '')
  const rest = date.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', timeZone: TIME_ZONE }).replace('.', '')
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${rest}`
}

export function formatTime(value: DashboardDate) {
  return asDate(value)?.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE }) ?? '—'
}

export function formatTimeRange(start: DashboardDate, end: DashboardDate) {
  if (!start) return 'Tijd niet ingesteld'
  return `${formatTime(start)}${end ? ` – ${formatTime(end)}` : ''}`
}

export function formatEuro(cents: number) {
  return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100)
}

export type ChipTone = 'ok' | 'warn' | 'danger' | 'muted'

/** The one status that matters for a gig on the dashboard: contract first, then its invoice. */
export function gigStatusChip(gig: Pick<DashboardGig, 'contractSigned' | 'invoice' | 'urgency'>): { label: string, tone: ChipTone } {
  if (!gig.contractSigned) return { label: 'Contract open', tone: gig.urgency === 'normal' ? 'muted' : gig.urgency }
  if (gig.invoice === 'overdue') return { label: 'Factuur verlopen', tone: 'danger' }
  if (gig.invoice === 'open') return { label: 'Factuur open', tone: 'warn' }
  if (gig.invoice === 'paid') return { label: 'Betaald', tone: 'ok' }
  return { label: 'Bevestigd', tone: 'ok' }
}
