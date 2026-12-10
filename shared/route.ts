// Kilometres for a trip by car, worked out from a route between two addresses.

/** One address line from its parts, leaving out empty ones: "Dorpsstraat 1, 1234 AB Zwolle". */
export function joinAddress(...parts: Array<string | null | undefined>) {
  return parts.map(part => (part ?? '').trim()).filter(Boolean).join(', ').replace(/,\s*,/g, ',')
}

/** The kilometres to register for a trip: the one-way route, doubled for there and back, kept to one decimal. */
export function tripKilometers(oneWayKm: number, roundTrip: boolean) {
  return Math.round(oneWayKm * (roundTrip ? 2 : 1) * 10) / 10
}

/** A short description for the trip: "Heen en terug naar Zwolle". */
export function tripDescription(place: string, roundTrip: boolean) {
  const to = place.trim()
  if (!to) return roundTrip ? 'Heen en terug' : 'Enkele reis'
  return `${roundTrip ? 'Heen en terug naar' : 'Enkele reis naar'} ${to}`.slice(0, 300)
}
