<script setup lang="ts">
import { MIN_SEARCH_LENGTH, normalizeSearch, searchGroupIcons, searchGroupLabels } from '~~/shared/search'
import type { SearchGroup, SearchResponse, SearchResult } from '~~/shared/search'

// Global search over gigs, clients, venues and invoices. Ctrl/Cmd+K focuses it from anywhere on
// the dashboard; arrow keys move through the results, Enter opens one, Escape closes.
const input = ref<HTMLInputElement | null>(null)
const root = ref<HTMLElement | null>(null)
const query = ref('')
const open = ref(false)
const loading = ref(false)
const failed = ref(false)
const results = ref<SearchResponse | null>(null)
const active = ref(-1)
const router = useRouter()

const term = computed(() => normalizeSearch(query.value))
const groups = computed(() => (Object.keys(searchGroupLabels) as SearchGroup[])
  .map(group => ({ group, label: searchGroupLabels[group], items: results.value?.[group] ?? [] }))
  .filter(entry => entry.items.length))
const flat = computed(() => groups.value.flatMap(entry => entry.items))
const showPanel = computed(() => open.value && query.value.trim().length > 0)
const empty = computed(() => Boolean(term.value) && !loading.value && !failed.value && results.value !== null && !flat.value.length)

let timer: ReturnType<typeof setTimeout> | undefined
let sequence = 0
watch(query, () => {
  active.value = -1
  clearTimeout(timer)
  if (!term.value) {
    results.value = null
    loading.value = false
    failed.value = false
    return
  }
  loading.value = true
  timer = setTimeout(runSearch, 220)
})

async function runSearch() {
  const current = ++sequence
  const searched = term.value
  try {
    const response = await $fetch<SearchResponse>('/api/admin/search', { query: { q: searched } })
    if (current !== sequence) return // a newer query is already on its way
    results.value = response
    failed.value = false
  }
  catch {
    if (current !== sequence) return
    failed.value = true
  }
  finally {
    if (current === sequence) loading.value = false
  }
}

function indexOf(item: SearchResult) {
  return flat.value.indexOf(item)
}

function choose(item: SearchResult) {
  close()
  query.value = ''
  void router.push(item.href)
}

function close() {
  open.value = false
  active.value = -1
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (open.value) { event.preventDefault(); close() }
    else input.value?.blur()
    return
  }
  if (!flat.value.length) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    open.value = true
    active.value = (active.value + 1) % flat.value.length
  }
  else if (event.key === 'ArrowUp') {
    event.preventDefault()
    active.value = (active.value - 1 + flat.value.length) % flat.value.length
  }
  else if (event.key === 'Enter') {
    const item = flat.value[active.value >= 0 ? active.value : 0]
    if (item) { event.preventDefault(); choose(item) }
  }
}

function onGlobalKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    input.value?.focus()
    input.value?.select()
  }
}
function onPointerDown(event: Event) {
  if (root.value && !root.value.contains(event.target as Node)) close()
}

const isMac = ref(false)
onMounted(() => {
  isMac.value = /Mac|iPhone|iPad/.test(navigator.platform)
  document.addEventListener('keydown', onGlobalKeydown)
  document.addEventListener('pointerdown', onPointerDown)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  document.removeEventListener('keydown', onGlobalKeydown)
  document.removeEventListener('pointerdown', onPointerDown)
})
</script>

<template>
  <div ref="root" class="search" role="search">
    <label class="field">
      <Icon name="lucide:search" aria-hidden="true" />
      <span class="sr-only">Zoeken in gigs, klanten, locaties en facturen</span>
      <input
        ref="input"
        v-model="query"
        type="search"
        role="combobox"
        placeholder="Zoeken…"
        autocomplete="off"
        spellcheck="false"
        aria-autocomplete="list"
        aria-controls="dashboard-search-results"
        :aria-expanded="showPanel"
        :aria-activedescendant="active >= 0 ? `search-option-${active}` : undefined"
        @focus="open = true"
        @input="open = true"
        @keydown="onKeydown"
      >
      <kbd v-if="!query" aria-hidden="true">{{ isMac ? '⌘' : 'Ctrl' }} K</kbd>
      <Icon v-else-if="loading" class="spinner" name="lucide:loader-circle" aria-hidden="true" />
    </label>

    <div v-if="showPanel" id="dashboard-search-results" class="panel" role="listbox" aria-label="Zoekresultaten">
      <p v-if="!term" class="hint">Typ minstens {{ MIN_SEARCH_LENGTH }} tekens.</p>
      <p v-else-if="failed" class="hint danger" role="alert">Zoeken is mislukt. Probeer het opnieuw.</p>
      <p v-else-if="empty" class="hint">Niets gevonden voor “{{ term }}”.</p>
      <template v-else>
        <div v-for="entry in groups" :key="entry.group" class="group" role="group" :aria-label="entry.label">
          <p class="group-label" aria-hidden="true">{{ entry.label }}</p>
          <NuxtLink
            v-for="item in entry.items"
            :id="`search-option-${indexOf(item)}`"
            :key="item.id"
            :to="item.href"
            class="option"
            :class="{ active: indexOf(item) === active }"
            role="option"
            :aria-selected="indexOf(item) === active"
            @click.prevent="choose(item)"
            @mousemove="active = indexOf(item)"
          >
            <span class="option-icon"><Icon :name="searchGroupIcons[entry.group]" aria-hidden="true" /></span>
            <span class="option-copy">
              <strong>{{ item.title }}</strong>
              <span v-if="item.subtitle">{{ item.subtitle }}</span>
            </span>
          </NuxtLink>
        </div>
      </template>
    </div>
    <p class="sr-only" role="status">{{ empty ? 'Geen resultaten' : flat.length ? `${flat.length} resultaten` : '' }}</p>
  </div>
</template>

<style scoped>
.search { position: relative; width: min(22rem, 34vw); }
.field { display: flex; align-items: center; gap: .6rem; height: 2.9rem; padding: 0 .9rem; border: 1px solid #2f2b35; border-radius: .8rem; background: #0d0b10; color: var(--text-muted); transition: border-color .15s ease, box-shadow .15s ease; }
.field:hover { border-color: #443c52; }
.field:focus-within { border-color: var(--electric-accent); box-shadow: 0 0 0 3px rgba(157, 92, 255, .18); }
.field :deep(svg) { flex: none; width: 1.05rem; height: 1.05rem; }
input { flex: 1; min-width: 0; height: 100%; padding: 0; border: 0; background: none; color: var(--text); font: inherit; font-size: .92rem; outline: none; box-shadow: none; }
input::-webkit-search-cancel-button { appearance: none; }
kbd { padding: .1rem .45rem; border: 1px solid #332e39; border-radius: .4rem; color: var(--text-subtle); font: inherit; font-size: .72rem; font-weight: 700; white-space: nowrap; }
.spinner { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

.panel { position: absolute; z-index: var(--z-overlay); top: calc(100% + .45rem); right: 0; left: 0; min-width: min(26rem, 90vw); max-height: min(28rem, 70vh); overflow-y: auto; padding: .4rem; border: 1px solid #332e39; border-radius: .9rem; background: #131118; box-shadow: 0 1.2rem 3rem rgba(0, 0, 0, .55); }
.group + .group { margin-top: .25rem; padding-top: .25rem; border-top: 1px solid #231f29; }
.group-label { margin: 0; padding: .4rem .6rem .25rem; color: var(--text-subtle); font-size: .7rem; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
.option { display: flex; align-items: center; gap: .75rem; min-height: 2.9rem; padding: .45rem .6rem; border-radius: .65rem; color: inherit; text-decoration: none; }
.option.active { background: #1e1828; }
.option-icon { flex: none; display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: .55rem; background: #1c1428; color: #a66cff; }
.option-icon :deep(svg) { width: 1rem; height: 1rem; }
.option-copy { min-width: 0; display: grid; gap: .1rem; }
.option-copy strong, .option-copy span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.option-copy strong { font-size: .9rem; }
.option-copy span { color: var(--text-muted); font-size: .78rem; }
.hint { margin: 0; padding: .9rem .7rem; color: var(--text-muted); font-size: .88rem; }
.hint.danger { color: #fb8a9a; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
@media (max-width: 1180px) { .search { width: min(18rem, 30vw); } }
@media (max-width: 720px) {
  .search { width: 100%; order: -1; }
  .field { height: 3rem; }
  kbd { display: none; }
  .panel { min-width: 0; }
}
</style>
