import { createHmac } from 'node:crypto'
import { deflateSync } from 'node:zlib'
import assert from 'node:assert/strict'

const baseUrl = process.env.E2E_BASE_URL || 'http://127.0.0.1:3100'
const bootstrapToken = process.env.E2E_BOOTSTRAP_TOKEN || 'e2e-bootstrap-token'
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_e2e_secret'

let cookie = ''

function log(step: string) {
  console.log(`[e2e] ${step}`)
}

async function request(path: string, options: {
  method?: string
  body?: unknown
  headers?: Record<string, string>
  authenticated?: boolean
} = {}) {
  const headers = new Headers(options.headers || {})
  let body: BodyInit | undefined

  if (options.body instanceof FormData || typeof options.body === 'string' || options.body instanceof Uint8Array) {
    body = options.body as BodyInit
  } else if (options.body !== undefined) {
    headers.set('content-type', 'application/json')
    body = JSON.stringify(options.body)
  }

  if (options.authenticated !== false && cookie) headers.set('cookie', cookie)

  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method || (body ? 'POST' : 'GET'),
    headers,
    body,
    redirect: 'manual',
  })

  const setCookie = response.headers.get('set-cookie')
  if (setCookie) {
    cookie = setCookie.split(';')[0] || ''
  }

  return response
}

async function json<T>(response: Response, expected = 200): Promise<T> {
  const text = await response.text()
  assert.equal(
    response.status,
    expected,
    `Expected HTTP ${expected}, got ${response.status}: ${text.slice(0, 1000)}`,
  )
  return text ? JSON.parse(text) as T : {} as T
}

async function ok(response: Response, expected = 200) {
  const text = await response.text()
  assert.equal(
    response.status,
    expected,
    `Expected HTTP ${expected}, got ${response.status}: ${text.slice(0, 1000)}`,
  )
  return text
}

function futureDate(days: number, hour = 20) {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + days)
  date.setUTCHours(hour, 0, 0, 0)
  return date
}

function dateOnly(date: Date) {
  return date.toISOString().slice(0, 10)
}

type QuestionnaireField = {
  id: string
  type: string
  required: boolean
  options?: string[]
}

function answerFor(field: QuestionnaireField) {
  switch (field.type) {
    case 'email': return 'e2e-client@example.com'
    case 'number': return 120
    case 'acknowledgement':
    case 'checkbox': return true
    case 'date': return '2030-01-01'
    case 'time': return '20:00'
    case 'select': return field.options?.[0] || ''
    case 'multi_select': return field.options?.[0] ? [field.options[0]] : []
    case 'url': return 'https://example.com/'
    default: return field.required ? 'E2E answer' : 'E2E optional answer'
  }
}

const crcTable = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(data: Uint8Array) {
  let c = 0xffffffff
  for (const byte of data) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Uint8Array) {
  const typeBytes = Buffer.from(type, 'ascii')
  const payload = Buffer.concat([typeBytes, Buffer.from(data)])
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  typeBytes.copy(out, 4)
  Buffer.from(data).copy(out, 8)
  out.writeUInt32BE(crc32(payload), 8 + data.length)
  return out
}

function solidPng(width: number, height: number) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const row = Buffer.alloc(1 + width * 4)
  row[0] = 0
  for (let x = 0; x < width; x += 1) {
    const offset = 1 + x * 4
    row[offset] = 38
    row[offset + 1] = 16
    row[offset + 2] = 54
    row[offset + 3] = 255
  }

  const raw = Buffer.alloc(row.length * height)
  for (let y = 0; y < height; y += 1) row.copy(raw, y * row.length)

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', new Uint8Array()),
  ])
}

async function findGig(search: string) {
  const response = await json<{
    gigs: Array<{
      id: string
      title: string
      clientId: string | null
      status: string
    }>
  }>(await request(`/api/admin/gigs?search=${encodeURIComponent(search)}`))
  const gig = response.gigs.find(item => item.title.includes(search))
  assert.ok(gig, `Gig matching "${search}" was not found`)
  return gig
}

async function bookGig(input: {
  id: string
  clientId: string | null
  title: string
  startsAt: Date
  publicVisibility: boolean
  publicTitle?: string
  internalNotes: string
}) {
  const result = await json<{ gig: { id: string, status: string } }>(await request(`/api/admin/gigs/${input.id}`, {
    method: 'PUT',
    body: {
      title: input.title,
      eventType: 'Wedding',
      clientId: input.clientId,
      venueId: null,
      status: 'booked',
      startsAt: input.startsAt.toISOString(),
      endsAt: new Date(input.startsAt.getTime() + 4 * 60 * 60 * 1000).toISOString(),
      loadInAt: new Date(input.startsAt.getTime() - 90 * 60 * 1000).toISOString(),
      fee: '950.00',
      currency: 'EUR',
      publicVisibility: input.publicVisibility,
      publicTitle: input.publicTitle || '',
      publicDescription: input.publicVisibility ? 'E2E public description' : '',
      internalNotes: input.internalNotes,
      source: 'e2e',
      contacts: [],
      timeline: [],
    },
  }))
  assert.equal(result.gig.status, 'booked')
  return result.gig
}

const businessSettingKeys = ['companyName', 'address', 'postalCode', 'city', 'country', 'email', 'phone', 'registrationNumber', 'vatNumber', 'iban', 'invoicePrefix', 'defaultVatMode', 'defaultVatRateBasisPoints', 'defaultPaymentTermDays', 'paymentTerms', 'legalText']

function pick(source: Record<string, unknown>, keys: string[]) {
  return Object.fromEntries(keys.map(key => [key, source[key]]))
}

async function main() {
  const marker = `E2E-${Date.now()}`
  const mainStart = futureDate(180)
  const privateStart = futureDate(181)
  const internalSecret = `PRIVATE-${marker}`

  log('health and authorization boundary')
  await ok(await request('/api/ready', { authenticated: false }))
  const unauthorized = await request('/api/admin/gigs', { authenticated: false })
  assert.ok([401, 403].includes(unauthorized.status), `Admin endpoint unexpectedly returned ${unauthorized.status}`)

  log('bootstrap owner and establish authenticated session')
  await json(await request('/api/auth/bootstrap', {
    method: 'POST',
    authenticated: false,
    headers: { 'x-bootstrap-token': bootstrapToken },
    body: {
      email: 'owner-e2e@example.com',
      name: 'E2E Owner',
      password: 'nightlight-e2e-password-123',
    },
  }))

  await json(await request('/api/auth/login', {
    method: 'POST',
    authenticated: false,
    body: {
      email: 'owner-e2e@example.com',
      password: 'nightlight-e2e-password-123',
    },
  }))
  assert.ok(cookie, 'Login did not set an authenticated session cookie')

  log('create website lead and move it to Booked')
  await json(await request('/api/public/inquiry', {
    method: 'POST',
    authenticated: false,
    body: {
      name: 'E2E Main Customer',
      company: '',
      email: 'e2e-main@example.com',
      phone: '0612345678',
      eventType: 'Wedding',
      eventDate: dateOnly(mainStart),
      location: 'Groningen',
      message: internalSecret,
      website: '',
    },
  }), 201)

  const mainLead = await findGig('E2E Main Customer')
  assert.equal(mainLead.status, 'lead')
  await bookGig({
    id: mainLead.id,
    clientId: mainLead.clientId,
    title: `E2E Main Gig ${marker}`,
    startsAt: mainStart,
    publicVisibility: true,
    publicTitle: `E2E Public Night ${marker}`,
    internalNotes: internalSecret,
  })

  log('verify gig edit reached Google Calendar synchronization boundary')
  const calendar = await json<{
    items: Array<{ gigId: string, syncStatus: string }>
  }>(await request('/api/admin/calendar'))
  const calendarItem = calendar.items.find(item => item.gigId === mainLead.id)
  assert.ok(calendarItem, 'Booked gig was not queued for Calendar synchronization')
  assert.ok(['pending', 'skipped', 'failed', 'synced', 'syncing'].includes(calendarItem.syncStatus))

  log('invite client portal and submit questionnaire + music wishes')
  const portalLink = await json<{ url: string }>(await request(`/api/admin/gigs/${mainLead.id}/portal-links`, {
    method: 'POST',
    body: { expiresInDays: 30, revokeExisting: false },
  }))
  const token = new URL(portalLink.url).pathname.split('/').filter(Boolean).pop()
  assert.ok(token, 'Portal token was not returned')

  // The booking form is off until the owner switches it on for the gig.
  const portalOff = await json<{ questionnaire: { enabled: boolean, fields: unknown[] } }>(await request(`/api/client/portal/${token}`, { authenticated: false }))
  assert.equal(portalOff.questionnaire.enabled, false)
  assert.equal(portalOff.questionnaire.fields.length, 0)
  await json(await request(`/api/admin/gigs/${mainLead.id}/booking-form`, { method: 'PUT', body: { enabled: true, template: 'standaard' } }))

  const portalBefore = await json<{
    gig: Record<string, unknown>
    questionnaire: { fields: QuestionnaireField[], status: string }
    wishes: unknown[]
  }>(await request(`/api/client/portal/${token}`, { authenticated: false }))
  assert.equal(portalBefore.questionnaire.status, 'not_started')
  assert.equal('internalNotes' in portalBefore.gig, false, 'Portal exposed internal notes')

  const answers = Object.fromEntries(
    portalBefore.questionnaire.fields.map(field => [field.id, answerFor(field)]),
  )
  await json(await request(`/api/client/portal/${token}/submit`, {
    method: 'POST',
    authenticated: false,
    body: {
      answers,
      acceptedName: 'E2E Main Customer',
      wishes: [{
        category: 'nice_to_have',
        artist: 'Daft Punk',
        title: 'One More Time',
        spotifyUrl: '',
        note: 'E2E wish',
        ordering: 0,
      }],
    },
  }))

  const portalAfter = await json<{
    questionnaire: { status: string }
    wishes: Array<{ artist: string | null, title: string | null }>
  }>(await request(`/api/client/portal/${token}`, { authenticated: false }))
  assert.equal(portalAfter.questionnaire.status, 'submitted')
  assert.ok(portalAfter.wishes.some(wish => wish.artist === 'Daft Punk' && wish.title === 'One More Time'))

  log('generate/finalize invoice and process a cryptographically signed Stripe webhook')
  // Finalizing is blocked until the invoice can carry a KvK number and IBAN.
  const { settings: currentSettings } = await json<{ settings: Record<string, unknown> }>(await request('/api/admin/business-settings'))
  await json(await request('/api/admin/business-settings', {
    method: 'PUT',
    body: { ...pick(currentSettings, businessSettingKeys), registrationNumber: '12345678', iban: 'NL91ABNA0417164300' },
  }))
  const invoiceCreated = await json<{ invoice: { id: string } }>(await request(`/api/admin/gigs/${mainLead.id}/invoice`, {
    method: 'POST',
  }))
  const finalized = await json<{
    invoice: { id: string, totalCents: number, currency: string, invoiceNumber: string | null }
  }>(await request(`/api/admin/invoices/${invoiceCreated.invoice.id}/finalize`, {
    method: 'POST',
  }))
  assert.ok(finalized.invoice.invoiceNumber)
  assert.ok(finalized.invoice.totalCents > 0)

  const stripeEvent = {
    id: `evt_${marker.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}`,
    object: 'event',
    api_version: '2026-08-27.basil',
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: `cs_${marker}`,
        object: 'checkout.session',
        metadata: { invoiceId: finalized.invoice.id },
        payment_status: 'paid',
        amount_total: finalized.invoice.totalCents,
        currency: finalized.invoice.currency.toLowerCase(),
        payment_intent: `pi_${marker}`,
      },
    },
    livemode: false,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
    type: 'checkout.session.completed',
  }
  const stripeRaw = JSON.stringify(stripeEvent)
  const timestamp = Math.floor(Date.now() / 1000)
  const signature = createHmac('sha256', stripeWebhookSecret)
    .update(`${timestamp}.${stripeRaw}`, 'utf8')
    .digest('hex')

  await json(await request('/api/webhooks/stripe', {
    method: 'POST',
    authenticated: false,
    headers: {
      'content-type': 'application/json',
      'stripe-signature': `t=${timestamp},v1=${signature}`,
    },
    body: stripeRaw,
  }))

  const invoiceDetail = await json<{ invoice: { paymentStatus: string } }>(
    await request(`/api/admin/invoices/${finalized.invoice.id}`),
  )
  assert.equal(invoiceDetail.invoice.paymentStatus, 'paid')

  log('upload image and persist a branded generated social post')
  const sourcePng = solidPng(16, 16)
  const sourceForm = new FormData()
  sourceForm.append('file', new Blob([sourcePng], { type: 'image/png' }), 'e2e-source.png')
  sourceForm.append('thumbnail', new Blob([sourcePng], { type: 'image/png' }), 'e2e-thumb.png')
  sourceForm.append('title', `E2E Source ${marker}`)
  sourceForm.append('altText', 'E2E source image')
  sourceForm.append('tags', 'e2e,launch')
  sourceForm.append('gigId', '')
  sourceForm.append('venueId', '')
  const media = await json<{ asset: { id: string, url: string } }>(await request('/api/admin/media', {
    method: 'POST',
    body: sourceForm,
  }), 201)

  const renderedPng = solidPng(1080, 1080)
  const design = {
    preset: 'square',
    templateKey: 'gradient',
    brandPreset: 'ultraviolet',
    headline: 'E2E NIGHT',
    subline: 'DJ NightLight',
    dateText: 'TEST',
    timeText: '20:00',
    locationText: 'GRONINGEN',
    ctaText: 'SEE YOU THERE',
    logoText: 'NIGHTLIGHT',
    visibility: {
      logo: true,
      headline: true,
      subline: true,
      date: true,
      time: true,
      location: true,
      cta: true,
      gigList: false,
    },
    gigItems: [],
    imageX: 0,
    imageY: 0,
    zoom: 1,
    overlayOpacity: 0.7,
    textAlign: 'left',
    textPosition: 'bottom',
    showSafeArea: true,
  }
  const renderForm = new FormData()
  renderForm.append('file', new Blob([renderedPng], { type: 'image/png' }), 'e2e-render.png')
  renderForm.append('design', JSON.stringify(design))
  renderForm.append('sourceMediaAssetId', media.asset.id)
  const generated = await json<{ post: { id: string, imageUrl: string } }>(
    await request('/api/admin/post-generator/render', { method: 'POST', body: renderForm }),
    201,
  )
  const generatedFile = await request(generated.post.imageUrl, { authenticated: false })
  assert.equal(generatedFile.status, 200)
  assert.equal(generatedFile.headers.get('content-type'), 'image/png')
  assert.ok((await generatedFile.arrayBuffer()).byteLength > 100)

  log('build, save, reopen and export a timeline video project')
  const clipBytes = new Uint8Array(4096)
  clipBytes.set(new TextEncoder().encode('ftypisom'), 4)
  const clipForm = new FormData()
  clipForm.append('file', new Blob([clipBytes], { type: 'video/mp4' }), 'e2e-clip.mp4')
  clipForm.append('metadata', JSON.stringify({ durationMs: 4000, width: 1080, height: 1920 }))
  clipForm.append('thumbnail', new Blob([sourcePng], { type: 'image/png' }), 'e2e-clip-thumb.png')
  clipForm.append('title', `E2E Clip ${marker}`)
  clipForm.append('tags', '')
  clipForm.append('gigId', '')
  clipForm.append('venueId', '')
  const clip = await json<{ asset: { id: string, mimeType: string, durationMs: number } }>(
    await request('/api/admin/media', { method: 'POST', body: clipForm }),
    201,
  )
  assert.equal(clip.asset.mimeType, 'video/mp4')
  assert.equal(clip.asset.durationMs, 4000)

  const imageOnly = await json<{ assets: Array<{ id: string }> }>(await request('/api/admin/media'))
  assert.ok(!imageOnly.assets.some(asset => asset.id === clip.asset.id), 'Image pickers must not list video assets')
  const allMedia = await json<{ assets: Array<{ id: string }> }>(await request('/api/admin/media?kind=all'))
  assert.ok(allMedia.assets.some(asset => asset.id === clip.asset.id), 'The video editor must list video assets')

  const ranged = await request(`/api/media/${clip.asset.id}`, { headers: { range: 'bytes=0-99' } })
  assert.equal(ranged.status, 206)
  assert.equal(ranged.headers.get('content-range'), 'bytes 0-99/4096')
  assert.equal((await ranged.arrayBuffer()).byteLength, 100)

  type ProjectRow = { id: string, name: string, revision: number, project: { tracks: Array<{ id: string, kind: string, items: Array<Record<string, unknown>> }> } }
  const created = await json<{ project: ProjectRow }>(
    await request('/api/admin/video-projects', { method: 'POST', body: { name: `E2E Reel ${marker}`, aspect: '9:16' } }),
    201,
  )
  const project = created.project.project
  const videoTrack = project.tracks.find(track => track.kind === 'video')!
  videoTrack.items.push({
    id: 'e2e_clip_1',
    type: 'video',
    assetId: clip.asset.id,
    start: 0,
    duration: 90,
    opacity: 1,
    trimStart: 15,
    transform: { x: 0, y: 0, scale: 1, rotation: 0 },
    crop: { top: 0, right: 0, bottom: 0, left: 0 },
    speed: 1,
    volume: 1,
    muted: false,
  })
  const graphic = project.tracks.find(track => track.kind === 'graphics')!.items[0]!
  graphic.templateProps = { ...(graphic.templateProps as Record<string, unknown>), headline: 'E2E WEEKEND' }
  const saved = await json<{ project: ProjectRow }>(await request(`/api/admin/video-projects/${created.project.id}`, {
    method: 'PUT',
    body: { name: `E2E Reel ${marker} v2`, project, revision: created.project.revision },
  }))
  assert.equal(saved.project.revision, created.project.revision + 1)

  const stale = await request(`/api/admin/video-projects/${created.project.id}`, {
    method: 'PUT',
    body: { project, revision: created.project.revision },
  })
  assert.equal(stale.status, 409, 'Stale autosaves must not overwrite newer edits')

  const reopened = await json<{ project: ProjectRow }>(await request(`/api/admin/video-projects/${created.project.id}`))
  assert.equal(reopened.project.name, `E2E Reel ${marker} v2`)
  const reopenedGraphic = reopened.project.project.tracks.find(track => track.kind === 'graphics')!.items[0]!
  assert.equal((reopenedGraphic.templateProps as Record<string, string>).headline, 'E2E WEEKEND')
  assert.equal(reopened.project.project.tracks.find(track => track.kind === 'video')!.items.length, 1)

  const invalid = await request(`/api/admin/video-projects/${created.project.id}`, {
    method: 'PUT',
    body: { project: { ...reopened.project.project, fps: 7 }, revision: reopened.project.revision },
  })
  assert.equal(invalid.status, 422)

  // A template with the user's own settings can be saved and reused in another project.
  const { id: _id, start: _start, gigId: _gigId, ...presetSettings } = reopenedGraphic
  type PresetRow = { id: string, name: string, settings: Record<string, unknown> }
  const { preset } = await json<{ preset: PresetRow }>(
    await request('/api/admin/video-projects/presets', { method: 'POST', body: { name: `E2E preset ${marker}`, settings: { ...presetSettings, fps: 30 } } }),
    201,
  )
  assert.equal((preset.settings.templateProps as Record<string, string>).headline, 'E2E WEEKEND')
  assert.equal((await request('/api/admin/video-projects/presets', { method: 'POST', body: { name: 'Ongeldig', settings: { fps: 30, type: 'audio' } } })).status, 422)
  const { presets } = await json<{ presets: PresetRow[] }>(await request('/api/admin/video-projects/presets'))
  assert.ok(presets.some(entry => entry.id === preset.id))
  await ok(await request(`/api/admin/video-projects/presets/${preset.id}`, { method: 'DELETE' }))
  const { presets: left } = await json<{ presets: PresetRow[] }>(await request('/api/admin/video-projects/presets'))
  assert.ok(!left.some(entry => entry.id === preset.id))
  await json<{ reviews: unknown[] }>(await request('/api/admin/video-projects/reviews'))

  const clipInUse = await request(`/api/admin/media/${clip.asset.id}`, { method: 'DELETE' })
  assert.equal(clipInUse.status, 409, 'Media used by a video project must not be deleted')

  const queued = await json<{ job: { id: string, status: string } }>(
    await request(`/api/admin/video-projects/${created.project.id}/render`, { method: 'POST' }),
    202,
  )
  assert.equal(queued.job.status, 'queued')
  const renders = await json<{ renders: Array<{ id: string, status: string, width: number, height: number }> }>(
    await request(`/api/admin/video-projects/${created.project.id}/renders`),
  )
  assert.equal(renders.renders[0]?.id, queued.job.id)
  assert.equal(renders.renders[0]?.height, 1920)

  const duplicated = await json<{ project: ProjectRow }>(
    await request(`/api/admin/video-projects/${created.project.id}/duplicate`, { method: 'POST' }),
    201,
  )
  assert.notEqual(duplicated.project.id, created.project.id)
  const projectList = await json<{ projects: Array<{ id: string }> }>(await request('/api/admin/video-projects'))
  assert.ok(projectList.projects.some(entry => entry.id === duplicated.project.id))
  await json(await request(`/api/admin/video-projects/${duplicated.project.id}`, { method: 'DELETE' }))
  await ok(await request(`/api/admin/post-generator/video/${queued.job.id}`, { method: 'DELETE' }))

  const editorHtml = await ok(await request(`/admin/post-generator/video/${created.project.id}`))
  assert.ok(editorHtml.includes('Export MP4'), 'Video editor page did not render')

  log('edit public website content and verify public rendering')
  const adminContent = await json<{ content: Record<string, unknown> }>(await request('/api/admin/content'))
  const websiteMarker = `NightLight E2E Website ${marker}`
  const contentUpdate = {
    ...adminContent.content,
    heroTitle: websiteMarker,
    heroImageUrl: adminContent.content.heroImageUrl || '',
    showreelUrl: adminContent.content.showreelUrl || '',
    contactEmail: adminContent.content.contactEmail || '',
    contactPhone: adminContent.content.contactPhone || '',
    instagramUrl: adminContent.content.instagramUrl || '',
    spotifyUrl: adminContent.content.spotifyUrl || '',
    seoImageUrl: adminContent.content.seoImageUrl || '',
  }
  await json(await request('/api/admin/content', { method: 'PUT', body: contentUpdate }))
  const publicContent = await json<{ content: { heroTitle: string } }>(
    await request('/api/public/content', { authenticated: false }),
  )
  assert.equal(publicContent.content.heroTitle, websiteMarker)
  const homeHtml = await ok(await request('/', { authenticated: false }))
  assert.ok(homeHtml.includes(websiteMarker), 'Updated website content was not rendered on the public homepage')

  log('create a private booked gig and verify public agenda privacy')
  await json(await request('/api/public/inquiry', {
    method: 'POST',
    authenticated: false,
    body: {
      name: 'E2E Private Customer',
      company: '',
      email: 'e2e-private@example.com',
      phone: '',
      eventType: 'Private party',
      eventDate: dateOnly(privateStart),
      location: 'Private venue',
      message: `PRIVATE-ONLY-${marker}`,
      website: '',
    },
  }), 201)
  const privateLead = await findGig('E2E Private Customer')
  await bookGig({
    id: privateLead.id,
    clientId: privateLead.clientId,
    title: `E2E Private Gig ${marker}`,
    startsAt: privateStart,
    publicVisibility: false,
    internalNotes: `PRIVATE-ONLY-${marker}`,
  })

  const agenda = await json<{ gigs: Array<{ title: string, description: string | null }> }>(
    await request('/api/public/agenda', { authenticated: false }),
  )
  const serializedAgenda = JSON.stringify(agenda)
  assert.ok(serializedAgenda.includes(`E2E Public Night ${marker}`), 'Public booked gig missing from agenda')
  assert.equal(serializedAgenda.includes('E2E Private Customer'), false)
  assert.equal(serializedAgenda.includes(`E2E Private Gig ${marker}`), false)
  assert.equal(serializedAgenda.includes(`PRIVATE-ONLY-${marker}`), false)
  assert.equal(serializedAgenda.includes(internalSecret), false)

  log('publish terms, send a quote with reservation costs, accept it and pay the reservation')
  const termsList = await json<{ versions: Array<{ status: string, title: string, body: string, summary: string[] }> }>(await request('/api/admin/terms'))
  assert.equal(termsList.versions[0]?.status, 'draft', 'The seeded terms start as a draft')
  assert.equal((await request('/api/terms', { authenticated: false })).status, 404, 'Unpublished terms must not be public')
  await json(await request('/api/admin/terms/publish', { method: 'POST' }))
  const publicTerms = await json<{ terms: { version: number, body: string } }>(await request('/api/terms', { authenticated: false }))
  assert.ok(publicTerms.terms.body.includes('Artikel 11'), 'Published terms include the cancellation article')

  const reservationStart = futureDate(200)
  await json(await request('/api/public/inquiry', {
    method: 'POST',
    authenticated: false,
    body: { name: 'E2E Reservation Customer', company: '', email: 'e2e-reservation@example.com', phone: '0612345678', eventType: 'Verjaardag', eventDate: dateOnly(reservationStart), location: 'Drachten', message: marker, website: '' },
  }), 201)
  const reservationGig = await findGig('E2E Reservation Customer')
  const gigQuote = await json<{ quote: { id: string } }>(await request(`/api/admin/gigs/${reservationGig.id}/quote`, { method: 'POST' }), 201)
  const quoteDraft = await json<{ quote: { issueDate: string } }>(await request(`/api/admin/quotes/${gigQuote.quote.id}`))
  const tooHigh = await request(`/api/admin/quotes/${gigQuote.quote.id}`, { method: 'PUT', body: {
    issueDate: quoteDraft.quote.issueDate, validUntil: dateOnly(futureDate(60)), currency: 'EUR', vatMode: 'inclusive', vatRateBasisPoints: 2100, terms: '', notes: '',
    reservation: { mode: 'fixed', value: 500000 }, lines: [{ description: 'DJ', quantity: '1.000', unitPriceCents: 100000 }],
  } })
  assert.equal(tooHigh.status, 422, 'A reservation above the quote total is refused')
  await json(await request(`/api/admin/quotes/${gigQuote.quote.id}`, { method: 'PUT', body: {
    issueDate: quoteDraft.quote.issueDate, validUntil: dateOnly(futureDate(60)), currency: 'EUR', vatMode: 'inclusive', vatRateBasisPoints: 2100, terms: '', notes: '',
    reservation: { mode: 'percentage', value: 2500 }, lines: [{ description: 'DJ', quantity: '1.000', unitPriceCents: 100000 }],
  } }))
  await json(await request(`/api/admin/quotes/${gigQuote.quote.id}/send`, { method: 'POST' }))

  const reservationLink = await json<{ url: string }>(await request(`/api/admin/gigs/${reservationGig.id}/portal-links`, { method: 'POST', body: { expiresInDays: 30, revokeExisting: false } }))
  const reservationToken = new URL(reservationLink.url).pathname.split('/').filter(Boolean).pop()
  const reservationPortal = `/api/client/portal/${reservationToken}`
  const staleTerms = await request(`${reservationPortal}/quote-accept`, { method: 'POST', authenticated: false, body: { acceptedName: 'E2E Reservation', agree: true, termsVersion: publicTerms.terms.version + 1 } })
  assert.equal(staleTerms.status, 409, 'Accepting a terms version the client did not see is refused')
  const accepted = await json<{ bookingConfirmed: boolean, reservationDue: boolean }>(await request(`${reservationPortal}/quote-accept`, {
    method: 'POST', authenticated: false, body: { acceptedName: 'E2E Reservation', agree: true, termsVersion: publicTerms.terms.version },
  }))
  assert.equal(accepted.reservationDue, true)
  assert.equal(accepted.bookingConfirmed, false, 'With reservation costs the booking waits for the payment')
  const beforePayment = await json<{ gig: { status: string }, quote: { acceptedTermsVersion: number, reservation: { cents: number, paidAt: string | null } } }>(await request(reservationPortal, { authenticated: false }))
  assert.equal(beforePayment.gig.status, 'lead')
  assert.equal(beforePayment.quote.acceptedTermsVersion, publicTerms.terms.version)
  assert.equal(beforePayment.quote.reservation.cents, 25000)

  await json(await request(`/api/admin/quotes/${gigQuote.quote.id}/reservation-paid`, { method: 'POST', body: { paidOn: dateOnly(new Date()) } }))
  const afterPayment = await json<{ gig: { status: string } }>(await request(reservationPortal, { authenticated: false }))
  assert.equal(afterPayment.gig.status, 'booked', 'Paying the reservation confirms the booking')

  log('the invoice counts the reservation as a partial payment')
  const reservationInvoice = await json<{ invoice: { id: string } }>(await request(`/api/admin/quotes/${gigQuote.quote.id}/invoice`, { method: 'POST' }), 201)
  await json(await request(`/api/admin/invoices/${reservationInvoice.invoice.id}/finalize`, { method: 'POST' }))
  const invoiceBalance = await json<{ paidCents: number, amountDueCents: number, invoice: { totalCents: number } }>(await request(`/api/admin/invoices/${reservationInvoice.invoice.id}`))
  assert.equal(invoiceBalance.invoice.totalCents, 100000)
  assert.equal(invoiceBalance.paidCents, 25000)
  assert.equal(invoiceBalance.amountDueCents, 75000)

  log('booking form is optional and per gig')
  const formOff = await json<{ questionnaire: { enabled: boolean, fields: unknown[] } }>(await request(reservationPortal, { authenticated: false }))
  assert.equal(formOff.questionnaire.enabled, false)
  await json(await request(`/api/admin/gigs/${reservationGig.id}/booking-form`, { method: 'PUT', body: { enabled: true } }))
  const formOn = await json<{ questionnaire: { enabled: boolean, fields: Array<{ id: string }> } }>(await request(reservationPortal, { authenticated: false }))
  assert.equal(formOn.questionnaire.enabled, true)
  assert.ok(formOn.questionnaire.fields.some(field => field.id === 'celebrant'), 'A birthday gig starts from the birthday template')
  const hiddenAnswers = {
    celebrant: 'Sanne, 30', guest_count: 40, onsite_contact: 'Piet', onsite_phone: '0611111111', location_type: 'Thuis',
    sound_provider: 'De DJ verzorgt het geluid', sound_details: 'moet niet worden bewaard', light_provider: 'Geen licht nodig', dj_spot: true, power: true, genres: ['Van alles wat'],
  }
  await json(await request(`${reservationPortal}/submit`, { method: 'POST', authenticated: false, body: { answers: hiddenAnswers, acceptedName: 'E2E Reservation', wishes: [] } }))
  const submitted = await json<{ questionnaire: { answers: Record<string, unknown> } }>(await request(reservationPortal, { authenticated: false }))
  assert.equal(submitted.questionnaire.answers.sound_details, undefined, 'Answers to hidden questions are not kept')
  assert.equal(submitted.questionnaire.answers.celebrant, 'Sanne, 30')

  log('settle a gig outside NightLight without an invoice')
  const settlementPath = `/api/admin/gigs/${privateLead.id}/external-settlement`
  const settledBilling = async () => (await json<{ gigs: Array<{ id: string, billing: string | null }> }>(await request('/api/admin/gigs'))).gigs.find(gig => gig.id === privateLead.id)?.billing
  await json(await request(settlementPath, { method: 'PUT', body: { settled: true } }))
  assert.equal(await settledBilling(), 'settled_externally')
  await json(await request(`/api/admin/gigs/${privateLead.id}/invoice`, { method: 'POST' }), 409)
  await json(await request(settlementPath, { method: 'PUT', body: { settled: false } }))
  assert.notEqual(await settledBilling(), 'settled_externally')
  await json(await request(`/api/admin/gigs/${reservationGig.id}/external-settlement`, { method: 'PUT', body: { settled: true } }), 409)

  log('scheduled mail that will not go out leaves the queue, and returns when the reason is gone')
  const queueStart = futureDate(90)
  await json(await request('/api/public/inquiry', {
    method: 'POST',
    authenticated: false,
    body: { name: 'E2E Queue Customer', company: '', email: 'e2e-queue@example.com', phone: '', eventType: 'Verjaardag', eventDate: dateOnly(queueStart), location: 'Drachten', message: marker, website: '' },
  }), 201)
  const queueGig = await findGig('E2E Queue Customer')
  assert.ok(queueGig.clientId)
  await bookGig({ id: queueGig.id, clientId: queueGig.clientId, title: `E2E Queue Gig ${marker}`, startsAt: queueStart, publicVisibility: false, internalNotes: '' })
  const allQueuedMail = async (templateKey: string) => {
    await json(await request('/api/admin/email/run', { method: 'POST' }))
    const { jobs } = await json<{ jobs: Array<{ templateKey: string, status: string, lastError: string | null, runAt: string }> }>(await request(`/api/admin/gigs/${queueGig.id}/emails`))
    return jobs.filter(job => job.templateKey === templateKey)
  }
  const queuedMail = async (templateKey: string) => {
    const matches = await allQueuedMail(templateKey)
    assert.equal(matches.length, 1, `Expected exactly one ${templateKey} email`)
    return { status: matches[0]!.status, reason: matches[0]!.lastError }
  }
  const setClientSwitches = async (emailAutomationDisabled: string[]) => json(await request(`/api/admin/clients/${queueGig.clientId}`, {
    method: 'PUT', body: { type: 'person', firstName: 'E2E Queue Customer', email: 'e2e-queue@example.com', emailAutomationDisabled },
  }))
  const waiting = { status: 'pending', reason: null }
  assert.deepEqual(await queuedMail('pre_gig_reminder'), waiting)
  await setClientSwitches(['pre_gig_reminder'])
  assert.deepEqual(await queuedMail('pre_gig_reminder'), { status: 'suppressed', reason: 'Automatisch versturen staat uit voor deze klant' })
  assert.deepEqual(await queuedMail('review_request'), waiting, 'Other mail to the client stays scheduled')
  await setClientSwitches([])
  assert.deepEqual(await queuedMail('pre_gig_reminder'), waiting)

  const queueInvoice = await json<{ invoice: { id: string } }>(await request(`/api/admin/gigs/${queueGig.id}/invoice`, { method: 'POST' }))
  await json(await request(`/api/admin/invoices/${queueInvoice.invoice.id}/finalize`, { method: 'POST' }))
  assert.deepEqual(await queuedMail('payment_reminder'), waiting)
  assert.deepEqual(await queuedMail('overdue_reminder'), waiting, 'An overdue reminder waits for its day instead of being too early')
  await json(await request(`/api/admin/invoices/${queueInvoice.invoice.id}/mark-paid`, { method: 'POST', body: { paidOn: dateOnly(new Date()), method: 'bank_transfer' } }))
  const paid = { status: 'suppressed', reason: 'De factuur is al betaald' }
  assert.deepEqual(await queuedMail('payment_reminder'), paid)
  assert.deepEqual(await queuedMail('overdue_reminder'), paid)
  await json(await request(`/api/admin/invoices/${queueInvoice.invoice.id}/mark-unpaid`, { method: 'POST' }))
  assert.deepEqual(await queuedMail('payment_reminder'), waiting)

  log('a moved gig only keeps mail for its new date')
  const daysBefore = (date: Date, days: number) => new Date(date.getTime() - days * 24 * 60 * 60 * 1000).toISOString()
  const moveQueueGig = (startsAt: Date) => bookGig({ id: queueGig.id, clientId: queueGig.clientId, title: `E2E Queue Gig ${marker}`, startsAt, publicVisibility: false, internalNotes: '' })
  await json(await request(`/api/admin/gigs/${queueGig.id}/portal-links`, { method: 'POST', body: { expiresInDays: 30, revokeExisting: false } }))
  const movedStart = futureDate(100)
  for (const [startsAt, left] of [[movedStart, queueStart], [queueStart, movedStart]] as const) {
    await moveQueueGig(startsAt)
    const reminders = await allQueuedMail('pre_gig_reminder')
    assert.equal(reminders.length, 2)
    assert.deepEqual(reminders.filter(job => job.status === 'pending').map(job => job.runAt), [daysBefore(startsAt, 7)])
    assert.deepEqual(reminders.filter(job => job.status === 'suppressed').map(job => [job.runAt, job.lastError]), [[daysBefore(left, 7), 'De gig is verplaatst']])
    const portalReminders = await allQueuedMail('portal_reminder')
    assert.deepEqual(portalReminders.map(job => [job.status, job.runAt]), [['pending', daysBefore(startsAt, 14)]])
  }

  log('the agenda can load social posts for a period')
  const agendaPeriod = new URLSearchParams({ start: futureDate(-10).toISOString(), end: futureDate(30).toISOString() })
  const agendaPosts = await json<{ posts: unknown[] }>(await request(`/api/admin/social/posts?${agendaPeriod}`))
  assert.ok(Array.isArray(agendaPosts.posts))

  log('critical E2E workflows passed')
}

main().catch((error) => {
  console.error('[e2e] FAILED')
  console.error(error)
  process.exitCode = 1
})
