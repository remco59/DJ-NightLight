import { and, asc, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm'
import { clients, gigs, invoices, venues } from '../../../db/schema'
import { db } from '../../utils/db'
import { requireStaff } from '../../utils/require-staff'
import { gigTitleSql } from '../../utils/gig-title'
import { emptySearchResponse, escapeLike, normalizeSearch } from '../../../shared/search'
import type { SearchResponse } from '../../../shared/search'

const LIMIT = 5

function clientName(client: { companyName: string | null, firstName: string | null, lastName: string | null }) {
  return client.companyName?.trim() || [client.firstName, client.lastName].filter(Boolean).join(' ').trim() || null
}

function shortDate(value: Date | string | null) {
  if (!value) return null
  return new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Amsterdam' }).format(new Date(value)).replace(/\./g, '')
}

/**
 * Global back-office search: gigs, clients, venues and invoices that match the query.
 * A DJ only finds their own gigs; a content editor has nothing to search; clients, venues and
 * invoices are for owners and managers.
 */
export default defineEventHandler(async (event): Promise<SearchResponse> => {
  const user = await requireStaff(event)
  const result = emptySearchResponse()
  const q = normalizeSearch(getQuery(event).q)
  if (!q || user.role === 'content_editor') return result

  const pattern = `%${escapeLike(q)}%`
  const like = (column: Parameters<typeof ilike>[0]) => ilike(column, pattern)
  const manages = user.role === 'owner' || user.role === 'manager'

  const gigRows = await db
    .select({
      id: gigs.id,
      title: gigTitleSql(),
      status: gigs.status,
      startsAt: gigs.startsAt,
      venueName: venues.name,
      clientCompany: clients.companyName,
      clientFirstName: clients.firstName,
      clientLastName: clients.lastName,
    })
    .from(gigs)
    .leftJoin(venues, eq(gigs.venueId, venues.id))
    .leftJoin(clients, eq(gigs.clientId, clients.id))
    .where(and(
      isNull(gigs.deletedAt),
      user.role === 'dj' ? eq(gigs.assignedUserId, user.id) : undefined,
      or(
        like(gigs.title),
        like(gigs.eventType),
        like(venues.name),
        like(venues.city),
        like(clients.companyName),
        like(clients.firstName),
        like(clients.lastName),
        like(sql`concat_ws(' ', ${clients.firstName}, ${clients.lastName})`),
      ),
    ))
    .orderBy(desc(gigs.startsAt))
    .limit(LIMIT)

  result.gigs = gigRows.map(gig => ({
    id: gig.id,
    title: gig.title,
    subtitle: [
      shortDate(gig.startsAt) ?? (gig.status === 'lead' ? 'Aanvraag' : 'Geen datum'),
      clientName({ companyName: gig.clientCompany, firstName: gig.clientFirstName, lastName: gig.clientLastName }),
      gig.venueName && gig.venueName !== gig.title ? gig.venueName : null,
    ].filter(Boolean).join(' · '),
    href: `/admin/gigs/${gig.id}`,
  }))

  if (!manages) return result

  const [clientRows, venueRows, invoiceRows] = await Promise.all([
    db.select().from(clients)
      .where(or(
        like(clients.companyName),
        like(clients.firstName),
        like(clients.lastName),
        like(clients.email),
        like(sql`concat_ws(' ', ${clients.firstName}, ${clients.lastName})`),
      ))
      .orderBy(asc(clients.companyName), asc(clients.lastName))
      .limit(LIMIT),
    db.select().from(venues)
      .where(or(like(venues.name), like(venues.city), like(venues.address)))
      .orderBy(asc(venues.name))
      .limit(LIMIT),
    db.select({
      id: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      status: invoices.status,
      paymentStatus: invoices.paymentStatus,
      gigTitle: gigTitleSql(),
      clientCompany: clients.companyName,
      clientFirstName: clients.firstName,
      clientLastName: clients.lastName,
    })
      .from(invoices)
      .innerJoin(gigs, eq(invoices.gigId, gigs.id))
      .leftJoin(clients, eq(invoices.clientId, clients.id))
      .where(or(
        like(invoices.invoiceNumber),
        like(gigs.title),
        like(clients.companyName),
        like(clients.firstName),
        like(clients.lastName),
      ))
      .orderBy(desc(invoices.createdAt))
      .limit(LIMIT),
  ])

  result.clients = clientRows.map(client => ({
    id: client.id,
    title: clientName(client) ?? 'Naamloze klant',
    subtitle: client.email ?? (client.type === 'company' ? 'Bedrijf' : 'Persoon'),
    href: `/admin/clients/${client.id}`,
  }))
  result.venues = venueRows.map(venue => ({
    id: venue.id,
    title: venue.name,
    subtitle: venue.city ?? venue.address ?? '',
    href: `/admin/venues/${venue.id}`,
  }))
  result.invoices = invoiceRows.map(invoice => ({
    id: invoice.id,
    title: invoice.invoiceNumber ? `Factuur ${invoice.invoiceNumber}` : 'Conceptfactuur',
    subtitle: [invoice.gigTitle, clientName({ companyName: invoice.clientCompany, firstName: invoice.clientFirstName, lastName: invoice.clientLastName })].filter(Boolean).join(' · '),
    href: `/admin/invoices/${invoice.id}`,
  }))

  return result
})
