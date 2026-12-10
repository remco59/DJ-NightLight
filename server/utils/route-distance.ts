// Driving distance between two addresses. Addresses are looked up with PDOK's Locatieserver (Dutch addresses,
// no key), with OpenStreetMap's Nominatim for what PDOK does not know (abroad). The route itself comes from an
// OSRM server: the public demo by default, or your own via NUXT_ROUTING_OSRM_URL. Always by car, never straight-line.

export type Place = { label: string, lon: number, lat: number }
export type Route = { from: Place, to: Place, oneWayKm: number }
type Fetcher = typeof fetch

export class RouteError extends Error {}

const USER_AGENT = 'DJ-NightLight back-office (route distance)'
const TIMEOUT_MS = 10_000
const cache = new Map<string, Place>()

async function getJson(fetcher: Fetcher, url: string) {
  const response = await fetcher(url, { headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new RouteError(`De routedienst gaf een fout (${response.status}). Probeer het later opnieuw of vul de kilometers zelf in.`)
  return response.json() as Promise<unknown>
}

/** "POINT(5.1 52.0)" → [5.1, 52.0] */
function parsePoint(value: unknown) {
  const match = /POINT\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/.exec(String(value ?? ''))
  return match ? [Number(match[1]), Number(match[2])] as const : null
}

async function fromPdok(fetcher: Fetcher, address: string): Promise<Place | null> {
  const url = `https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?rows=1&fl=weergavenaam,centroide_ll,score&q=${encodeURIComponent(address)}`
  const data = await getJson(fetcher, url) as { response?: { docs?: Array<{ weergavenaam?: string, centroide_ll?: string }> } }
  const doc = data.response?.docs?.[0]
  const point = parsePoint(doc?.centroide_ll)
  return doc && point ? { label: doc.weergavenaam || address, lon: point[0], lat: point[1] } : null
}

async function fromNominatim(fetcher: Fetcher, address: string): Promise<Place | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(address)}`
  const data = await getJson(fetcher, url) as Array<{ display_name?: string, lon?: string, lat?: string }>
  const hit = Array.isArray(data) ? data[0] : undefined
  const lon = Number(hit?.lon)
  const lat = Number(hit?.lat)
  return hit && Number.isFinite(lon) && Number.isFinite(lat) ? { label: hit.display_name || address, lon, lat } : null
}

/** Coordinates for an address. A foreign address (it names a country other than the Netherlands) goes straight to Nominatim. */
export async function geocode(address: string, fetcher: Fetcher = fetch): Promise<Place> {
  const query = address.trim()
  if (!query) throw new RouteError('Geen adres om de route mee te berekenen.')
  const key = query.toLowerCase()
  const cached = cache.get(key)
  if (cached) return cached
  const foreign = /,\s*(belgi[eë]|belgium|duitsland|germany|deutschland|frankrijk|france|luxemburg|luxembourg)\s*$/i.test(query)
  const place = (foreign ? null : await fromPdok(fetcher, query.replace(/,\s*(nederland|the netherlands|netherlands)\s*$/i, ''))) ?? await fromNominatim(fetcher, query)
  if (!place) throw new RouteError(`Adres niet gevonden: ${query}. Controleer het adres of vul de kilometers zelf in.`)
  if (cache.size > 500) cache.clear()
  cache.set(key, place)
  return place
}

/** The one-way driving distance in kilometres. */
export async function drivingKm(from: Place, to: Place, fetcher: Fetcher = fetch, osrmUrl = 'https://router.project-osrm.org') {
  const base = osrmUrl.replace(/\/$/, '')
  const url = `${base}/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=false&alternatives=false`
  const data = await getJson(fetcher, url) as { code?: string, routes?: Array<{ distance?: number }> }
  const meters = data.routes?.[0]?.distance
  if (data.code !== 'Ok' || typeof meters !== 'number') throw new RouteError('Er is geen route met de auto gevonden tussen deze adressen.')
  return Math.round(meters / 100) / 10
}

/** The route by car from one address to the other. */
export async function routeBetween(fromAddress: string, toAddress: string, options: { fetcher?: Fetcher, osrmUrl?: string } = {}): Promise<Route> {
  const fetcher = options.fetcher ?? fetch
  const from = await geocode(fromAddress, fetcher)
  const to = await geocode(toAddress, fetcher)
  return { from, to, oneWayKm: await drivingKm(from, to, fetcher, options.osrmUrl) }
}

/** The OSRM server from the runtime config, or the public demo. */
export function osrmUrl() {
  const config = useRuntimeConfig() as { routing?: { osrmUrl?: string } }
  return config.routing?.osrmUrl || 'https://router.project-osrm.org'
}

/** Clears the address cache (tests). */
export function clearGeocodeCache() { cache.clear() }
