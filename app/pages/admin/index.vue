<script setup lang="ts">
import type { RevenueMonth, Urgency } from '~~/shared/dashboard'

definePageMeta({ layout: 'admin' })

const { user } = useUserSession()
const canManageGigs = computed(() => user.value?.role === 'owner' || user.value?.role === 'manager')
const canSeeFinance = computed(() => canManageGigs.value)

type InvoiceState = 'none' | 'open' | 'overdue' | 'paid'

type DashboardData = {
  summary: {
    bookedRevenueThisMonthCents: number
    attention: number
  }
  upcoming: Array<{
    id: string
    title: string
    startsAt: string | Date | null
    endsAt: string | Date | null
    venueName: string | null
    clientName: string | null
    countdown: string | null
    urgency: Urgency
  }>
  attention: Array<{
    id: string
    kind: 'invoice' | 'contract' | 'lead'
    title: string
    description: string
    dueLabel: string | null
    urgency: Urgency
    href: string
  }>
  nextGigChecklist: {
    contractSigned: boolean
    questionnaireSubmitted: boolean
    invoice: InvoiceState | null
  } | null
  revenue: {
    months: RevenueMonth[]
    trendPercent: number | null
  }
  generatedAt: string
  system: {
    issues: number
    warnings: Array<{ label: string, to: string }>
  }
}

const { data, status, refresh } = await useFetch<DashboardData>('/api/admin/dashboard')

const nextGig = computed(() => data.value?.upcoming[0] ?? null)
const systemIssues = computed(() => data.value?.system.issues ?? 0)
const systemWarnings = computed(() => data.value?.system.warnings ?? [])

// Keep the numbers fresh without a manual button: refetch when the tab is visible and the data is a minute old.
let timer: ReturnType<typeof setInterval> | undefined
function refreshIfVisible() {
  if (document.visibilityState === 'visible' && Date.now() - new Date(data.value?.generatedAt ?? 0).getTime() > 60_000) {
    void refresh()
  }
}
onMounted(() => {
  timer = setInterval(refreshIfVisible, 30_000)
  document.addEventListener('visibilitychange', refreshIfVisible)
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
  document.removeEventListener('visibilitychange', refreshIfVisible)
})

const attentionShown = computed(() => (data.value?.attention ?? []).slice(0, 3))
const attentionHidden = computed(() => Math.max(0, (data.value?.summary.attention ?? 0) - attentionShown.value.length))

const trendLabel = computed(() => {
  const trend = data.value?.revenue.trendPercent
  if (trend === null || trend === undefined) return null
  return `${trend > 0 ? '+' : ''}${trend}% t.o.v. vorige maand`
})

const checklist = computed(() => {
  const list = data.value?.nextGigChecklist
  if (!list) return []
  const items = [
    { key: 'contract', label: 'Contract', done: list.contractSigned },
    { key: 'questionnaire', label: 'Vragenlijst', done: list.questionnaireSubmitted },
  ]
  if (list.invoice) items.push({ key: 'invoice', label: 'Factuur', done: list.invoice === 'paid' })
  return items
})

function asDate(value: string | Date | null) {
  return value ? new Date(value) : null
}

function whenLabel(start: string | Date | null, end: string | Date | null) {
  const from = asDate(start)
  if (!from) return 'Datum niet ingesteld'
  const day = from.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' })
  const time = (value: Date) => value.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })
  const to = asDate(end)
  return `${day} · ${time(from)}${to ? ` – ${time(to)}` : ''}`
}

function formatCurrency(cents: number) {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(cents / 100)
}

useSeoMeta({
  title: 'Dashboard — DJ NightLight',
  robots: 'noindex, nofollow',
})
</script>

<template>
  <div class="dashboard">
    <header class="page-header">
      <h1>Dashboard</h1>
      <div class="actions">
        <NuxtLink v-if="systemIssues > 0" to="/admin/settings/system" class="system-status">
          <span class="status-dot" aria-hidden="true" />
          {{ systemIssues }} {{ systemIssues === 1 ? 'probleem' : 'problemen' }}
        </NuxtLink>
        <NuxtLink v-if="canManageGigs" to="/admin/gigs?new=1" class="primary">
          <Icon name="lucide:plus" aria-hidden="true" />
          Nieuwe gig
        </NuxtLink>
      </div>
    </header>

    <div v-if="status === 'pending' && !data" class="state">Dashboard laden…</div>

    <template v-else>
      <section class="block" aria-labelledby="next-gig-title">
        <h2 id="next-gig-title">Volgende gig</h2>
        <NuxtLink v-if="nextGig" :to="`/admin/gigs/${nextGig.id}`" class="next-gig">
          <div class="next-main">
            <strong>{{ nextGig.title }}</strong>
            <span>{{ whenLabel(nextGig.startsAt, nextGig.endsAt) }}</span>
            <span v-if="nextGig.clientName || nextGig.venueName" class="subtle">
              {{ [nextGig.clientName, nextGig.venueName && nextGig.venueName !== nextGig.title ? nextGig.venueName : null].filter(Boolean).join(' · ') }}
            </span>
          </div>
          <div class="next-side">
            <span v-if="nextGig.countdown" class="countdown" :class="nextGig.urgency">{{ nextGig.countdown }}</span>
            <ul v-if="checklist.length" class="checklist" aria-label="Voorbereiding volgende gig">
              <li v-for="item in checklist" :key="item.key" :class="{ done: item.done }">
                <Icon :name="item.done ? 'lucide:circle-check' : 'lucide:circle'" aria-hidden="true" />
                {{ item.label }}
                <span class="sr-only">{{ item.done ? 'gereed' : 'nog open' }}</span>
              </li>
            </ul>
          </div>
        </NuxtLink>
        <p v-else class="empty">Nog geen aankomende gig gepland.</p>
      </section>

      <section id="attention" class="block" aria-labelledby="attention-title">
        <h2 id="attention-title">Aandacht nodig</h2>

        <ul v-if="attentionShown.length || systemWarnings.length" class="rows">
          <li v-for="warning in systemWarnings" :key="warning.label">
            <NuxtLink :to="warning.to" class="row">
              <span class="dot warn" aria-hidden="true" />
              <span class="row-copy"><strong>{{ warning.label }}</strong></span>
              <span class="row-action">Instellen</span>
            </NuxtLink>
          </li>
          <li v-for="item in attentionShown" :key="item.id">
            <NuxtLink :to="item.href" class="row">
              <span class="dot" :class="item.urgency" aria-hidden="true" />
              <span class="row-copy">
                <strong>{{ item.title }}</strong>
                <small>{{ item.description }}</small>
              </span>
              <span v-if="item.dueLabel" class="row-action">{{ item.dueLabel }}</span>
              <Icon class="chevron" name="lucide:chevron-right" aria-hidden="true" />
            </NuxtLink>
          </li>
        </ul>
        <p v-else class="empty">Alles bijgewerkt. Geen urgente actiepunten.</p>

        <NuxtLink v-if="attentionHidden" to="/admin/gigs" class="more">
          + nog {{ attentionHidden }} {{ attentionHidden === 1 ? 'actiepunt' : 'actiepunten' }}
        </NuxtLink>
      </section>

      <section v-if="canSeeFinance" class="block" aria-labelledby="finance-title">
        <div class="block-head">
          <h2 id="finance-title">Financieel overzicht</h2>
          <NuxtLink to="/admin/finance">Financiën <Icon name="lucide:arrow-right" aria-hidden="true" /></NuxtLink>
        </div>
        <div class="finance">
          <div class="finance-figure">
            <span class="subtle">Omzet deze maand</span>
            <strong>{{ formatCurrency(data?.summary.bookedRevenueThisMonthCents ?? 0) }}</strong>
            <span v-if="trendLabel" class="trend" :class="(data?.revenue.trendPercent ?? 0) >= 0 ? 'ok' : 'warn'">{{ trendLabel }}</span>
          </div>
          <AdminRevenueChart :months="data?.revenue.months ?? []" />
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.dashboard { max-width: 900px; margin-inline: auto; display: grid; gap: 2rem; }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.page-header h1 { margin: 0; font-size: clamp(2rem, 4vw, 2.8rem); line-height: 1; letter-spacing: -.04em; }
.actions { display: flex; align-items: center; gap: .65rem; }
.actions a { display: inline-flex; align-items: center; gap: .45rem; min-height: 2.75rem; border-radius: .72rem; padding: 0 1rem; text-decoration: none; font-weight: 700; font-size: .85rem; }
.actions a :deep(svg) { width: 1rem; height: 1rem; }
.primary { background: var(--button-primary-bg); color: var(--button-primary-fg); }
.system-status { border: 1px solid #4d2931; background: #160e11; color: #f0a5b0; }
.status-dot { width: .55rem; height: .55rem; border-radius: 50%; background: var(--status-danger); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.state { padding: 3rem 0; color: #8f8998; }

.block { display: grid; gap: .8rem; }
.block h2 { margin: 0; color: #a59cad; font-size: .78rem; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; }
.block-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.block-head a, .more { display: inline-flex; align-items: center; gap: .35rem; min-height: 2.75rem; color: #b45cff; font-size: .82rem; font-weight: 700; text-decoration: none; }
.block-head a :deep(svg) { width: .9rem; height: .9rem; }
.empty { margin: 0; color: #8f8998; font-size: .9rem; }
.subtle { color: #8f8998; font-size: .85rem; }

.next-gig { display: flex; justify-content: space-between; gap: 1.5rem; padding: 1.2rem 1.3rem; border: 1px solid var(--border); border-radius: .9rem; background: var(--surface-card); color: inherit; text-decoration: none; }
.next-gig:hover { border-color: #3c334a; }
.next-main { display: grid; gap: .3rem; min-width: 0; }
.next-main strong { font-size: 1.25rem; letter-spacing: -.02em; }
.next-main span { font-size: .9rem; color: #cfc8d8; }
.next-main .subtle { color: #8f8998; }
.next-side { display: grid; justify-items: end; align-content: space-between; gap: .8rem; }
.countdown { padding: .15rem .6rem; border-radius: 999px; background: #1b1624; color: #cdbbea; font-size: .75rem; font-weight: 800; white-space: nowrap; }
.countdown.danger { background: #2a1218; color: #fb8a9a; }
.countdown.warn { background: #2a200c; color: #f5c065; }
.checklist { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .3rem 1rem; margin: 0; padding: 0; list-style: none; }
.checklist li { display: inline-flex; align-items: center; gap: .35rem; color: #9a91a6; font-size: .8rem; }
.checklist li :deep(svg) { width: .95rem; height: .95rem; }
.checklist li.done { color: #6ee7a0; }

.rows { margin: 0; padding: 0; list-style: none; border-top: 1px solid var(--border); }
.rows li { border-bottom: 1px solid var(--border); }
.row { display: grid; grid-template-columns: .6rem minmax(0, 1fr) auto auto; align-items: center; gap: .9rem; min-height: 3.6rem; padding: .5rem .2rem; color: inherit; text-decoration: none; }
.row:hover { background: rgba(255, 255, 255, .02); }
.row-copy { display: grid; gap: .15rem; min-width: 0; }
.row-copy strong { font-size: .9rem; font-weight: 650; }
.row-copy small { overflow: hidden; color: #8f8998; font-size: .78rem; text-overflow: ellipsis; white-space: nowrap; }
.row-action { color: #a59cad; font-size: .8rem; white-space: nowrap; }
.chevron { width: 1rem; height: 1rem; color: #7d7589; }
.dot { width: .55rem; height: .55rem; border-radius: 50%; background: #4a4455; }
.dot.danger { background: var(--status-danger); }
.dot.warn { background: var(--status-warn); }

.finance { display: grid; gap: 1rem; padding: 1.2rem 1.3rem; border: 1px solid var(--border); border-radius: .9rem; background: var(--surface-card); }
.finance-figure { display: flex; flex-wrap: wrap; align-items: baseline; gap: .3rem .9rem; }
.finance-figure strong { font-size: 1.9rem; letter-spacing: -.03em; }
.trend { font-size: .8rem; font-weight: 700; }
.trend.ok { color: #6ee7a0; }
.trend.warn { color: #f5c065; }

@media (max-width: 780px) {
  .dashboard { gap: 1.6rem; }
  .page-header { flex-direction: column; align-items: stretch; }
  .actions { width: 100%; }
  .actions .primary { flex: 1; justify-content: center; min-height: 3rem; }
  .next-gig { flex-direction: column; gap: 1rem; padding: 1rem; }
  .next-side { justify-items: start; }
  .checklist { justify-content: flex-start; }
  .row { gap: .7rem; }
  .finance { padding: 1rem; }
}
</style>
