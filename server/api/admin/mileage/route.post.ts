import { z } from 'zod'
import { tripDescription, tripKilometers } from '../../../../shared/route'
import { businessOrigin, gigDestination } from '../../../utils/mileage'
import { osrmUrl, RouteError, routeBetween } from '../../../utils/route-distance'
import { requireStaff } from '../../../utils/require-staff'

const bodySchema = z.object({
  gigId: z.uuid().nullish(),
  /** Overrides the company address. */
  from: z.string().trim().max(500).optional(),
  /** Overrides the gig's venue. */
  to: z.string().trim().max(500).optional(),
  roundTrip: z.boolean().default(true),
})

/**
 * The kilometres by car for a trip: from the company address (or `from`) to the gig's venue (or `to`).
 * Only works the distance out; registering the trip stays a separate step, so it can still be changed.
 */
export default defineEventHandler(async (event) => {
  await requireStaff(event, ['owner', 'manager'])
  const parsed = bodySchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 422, statusMessage: parsed.error.issues[0]?.message || 'Ongeldige invoer' })
  const input = parsed.data

  const from = input.from || (await businessOrigin()).address
  if (!from) throw createError({ statusCode: 422, statusMessage: 'Vul eerst het bedrijfsadres in bij Instellingen → Bedrijfsgegevens, of geef een vertrekadres op.' })
  const destination = input.gigId ? await gigDestination(input.gigId) : null
  const to = input.to || destination?.address || ''
  if (!to) throw createError({ statusCode: 422, statusMessage: input.gigId ? 'Deze gig heeft geen locatie met adres. Vul een bestemming in.' : 'Vul een bestemming in.' })

  try {
    const route = await routeBetween(from, to, { osrmUrl: osrmUrl() })
    const place = input.to ? input.to.split(',').at(-1)!.trim() : destination?.place || ''
    return {
      from: { address: from, found: route.from.label },
      to: { address: to, found: route.to.label },
      oneWayKm: route.oneWayKm,
      kilometers: tripKilometers(route.oneWayKm, input.roundTrip),
      description: tripDescription(place, input.roundTrip),
    }
  }
  catch (error) {
    if (error instanceof RouteError) throw createError({ statusCode: 422, statusMessage: error.message })
    throw createError({ statusCode: 502, statusMessage: 'De routedienst is niet bereikbaar. Probeer het later opnieuw of vul de kilometers zelf in.' })
  }
})
