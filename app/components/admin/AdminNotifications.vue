<script setup lang="ts">
import { attentionStatusLabels, buildAttention } from '~~/shared/dashboard'
import type { AttentionItem, AttentionKind } from '~~/shared/dashboard'

// The bell in the top bar: everything that needs an action (late invoices, unsigned contracts,
// leads waiting for an answer, failed sends and missing setup), most urgent first. It reads the
// dashboard numbers, so it shows the same list the dashboard used to show as "Aandacht nodig".
const { user } = useUserSession()
const route = useRoute()
const enabled = computed(() => Boolean(user.value?.role) && user.value?.role !== 'content_editor')

const { data, refresh } = useAdminDashboard({ lazy: true, server: false, immediate: enabled.value })

const items = computed<AttentionItem[]>(() => data.value
  ? buildAttention({
      attention: data.value.attention,
      overdueInvoices: data.value.summary.overdueInvoices,
      overdueAmountCents: data.value.summary.overdueAmountCents,
      system: data.value.system,
    })
  : [])
// The API caps the list it sends, so the count comes from its total.
const extra = computed(() => Math.max(0, (data.value?.summary.attention ?? 0) - (data.value?.attention.length ?? 0)))
// The server renders the bar before the page has loaded the numbers, so the count only appears
// once mounted; otherwise hydration would disagree about the dot.
const mounted = ref(false)
const total = computed(() => mounted.value ? items.value.length + extra.value : 0)
const urgent = computed(() => items.value.some(item => item.urgency === 'danger'))

const icons: Record<AttentionKind, string> = {
  invoice: 'lucide:receipt-text',
  contract: 'lucide:file-signature',
  lead: 'lucide:user-round-plus',
  setup: 'lucide:settings',
  system: 'lucide:triangle-alert',
}

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const button = ref<HTMLButtonElement | null>(null)

function toggle() {
  open.value = !open.value
  if (open.value) refreshIfStale()
}
function close(focusButton = false) {
  open.value = false
  if (focusButton) button.value?.focus()
}
function refreshIfStale() {
  if (!enabled.value) return
  const age = Date.now() - new Date(data.value?.generatedAt ?? 0).getTime()
  if (age > 60_000) void refresh()
}

// Moving to another page closes the panel and keeps the count reasonably fresh.
watch(() => route.fullPath, () => { open.value = false; refreshIfStale() })

function onPointerDown(event: Event) {
  if (open.value && root.value && !root.value.contains(event.target as Node)) close()
}
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) { event.stopPropagation(); close(true) }
}
onMounted(() => {
  mounted.value = true
  document.addEventListener('pointerdown', onPointerDown)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown))

const label = computed(() => total.value
  ? `Meldingen: ${total.value} ${total.value === 1 ? 'actie' : 'acties'} open`
  : 'Meldingen: niets open')
</script>

<template>
  <div v-if="enabled" ref="root" class="notifications" @keydown="onKeydown">
    <button
      ref="button"
      type="button"
      class="bell"
      :aria-label="label"
      :aria-expanded="open"
      aria-controls="admin-notifications-panel"
      @click="toggle"
    >
      <Icon name="lucide:bell" aria-hidden="true" />
      <span v-if="total" class="dot" :class="{ urgent }" aria-hidden="true" />
    </button>

    <div v-if="open" id="admin-notifications-panel" class="panel glass" role="region" aria-label="Meldingen">
      <header class="panel-head">
        <strong>Aandacht nodig</strong>
        <span v-if="total" class="count">{{ total }} {{ total === 1 ? 'actie' : 'acties' }}</span>
      </header>

      <div v-if="!items.length && !extra" class="empty">
        <Icon name="lucide:circle-check-big" aria-hidden="true" />
        <div>
          <strong>Alles bijgewerkt</strong>
          <span>Er zijn geen openstaande acties.</span>
        </div>
      </div>

      <ul v-else class="rows">
        <li v-for="item in items" :key="item.id">
          <NuxtLink :to="item.href" class="row" :class="item.urgency" @click="close()">
            <span class="row-icon"><Icon :name="icons[item.kind]" aria-hidden="true" /></span>
            <span class="row-copy">
              <strong>{{ item.title }}</strong>
              <span>{{ item.description }}</span>
            </span>
            <span class="row-meta">
              <span class="status">{{ attentionStatusLabels[item.kind] }}</span>
              <span v-if="item.dueLabel" class="due">{{ item.dueLabel }}</span>
            </span>
          </NuxtLink>
        </li>
      </ul>
      <NuxtLink v-if="extra" to="/admin/gigs" class="more" @click="close()">+{{ extra }} nog niet getoond · open Gigs</NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.notifications { position: relative; }
.bell { position: relative; display: grid; place-items: center; width: 2.9rem; height: 2.9rem; padding: 0; border: 1px solid rgba(255, 255, 255, .08); border-radius: .9rem; background: rgba(255, 255, 255, .035); color: #d8d2e0; cursor: pointer; transition: border-color .15s ease, background-color .15s ease, color .15s ease; }
.bell:hover, .bell[aria-expanded="true"] { border-color: rgba(157, 92, 255, .45); background: rgba(157, 92, 255, .1); color: #fff; }
.bell :deep(svg) { width: 1.2rem; height: 1.2rem; }
.dot { position: absolute; top: .55rem; right: .6rem; width: .55rem; height: .55rem; border-radius: 999px; background: #c084fc; box-shadow: 0 0 0 2px #0d0b11, 0 0 .6rem rgba(192, 132, 252, .8); }
.dot.urgent { background: #fb7185; box-shadow: 0 0 0 2px #0d0b11, 0 0 .6rem rgba(251, 113, 133, .7); }

.panel { position: absolute; z-index: var(--z-overlay); top: calc(100% + .6rem); right: 0; width: min(26rem, calc(100vw - 2rem)); max-height: min(32rem, 75vh); overflow-y: auto; padding: .5rem; border-radius: 1.1rem; background: linear-gradient(155deg, rgba(255, 255, 255, .07), rgba(255, 255, 255, .02)), rgba(19, 16, 25, .985); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .09), 0 1.5rem 3.5rem rgba(0, 0, 0, .6); }
.panel-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: .55rem .65rem .65rem; }
.panel-head strong { font-size: .98rem; }
.count { padding: .15rem .6rem; border-radius: 999px; background: rgba(157, 92, 255, .18); color: #d6bcff; font-size: .74rem; font-weight: 800; }
.empty { display: flex; align-items: center; gap: .8rem; padding: .75rem .65rem 1rem; }
.empty > :deep(svg) { flex: none; width: 1.4rem; height: 1.4rem; color: #6ee7a0; }
.empty div > * { display: block; }
.empty strong { font-size: .92rem; }
.empty span { margin-top: .1rem; color: var(--text-muted); font-size: .82rem; }
.rows { margin: 0; padding: 0; list-style: none; }
.row { display: grid; grid-template-columns: 2.3rem minmax(0, 1fr) auto; align-items: center; gap: .75rem; padding: .6rem .6rem; border-radius: .8rem; color: inherit; text-decoration: none; transition: background-color .15s ease; }
.row:hover { background: rgba(255, 255, 255, .05); }
.row:focus-visible { outline: 2px solid var(--electric-accent); outline-offset: -2px; }
.row-icon { display: grid; place-items: center; width: 2.3rem; height: 2.3rem; border-radius: .7rem; background: rgba(157, 92, 255, .14); color: #c4a6ff; }
.row-icon :deep(svg) { width: 1.05rem; height: 1.05rem; }
.row.danger .row-icon { background: rgba(251, 138, 154, .12); color: #fb8a9a; }
.row.warn .row-icon { background: rgba(245, 192, 101, .12); color: #f5c065; }
.row-copy { min-width: 0; display: grid; gap: .1rem; }
.row-copy strong, .row-copy span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row-copy strong { font-size: .88rem; }
.row-copy span { color: var(--text-muted); font-size: .78rem; }
.row-meta { display: grid; justify-items: end; gap: .2rem; }
.status { padding: .12rem .5rem; border-radius: .45rem; background: rgba(255, 255, 255, .06); color: #d4cbe0; font-size: .7rem; font-weight: 700; white-space: nowrap; }
.row.danger .status { background: rgba(251, 138, 154, .12); color: #fb8a9a; }
.row.warn .status { background: rgba(245, 192, 101, .12); color: #f5c065; }
.due { color: var(--text-subtle); font-size: .7rem; white-space: nowrap; }
.more { display: block; padding: .6rem .65rem .4rem; color: #b88cff; font-size: .82rem; font-weight: 800; text-decoration: none; }
.more:hover { color: #e0ccff; }
@media (max-width: 820px) {
  .bell { width: 2.75rem; height: 2.75rem; }
  .panel { position: fixed; top: 4rem; right: .75rem; left: .75rem; width: auto; }
}
</style>
