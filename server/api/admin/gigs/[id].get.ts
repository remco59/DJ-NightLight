import { and, asc, desc, eq } from 'drizzle-orm'
import { auditLogs, clients, gigContacts, gigs, gigTimelineItems, invoices, payments, users, venues, quotes, expenses, businessSettings } from '../../../../db/schema'
import { db } from '../../../utils/db'
import { gigTitleSql } from '../../../utils/gig-title'
import { requireStaff } from '../../../utils/require-staff'
import { requireUuidParam } from '../../../utils/route-params'

export default defineEventHandler(async (event) => {
  const user = await requireStaff(event, ['owner', 'manager', 'dj'])
  const id = requireUuidParam(event, 'id')

  const accessCondition = user.role === 'dj'
    ? and(eq(gigs.id, id), eq(gigs.assignedUserId, user.id))
    : eq(gigs.id, id)

  const [gig] = await db
    .select({
      id: gigs.id,
      title: gigs.title,
      displayTitle: gigTitleSql(),
      eventType: gigs.eventType,
      clientId: gigs.clientId,
      venueId: gigs.venueId,
      assignedUserId: gigs.assignedUserId,
      status: gigs.status,
      startsAt: gigs.startsAt,
      endsAt: gigs.endsAt,
      loadInAt: gigs.loadInAt,
      fee: gigs.fee,
      currency: gigs.currency,
      publicVisibility: gigs.publicVisibility,
      publicTitle: gigs.publicTitle,
      publicDescription: gigs.publicDescription,
      internalNotes: gigs.internalNotes,
      source: gigs.source,
      createdAt: gigs.createdAt,
      updatedAt: gigs.updatedAt,
      lastContactedAt: gigs.lastContactedAt,
      followUpAt: gigs.followUpAt,
      settledExternallyAt: gigs.settledExternallyAt,
      clientFirstName: clients.firstName,
      clientLastName: clients.lastName,
      clientCompanyName: clients.companyName,
      venueName: venues.name,
      venueAddress: venues.address,
      venueCity: venues.city,
    })
    .from(gigs)
    .leftJoin(clients, eq(gigs.clientId, clients.id))
    .leftJoin(venues, eq(gigs.venueId, venues.id))
    .where(accessCondition)
    .limit(1)

  if (!gig) throw createError({ statusCode: 404, statusMessage: 'Gig niet gevonden' })

  const contacts = await db.select().from(gigContacts).where(eq(gigContacts.gigId, id)).orderBy(asc(gigContacts.createdAt))
  const timeline = await db.select().from(gigTimelineItems).where(eq(gigTimelineItems.gigId, id)).orderBy(asc(gigTimelineItems.ordering))
  const activity = await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      metadata: auditLogs.metadata,
      createdAt: auditLogs.createdAt,
      actorName: users.name,
      actorEmail: users.email,
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.userId, users.id))
    .where(and(eq(auditLogs.entityType, 'gig'), eq(auditLogs.entityId, id)))
    .orderBy(desc(auditLogs.createdAt))
    .limit(25)

  const canManage = user.role === 'owner' || user.role === 'manager'
  const clientOptions = canManage
    ? await db.select({ id: clients.id, type: clients.type, firstName: clients.firstName, lastName: clients.lastName, companyName: clients.companyName }).from(clients).orderBy(asc(clients.companyName), asc(clients.lastName), asc(clients.firstName))
    : []
  const venueOptions = canManage
    ? await db.select({ id: venues.id, name: venues.name, city: venues.city }).from(venues).orderBy(asc(venues.name))
    : []
  const djOptions = canManage
    ? await db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(and(eq(users.role, 'dj'), eq(users.active, true))).orderBy(asc(users.name))
    : [{ id: user.id, name: user.name, email: user.email }]

  const invoiceRows = canManage
    ? await db.select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        status: invoices.status,
        paymentStatus: invoices.paymentStatus,
        issueDate: invoices.issueDate,
        dueDate: invoices.dueDate,
        currency: invoices.currency,
        totalCents: invoices.totalCents,
        subtotalCents: invoices.subtotalCents,
        finalizedAt: invoices.finalizedAt,
        paymentProvider: payments.provider,
        stripeSessionId: payments.providerSessionId,
        stripePaymentIntentId: payments.providerPaymentIntentId,
        stripeStatus: payments.status,
        paidAt: payments.paidAt,
        paymentFailureCode: payments.failureCode,
      }).from(invoices)
        .leftJoin(payments, eq(payments.invoiceId, invoices.id))
        .where(eq(invoices.gigId, id))
        .orderBy(desc(invoices.createdAt))
    : []

  const quoteRows = canManage
    ? await db.select({
        id: quotes.id,
        quoteNumber: quotes.quoteNumber,
        status: quotes.status,
        validUntil: quotes.validUntil,
        currency: quotes.currency,
        totalCents: quotes.totalCents,
        sentAt: quotes.sentAt,
        acceptedAt: quotes.acceptedAt,
        acceptedName: quotes.acceptedName,
        invoiceId: quotes.invoiceId,
      }).from(quotes).where(eq(quotes.gigId, id)).orderBy(desc(quotes.createdAt))
    : []

  const expenseRows = canManage
    ? await db.select({
        id: expenses.id,
        kind: expenses.kind,
        spentOn: expenses.spentOn,
        description: expenses.description,
        category: expenses.category,
        amountCents: expenses.amountCents,
        vatCents: expenses.vatCents,
        kilometers: expenses.kilometers,
        kmRateCents: expenses.kmRateCents,
        billable: expenses.billable,
        billedInvoiceId: expenses.billedInvoiceId,
      }).from(expenses).where(eq(expenses.gigId, id)).orderBy(desc(expenses.spentOn), desc(expenses.createdAt))
    : []
  const [financeSettings] = canManage
    ? await db.select({ kmRateCents: businessSettings.kmRateCents }).from(businessSettings).where(eq(businessSettings.key, 'default')).limit(1)
    : []

  // Finance is for owners and managers only.
  return { gig: { ...gig, settledExternallyAt: canManage ? gig.settledExternallyAt : null }, contacts, timeline, activity, invoices: invoiceRows, quotes: quoteRows, expenses: expenseRows, kmRateCents: financeSettings?.kmRateCents ?? 23, options: { clients: clientOptions, venues: venueOptions, djs: djOptions } }
})
