import { and, eq, isNull, notExists, isNotNull, asc } from 'drizzle-orm'
import { businessSettings, expenses, gigs, venues } from '../../db/schema'
import { joinAddress } from '../../shared/route'
import { db } from './db'
import { gigTitleSql } from './gig-title'

/** The address trips start from: the company address in the business settings. Empty when it is not filled in. */
export async function businessOrigin() {
  const [settings] = await db.select({ address: businessSettings.address, postalCode: businessSettings.postalCode, city: businessSettings.city, country: businessSettings.country, kmRateCents: businessSettings.kmRateCents })
    .from(businessSettings).where(eq(businessSettings.key, 'default')).limit(1)
  const country = settings?.country && !/^(nederland|nl|the netherlands|netherlands)$/i.test(settings.country.trim()) ? settings.country : ''
  return {
    address: settings ? joinAddress(settings.address, [settings.postalCode, settings.city].map(part => part.trim()).filter(Boolean).join(' '), country) : '',
    kmRateCents: settings?.kmRateCents ?? 23,
  }
}

/** Where a gig takes place, as one address line, and a short name for the place. */
export async function gigDestination(gigId: string) {
  const [row] = await db.select({ name: venues.name, address: venues.address, city: venues.city })
    .from(gigs).leftJoin(venues, eq(gigs.venueId, venues.id)).where(eq(gigs.id, gigId)).limit(1)
  if (!row) return null
  return { address: row.address || row.city ? joinAddress(row.address, row.city) : '', place: row.city || row.name || '' }
}

/** Booked gigs with a start time that have no trip registered yet, oldest first. */
export async function gigsWithoutMileage() {
  return db.select({ id: gigs.id, title: gigTitleSql(), startsAt: gigs.startsAt, venueName: venues.name, venueAddress: venues.address, venueCity: venues.city })
    .from(gigs)
    .leftJoin(venues, eq(gigs.venueId, venues.id))
    .where(and(
      isNull(gigs.deletedAt),
      eq(gigs.status, 'booked'),
      isNotNull(gigs.startsAt),
      notExists(db.select({ id: expenses.id }).from(expenses).where(and(eq(expenses.gigId, gigs.id), eq(expenses.kind, 'mileage')))),
    ))
    .orderBy(asc(gigs.startsAt))
}
