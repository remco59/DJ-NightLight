// Shared by the global search API and the dashboard search box.

export type SearchGroup = 'gigs' | 'clients' | 'venues' | 'invoices'

export type SearchResult = {
  id: string
  title: string
  subtitle: string
  href: string
}

export type SearchResponse = Record<SearchGroup, SearchResult[]>

export const searchGroupLabels: Record<SearchGroup, string> = {
  gigs: 'Gigs',
  clients: 'Klanten',
  venues: 'Locaties',
  invoices: 'Facturen',
}

export const searchGroupIcons: Record<SearchGroup, string> = {
  gigs: 'lucide:calendar-days',
  clients: 'lucide:users-round',
  venues: 'lucide:map-pin',
  invoices: 'lucide:receipt-text',
}

export const MIN_SEARCH_LENGTH = 2
export const MAX_SEARCH_LENGTH = 80

/** Trim and cap a query; returns '' when it is too short to search for. */
export function normalizeSearch(value: unknown) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim().replace(/\s+/g, ' ').slice(0, MAX_SEARCH_LENGTH)
  return trimmed.length >= MIN_SEARCH_LENGTH ? trimmed : ''
}

/** Escape `%`, `_` and `\` so user input is matched literally by LIKE/ILIKE. */
export function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, char => `\\${char}`)
}

export function emptySearchResponse(): SearchResponse {
  return { gigs: [], clients: [], venues: [], invoices: [] }
}
