import { randomUUID } from 'node:crypto'
import { and, eq, gt, inArray, isNull, lt, ne } from 'drizzle-orm'
import {
  clients,
  contractSubmissions,
  emailDeliveryAttempts,
  emailJobs,
  emailTemplates,
  gigEmailSuppressions,
  gigReviews,
  gigs,
  invoices,
  outboxEvents,
  quotes,
  termsVersions,
} from '../../db/schema'
import {
  clientAllowsAutomaticEmail,
  emailRetryDelayMs,
  formatMoney,
  normalizeEmailText,
  renderBrandedEmailHtml,
  renderEmailTemplate,
  type EmailAttachment,
  type EmailVariables,
} from '../../shared/email-automation'
import { todayInAmsterdam } from '../../shared/dates'
import { termsPlainText } from '../../shared/terms'
import { db } from './db'
import { loadEmailBranding } from './email-branding'
import { sendEmail } from './email-provider'
import { gigTitleSql } from './gig-title'
import { getInvoiceDetail } from './invoice-data'
import { buildInvoicePdf } from './invoice-pdf'
import { getMediaStorage } from './media-storage'
import { consumeOwnerNotifications } from './owner-notifications'
import { createReviewPortalUrl } from './review-link'

function clientName(input: { firstName: string | null, lastName: string | null, companyName: string | null }) {
  return input.companyName || [input.firstName, input.lastName].filter(Boolean).join(' ') || 'daar'
}

function fmt(value: Date | string | null | undefined) {
  if (!value) return ''
  return new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Amsterdam' }).format(new Date(value))
}

function fmtDateOnly(value: string | null | undefined) {
  if (!value) return ''
  return new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeZone: 'Europe/Amsterdam' }).format(new Date(`${value}T12:00:00.000Z`))
}

/** Gig, client and template variables for a gig, also when the client has no email address. */
export async function loadGigEmailDetails(gigId: string) {
  const [row] = await db
    .select({
      gigId: gigs.id,
      gigTitle: gigTitleSql(),
      gigStatus: gigs.status,
      startsAt: gigs.startsAt,
      endsAt: gigs.endsAt,
      clientId: clients.id,
      clientEmail: clients.email,
      firstName: clients.firstName,
      lastName: clients.lastName,
      companyName: clients.companyName,
      emailAutomationDisabled: clients.emailAutomationDisabled,
    })
    .from(gigs)
    .leftJoin(clients, eq(gigs.clientId, clients.id))
    .where(and(eq(gigs.id, gigId), isNull(gigs.deletedAt)))
    .limit(1)
  if (!row) return null

  return {
    row,
    variables: {
      clientName: clientName(row),
      gigTitle: row.gigTitle,
      gigDate: fmt(row.startsAt),
      reviewUrl: '',
    } satisfies EmailVariables,
  }
}

export async function loadGigEmailContext(gigId: string) {
  const details = await loadGigEmailDetails(gigId)
  if (!details?.row.clientEmail) return null
  return {
    recipient: details.row.clientEmail,
    status: details.row.gigStatus,
    startsAt: details.row.startsAt,
    endsAt: details.row.endsAt,
    variables: details.variables,
  }
}

export async function loadInvoiceEmailContext(invoiceId: string) {
  const [row] = await db
    .select({
      invoiceId: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      invoiceStatus: invoices.status,
      paymentStatus: invoices.paymentStatus,
      dueDate: invoices.dueDate,
      totalCents: invoices.totalCents,
      currency: invoices.currency,
      gigId: invoices.gigId,
      gigTitle: gigTitleSql(),
      clientEmail: clients.email,
      clientInvoiceEmail: clients.invoiceEmail,
      firstName: clients.firstName,
      lastName: clients.lastName,
      companyName: clients.companyName,
      documentSnapshot: invoices.documentSnapshot,
    })
    .from(invoices)
    .innerJoin(gigs, eq(invoices.gigId, gigs.id))
    .leftJoin(clients, eq(invoices.clientId, clients.id))
    .where(eq(invoices.id, invoiceId))
    .limit(1)
  const recipient = row?.clientInvoiceEmail || row?.clientEmail
  if (!row || !recipient) return null
  const portalUrl = row.documentSnapshot?.portalUrl || ''
  return {
    recipient,
    gigId: row.gigId,
    invoiceNumber: row.invoiceNumber,
    status: row.invoiceStatus,
    paymentStatus: row.paymentStatus,
    dueDate: row.dueDate,
    variables: {
      clientName: clientName(row),
      gigTitle: row.gigTitle,
      invoiceNumber: row.invoiceNumber || '',
      invoiceTotal: formatMoney(row.totalCents, row.currency),
      invoiceDueDate: fmtDateOnly(row.dueDate),
      portalUrl,
      invoiceUrl: portalUrl,
    } satisfies EmailVariables,
  }
}

export async function queueEmailJob(input: {
  templateKey: string
  recipient: string
  variables: EmailVariables
  dedupeKey: string
  gigId?: string | null
  invoiceId?: string | null
  runAt?: Date
  attachments?: EmailAttachment[]
}) {
  const [template] = await db.select().from(emailTemplates).where(eq(emailTemplates.key, input.templateKey)).limit(1)
  if (!template?.enabled) return null
  const runAt = input.runAt || new Date(Date.now() + template.offsetMinutes * 60_000)
  const [job] = await db.insert(emailJobs).values({
    templateKey: input.templateKey,
    recipient: input.recipient,
    variables: input.variables as Record<string, string | number | null>,
    dedupeKey: input.dedupeKey,
    gigId: input.gigId || null,
    invoiceId: input.invoiceId || null,
    runAt,
    ...(input.attachments?.length ? { attachments: input.attachments } : {}),
  }).onConflictDoNothing({ target: emailJobs.dedupeKey }).returning()
  return job || null
}

export async function queueGigEmail(templateKey: string, gigId: string, dedupeKey: string, extra: EmailVariables = {}) {
  const context = await loadGigEmailContext(gigId)
  if (!context) return null
  return queueEmailJob({
    templateKey,
    gigId,
    recipient: context.recipient,
    variables: { ...context.variables, ...extra },
    dedupeKey,
  })
}

export async function queuePortalEmails(gigId: string, portalUrl: string, portalLinkId: string) {
  const context = await loadGigEmailContext(gigId)
  if (!context) return
  await queueEmailJob({
    templateKey: 'client_portal_invitation',
    gigId,
    recipient: context.recipient,
    variables: { ...context.variables, portalUrl },
    dedupeKey: `portal-invitation:${portalLinkId}`,
  })

  const [reminder] = await db.select().from(emailTemplates).where(eq(emailTemplates.key, 'portal_reminder')).limit(1)
  if (reminder?.enabled && context.startsAt) {
    const runAt = new Date(new Date(context.startsAt).getTime() + reminder.offsetMinutes * 60_000)
    if (runAt.getTime() > Date.now() - 24 * 60 * 60 * 1000) {
      await queueEmailJob({
        templateKey: 'portal_reminder',
        gigId,
        recipient: context.recipient,
        variables: { ...context.variables, portalUrl },
        dedupeKey: `portal-reminder:${portalLinkId}`,
        runAt,
      })
    }
  }
}

export async function queueInvoiceEmail(templateKey: string, invoiceId: string, dedupeKey: string) {
  const context = await loadInvoiceEmailContext(invoiceId)
  if (!context) return null
  return queueEmailJob({
    templateKey,
    invoiceId,
    gigId: context.gigId,
    recipient: context.recipient,
    variables: context.variables,
    dedupeKey,
    attachments: templateKey === 'invoice_sent' && context.invoiceNumber
      ? [{ kind: 'invoice', invoiceId, filename: `${context.invoiceNumber}.pdf` }]
      : undefined,
  })
}

/** Queues the quote mail with a link to the client portal, where the quote can be viewed and accepted. */
export async function queueQuoteEmail(quoteId: string, dedupeKey: string) {
  const [row] = await db
    .select({
      quoteNumber: quotes.quoteNumber,
      totalCents: quotes.totalCents,
      currency: quotes.currency,
      validUntil: quotes.validUntil,
      gigId: quotes.gigId,
      gigTitle: gigTitleSql(),
      clientEmail: clients.email,
      firstName: clients.firstName,
      lastName: clients.lastName,
      companyName: clients.companyName,
      documentSnapshot: quotes.documentSnapshot,
    })
    .from(quotes)
    .innerJoin(gigs, eq(quotes.gigId, gigs.id))
    .leftJoin(clients, eq(quotes.clientId, clients.id))
    .where(eq(quotes.id, quoteId))
    .limit(1)
  if (!row?.clientEmail) return null
  return queueEmailJob({
    templateKey: 'quote_sent',
    gigId: row.gigId,
    recipient: row.clientEmail,
    variables: {
      clientName: clientName(row),
      gigTitle: row.gigTitle,
      quoteNumber: row.quoteNumber || '',
      quoteTotal: formatMoney(row.totalCents, row.currency),
      quoteValidUntil: fmtDateOnly(row.validUntil),
      portalUrl: row.documentSnapshot?.portalUrl || '',
    },
    dedupeKey,
  })
}

export async function isSuppressed(gigId: string | null, templateKey: string) {
  if (!gigId) return false
  const [row] = await db.select({ id: gigEmailSuppressions.id })
    .from(gigEmailSuppressions)
    .where(and(eq(gigEmailSuppressions.gigId, gigId), eq(gigEmailSuppressions.templateKey, templateKey)))
    .limit(1)
  return Boolean(row)
}

export async function clientTurnedOffAutomation(gigId: string | null, templateKey: string) {
  if (!gigId) return false
  const [row] = await db.select({ disabled: clients.emailAutomationDisabled })
    .from(gigs)
    .innerJoin(clients, eq(gigs.clientId, clients.id))
    .where(eq(gigs.id, gigId))
    .limit(1)
  return !clientAllowsAutomaticEmail(row?.disabled, templateKey)
}

async function loadAttachments(attachments: EmailAttachment[]) {
  const storage = getMediaStorage()
  return Promise.all(attachments.map(async (attachment) => {
    if (attachment.kind === 'file') {
      return { filename: attachment.filename, content: await storage.read(attachment.storageKey) }
    }
    if (attachment.kind === 'quote') {
      const [quote] = await db.select({ snapshot: quotes.documentSnapshot }).from(quotes).where(eq(quotes.id, attachment.quoteId)).limit(1)
      if (!quote?.snapshot) throw new Error(`Offerte ${attachment.filename} is niet meer beschikbaar`)
      return { filename: attachment.filename, content: buildInvoicePdf(quote.snapshot) }
    }
    if (attachment.kind === 'terms') {
      const [terms] = await db.select().from(termsVersions).where(eq(termsVersions.id, attachment.termsVersionId)).limit(1)
      if (!terms) throw new Error(`Voorwaarden ${attachment.filename} zijn niet meer beschikbaar`)
      return { filename: attachment.filename, content: new TextEncoder().encode(termsPlainText(terms)) }
    }
    const detail = await getInvoiceDetail(attachment.invoiceId)
    if (!detail?.invoice.documentSnapshot) throw new Error(`Factuur ${attachment.filename} is niet meer beschikbaar`)
    return { filename: attachment.filename, content: buildInvoicePdf(detail.invoice.documentSnapshot) }
  }))
}

type EmailTemplate = typeof emailTemplates.$inferSelect

/** The moment a gig template's schedule counts from. */
function gigAnchor(scheduleAnchor: string, gig: { startsAt: Date | null, endsAt: Date | null }) {
  return scheduleAnchor === 'gig_end' ? (gig.endsAt || gig.startsAt) : gig.startsAt
}

const scheduledGigKeyPrefix = (templateKey: string, gigId: string) => `scheduled:${templateKey}:${gigId}:`

/** Every moment a gig has had gets its own job, so a moved gig gets new mail for its new date. */
function scheduledGigKey(templateKey: string, gigId: string, anchor: Date) {
  return `${scheduledGigKeyPrefix(templateKey, gigId)}${new Date(anchor).toISOString()}`
}

/** Whether this job was scheduled for a date the gig no longer has; the new date has a job of its own. */
async function isForEarlierGigDate(job: typeof emailJobs.$inferSelect, template: EmailTemplate) {
  if (!job.gigId || !job.dedupeKey.startsWith(scheduledGigKeyPrefix(job.templateKey, job.gigId))) return false
  const [gig] = await db.select({ startsAt: gigs.startsAt, endsAt: gigs.endsAt }).from(gigs).where(eq(gigs.id, job.gigId)).limit(1)
  const anchor = gig && gigAnchor(template.scheduleAnchor, gig)
  return !anchor || job.dedupeKey !== scheduledGigKey(job.templateKey, job.gigId, anchor)
}

const GIG_MOVED = 'De gig is verplaatst'
const INVOICE_TEMPLATES = ['payment_reminder', 'overdue_reminder', 'invoice_sent', 'payment_received']

async function shouldSkipCurrentState(job: typeof emailJobs.$inferSelect) {
  if (job.templateKey === 'portal_reminder' && job.gigId) {
    const [submission] = await db.select({ status: contractSubmissions.status })
      .from(contractSubmissions).where(eq(contractSubmissions.gigId, job.gigId)).limit(1)
    if (submission?.status === 'submitted') return 'Het klantportaal is al ingediend'
  }

  if (['pre_gig_reminder', 'thank_you', 'review_request', 'booking_accepted'].includes(job.templateKey) && job.gigId) {
    const [gig] = await db.select({ status: gigs.status }).from(gigs).where(eq(gigs.id, job.gigId)).limit(1)
    if (!gig || gig.status !== 'booked') return 'De gig is niet meer geboekt'
  }

  if (job.templateKey === 'review_request' && job.gigId) {
    const [review] = await db.select({ id: gigReviews.id }).from(gigReviews).where(eq(gigReviews.gigId, job.gigId)).limit(1)
    if (review) return 'Er is al een review geschreven'
  }

  if (INVOICE_TEMPLATES.includes(job.templateKey) && job.invoiceId) {
    const [invoice] = await db.select({
      status: invoices.status,
      paymentStatus: invoices.paymentStatus,
      dueDate: invoices.dueDate,
    }).from(invoices).where(eq(invoices.id, job.invoiceId)).limit(1)
    if (!invoice || invoice.status === 'void') return 'De factuur hoeft niet meer betaald te worden'
    if (['payment_reminder', 'overdue_reminder'].includes(job.templateKey) && invoice.paymentStatus === 'paid') return 'De factuur is al betaald'
    // Judged on the day it goes out, so a reminder that is still scheduled is not "too early".
    const sendAt = new Date(Math.max(Date.now(), new Date(job.runAt).getTime()))
    if (job.templateKey === 'overdue_reminder' && invoice.dueDate >= todayInAmsterdam(sendAt)) return 'De factuur is nog niet verlopen'
  }
  return null
}

/** Why an automatic email must not go out, or null when it may. */
async function automaticSkipReason(job: typeof emailJobs.$inferSelect, template: EmailTemplate | undefined) {
  if (!template?.enabled) return 'Het template is uitgeschakeld'
  if (await isSuppressed(job.gigId, job.templateKey)) return 'Automatisering is uitgeschakeld voor deze gig'
  if (await clientTurnedOffAutomation(job.gigId, job.templateKey)) return 'Automatisch versturen staat uit voor deze klant'
  return await shouldSkipCurrentState(job) || (await isForEarlierGigDate(job, template) ? GIG_MOVED : null)
}

/**
 * The portal reminder belongs to a portal link instead of a gig date, so there is one job that has
 * to move along with the gig. Returns null when it is already at the right moment.
 */
async function movedPortalReminder(job: typeof emailJobs.$inferSelect, template: EmailTemplate | undefined) {
  if (job.templateKey !== 'portal_reminder' || !job.gigId || !template) return null
  const details = await loadGigEmailDetails(job.gigId)
  // The date in the job is the one it was scheduled for. Editing the template's timing only counts for new mail.
  if (!details?.row.startsAt || job.variables.gigDate === details.variables.gigDate) return null
  return {
    runAt: new Date(new Date(details.row.startsAt).getTime() + template.offsetMinutes * 60_000),
    variables: { ...job.variables, ...details.variables },
  }
}

/**
 * Applies the send-time checks to automatic mail that is scheduled for later, so the queue only
 * shows mail that will really go out. It works both ways: when the reason is gone (a switch is
 * turned back on, a payment is undone) the email is scheduled again. Its dedupe key is already
 * taken, so it would never be queued a second time.
 *
 * It also deals with gigs that were moved: mail for the old date is suppressed (the new date gets
 * its own) and the portal reminder moves along.
 */
export async function reconcileScheduledEmailJobs() {
  const jobs = await db.select().from(emailJobs).where(and(
    eq(emailJobs.manual, false),
    inArray(emailJobs.status, ['pending', 'suppressed']),
    gt(emailJobs.runAt, new Date()),
  ))
  if (!jobs.length) return 0

  const templates = new Map((await db.select().from(emailTemplates)).map(template => [template.key, template]))

  let changed = 0
  for (const job of jobs) {
    const template = templates.get(job.templateKey)
    const moved = await movedPortalReminder(job, template)
    // Deleting a gig or invoice clears the link on its emails, and with it everything the checks look at.
    const skipReason = !job.gigId
      ? 'De gig is verwijderd'
      : INVOICE_TEMPLATES.includes(job.templateKey) && !job.invoiceId
        ? 'De factuur is verwijderd'
        // A portal reminder whose new moment has already passed is dropped instead of sent at once.
        : await automaticSkipReason(job, template) || (moved && moved.runAt.getTime() <= Date.now() ? GIG_MOVED : null)
    const reschedule = moved && !skipReason ? moved : null
    if (!reschedule && (skipReason ? job.status === 'suppressed' && job.lastError === skipReason : job.status === 'pending')) continue

    // Only while the status is unchanged: the job may have been sent or replaced by hand meanwhile.
    const updated = await db.update(emailJobs).set({
      ...reschedule,
      status: skipReason ? 'suppressed' : 'pending',
      lastError: skipReason,
      updatedAt: new Date(),
    }).where(and(eq(emailJobs.id, job.id), eq(emailJobs.status, job.status))).returning({ id: emailJobs.id })
    changed += updated.length
  }
  return changed
}

export async function processEmailJob(jobId: string) {
  const [job] = await db.select().from(emailJobs).where(eq(emailJobs.id, jobId)).limit(1)
  if (!job || !['pending', 'failed'].includes(job.status)) return { status: 'ignored' as const }

  const [template] = await db.select().from(emailTemplates).where(eq(emailTemplates.key, job.templateKey)).limit(1)
  // Mail composed by hand from a gig is always sent: the automation switches only govern automatic mail.
  const skipReason = job.manual ? null : await automaticSkipReason(job, template)

  if (skipReason) {
    await db.update(emailJobs).set({
      status: 'suppressed',
      lastError: skipReason,
      updatedAt: new Date(),
    }).where(eq(emailJobs.id, job.id))
    return { status: 'suppressed' as const }
  }

  if (!template) return { status: 'missing-template' as const }
  await db.update(emailJobs).set({ status: 'processing', updatedAt: new Date() }).where(eq(emailJobs.id, job.id))

  if (template.key === 'review_request' && job.gigId && (!job.manual || !job.variables.reviewUrl)) {
    job.variables = { ...job.variables, reviewUrl: await createReviewPortalUrl(job.gigId) }
  }

  const subject = job.subjectOverride ?? renderEmailTemplate(template.subject, job.variables)
  const text = normalizeEmailText(job.bodyOverride ?? renderEmailTemplate(template.body, job.variables))
  const branding = await loadEmailBranding(template.key)
  const html = renderBrandedEmailHtml(template.key, text, job.variables, branding)
  try {
    const attachments = job.attachments.length ? await loadAttachments(job.attachments) : undefined
    const sent = await sendEmail({ to: job.recipient, subject, text, html, idempotencyKey: job.dedupeKey, attachments })
    const sentAt = new Date()
    await db.transaction(async (tx) => {
      await tx.insert(emailDeliveryAttempts).values({
        jobId: job.id,
        status: 'sent',
        providerMessageId: sent.id,
      })
      await tx.update(emailJobs).set({
        status: 'sent',
        attemptCount: job.attemptCount + 1,
        lastError: null,
        sentAt,
        updatedAt: sentAt,
      }).where(eq(emailJobs.id, job.id))
    })
    return { status: 'sent' as const }
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 1500) : String(error).slice(0, 1500)
    const attemptCount = job.attemptCount + 1
    const now = new Date()
    await db.transaction(async (tx) => {
      await tx.insert(emailDeliveryAttempts).values({ jobId: job.id, status: 'failed', error: message })
      await tx.update(emailJobs).set({
        status: 'failed',
        attemptCount,
        runAt: new Date(now.getTime() + emailRetryDelayMs(attemptCount)),
        lastError: message,
        updatedAt: now,
      }).where(eq(emailJobs.id, job.id))
    })
    throw error
  }
}

export async function recoverStuckEmailJobs() {
  const cutoff = new Date(Date.now() - 15 * 60_000)
  await db.update(emailJobs).set({
    status: 'failed',
    lastError: 'Recovered after an interrupted delivery attempt',
    runAt: new Date(),
    updatedAt: new Date(),
  }).where(and(eq(emailJobs.status, 'processing'), lt(emailJobs.updatedAt, cutoff)))
}

export async function processDueEmailJobs(limit = 10) {
  const due = await db.select({ id: emailJobs.id }).from(emailJobs)
    .where(and(
      inArray(emailJobs.status, ['pending', 'failed']),
      lt(emailJobs.attemptCount, 8),
    ))
    .orderBy(emailJobs.runAt)
    .limit(limit)

  const now = Date.now()
  let processed = 0
  let failed = 0
  for (const item of due) {
    const [job] = await db.select({ runAt: emailJobs.runAt }).from(emailJobs).where(eq(emailJobs.id, item.id)).limit(1)
    if (!job || new Date(job.runAt).getTime() > now) continue
    processed += 1
    try { await processEmailJob(item.id) } catch { failed += 1 }
  }
  return { processed, failed }
}

export async function consumeEmailOutbox(limit = 20) {
  const events = await db.select().from(outboxEvents)
    .where(and(isNull(outboxEvents.processedAt), eq(outboxEvents.type, 'payment_received_email')))
    .limit(limit)

  for (const event of events) {
    const invoiceId = String(event.payload.invoiceId || event.aggregateId)
    await queueInvoiceEmail('payment_received', invoiceId, `payment-received:${invoiceId}`)
    await db.update(outboxEvents).set({ processedAt: new Date() }).where(eq(outboxEvents.id, event.id))
  }
  return events.length + await consumeOwnerNotifications(limit)
}

function withinSchedulingWindow(runAt: Date) {
  const now = Date.now()
  return runAt.getTime() >= now - 24 * 60 * 60 * 1000
    && runAt.getTime() <= now + 180 * 24 * 60 * 60 * 1000
}

export async function materializeScheduledEmailJobs() {
  const templates = await db.select().from(emailTemplates)
    .where(and(eq(emailTemplates.enabled, true), inArray(emailTemplates.scheduleAnchor, ['gig_start', 'gig_end', 'invoice_due'])))

  const gigTemplates = templates.filter(template => template.scheduleAnchor === 'gig_start' || template.scheduleAnchor === 'gig_end')
  if (gigTemplates.length) {
    const rows = await db
      .select({
        gigId: gigs.id,
        startsAt: gigs.startsAt,
        endsAt: gigs.endsAt,
        clientEmail: clients.email,
        firstName: clients.firstName,
        lastName: clients.lastName,
        companyName: clients.companyName,
        title: gigTitleSql(),
      })
      .from(gigs)
      .leftJoin(clients, eq(gigs.clientId, clients.id))
      .where(and(eq(gigs.status, 'booked'), isNull(gigs.deletedAt)))
      .limit(500)

    for (const template of gigTemplates) {
      if (template.key === 'portal_reminder') continue
      for (const row of rows) {
        if (!row.clientEmail) continue
        const anchor = gigAnchor(template.scheduleAnchor, row)
        if (!anchor) continue
        const runAt = new Date(new Date(anchor).getTime() + template.offsetMinutes * 60_000)
        if (!withinSchedulingWindow(runAt)) continue
        await queueEmailJob({
          templateKey: template.key,
          gigId: row.gigId,
          recipient: row.clientEmail,
          variables: {
            clientName: clientName(row),
            gigTitle: row.title,
            gigDate: fmt(row.startsAt),
            reviewUrl: '',
          },
          dedupeKey: scheduledGigKey(template.key, row.gigId, anchor),
          runAt,
        })
      }
    }
  }

  const invoiceTemplates = templates.filter(template => template.scheduleAnchor === 'invoice_due')
  if (invoiceTemplates.length) {
    const rows = await db
      .select({ id: invoices.id, dueDate: invoices.dueDate })
      .from(invoices)
      .where(and(eq(invoices.status, 'finalized'), ne(invoices.paymentStatus, 'paid')))
      .limit(500)
    for (const template of invoiceTemplates) {
      for (const row of rows) {
        const anchor = new Date(`${row.dueDate}T12:00:00.000Z`)
        const runAt = new Date(anchor.getTime() + template.offsetMinutes * 60_000)
        if (!withinSchedulingWindow(runAt)) continue
        const context = await loadInvoiceEmailContext(row.id)
        if (!context) continue
        await queueEmailJob({
          templateKey: template.key,
          invoiceId: row.id,
          gigId: context.gigId,
          recipient: context.recipient,
          variables: context.variables,
          dedupeKey: `scheduled:${template.key}:${row.id}:${row.dueDate}`,
          runAt,
        })
      }
    }
  }
}

export async function queueTestEmail(templateKey: string, recipient: string, variables: EmailVariables) {
  return queueEmailJob({
    templateKey,
    recipient,
    variables,
    dedupeKey: `test:${randomUUID()}`,
    runAt: new Date(),
  })
}

export async function queueManualEmail(input: {
  templateKey: string
  gigId: string
  recipient: string
  subject: string
  body: string
  variables: EmailVariables
  attachments: EmailAttachment[]
  userId: string
}) {
  const [job] = await db.insert(emailJobs).values({
    templateKey: input.templateKey,
    gigId: input.gigId,
    recipient: input.recipient,
    variables: input.variables as Record<string, string | number | null>,
    dedupeKey: `manual:${randomUUID()}`,
    runAt: new Date(),
    manual: true,
    subjectOverride: input.subject,
    bodyOverride: input.body,
    attachments: input.attachments,
    createdByUserId: input.userId,
  }).returning()
  if (!job) throw new Error('E-mail kon niet in de wachtrij worden gezet')
  return job
}
