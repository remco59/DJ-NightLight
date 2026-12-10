/**
 * Issue date for a new invoice: the gig date, but never in the past. An invoice made after the gig
 * is dated today, so its due date can't already have passed when it is sent.
 */
export function invoiceIssueDate(gigStartsAt: string | Date | null | undefined, now = new Date()) {
  const today = todayInAmsterdam(now)
  if (!gigStartsAt) return today
  const gigDay = todayInAmsterdam(new Date(gigStartsAt))
  return gigDay > today ? gigDay : today
}

/** Adds whole days to a YYYY-MM-DD date. */
export function addDaysToDateOnly(date: string, days: number) {
  const result = new Date(`${date}T12:00:00.000Z`)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

/** Today's date in the Netherlands as YYYY-MM-DD, so "today" matches the visitor's calendar. */
export function todayInAmsterdam(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(now)
}
