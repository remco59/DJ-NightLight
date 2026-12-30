/* eslint-disable @typescript-eslint/no-explicit-any -- admin API responses are untyped JSON */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import type { ApiTokenScope } from '../../shared/api-tokens'
import { gigStatuses } from '../../shared/gig-rules'
import { VIDEO_ASPECT_KEYS, type VideoAspect } from '../../shared/video-project'

/**
 * Calls the admin API on behalf of the token holder. The MCP tools never touch the database themselves:
 * every action goes through the same routes (validation, roles, audit log, calendar sync) the admin panel uses.
 */
export type ApiCall = (method: 'GET' | 'POST' | 'PUT' | 'PATCH', path: string, options?: { query?: Record<string, unknown>, body?: unknown }) => Promise<any>

type ToolResult = { content: { type: 'text', text: string }[], isError?: boolean }

function ok(value: unknown): ToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] }
}

function fail(error: unknown): ToolResult {
  const e = error as { statusCode?: number, status?: number, statusMessage?: string, data?: { statusMessage?: string, message?: string }, message?: string }
  const status = e.statusCode ?? e.status
  const message = e.data?.statusMessage ?? e.statusMessage ?? e.data?.message ?? e.message ?? 'Onbekende fout'
  return { content: [{ type: 'text', text: `Fout${status ? ` (${status})` : ''}: ${message}` }], isError: true }
}

const uuid = z.string().uuid()
const isoDate = z.string().describe('ISO 8601 date-time, e.g. 2026-08-15T21:00:00+02:00')

const gigFields = {
  title: z.string().max(240).nullish().describe('Internal title; leave empty to derive it from client/venue'),
  eventType: z.string().max(120).nullish().describe('e.g. Bruiloft, Bedrijfsfeest'),
  clientId: uuid.nullish().describe('Id from list_clients'),
  venueId: uuid.nullish().describe('Id from list_venues'),
  status: z.enum(gigStatuses).optional(),
  startsAt: isoDate.nullish(),
  endsAt: isoDate.nullish(),
  loadInAt: isoDate.nullish(),
  fee: z.string().regex(/^\d+(?:\.\d{1,2})?$/).nullish().describe('Amount as decimal string, e.g. "850.00"'),
  currency: z.string().length(3).optional().describe('Defaults to EUR'),
  publicVisibility: z.boolean().optional().describe('Show on the public agenda'),
  publicTitle: z.string().max(240).nullish(),
  publicDescription: z.string().max(5000).nullish(),
  internalNotes: z.string().max(10000).nullish(),
  source: z.string().max(160).nullish(),
  contacts: z.array(z.object({
    name: z.string().min(1).max(200),
    role: z.string().max(160).nullish(),
    email: z.string().max(320).nullish(),
    phone: z.string().max(64).nullish(),
    notes: z.string().max(2000).nullish(),
  })).max(50).optional().describe('Replaces all contacts of the gig when given'),
  timeline: z.array(z.object({
    time: z.string().max(16).nullish().describe('HH:MM'),
    title: z.string().min(1).max(240),
    description: z.string().max(2000).nullish(),
  })).max(100).optional().describe('Replaces the whole run-of-show when given'),
}

// Clients and venues: the routes replace the whole record, so update_* merges into the current one first.
const CLIENT_TEXT_KEYS = ['firstName', 'lastName', 'companyName', 'email', 'invoiceEmail', 'phone', 'billingAddress', 'notes']
const clientFields = {
  firstName: z.string().max(120).nullish(),
  lastName: z.string().max(120).nullish(),
  companyName: z.string().max(200).nullish().describe('Required when type is company'),
  email: z.string().max(320).nullish(),
  invoiceEmail: z.string().max(320).nullish().describe('Invoices go here instead of email when set'),
  phone: z.string().max(64).nullish(),
  billingAddress: z.string().max(1000).nullish(),
  notes: z.string().max(5000).nullish(),
}

const VENUE_TEXT_KEYS = ['address', 'city', 'contactName', 'contactEmail', 'contactPhone', 'website', 'parkingNotes', 'technicalNotes', 'notes']
const venueFields = {
  address: z.string().max(1000).nullish(),
  city: z.string().max(160).nullish(),
  contactName: z.string().max(200).nullish(),
  contactEmail: z.string().max(320).nullish(),
  contactPhone: z.string().max(64).nullish(),
  website: z.string().max(1000).nullish().describe('http(s) URL'),
  parkingNotes: z.string().max(3000).nullish(),
  technicalNotes: z.string().max(5000).nullish().describe('Power, stage, sound limiter, load-in'),
  notes: z.string().max(5000).nullish(),
}

function listLimit(limit: number | undefined, items: unknown[]) {
  const max = limit ?? 50
  return { total: items.length, returned: Math.min(max, items.length), items: items.slice(0, max) }
}

export function createMcpServer(api: ApiCall, options: { scope: ApiTokenScope, onWrite?: (tool: string) => Promise<void> | void }) {
  const server = new McpServer({ name: 'dj-nightlight', version: '1.0.0' }, {
    instructions: 'Tools for the DJ NightLight back-office: gigs, availability, clients, venues, quotes (drafts), reviews, media, social concepts, website copy and video projects. '
      + 'Look up ids with list_* first. Dates are ISO 8601. Nothing can be deleted through this server. '
      + (options.scope === 'read' ? 'This token is read-only: write tools are not available.' : 'Changing a gig never emails the client unless notifyClient is true.'),
  })

  const read = (name: string, description: string, inputSchema: z.ZodRawShape, run: (args: any) => Promise<unknown>) => {
    server.registerTool(name, { description, inputSchema, annotations: { readOnlyHint: true } }, async (args: any) => {
      try { return ok(await run(args)) } catch (error) { return fail(error) }
    })
  }
  const write = (name: string, description: string, inputSchema: z.ZodRawShape, run: (args: any) => Promise<unknown>) => {
    if (options.scope !== 'write') return
    server.registerTool(name, { description, inputSchema, annotations: { readOnlyHint: false, destructiveHint: false } }, async (args: any) => {
      try {
        const result = await run(args)
        await options.onWrite?.(name)
        return ok(result)
      } catch (error) { return fail(error) }
    })
  }

  // ---- Gigs -------------------------------------------------------------------------------------
  read('list_gigs', 'List gigs, newest first. Filter by text, status, timing or date range.', {
    search: z.string().optional().describe('Matches title, event type, client, venue'),
    status: z.enum(gigStatuses).optional(),
    timing: z.enum(['upcoming', 'past']).optional(),
    startDate: z.string().optional().describe('YYYY-MM-DD, gigs starting on/after'),
    endDate: z.string().optional().describe('YYYY-MM-DD, gigs starting on/before'),
    clientId: uuid.optional(),
    venueId: uuid.optional(),
    sort: z.enum(['date_asc', 'date_desc']).optional(),
    limit: z.number().int().min(1).max(200).optional().describe('Default 50'),
  }, async ({ limit, ...query }) => {
    const { gigs } = await api('GET', '/api/admin/gigs', { query })
    return listLimit(limit, gigs)
  })

  read('get_gig', 'Get one gig with its contacts, run-of-show timeline and recent activity.', { id: uuid }, async ({ id }) => {
    const { gig, contacts, timeline, activity } = await api('GET', `/api/admin/gigs/${id}`)
    return { gig, contacts, timeline, activity }
  })

  write('create_gig', 'Create a gig. Status defaults to "lead". A new lead can trigger the automatic acknowledgement email to its client, as in the admin panel.', gigFields, async (args) => {
    const { gig } = await api('POST', '/api/admin/gigs', { body: gigBody(args) })
    return { gig }
  })

  write('update_gig', 'Change fields of an existing gig; fields you leave out stay as they are. Contacts and timeline are replaced as a whole when given. Set notifyClient=true to send the "booking accepted" email when moving a gig to booked.', {
    id: uuid,
    ...gigFields,
    notifyClient: z.boolean().optional().describe('Default false'),
  }, async ({ id, notifyClient, ...changes }) => {
    const current = await api('GET', `/api/admin/gigs/${id}`)
    const { gig, contacts, timeline } = current
    const merged = {
      title: gig.title, eventType: gig.eventType, clientId: gig.clientId, venueId: gig.venueId,
      assignedUserId: gig.assignedUserId, status: gig.status, startsAt: gig.startsAt, endsAt: gig.endsAt,
      loadInAt: gig.loadInAt, fee: gig.fee, currency: gig.currency, publicVisibility: gig.publicVisibility,
      publicTitle: gig.publicTitle, publicDescription: gig.publicDescription, internalNotes: gig.internalNotes,
      source: gig.source,
      contacts: contacts.map((c: any) => ({ name: c.name, role: c.role, email: c.email, phone: c.phone, notes: c.notes })),
      timeline: timeline.map((t: any) => ({ time: t.time, title: t.title, description: t.description })),
      ...definedOnly(changes),
    }
    // `version` makes the route refuse the save when someone else changed the gig in the meantime.
    const saved = await api('PUT', `/api/admin/gigs/${id}`, {
      query: { version: gig.updatedAt, notify: notifyClient ? '1' : '0' },
      body: normalizeGigBody(merged),
    })
    return { gig: saved.gig }
  })

  write('set_gig_settled_externally', 'Mark a booked gig as invoiced and paid outside NightLight (settled=true), or undo that (settled=false). Creates no invoice, sends no email and stays out of the VAT return. Refused when the gig has an invoice in NightLight.', {
    id: uuid,
    settled: z.boolean(),
  }, async ({ id, settled }) => api('PUT', `/api/admin/gigs/${id}/external-settlement`, { body: { settled } }))

  // ---- Lookups ----------------------------------------------------------------------------------
  read('list_clients', 'Find clients (people or companies) to link to a gig.', {
    search: z.string().optional(),
    limit: z.number().int().min(1).max(200).optional(),
  }, async ({ search, limit }) => {
    const { clients } = await api('GET', '/api/admin/clients', { query: { search } })
    return listLimit(limit, clients.map((c: any) => ({
      id: c.id, type: c.type, firstName: c.firstName, lastName: c.lastName, companyName: c.companyName,
      email: c.email, phone: c.phone, gigCount: c.gigCount,
    })))
  })

  read('list_venues', 'Find venues to link to a gig.', {
    search: z.string().optional(),
    limit: z.number().int().min(1).max(200).optional(),
  }, async ({ search, limit }) => {
    const { venues } = await api('GET', '/api/admin/venues', { query: { search } })
    return listLimit(limit, venues.map((v: any) => ({ id: v.id, name: v.name, city: v.city, address: v.address })))
  })

  // ---- Clients & venues -------------------------------------------------------------------------
  read('get_client', 'Get one client with all fields and their gig history.', { id: uuid }, async ({ id }) => {
    const { client, history } = await api('GET', `/api/admin/clients/${id}`)
    return { client, history }
  })

  write('create_client', 'Create a client. A person needs a first or last name, a company needs companyName. Check list_clients first to avoid duplicates.', {
    type: z.enum(['person', 'company']),
    ...clientFields,
  }, async (args) => {
    const { client } = await api('POST', '/api/admin/clients', { body: textBody(args, CLIENT_TEXT_KEYS) })
    return { client }
  })

  write('update_client', 'Change fields of an existing client; fields you leave out stay as they are. Use null or "" to clear a field.', {
    id: uuid,
    type: z.enum(['person', 'company']).optional(),
    ...clientFields,
  }, async ({ id, ...changes }) => {
    const { client: current } = await api('GET', `/api/admin/clients/${id}`)
    const merged = { ...pick(current, ['type', ...CLIENT_TEXT_KEYS]), ...definedOnly(changes) }
    const { client } = await api('PUT', `/api/admin/clients/${id}`, { body: textBody(merged, CLIENT_TEXT_KEYS) })
    return { client }
  })

  read('get_venue', 'Get one venue with all fields (contact, parking and technical notes) and its gig history.', { id: uuid }, async ({ id }) => {
    const { venue, history } = await api('GET', `/api/admin/venues/${id}`)
    return { venue, history }
  })

  write('create_venue', 'Create a venue. Check list_venues first to avoid duplicates.', {
    name: z.string().min(1).max(240),
    ...venueFields,
  }, async (args) => {
    const { venue } = await api('POST', '/api/admin/venues', { body: textBody(args, VENUE_TEXT_KEYS) })
    return { venue }
  })

  write('update_venue', 'Change fields of an existing venue; fields you leave out stay as they are. Use null or "" to clear a field.', {
    id: uuid,
    name: z.string().min(1).max(240).optional(),
    ...venueFields,
  }, async ({ id, ...changes }) => {
    const { venue: current } = await api('GET', `/api/admin/venues/${id}`)
    const merged = { ...pick(current, ['name', ...VENUE_TEXT_KEYS]), ...definedOnly(changes) }
    const { venue } = await api('PUT', `/api/admin/venues/${id}`, { body: textBody(merged, VENUE_TEXT_KEYS) })
    return { venue }
  })

  // ---- Availability & gig extras ----------------------------------------------------------------
  read('check_availability', 'Find leads and booked gigs that overlap a time slot, to check for a double booking before creating or moving a gig. An empty list means free.', {
    startsAt: isoDate,
    endsAt: isoDate.optional(),
    loadInAt: isoDate.optional(),
    excludeGigId: uuid.optional().describe('Ignore this gig, e.g. the one you are moving'),
  }, async ({ excludeGigId, ...times }) => {
    const { conflicts } = await api('GET', '/api/admin/gigs/conflicts', { query: { ...definedOnly(times), excludeId: excludeGigId } })
    return { free: conflicts.length === 0, conflicts }
  })

  read('list_calendar', 'All gigs (any status) overlapping a period, sorted by start. Good for "what do I have in March?".', {
    start: isoDate,
    end: isoDate,
  }, async ({ start, end }) => {
    const { events } = await api('GET', '/api/admin/calendar/events', { query: { start, end } })
    return { events }
  })

  write('duplicate_gig', 'Copy a gig (client, venue, times, fee, contacts, run-of-show) as a new private lead, e.g. for a repeat client or a yearly event. Adjust dates with update_gig afterwards.', { id: uuid }, async ({ id }) => {
    const { gig } = await api('POST', `/api/admin/gigs/${id}/duplicate`)
    return { gig }
  })

  read('get_gig_client_input', 'What the client filled in for a gig: the client-portal questionnaire (music wishes, details) and the booking form.', { id: uuid }, async ({ id }) => {
    const [portal, bookingForm] = await Promise.all([
      api('GET', `/api/admin/gigs/${id}/portal-submission`),
      api('GET', `/api/admin/gigs/${id}/booking-form`),
    ])
    return {
      portal: { status: portal.status, enabled: portal.enabled, fields: portal.fields, submission: portal.submission, wishes: portal.wishes },
      bookingForm: { enabled: bookingForm.enabled, templateKey: bookingForm.templateKey, fields: bookingForm.fields },
    }
  })

  read('list_gig_emails', 'Emails of a gig: planned, sent and failed (template, recipient, status, times). Read-only: sending stays in the admin panel.', { id: uuid }, async ({ id }) => {
    const { client, jobs, providerConfigured } = await api('GET', `/api/admin/gigs/${id}/emails`)
    return {
      providerConfigured,
      client,
      emails: jobs.map((job: any) => ({
        id: job.id, templateKey: job.templateKey, recipient: job.recipient, status: job.status, runAt: job.runAt,
        sentAt: job.sentAt, lastError: job.lastError, manual: job.manual, subject: job.subjectOverride,
      })),
    }
  })

  read('get_dashboard', 'Back-office overview: counts, upcoming gigs, items needing attention, this week, booked revenue per month and system warnings.', {}, async () => {
    const { calendarGigs: _calendar, ...dashboard } = await api('GET', '/api/admin/dashboard')
    return dashboard
  })

  // ---- Quotes -----------------------------------------------------------------------------------
  write('create_quote_draft', 'Start a draft quote for a gig (one line for the gig fee, default VAT and terms). The gig needs a client and no open quote. Editing and sending the quote happen in the admin panel.', { gigId: uuid }, async ({ gigId }) => {
    const { quote } = await api('POST', `/api/admin/gigs/${gigId}/quote`)
    return { quote }
  })

  read('get_quote', 'Get a quote with its lines and totals.', { id: uuid }, async ({ id }) => api('GET', `/api/admin/quotes/${id}`))

  // ---- Reviews ----------------------------------------------------------------------------------
  read('list_reviews', 'Client reviews (rating, comment, consent, published) with the average rating.', {
    limit: z.number().int().min(1).max(500).optional(),
  }, async ({ limit }) => {
    const { reviews, average } = await api('GET', '/api/admin/reviews')
    return { average, ...listLimit(limit, reviews) }
  })

  write('set_review_published', 'Show a review on the website or hide it again. Only reviews with the client\'s consent and text can be shown.', {
    id: uuid,
    published: z.boolean(),
  }, async ({ id, published }) => api('PATCH', `/api/admin/reviews/${id}`, { body: { published } }))

  // ---- Media ------------------------------------------------------------------------------------
  read('list_media', 'Search the media library (photos, videos, audio) by text or tag, e.g. to pick footage for a video project.', {
    search: z.string().optional(),
    tag: z.string().optional(),
    kind: z.enum(['all', 'image', 'video', 'audio']).optional().describe('Default all'),
    limit: z.number().int().min(1).max(200).optional(),
  }, async ({ search, tag, kind, limit }) => {
    const { assets, collections } = await api('GET', '/api/admin/media', { query: definedOnly({ q: search, tag, kind: kind ?? 'all' }) })
    return { collections, ...listLimit(limit, assets) }
  })

  read('browse_media_folder', 'List one folder of the server media folder (files not yet in the library).', {
    path: z.string().max(1000).optional().describe('Folder path from a previous listing; empty for the root'),
    kind: z.enum(['all', 'image']).optional(),
  }, async (args) => api('GET', '/api/admin/media/library/browse', { query: definedOnly(args) }))

  // ---- Social -----------------------------------------------------------------------------------
  read('list_post_exports', 'Recent post-generator exports (images) that can be attached to a social post.', {
    limit: z.number().int().min(1).max(100).optional().describe('Default 20'),
  }, async ({ limit }) => {
    const { posts } = await api('GET', '/api/admin/post-generator')
    return listLimit(limit ?? 20, posts)
  })

  read('list_social_posts', 'Social posts by tab (queue = concepts and planned, history, failed) or by period.', {
    tab: z.enum(['queue', 'history', 'failed']).optional(),
    start: isoDate.optional(),
    end: isoDate.optional(),
    limit: z.number().int().min(1).max(200).optional(),
  }, async (args) => {
    const { posts, account } = await api('GET', '/api/admin/social/posts', { query: definedOnly(args) })
    return { account, posts }
  })

  write('create_social_draft', 'Save an Instagram/Facebook post as a concept (never published or scheduled from here; a person does that in the admin panel). Attach post exports (list_post_exports) or a finished video render (list_video_renders).', {
    kind: z.enum(['image', 'carousel', 'reel', 'story']).optional().describe('Default image'),
    generatedPostIds: z.array(uuid).max(10).optional().describe('One export for image/story, 2-10 for a carousel'),
    videoRenderJobId: uuid.optional().describe('Completed render for a reel or video story'),
    caption: z.string().max(10_000).optional(),
    altText: z.string().max(2000).optional(),
    platforms: z.array(z.enum(['instagram', 'facebook'])).min(1).max(2).optional().describe('Default instagram'),
  }, async (args) => {
    const { posts } = await api('POST', '/api/admin/social/posts', { body: { ...definedOnly(args), mode: 'draft' } })
    return { posts }
  })

  // ---- Website copy -----------------------------------------------------------------------------
  read('get_site_content', 'The homepage text and settings (hero, about, agenda, booking, contact, SEO, services, gallery, public copy).', {}, async () => {
    const { content } = await api('GET', '/api/admin/content')
    return { content }
  })

  write('update_site_content', 'Change homepage fields; fields you leave out stay as they are. Arrays (services, gallery) and publicCopy are replaced as a whole, so start from get_site_content. Changes are live on the website right away.', {
    changes: z.record(z.string(), z.unknown()).describe('Top-level fields to change, e.g. { "heroTitle": "..." }'),
  }, async ({ changes }) => {
    const { content: current } = await api('GET', '/api/admin/content')
    const { content } = await api('PUT', '/api/admin/content', { body: { ...current, ...changes } })
    return { content }
  })

  read('list_landing_pages', 'Website landing pages (slug, title, published).', {}, async () => {
    const { pages } = await api('GET', '/api/admin/landing-pages')
    return { pages: pages.map((p: any) => ({ id: p.id, slug: p.slug, navLabel: p.navLabel, title: p.title, published: p.published, showInNavigation: p.showInNavigation })) }
  })

  read('get_landing_page', 'Get a landing page with all its text and sections.', { id: uuid }, async ({ id }) => api('GET', `/api/admin/landing-pages/${id}`))

  write('update_landing_page', 'Edit the text of a landing page; fields you leave out stay as they are. Slug, publishing and navigation are not changed from here. Changes are live right away if the page is published.', {
    id: uuid,
    navLabel: z.string().min(1).max(120).optional(),
    eyebrow: z.string().min(1).max(160).optional(),
    title: z.string().min(1).max(300).optional(),
    intro: z.string().min(1).max(3000).optional(),
    body: z.string().min(1).max(12000).optional(),
    ctaLabel: z.string().min(1).max(120).optional(),
    seoTitle: z.string().min(1).max(180).optional(),
    seoDescription: z.string().min(1).max(320).optional(),
    sections: z.unknown().optional().describe('Complete sections document from get_landing_page, edited'),
  }, async ({ id, ...changes }) => {
    const { page: current } = await api('GET', `/api/admin/landing-pages/${id}`)
    const { id: _id, createdAt: _c, updatedAt: _u, ...fields } = current
    const { page } = await api('PUT', `/api/admin/landing-pages/${id}`, { body: { ...fields, ...definedOnly(changes) } })
    return { page }
  })

  // ---- Video projects ---------------------------------------------------------------------------
  read('list_video_projects', 'List video projects (most recently edited first).', {}, async () => api('GET', '/api/admin/video-projects'))

  read('get_video_project', 'Get a video project including its full timeline JSON and current revision.', { id: uuid }, async ({ id }) => api('GET', `/api/admin/video-projects/${id}`))

  read('list_video_renders', 'List the render (export) jobs of a video project and their status/progress.', { id: uuid }, async ({ id }) => api('GET', `/api/admin/video-projects/${id}/renders`))

  write('create_video_project', 'Create a video project with the starter announcement (filled with the next public gig).', {
    name: z.string().max(160).optional(),
    aspect: z.enum(VIDEO_ASPECT_KEYS as [VideoAspect, ...VideoAspect[]]).optional().describe('Default 9:16'),
  }, async (args) => api('POST', '/api/admin/video-projects', { body: definedOnly(args) }))

  write('update_video_project', 'Rename a project and/or replace its timeline JSON (take it from get_video_project and edit it). `revision` must be the revision you read; a stale revision is rejected.', {
    id: uuid,
    revision: z.number().int().min(1),
    name: z.string().min(1).max(160).optional(),
    project: z.record(z.string(), z.unknown()).optional().describe('Complete project document; validated by the server'),
  }, async ({ id, ...body }) => api('PUT', `/api/admin/video-projects/${id}`, { body: definedOnly(body) }))

  write('duplicate_video_project', 'Copy a video project, e.g. to try a variation.', { id: uuid }, async ({ id }) => api('POST', `/api/admin/video-projects/${id}/duplicate`))

  write('start_video_render', 'Queue an export of the saved project. Poll list_video_renders for progress.', { id: uuid }, async ({ id }) => api('POST', `/api/admin/video-projects/${id}/render`))

  return server
}

function definedOnly<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>
}

// The gig routes take text as a string ('' clears it) but reject null; ids, dates and fee do accept null.
const GIG_TEXT_KEYS = ['title', 'eventType', 'publicTitle', 'publicDescription', 'internalNotes', 'source']
const CONTACT_TEXT_KEYS = ['role', 'email', 'phone', 'notes']
const TIMELINE_TEXT_KEYS = ['time', 'description']

function pick(value: Record<string, unknown>, keys: string[]) {
  return Object.fromEntries(keys.map(key => [key, value[key]]))
}

/** Client/venue routes take optional text as a string ('' clears it) and reject null. */
function textBody(value: Record<string, unknown>, keys: string[]) {
  return emptyText(definedOnly(value), keys)
}

function emptyText<T extends Record<string, unknown>>(value: T, keys: string[]): T {
  const copy: Record<string, unknown> = { ...value }
  for (const key of keys) if (copy[key] === null) copy[key] = ''
  return copy as T
}

/** Shapes tool input or a merged gig into what the gig routes accept. */
export function normalizeGigBody<T extends Record<string, any>>(body: T): T {
  const copy: Record<string, any> = emptyText(body, GIG_TEXT_KEYS)
  if (Array.isArray(copy.contacts)) copy.contacts = copy.contacts.map((c: Record<string, unknown>) => emptyText(c, CONTACT_TEXT_KEYS))
  if (Array.isArray(copy.timeline)) copy.timeline = copy.timeline.map((t: Record<string, unknown>) => emptyText(t, TIMELINE_TEXT_KEYS))
  return copy as T
}

function gigBody(args: Record<string, unknown>) {
  return normalizeGigBody({ status: 'lead', currency: 'EUR', publicVisibility: false, ...definedOnly(args) })
}
