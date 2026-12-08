import { describe, expect, it } from 'vitest'
import { dayKey } from '../shared/dashboard'
import { isAfterMidnight, nightDate, nightNote } from '../shared/night-date'

describe('night date', () => {
  it('files a gig starting at midnight under the evening before', () => {
    // 00:00 on 27 December in Amsterdam (CET, UTC+1)
    const start = '2026-12-26T23:00:00Z'
    expect(isAfterMidnight(start)).toBe(true)
    expect(dayKey(nightDate(start))).toBe('2026-12-26')
  })

  it('keeps 05:59 on the night before and 06:00 on its own day', () => {
    expect(dayKey(nightDate('2026-12-27T04:59:00Z'))).toBe('2026-12-26')
    expect(dayKey(nightDate('2026-12-27T05:00:00Z'))).toBe('2026-12-27')
  })

  it('leaves evening gigs alone', () => {
    const start = '2026-12-26T20:00:00Z'
    expect(isAfterMidnight(start)).toBe(false)
    expect(nightDate(start).toISOString()).toBe(new Date(start).toISOString())
  })

  it('stays on the right day across a DST switch', () => {
    // Monday 30 March 2026 00:30 CEST, right after the 23-hour Sunday
    expect(dayKey(nightDate('2026-03-29T22:30:00Z'))).toBe('2026-03-29')
    // Sunday 29 March 2026 05:30 CEST, the morning the clocks went forward
    expect(dayKey(nightDate('2026-03-29T03:30:00Z'))).toBe('2026-03-28')
    // Sunday 25 October 2026 05:30 CET, the morning the clocks went back
    expect(dayKey(nightDate('2026-10-25T04:30:00Z'))).toBe('2026-10-24')
  })

  it('names the real calendar night for a gig after midnight', () => {
    expect(nightNote('2026-12-26T23:00:00Z')).toBe('nacht op zo 27 dec')
    expect(nightNote('2026-12-26T20:00:00Z')).toBeNull()
    expect(nightNote(null)).toBeNull()
  })
})
