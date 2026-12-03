import { describe, expect, it } from 'vitest'
import { emptySearchResponse, escapeLike, MAX_SEARCH_LENGTH, normalizeSearch } from '../shared/search'

describe('search helpers', () => {
  it('ignores queries that are too short or not text', () => {
    expect(normalizeSearch('a')).toBe('')
    expect(normalizeSearch('  a  ')).toBe('')
    expect(normalizeSearch(undefined)).toBe('')
    expect(normalizeSearch(['ab'])).toBe('')
  })

  it('trims, collapses whitespace and caps the length', () => {
    expect(normalizeSearch('  vc   sneek ')).toBe('vc sneek')
    expect(normalizeSearch('x'.repeat(500))).toHaveLength(MAX_SEARCH_LENGTH)
  })

  it('escapes LIKE wildcards so input matches literally', () => {
    expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\')
    expect(escapeLike('plain')).toBe('plain')
  })

  it('starts with empty groups', () => {
    expect(emptySearchResponse()).toEqual({ gigs: [], clients: [], venues: [], invoices: [] })
  })
})
