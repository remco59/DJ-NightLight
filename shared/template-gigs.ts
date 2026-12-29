// Fills the gig announce templates from a gig in the agenda. The editor offers
// the upcoming gigs in a picker; the fields stay editable, so a gig is only a
// starting point and "manual" keeps whatever the user typed.

import type { GraphicItem } from './video-project'
import { GIG_ROW_COLUMNS, MOTION_TEMPLATES, joinListRow, selectProp, type MotionTemplateKey, type TemplateProps } from './video-templates'

/** The gig data a template may use: nothing internal (fees, notes, client). */
export type TemplateGig = {
  id: string
  /** Public title when set, otherwise the gig title. */
  title: string
  startsAt: string | Date
  endsAt: string | Date | null
  venueName: string | null
  venueCity: string | null
  publicVisibility: boolean
}

/** `single` templates announce one gig, `list` templates show the next few. */
export const GIG_TEMPLATES: Partial<Record<MotionTemplateKey, 'single' | 'list'>> = {
  'gig-announcement': 'single',
  'electric-gig-poster': 'single',
  'upcoming-gigs': 'list',
  'neon-outro': 'single',
}

/** With `props`, an outro only counts while it announces the next gig. */
export function gigTemplateKind(key: MotionTemplateKey, props?: TemplateProps) {
  if (key === 'neon-outro' && props && selectProp(key, props, 'variant') !== 'gig') return null
  return GIG_TEMPLATES[key] || null
}

const TIME_ZONE = 'Europe/Amsterdam'
const WEEKDAYS = ['ZON', 'MAA', 'DIN', 'WOE', 'DON', 'VRI', 'ZAT']
const MONTHS = ['JAN', 'FEB', 'MRT', 'APR', 'MEI', 'JUN', 'JUL', 'AUG', 'SEP', 'OKT', 'NOV', 'DEC']
const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Wall-clock parts in the Netherlands, wherever the editor or server runs. */
function localParts(value: string | Date) {
  const parts = Object.fromEntries(partsFormat.formatToParts(new Date(value)).map(part => [part.type, part.value]))
  return {
    weekday: WEEKDAYS[WEEKDAY_INDEX[parts.weekday || ''] ?? 0]!,
    day: Number(parts.day),
    month: MONTHS[Number(parts.month) - 1]!,
    time: `${parts.hour}:${parts.minute}`,
  }
}

const pad = (day: number) => String(day).padStart(2, '0')
const city = (gig: TemplateGig) => gig.venueCity?.trim() || ''

function timeRange(gig: TemplateGig, separator: string) {
  const start = localParts(gig.startsAt).time
  return gig.endsAt ? `${start}${separator}${localParts(gig.endsAt).time}` : start
}

/** "06 DEC" style label, as used in the picker and the Upcoming Gigs rows. */
export function gigDateLabel(gig: TemplateGig) {
  const { day, month } = localParts(gig.startsAt)
  return `${pad(day)} ${month}`
}

export function gigPickerLabel(gig: TemplateGig) {
  const { weekday } = localParts(gig.startsAt)
  const place = [gig.venueName, gig.venueCity].filter(Boolean).join(', ')
  return [`${weekday} ${gigDateLabel(gig)}`, gig.title, place].filter(Boolean).join(' · ')
    + (gig.publicVisibility ? '' : ' (niet publiek)')
}

/** One "date | title | place" row for the Upcoming Gigs template. */
export function gigListRow(gig: TemplateGig) {
  const { weekday, time } = localParts(gig.startsAt)
  const values: Record<string, string> = {
    date: gigDateLabel(gig),
    title: gig.title,
    place: gig.venueCity || gig.venueName || '',
    // The list uses two-letter days (ZA, ZO) next to the date.
    day: weekday.slice(0, 2),
    time,
  }
  for (const column of GIG_ROW_COLUMNS) values[column.key] = (values[column.key] || '').slice(0, column.maxLength)
  return joinListRow(values, GIG_ROW_COLUMNS)
}

/** Venue and city on one line, without repeating a city that is part of the venue's name. */
function venueLine(gig: TemplateGig, venue: string) {
  const place = city(gig).toUpperCase()
  return venue.includes(place) ? venue : `${venue} · ${place}`
}

/** The template fields a gig fills in; other fields (headline, CTA, icons) are left alone. */
export function gigTemplateProps(key: MotionTemplateKey, gig: TemplateGig): TemplateProps {
  const { weekday, day, month } = localParts(gig.startsAt)
  const venue = (gig.venueName || gig.title).toUpperCase()
  if (key === 'gig-announcement') {
    return clamp(key, {
      venue,
      date: `${weekday} ${day} ${month}`,
      time: timeRange(gig, ' - '),
      location: gig.venueCity || '',
    })
  }
  if (key === 'electric-gig-poster') {
    return clamp(key, {
      day: String(day),
      month,
      venue: venueLine(gig, venue),
      time: timeRange(gig, ' – '),
    })
  }
  if (key === 'neon-outro') {
    return clamp(key, { gigDate: `${weekday} ${day} ${month}`, gigPlace: venueLine(gig, venue) })
  }
  return {}
}

/** Rows for the Upcoming Gigs template: the next gigs, as many as it shows. */
export function gigListProps(gigs: TemplateGig[]): TemplateProps {
  const field = MOTION_TEMPLATES['upcoming-gigs'].fields.find(entry => entry.key === 'gigs')
  return { gigs: gigs.slice(0, field?.maxItems || 6).map(gig => gigListRow(gig).slice(0, field?.maxLength || 160)) }
}

const GIG_FIELDS: Partial<Record<MotionTemplateKey, string[]>> = {
  'gig-announcement': ['venue', 'date', 'time', 'location'],
  'electric-gig-poster': ['day', 'month', 'venue', 'time'],
  'neon-outro': ['gigDate', 'gigPlace'],
}

/** Keys a gig overwrites; editing one of them by hand turns the item back to manual. */
export function gigFieldKeys(key: MotionTemplateKey) {
  return GIG_FIELDS[key] || []
}

function clamp(key: MotionTemplateKey, props: Record<string, string>): TemplateProps {
  const fields = MOTION_TEMPLATES[key].fields
  return Object.fromEntries(Object.entries(props).map(([name, value]) => {
    const max = fields.find(field => field.key === name)?.maxLength
    return [name, max ? value.slice(0, max) : value]
  }))
}

/** Gigs that have not ended yet, in the order given (the API sorts by start). */
export function upcomingGigs(gigs: TemplateGig[], now = new Date()) {
  return gigs.filter(gig => new Date(gig.endsAt || gig.startsAt).getTime() >= now.getTime())
}

/** Upcoming gigs that are public on the agenda: the only ones filled in automatically. */
export function upcomingPublicGigs(gigs: TemplateGig[], now = new Date()) {
  return upcomingGigs(gigs, now).filter(gig => gig.publicVisibility)
}

/**
 * Neutral text for when there is no upcoming public gig, so a new template
 * never shows the example venue and date from its defaults as if they were real.
 */
const GIG_FALLBACKS: Partial<Record<MotionTemplateKey, TemplateProps>> = {
  'gig-announcement': { headline: 'BINNENKORT', venue: 'LOCATIE VOLGT', date: 'DATUM VOLGT', time: 'TIJD VOLGT', location: '' },
  'electric-gig-poster': { headline: 'BINNENKORT LIVE', day: '?', month: 'VOLGT', venue: 'LOCATIE VOLGT', time: '' },
  'neon-outro': { gigDate: 'DATUM VOLGT', gigPlace: '' },
  'upcoming-gigs': { gigs: [' | Nieuwe data volgen | Hou onze socials in de gaten'] },
}

export function gigFallbackProps(key: MotionTemplateKey): TemplateProps {
  return structuredClone(GIG_FALLBACKS[key] || {})
}

/**
 * Fills a freshly created template with the agenda: the next public gig for a
 * single announcement (linked by `gigId`), the next few for a list, or the
 * fallback text when there is none. Returns null for templates without gigs.
 */
export function gigDefaults(key: MotionTemplateKey, gigs: TemplateGig[], now = new Date()) {
  const kind = gigTemplateKind(key)
  if (!kind) return null
  const upcoming = upcomingPublicGigs(gigs, now)
  const gig = upcoming[0]
  if (!gig) return { props: gigFallbackProps(key), gigId: undefined }
  if (kind === 'list') return { props: gigListProps(upcoming), gigId: undefined }
  return { props: gigTemplateProps(key, gig), gigId: gig.id }
}

/** Applies `gigDefaults` to a new graphic item in place. */
export function applyGigDefaults(item: GraphicItem, gigs: TemplateGig[], now = new Date()) {
  const filled = gigDefaults(item.templateKey, gigs, now)
  if (!filled) return item
  Object.assign(item.templateProps, filled.props)
  if (filled.gigId) item.gigId = filled.gigId
  return item
}
