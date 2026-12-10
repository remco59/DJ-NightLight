import { todayInAmsterdam } from '../../../../shared/dates'
import { nightDate } from '../../../../shared/night-date'
import { joinAddress, tripDescription, tripKilometers } from '../../../../shared/route'
import { businessOrigin, gigsWithoutMileage } from '../../../utils/mileage'
import { geocode, drivingKm, osrmUrl, RouteError, type Place } from '../../../utils/route-distance'
import { requireStaff } from '../../../utils/require-staff'

/**
 * A proposal for every booked gig that has no trip yet: the route by car there and back from the company address.
 * Nothing is saved here; the owner checks the list, adjusts the kilometres and then registers it.
 */
export default defineEventHandler(async (event) => {
  await requireStaff(event, ['owner', 'manager'])
  const origin = await businessOrigin()
  const rows = await gigsWithoutMileage()
  const today = todayInAmsterdam()
  if (!origin.address) return { origin: '', kmRateCents: origin.kmRateCents, gigs: [], error: 'Vul eerst het bedrijfsadres in bij Instellingen → Bedrijfsgegevens.' }

  let from: Place
  try { from = await geocode(origin.address) }
  catch (error) {
    return { origin: origin.address, kmRateCents: origin.kmRateCents, gigs: [], error: error instanceof RouteError ? error.message : 'De routedienst is niet bereikbaar. Probeer het later opnieuw.' }
  }

  const osrm = osrmUrl()
  // Several gigs often share a venue: work each destination out once.
  const known = new Map<string, Promise<{ label: string, oneWayKm: number }>>()
  const gigsOut = []
  for (const row of rows) {
    const spentOn = todayInAmsterdam(nightDate(row.startsAt!))
    const address = row.venueAddress || row.venueCity ? joinAddress(row.venueAddress, row.venueCity) : ''
    const base = { gigId: row.id, title: row.title, spentOn, past: spentOn <= today, to: address, description: tripDescription(row.venueCity || row.venueName || '', true) }
    if (!address) { gigsOut.push({ ...base, found: '', oneWayKm: null, kilometers: null, error: 'Geen locatie met adres bij deze gig.' }); continue }
    if (!known.has(address)) {
      known.set(address, geocode(address).then(async to => ({ label: to.label, oneWayKm: await drivingKm(from, to, fetch, osrm) })))
    }
    try {
      const route = await known.get(address)!
      gigsOut.push({ ...base, found: route.label, oneWayKm: route.oneWayKm, kilometers: tripKilometers(route.oneWayKm, true), error: null })
    }
    catch (error) {
      gigsOut.push({ ...base, found: '', oneWayKm: null, kilometers: null, error: error instanceof RouteError ? error.message : 'De routedienst is niet bereikbaar.' })
    }
  }
  return { origin: from.label, kmRateCents: origin.kmRateCents, gigs: gigsOut, error: null }
})
