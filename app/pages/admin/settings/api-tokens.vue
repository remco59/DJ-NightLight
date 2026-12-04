<script setup lang="ts">
import { apiErrorMessage } from '~/utils/api-error'
definePageMeta({ layout: 'admin' })

type TokenRow = { id: string, name: string, tokenPrefix: string, scope: 'read' | 'write', expiresAt: string | null, lastUsedAt: string | null, revokedAt: string | null, createdAt: string }

type Connection = { clientId: string, clientName: string, scope: 'read' | 'write', lastUsedAt: string | null, createdAt: string }
const { data, refresh } = await useFetch<{ tokens: TokenRow[], connections: Connection[] }>('/api/admin/api-tokens')
const form = reactive({ name: '', scope: 'read' as 'read' | 'write', expiresInDays: 90 as number | null })
const saving = ref(false)
const message = ref('')
const newToken = ref('')
const copied = ref(false)

const origin = import.meta.client ? window.location.origin : ''
const endpoint = computed(() => `${origin}/mcp`)
const config = computed(() => JSON.stringify({ mcpServers: { nightlight: { type: 'http', url: endpoint.value, headers: { Authorization: `Bearer ${newToken.value || '<jouw-token>'}` } } } }, null, 2))

async function createToken() {
  saving.value = true; message.value = ''; copied.value = false
  try {
    const result = await $fetch<{ token: string }>('/api/admin/api-tokens', { method: 'POST', body: { name: form.name, scope: form.scope, expiresInDays: form.expiresInDays } })
    newToken.value = result.token
    form.name = ''
    await refresh()
  } catch (error: unknown) { message.value = apiErrorMessage(error, 'Token aanmaken is niet gelukt.') }
  finally { saving.value = false }
}

async function revoke(item: TokenRow) {
  if (!window.confirm(`Token "${item.name}" intrekken? Agents die hem gebruiken verliezen direct toegang.`)) return
  message.value = ''
  try {
    await $fetch(`/api/admin/api-tokens/${item.id}`, { method: 'DELETE' })
    message.value = 'Token ingetrokken.'
    await refresh()
  } catch (error: unknown) { message.value = apiErrorMessage(error, 'Token intrekken is niet gelukt.') }
}

async function disconnect(item: Connection) {
  if (!window.confirm(`${item.clientName} loskoppelen? De app verliest direct toegang.`)) return
  message.value = ''
  try {
    await $fetch(`/api/admin/oauth-connections/${item.clientId}`, { method: 'DELETE' })
    message.value = 'App losgekoppeld.'
    await refresh()
  } catch (error: unknown) { message.value = apiErrorMessage(error, 'Loskoppelen is niet gelukt.') }
}

async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); copied.value = true } catch { copied.value = false }
}

function status(item: TokenRow) {
  if (item.revokedAt) return 'Ingetrokken'
  if (item.expiresAt && new Date(item.expiresAt) <= new Date()) return 'Verlopen'
  return 'Actief'
}
const fmt = (value: string | null) => value ? new Date(value).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' }) : '—'
useSeoMeta({ title: 'AI-agents (MCP) — DJ NightLight', robots: 'noindex, nofollow' })
</script>

<template>
  <div class="tokens-page">
    <header class="page-header">
      <h2>AI-agents (MCP)</h2>
      <p>Laat een AI-agent via het Model Context Protocol gigs lezen en bewerken en videoprojecten starten. De agent werkt met jouw rechten, maar kan niets verwijderen en komt niet bij facturen, financiën of instellingen.</p>
    </header>

    <section class="card">
      <h3>Verbinden</h3>
      <p>Endpoint: <code>{{ endpoint }}</code> (Streamable HTTP, header <code>Authorization: Bearer …</code>)</p>
      <pre>{{ config }}</pre>
      <button class="secondary" type="button" @click="copy(config)">{{ copied ? 'Gekopieerd' : 'Kopieer configuratie' }}</button>
    </section>

    <section class="card">
      <h3>Als connector in Claude (ook op je telefoon)</h3>
      <p>Voeg in Claude onder Instellingen → Connectors een aangepaste connector toe met deze URL en kies Verbinden. Je logt dan in met je account en bepaalt zelf of de app alleen mag lezen of ook mag schrijven.</p>
      <code class="token">{{ endpoint }}</code>
    </section>

    <section v-if="data?.connections?.length" class="card">
      <h3>Verbonden apps</h3>
      <div class="list">
        <article v-for="item in data.connections" :key="item.clientId" class="token-row">
          <div>
            <strong>{{ item.clientName }}</strong>
            <span>{{ item.scope === 'write' ? 'Lezen en schrijven' : 'Alleen lezen' }} · Verbonden {{ fmt(item.createdAt) }} · Laatst gebruikt {{ fmt(item.lastUsedAt) }}</span>
          </div>
          <button class="secondary" type="button" @click="disconnect(item)">Loskoppelen</button>
        </article>
      </div>
    </section>

    <section v-if="newToken" class="card reveal" role="status">
      <h3>Nieuw token — kopieer het nu</h3>
      <p>Dit token wordt maar één keer getoond.</p>
      <code class="token">{{ newToken }}</code>
      <div class="actions">
        <button class="primary" type="button" @click="copy(newToken)">{{ copied ? 'Gekopieerd' : 'Kopieer token' }}</button>
        <button class="secondary" type="button" @click="newToken = ''">Klaar, verberg</button>
      </div>
    </section>

    <form class="card" @submit.prevent="createToken">
      <h3>Nieuw token</h3>
      <div class="grid">
        <label>Naam<input v-model="form.name" required maxlength="120" placeholder="Bijv. Claude Desktop"></label>
        <label>Toegang
          <select v-model="form.scope">
            <option value="read">Alleen lezen</option>
            <option value="write">Lezen en schrijven</option>
          </select>
        </label>
        <label>Geldigheid
          <select v-model="form.expiresInDays">
            <option :value="30">30 dagen</option>
            <option :value="90">90 dagen</option>
            <option :value="365">1 jaar</option>
            <option :value="null">Verloopt nooit</option>
          </select>
        </label>
      </div>
      <button class="primary" :disabled="saving">Token aanmaken</button>
    </form>

    <p v-if="message" class="message">{{ message }}</p>

    <section class="list">
      <article v-for="item in data?.tokens || []" :key="item.id" class="card token-row">
        <div>
          <strong>{{ item.name }}</strong>
          <span><code>{{ item.tokenPrefix }}…</code> · {{ item.scope === 'write' ? 'Lezen en schrijven' : 'Alleen lezen' }} · {{ status(item) }}</span>
          <span>Aangemaakt {{ fmt(item.createdAt) }} · Laatst gebruikt {{ fmt(item.lastUsedAt) }} · Verloopt {{ fmt(item.expiresAt) }}</span>
        </div>
        <button v-if="status(item) === 'Actief'" class="secondary" type="button" @click="revoke(item)">Intrekken</button>
      </article>
      <p v-if="!(data?.tokens || []).length" class="empty">Nog geen tokens.</p>
    </section>
  </div>
</template>

<style scoped>
.tokens-page{max-width:980px;margin-inline:auto;display:grid;gap:1rem}.page-header h2{margin:.2rem 0;font-size:clamp(1.5rem,3vw,2rem);letter-spacing:-.04em}.page-header p{margin:0;color:var(--text-subtle)}.card{padding:1.2rem;border:1px solid var(--border);border-radius:1rem;background:var(--surface-card)}.card h3{margin-top:0}pre,.token{display:block;overflow-x:auto;padding:.8rem;border-radius:.65rem;background:var(--surface-input);border:1px solid var(--border-strong);font-size:.8rem;word-break:break-all;white-space:pre-wrap}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:.8rem;margin-bottom:1rem}label{display:grid;gap:.35rem;color:var(--text-muted);font-size:.8rem}input,select{width:100%;border:1px solid var(--border-strong);border-radius:.65rem;padding:.7rem;background:var(--surface-input);color:var(--text)}.primary,.secondary{border:0;border-radius:.7rem;padding:.75rem 1rem;font-weight:800;cursor:pointer}.primary{background:var(--button-primary-bg);color:var(--button-primary-fg)}.secondary{background:var(--button-secondary-bg);color:var(--button-secondary-fg)}.primary:disabled{opacity:.6}.actions{display:flex;gap:.6rem;margin-top:.8rem}.reveal{border-color:var(--button-primary-bg)}.list{display:grid;gap:.8rem}.token-row{display:flex;align-items:center;justify-content:space-between;gap:1rem}.token-row strong,.token-row span{display:block}.token-row span{color:var(--text-subtle);font-size:.78rem}.message{padding:.8rem 1rem;border:1px solid var(--border);border-radius:.8rem;color:var(--text-muted)}.empty{color:var(--text-subtle)}@media(max-width:650px){.grid{grid-template-columns:1fr}.token-row,.actions{flex-direction:column;align-items:stretch}}
</style>
