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
