import { beforeEach, describe, expect, it } from 'vitest'
import { joinAddress, tripDescription, tripKilometers } from '../shared/route'
import { clearGeocodeCache, drivingKm, geocode, RouteError, routeBetween } from '../server/utils/route-distance'

type Call = string
function fakeFetch(handler: (url: string) => unknown, calls: Call[] = []) {
  return (async (input: string | URL | Request) => {
    const url = String(input)
    calls.push(url)
    const body = handler(url)
    return new Response(JSON.stringify(body), { status: body === undefined ? 500 : 200 })
  }) as typeof fetch
}

const pdok = (label: string, lon: number, lat: number) => ({ response: { docs: [{ weergavenaam: label, centroide_ll: `POINT(${lon} ${lat})` }] } })

describe('trip kilometres', () => {
  it('joins address parts and leaves out empty ones', () => {
    expect(joinAddress('Dorpsstraat 1', '', null, '8011 AB Zwolle')).toBe('Dorpsstraat 1, 8011 AB Zwolle')
  })
  it('doubles the route for there and back, to one decimal', () => {
    expect(tripKilometers(42.34, true)).toBe(84.7)
    expect(tripKilometers(42.34, false)).toBe(42.3)
  })
  it('describes the trip', () => {
    expect(tripDescription('Zwolle', true)).toBe('Heen en terug naar Zwolle')
    expect(tripDescription('Zwolle', false)).toBe('Enkele reis naar Zwolle')
  })
})

describe('route by car', () => {
  beforeEach(() => clearGeocodeCache())

  it('looks a Dutch address up with PDOK and caches it', async () => {
    const calls: Call[] = []
    const fetcher = fakeFetch(() => pdok('Dam 1, 1012JS Amsterdam', 4.89, 52.37), calls)
    expect(await geocode('Dam 1, Amsterdam', fetcher)).toEqual({ label: 'Dam 1, 1012JS Amsterdam', lon: 4.89, lat: 52.37 })
    await geocode('dam 1, amsterdam', fetcher)
    expect(calls).toHaveLength(1)
    expect(calls[0]).toContain('api.pdok.nl')
  })

  it('falls back to Nominatim when PDOK finds nothing, and goes there directly for a foreign address', async () => {
    const calls: Call[] = []
    const fetcher = fakeFetch(url => url.includes('pdok') ? { response: { docs: [] } } : [{ display_name: 'Antwerpen', lon: '4.4', lat: '51.2' }], calls)
    expect((await geocode('Somewhere unknown', fetcher)).label).toBe('Antwerpen')
    expect(calls.map(url => new URL(url).host)).toEqual(['api.pdok.nl', 'nominatim.openstreetmap.org'])
    calls.length = 0
    await geocode('Grote Markt 1, Antwerpen, België', fetcher)
    expect(calls.map(url => new URL(url).host)).toEqual(['nominatim.openstreetmap.org'])
  })

  it('reports an address that cannot be found', async () => {
    const fetcher = fakeFetch(url => url.includes('pdok') ? { response: { docs: [] } } : [])
    await expect(geocode('Nergens', fetcher)).rejects.toBeInstanceOf(RouteError)
  })

  it('takes the driving distance from OSRM, not the straight line', async () => {
    const calls: Call[] = []
    const fetcher = fakeFetch(() => ({ code: 'Ok', routes: [{ distance: 104_560 }] }), calls)
    const km = await drivingKm({ label: 'A', lon: 6.09, lat: 52.51 }, { label: 'B', lon: 4.89, lat: 52.37 }, fetcher, 'http://osrm:5000/')
    expect(km).toBe(104.6)
    expect(calls[0]).toBe('http://osrm:5000/route/v1/driving/6.09,52.51;4.89,52.37?overview=false&alternatives=false')
  })

  it('reports when there is no route', async () => {
    const fetcher = fakeFetch(() => ({ code: 'NoRoute', routes: [] }))
    await expect(drivingKm({ label: 'A', lon: 0, lat: 0 }, { label: 'B', lon: 1, lat: 1 }, fetcher)).rejects.toBeInstanceOf(RouteError)
  })

  it('works a whole route out between two addresses', async () => {
    const fetcher = fakeFetch(url => url.includes('router') ? { code: 'Ok', routes: [{ distance: 50_000 }] } : url.includes('Zwolle') ? pdok('Zwolle', 6.09, 52.51) : pdok('Amsterdam', 4.89, 52.37))
    const route = await routeBetween('Markt 1, Zwolle', 'Dam 1, Amsterdam', { fetcher })
    expect(route).toMatchObject({ from: { label: 'Zwolle' }, to: { label: 'Amsterdam' }, oneWayKm: 50 })
  })

  it('turns a server error into a readable message', async () => {
    const fetcher = fakeFetch(() => undefined)
    await expect(geocode('Dam 1, Amsterdam', fetcher)).rejects.toThrow(/routedienst gaf een fout \(500\)/)
  })
})
