/* eslint-disable @typescript-eslint/no-explicit-any -- admin API responses are untyped JSON */
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { describe, expect, it, vi } from 'vitest'
import { createMcpServer, type ApiCall } from '../server/utils/mcp'

const gigId = '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e'

async function connect(scope: 'read' | 'write', api: ApiCall, onWrite = vi.fn()) {
  const server = createMcpServer(api, { scope, onWrite })
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'test', version: '1' })
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
  return { client, onWrite }
}

const text = (result: any) => result.content[0].text as string

describe('MCP tools', () => {
  it('exposes only read tools for a read-only token', async () => {
    const { client } = await connect('read', vi.fn())
    const names = (await client.listTools()).tools.map(tool => tool.name)
    expect(names).toContain('list_gigs')
    expect(names).toContain('get_video_project')
    expect(names).not.toContain('create_gig')
    expect(names).not.toContain('start_video_render')
  })

  it('offers no delete tools at all', async () => {
    const { client } = await connect('write', vi.fn())
    const names = (await client.listTools()).tools.map(tool => tool.name)
    expect(names).toContain('create_gig')
    expect(names).toContain('start_video_render')
    expect(names.filter(name => /delete|remove/.test(name))).toEqual([])
  })

  it('lists gigs through the admin API and trims the result', async () => {
    const api = vi.fn(async () => ({ gigs: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], options: { clients: [] } }))
    const { client } = await connect('read', api)
    const result = await client.callTool({ name: 'list_gigs', arguments: { status: 'booked', limit: 2 } })
    expect(api).toHaveBeenCalledWith('GET', '/api/admin/gigs', { query: { status: 'booked' } })
    expect(JSON.parse(text(result))).toMatchObject({ total: 3, returned: 2 })
  })

  it('does not leak invoices or quotes through get_gig', async () => {
    const api = vi.fn(async () => ({ gig: { id: gigId }, contacts: [], timeline: [], activity: [], invoices: [{ id: 'secret' }], quotes: [{ id: 'secret' }], expenses: [] }))
    const { client } = await connect('read', api)
    const result = await client.callTool({ name: 'get_gig', arguments: { id: gigId } })
    expect(text(result)).not.toContain('secret')
  })

  it('marks a gig as settled outside NightLight through its own route', async () => {
    const api = vi.fn(async () => ({ gig: { id: gigId } }))
    const { client, onWrite } = await connect('write', api)
    await client.callTool({ name: 'set_gig_settled_externally', arguments: { id: gigId, settled: true } })
    expect(api).toHaveBeenCalledWith('PUT', `/api/admin/gigs/${gigId}/external-settlement`, { body: { settled: true } })
    expect(onWrite).toHaveBeenCalledWith('set_gig_settled_externally')
  })

  it('creates a lead by default and audits the write', async () => {
    const api = vi.fn(async () => ({ gig: { id: gigId } }))
    const { client, onWrite } = await connect('write', api)
    await client.callTool({ name: 'create_gig', arguments: { eventType: 'Bruiloft' } })
    expect(api).toHaveBeenCalledWith('POST', '/api/admin/gigs', { body: { status: 'lead', currency: 'EUR', publicVisibility: false, eventType: 'Bruiloft' } })
    expect(onWrite).toHaveBeenCalledWith('create_gig')
  })

  it('merges updates into the current gig, checks the version and does not email by default', async () => {
    const updatedAt = '2026-01-01T10:00:00.000Z'
    const api = vi.fn(async (method: string) => method === 'GET'
      ? {
          gig: { id: gigId, title: 'Old', status: 'lead', currency: 'EUR', publicVisibility: false, fee: '500.00', internalNotes: null, updatedAt, startsAt: '2026-06-01T18:00:00.000Z' },
          contacts: [{ id: 'c1', gigId, name: 'Anna', role: null, email: null, phone: null, notes: null, createdAt: 'x' }],
          timeline: [{ id: 't1', gigId, time: '20:00', title: 'Start', description: null, ordering: 0 }],
        }
      : { gig: { id: gigId } })
    const { client } = await connect('write', api as ApiCall)
    await client.callTool({ name: 'update_gig', arguments: { id: gigId, status: 'booked' } })
    const put = api.mock.calls.find(call => call[0] === 'PUT') as any[]
    expect(put[1]).toBe(`/api/admin/gigs/${gigId}`)
    expect(put[2].query).toEqual({ version: updatedAt, notify: '0' })
    // The gig routes reject null for text fields, so cleared text goes out as ''.
    expect(put[2].body).toMatchObject({
      status: 'booked', fee: '500.00', title: 'Old', internalNotes: '',
      contacts: [{ name: 'Anna', role: '', email: '', phone: '', notes: '' }],
      timeline: [{ time: '20:00', title: 'Start', description: '' }],
    })
    expect(put[2].body.contacts[0]).not.toHaveProperty('id')
  })

  it('creates clients and venues without sending null text', async () => {
    const api = vi.fn(async () => ({ client: { id: gigId }, venue: { id: gigId } }))
    const { client, onWrite } = await connect('write', api)
    await client.callTool({ name: 'create_client', arguments: { type: 'person', firstName: 'Anna', email: null } })
    expect(api).toHaveBeenCalledWith('POST', '/api/admin/clients', { body: { type: 'person', firstName: 'Anna', email: '' } })
    await client.callTool({ name: 'create_venue', arguments: { name: 'De Peer', city: 'Groningen' } })
    expect(api).toHaveBeenCalledWith('POST', '/api/admin/venues', { body: { name: 'De Peer', city: 'Groningen' } })
    expect(onWrite).toHaveBeenCalledWith('create_venue')
  })

  it('merges client updates into the current record because the route replaces it', async () => {
    const api = vi.fn(async (method: string) => method === 'GET'
      ? { client: { id: gigId, type: 'company', companyName: 'Acme', firstName: null, email: 'a@acme.nl', phone: '06', notes: null, emailAutomationDisabled: ['x'] }, history: [] }
      : { client: { id: gigId } })
    const { client } = await connect('write', api as ApiCall)
    await client.callTool({ name: 'update_client', arguments: { id: gigId, phone: '0612345678', email: null } })
    const put = api.mock.calls.find(call => call[0] === 'PUT') as any[]
    expect(put[1]).toBe(`/api/admin/clients/${gigId}`)
    expect(put[2].body).toMatchObject({ type: 'company', companyName: 'Acme', phone: '0612345678', email: '', firstName: '', notes: '' })
    // Omitted = unchanged on the route, so the automation opt-outs are left alone.
    expect(put[2].body).not.toHaveProperty('emailAutomationDisabled')
  })

  it('merges venue updates into the current record', async () => {
    const api = vi.fn(async (method: string) => method === 'GET'
      ? { venue: { id: gigId, name: 'De Peer', city: 'Groningen', technicalNotes: null, website: 'https://depeer.nl' }, history: [] }
      : { venue: { id: gigId } })
    const { client } = await connect('write', api as ApiCall)
    await client.callTool({ name: 'update_venue', arguments: { id: gigId, technicalNotes: '2x 16A' } })
    const put = api.mock.calls.find(call => call[0] === 'PUT') as any[]
    expect(put[2].body).toMatchObject({ name: 'De Peer', city: 'Groningen', website: 'https://depeer.nl', technicalNotes: '2x 16A' })
  })

  it('keeps the new write tools away from read-only tokens', async () => {
    const { client } = await connect('read', vi.fn())
    const names = (await client.listTools()).tools.map(tool => tool.name)
    expect(names).toEqual(expect.arrayContaining(['check_availability', 'list_calendar', 'get_gig_client_input', 'list_media', 'list_reviews', 'get_dashboard', 'get_site_content']))
    for (const name of ['duplicate_gig', 'create_quote_draft', 'set_review_published', 'create_social_draft', 'update_site_content', 'update_landing_page']) {
      expect(names).not.toContain(name)
    }
  })

  it('checks availability through the conflicts route', async () => {
    const api = vi.fn(async () => ({ conflicts: [] }))
    const { client } = await connect('read', api)
    const result = await client.callTool({ name: 'check_availability', arguments: { startsAt: '2027-03-14T20:00:00+01:00', excludeGigId: gigId } })
    expect(api).toHaveBeenCalledWith('GET', '/api/admin/gigs/conflicts', { query: { startsAt: '2027-03-14T20:00:00+01:00', excludeId: gigId } })
    expect(JSON.parse(text(result))).toMatchObject({ free: true })
  })

  it('combines portal answers and the booking form', async () => {
    const api = vi.fn(async (_method: string, path: string) => path.endsWith('/portal-submission')
      ? { status: 'submitted', enabled: true, fields: [], submission: { answers: { song: 'X' } }, wishes: ['Y'], gigFormId: 'z' }
      : { enabled: true, templateKey: 'wedding', fields: [{ key: 'a' }], templates: [{ key: 'noise' }] })
    const { client } = await connect('read', api as ApiCall)
    const result = JSON.parse(text(await client.callTool({ name: 'get_gig_client_input', arguments: { id: gigId } })))
    expect(result.portal).toMatchObject({ status: 'submitted', wishes: ['Y'] })
    expect(result.bookingForm).toEqual({ enabled: true, templateKey: 'wedding', fields: [{ key: 'a' }] })
  })

  it('lists gig emails without invoice details or email variables', async () => {
    const api = vi.fn(async () => ({
      providerConfigured: true, client: null, variables: { secret: 1 }, invoices: [{ id: 'secret' }], templates: [{ body: 'secret' }],
      jobs: [{ id: 'j', templateKey: 'reminder', recipient: 'a@b.nl', status: 'sent', variables: { secret: 1 }, attachments: ['secret.pdf'] }],
    }))
    const { client } = await connect('read', api)
    const out = text(await client.callTool({ name: 'list_gig_emails', arguments: { id: gigId } }))
    expect(out).toContain('reminder')
    expect(out).not.toContain('secret')
  })

  it('only ever saves social posts as concepts', async () => {
    const api = vi.fn(async () => ({ posts: [] }))
    const { client } = await connect('write', api)
    await client.callTool({ name: 'create_social_draft', arguments: { generatedPostIds: [gigId], caption: 'Hi', mode: 'now' } })
    expect(api).toHaveBeenCalledWith('POST', '/api/admin/social/posts', { body: { generatedPostIds: [gigId], caption: 'Hi', mode: 'draft' } })
  })

  it('publishes reviews with PATCH', async () => {
    const api = vi.fn(async () => ({ review: { id: gigId, published: true } }))
    const { client } = await connect('write', api)
    await client.callTool({ name: 'set_review_published', arguments: { id: gigId, published: true } })
    expect(api).toHaveBeenCalledWith('PATCH', `/api/admin/reviews/${gigId}`, { body: { published: true } })
  })

  it('merges website copy into the current content', async () => {
    const api = vi.fn(async (method: string) => method === 'GET'
      ? { content: { heroTitle: 'Old', aboutBody: 'Keep', services: [{ title: 'A' }] } }
      : { content: {} })
    const { client } = await connect('write', api as ApiCall)
    await client.callTool({ name: 'update_site_content', arguments: { changes: { heroTitle: 'New' } } })
    const put = api.mock.calls.find(call => call[0] === 'PUT') as any[]
    expect(put[2].body).toEqual({ heroTitle: 'New', aboutBody: 'Keep', services: [{ title: 'A' }] })
  })

  it('edits landing page text without touching slug or publishing', async () => {
    const api = vi.fn(async (method: string) => method === 'GET'
      ? { page: { id: gigId, slug: 'bruiloft', published: true, showInNavigation: true, title: 'Old', intro: 'Intro', createdAt: 'x', updatedAt: 'y' } }
      : { page: {} })
    const { client } = await connect('write', api as ApiCall)
    await client.callTool({ name: 'update_landing_page', arguments: { id: gigId, title: 'New', published: false, slug: 'hack' } })
    const put = api.mock.calls.find(call => call[0] === 'PUT') as any[]
    expect(put[2].body).toEqual({ slug: 'bruiloft', published: true, showInNavigation: true, title: 'New', intro: 'Intro' })
  })

  it('turns API errors into tool errors instead of crashing', async () => {
    const api = vi.fn(async () => { throw Object.assign(new Error('x'), { statusCode: 409, statusMessage: 'Deze gig is ondertussen gewijzigd' }) })
    const { client } = await connect('read', api)
    const result = await client.callTool({ name: 'get_gig', arguments: { id: gigId } })
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('409')
    expect(text(result)).toContain('ondertussen gewijzigd')
  })

  it('rejects malformed ids before calling the API', async () => {
    const api = vi.fn()
    const { client } = await connect('read', api)
    const result = await client.callTool({ name: 'get_gig', arguments: { id: '../users' } }).catch(error => ({ isError: true, error }))
    expect(result.isError).toBe(true)
    expect(api).not.toHaveBeenCalled()
  })
})
