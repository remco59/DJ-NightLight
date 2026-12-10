<script setup lang="ts">
import { apiErrorMessage } from '~/utils/api-error'
definePageMeta({ layout: 'admin' })

const route = useRoute()
const q = (key: string) => typeof route.query[key] === 'string' ? route.query[key] as string : ''

const params = {
  client_id: q('client_id'),
  redirect_uri: q('redirect_uri'),
  state: q('state') || undefined,
  code_challenge: q('code_challenge'),
  code_challenge_method: q('code_challenge_method'),
}
const paramsOk = q('response_type') === 'code' && params.code_challenge_method === 'S256' && !!params.client_id && !!params.redirect_uri && !!params.code_challenge

type ClientInfo = { clientName: string, redirectHost: string, requestedScope: 'read' | 'write' }
const { data: client, error } = await useFetch<ClientInfo>('/api/admin/oauth/client', {
  query: { client_id: params.client_id, redirect_uri: params.redirect_uri, scope: q('scope') },
  immediate: paramsOk,
})

const scope = ref<'read' | 'write'>('read')
watch(client, (value) => { if (value) scope.value = value.requestedScope }, { immediate: true })
const pending = ref(false)
const message = ref('')

const problem = computed(() => {
  if (!paramsOk) return 'Dit verzoek is onvolledig of gebruikt een niet-ondersteunde methode.'
  if (error.value) return apiErrorMessage(error.value, 'Deze app is onbekend of de terugkeer-URL klopt niet.')
  return ''
})

async function decide(decision: 'allow' | 'deny') {
  pending.value = true; message.value = ''
  try {
    const { redirectTo } = await $fetch<{ redirectTo: string }>('/api/admin/oauth/authorize', {
      method: 'POST',
      body: { ...params, decision, scope: scope.value },
    })
    window.location.href = redirectTo
  } catch (e: unknown) {
    message.value = apiErrorMessage(e, 'Toestemming opslaan is niet gelukt.')
    pending.value = false
  }
}
useSeoMeta({ title: 'App verbinden — DJ NightLight', robots: 'noindex, nofollow' })
</script>

<template>
  <div class="consent">
    <p v-if="problem" class="message" role="alert">{{ problem }}</p>
    <form v-else-if="client" class="card" @submit.prevent="decide('allow')">
      <h2>{{ client.clientName }} wil verbinden</h2>
      <p>Deze app vraagt toegang tot je DJ NightLight-administratie, met jouw rechten. Je gaat daarna terug naar <strong>{{ client.redirectHost }}</strong>.</p>
      <fieldset>
        <legend>Wat mag de app?</legend>
        <label><input v-model="scope" type="radio" value="read"> <span><strong>Alleen lezen</strong> — gigs, klanten, locaties en videoprojecten bekijken</span></label>
        <label><input v-model="scope" type="radio" value="write"> <span><strong>Lezen en schrijven</strong> — ook gigs aanmaken en wijzigen en video-exports starten</span></label>
      </fieldset>
      <p class="note">De app kan nooit iets verwijderen en komt niet bij facturen, financiën, gebruikers of instellingen. Je kunt de verbinding altijd intrekken onder Instellingen → AI-agents.</p>
      <p v-if="message" class="message" role="alert">{{ message }}</p>
      <div class="actions">
        <button class="primary" :disabled="pending">Toestaan</button>
        <button class="secondary" type="button" :disabled="pending" @click="decide('deny')">Weigeren</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.consent{max-width:560px;margin:2rem auto}.card{padding:1.4rem;border:1px solid var(--border);border-radius:1rem;background:var(--surface-card);display:grid;gap:1rem}h2{margin:0;letter-spacing:-.03em}p{margin:0;color:var(--text-muted)}fieldset{border:1px solid var(--border-strong);border-radius:.8rem;padding:.8rem 1rem;display:grid;gap:.7rem}legend{padding:0 .4rem;color:var(--text-muted);font-size:.8rem}label{display:flex;gap:.6rem;align-items:flex-start;color:var(--text)}.note{font-size:.8rem;color:var(--text-subtle)}.actions{display:flex;gap:.6rem}.primary,.secondary{border:0;border-radius:.7rem;padding:.75rem 1.2rem;font-weight:800;cursor:pointer}.primary{background:var(--button-primary-bg);color:var(--button-primary-fg);box-shadow:var(--button-primary-glow)}.secondary{background:var(--button-secondary-bg);color:var(--button-secondary-fg)}.message{padding:.8rem 1rem;border:1px solid var(--border);border-radius:.8rem}button:disabled{opacity:.6}
</style>
