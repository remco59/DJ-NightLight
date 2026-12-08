// A night out belongs to the evening it started on. A gig that starts at 00:30
// on Sunday is the Saturday night gig, so overviews show it under Saturday.
// Only the date we file it under shifts; the real start time is never changed.

const TIME_ZONE = 'Europe/Amsterdam'

/** Gigs that start before this hour (Dutch time) belong to the previous day. */
export const NIGHT_CUTOFF_HOUR = 6

const hourFormatter = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: TIME_ZONE })

function amsterdamHour(value: Date) {
  return Number(hourFormatter.format(value)) % 24
}

/** True when the moment falls in the small hours, so it counts as the night before. */
export function isAfterMidnight(value: string | Date) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return false
  return amsterdamHour(date) < NIGHT_CUTOFF_HOUR
}

/**
 * A moment on the day the night belongs to, for showing or grouping a date.
 * 00:00–05:59 moves back 12 hours (still the previous day, even across a DST
 * switch); any other time is returned unchanged. Never use it for a time.
 */
export function nightDate(value: string | Date) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return date
  return amsterdamHour(date) < NIGHT_CUTOFF_HOUR ? new Date(date.getTime() - 12 * 3_600_000) : date
}

const shortDay = new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TIME_ZONE })

/** "nacht op zo 27 dec" for a gig after midnight, so the real calendar date stays visible; null otherwise. */
export function nightNote(value: string | Date | null | undefined) {
  if (!value || !isAfterMidnight(value)) return null
  return `nacht op ${shortDay.format(new Date(value)).replaceAll('.', '')}`
}
