<script setup lang="ts">
import type { Urgency } from '~~/shared/dashboard'

definePageMeta({ layout: 'admin' })

const { user } = useUserSession()
const canManageGigs = computed(() => user.value?.role === 'owner' || user.value?.role === 'manager')

type InvoiceState = 'none' | 'open' | 'overdue' | 'paid'

type DashboardData = {
  summary: {
    upcoming: number
    leads: number
    leadsToAct: number
    unpaidInvoices: number
    unpaidAmountCents: number
    overdueInvoices: number
    overdueAmountCents: number
    bookedRevenueThisMonthCents: number
    attention: number
  }
  upcoming: Array<{
    id: string
    title: string
    eventType: string | null
    startsAt: string | Date | null
    endsAt: string | Date | null
    venueName: string | null
    clientName: string | null
    feeCents: number
    daysUntil: number | null
    countdown: string | null
    contractSigned: boolean
    invoice: InvoiceState
    urgency: Urgency
  }>
  attention: Array<{
    id: string
    kind: 'invoice' | 'contract' | 'lead'
    title: string
    description: string
    meta: string | Date | null
    metaLabel: string
    dueLabel: string | null
    urgency: Urgency
    href: string
  }>
  nextGigChecklist: {
    contractSigned: boolean
    questionnaireSubmitted: boolean
    invoice: InvoiceState | null
  } | null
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
const systemState = computed(() => systemIssues.value > 0 ? 'problem' : systemWarnings.value.length ? 'warning' : 'ok')
const systemShort = computed(() => systemState.value === 'problem'
  ? `${systemIssues.value} ${systemIssues.value === 1 ? 'probleem' : 'problemen'}`
  : systemState.value === 'warning' ? 'Instellen' : 'Alles actief')
const systemLabel = computed(() => systemState.value === 'problem'
  ? `${systemIssues.value} ${systemIssues.value === 1 ? 'systeemprobleem' : 'systeemproblemen'}`
  : systemState.value === 'warning' ? 'Instellingen nodig' : 'Alles actief')

// Keep the numbers fresh without a manual button: refetch when the tab becomes visible again or every minute.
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
const overdueCount = computed(() => data.value?.summary.overdueInvoices ?? 0)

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

function dayOfMonth(value: string | Date | null) {
  return asDate(value)?.getDate() ?? '—'
}

function weekday(value: string | Date | null) {
  return asDate(value)?.toLocaleDateString('nl-NL', { weekday: 'short' }).replace('.', '').toUpperCase() ?? ''
}

function shortMonth(value: string | Date | null) {
  return asDate(value)?.toLocaleDateString('nl-NL', { month: 'short' }).replace('.', '').toUpperCase() ?? ''
}

function formatTime(value: string | Date | null) {
  return asDate(value)?.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }) ?? '—'
}

function formatRange(start: string | Date | null, end: string | Date | null) {
  if (!start) return 'Tijd niet ingesteld'
  return `${formatTime(start)}${end ? ` – ${formatTime(end)}` : ''}`
}

function formatCurrency(cents: number) {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(cents / 100)
}

function formatMeta(value: string | Date | null) {
  const date = asDate(value)
  if (!date) return ''
  return date.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })
}

function attentionIcon(kind: DashboardData['attention'][number]['kind']) {
  if (kind === 'invoice') return 'lucide:receipt-text'
  if (kind === 'contract') return 'lucide:file-signature'
  return 'lucide:user-round-plus'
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
        <NuxtLink
          v-if="systemState === 'problem'"
          to="/admin/settings/system"
          class="system-status"
          :class="systemState"
        >
          <span class="status-dot" aria-hidden="true" />
          <span class="label-long">{{ systemLabel }}</span>
          <span class="label-short" :aria-label="systemLabel">{{ systemShort }}</span>
        </NuxtLink>
        <NuxtLink v-if="canManageGigs" to="/admin/gigs?new=1" class="with-icon primary">
          <Icon name="lucide:plus" aria-hidden="true" />
          Nieuwe gig
        </NuxtLink>
      </div>
    </header>

    <div v-if="status === 'pending' && !data" class="state">Dashboard laden…</div>

    <template v-else>
      <section class="summary-grid" aria-label="Dashboardstatistieken">
        <NuxtLink class="summary-card next-gig" :to="nextGig ? `/admin/gigs/${nextGig.id}` : '/admin/gigs'">
          <span class="summary-icon"><Icon name="lucide:calendar-days" /></span>
          <div class="summary-body">
            <div class="summary-label">
              <span>Volgende gig</span>
              <Icon name="lucide:chevron-right" aria-hidden="true" />
            </div>
            <template v-if="nextGig">
              <div class="next-gig-content">
                <div class="date-tile">
                  <span>{{ weekday(nextGig.startsAt) }}</span>
                  <strong>{{ dayOfMonth(nextGig.startsAt) }}</strong>
                  <span>{{ shortMonth(nextGig.startsAt) }}</span>
                </div>
                <div class="next-copy">
                  <strong class="truncate">{{ nextGig.title }}</strong>
                  <span class="with-icon muted"><Icon name="lucide:clock-3" />{{ formatRange(nextGig.startsAt, nextGig.endsAt) }}</span>
                  <span v-if="nextGig.countdown" class="countdown" :class="nextGig.urgency">{{ nextGig.countdown }}</span>
                </div>
              </div>
              <ul v-if="checklist.length" class="checklist" aria-label="Voorbereiding volgende gig">
                <li v-for="item in checklist" :key="item.key" :class="{ done: item.done }">
                  <Icon :name="item.done ? 'lucide:circle-check' : 'lucide:circle'" aria-hidden="true" />
                  {{ item.label }}
                  <span class="sr-only">{{ item.done ? 'gereed' : 'nog open' }}</span>
                </li>
              </ul>
            </template>
            <div v-else class="summary-empty">Nog geen aankomende gig gepland.</div>
          </div>
        </NuxtLink>

        <NuxtLink class="summary-card kpi" to="/admin/gigs?status=lead">
          <span class="summary-icon"><Icon name="lucide:users-round" /></span>
          <div class="summary-body">
            <div class="summary-label"><span>Open leads</span><Icon name="lucide:chevron-right" /></div>
            <strong class="summary-value">{{ data?.summary.leads ?? 0 }}</strong>
            <span class="summary-detail"><span class="detail-long">{{ (data?.summary.leadsToAct ?? 0) > 0 ? `${data?.summary.leadsToAct} ${data?.summary.leadsToAct === 1 ? 'aanvraag wacht' : 'aanvragen wachten'} op jou` : (data?.summary.leads ?? 0) > 0 ? 'Alle aanvragen zijn opgepakt' : 'Geen aanvragen om op te volgen' }}</span><span class="detail-short">{{ (data?.summary.leadsToAct ?? 0) > 0 ? 'Opvolging nodig' : (data?.summary.leads ?? 0) > 0 ? 'Opgepakt' : 'Geen aanvragen' }}</span></span>
          </div>
        </NuxtLink>

        <NuxtLink class="summary-card kpi" to="/admin/invoices">
          <span class="summary-icon"><Icon name="lucide:file-text" /></span>
          <div class="summary-body">
            <div class="summary-label"><span>Openstaand</span><Icon name="lucide:chevron-right" /></div>
            <strong class="summary-value">{{ formatCurrency(data?.summary.unpaidAmountCents ?? 0) }}</strong>
            <span class="summary-detail">{{ data?.summary.unpaidInvoices ?? 0 }} {{ (data?.summary.unpaidInvoices ?? 0) === 1 ? 'factuur' : 'facturen' }} niet betaald</span>
            <span v-if="overdueCount" class="summary-flag danger">{{ formatCurrency(data?.summary.overdueAmountCents ?? 0) }} te laat ({{ overdueCount }})</span>
          </div>
        </NuxtLink>

      </section>

      <section class="dashboard-grid">
        <div id="attention" class="panel attention-panel">
          <div class="panel-heading">
            <div class="heading-title">
              <span class="heading-icon"><Icon name="lucide:square-pen" /></span>
              <h2>Aandacht nodig</h2>
            </div>
            <NuxtLink to="/admin/gigs">Alles bekijken <Icon name="lucide:arrow-right" /></NuxtLink>
          </div>

          <ul v-if="systemWarnings.length" class="setup-warnings">
            <li v-for="warning in systemWarnings" :key="warning.label">
              <Icon name="lucide:triangle-alert" aria-hidden="true" />
              <span>{{ warning.label }}</span>
              <NuxtLink :to="warning.to">Instellen</NuxtLink>
            </li>
          </ul>

          <div v-if="!data?.attention.length && !systemWarnings.length" class="empty compact">
            <Icon name="lucide:circle-check-big" />
            <div>
              <strong>Alles bijgewerkt.</strong>
              <span>Er zijn momenteel geen urgente actiepunten.</span>
            </div>
          </div>

          <div v-else-if="data?.attention.length" class="attention-list">
            <NuxtLink
              v-for="item in attentionShown"
              :key="item.id"
              :to="item.href"
              class="attention-row"
              :class="item.urgency"
            >
              <div class="attention-icon" :class="item.kind">
                <Icon :name="attentionIcon(item.kind)" />
              </div>
              <div class="attention-copy">
                <strong>{{ item.title }}</strong>
                <span>{{ item.description }}</span>
              </div>
              <span v-if="formatMeta(item.meta)" class="attention-meta">
                <small>{{ item.metaLabel }}</small>
                <Icon name="lucide:calendar-days" aria-hidden="true" />{{ formatMeta(item.meta) }}
              </span>
              <span v-if="item.dueLabel" class="attention-due">{{ item.dueLabel }}</span>
              <Icon class="row-chevron" name="lucide:chevron-right" />
            </NuxtLink>
            <NuxtLink v-if="attentionHidden" to="/admin/gigs" class="attention-more">
              + nog {{ attentionHidden }} {{ attentionHidden === 1 ? 'actiepunt' : 'actiepunten' }}
            </NuxtLink>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.dashboard { max-width: 1540px; margin-inline: auto; }
.page-header { display:flex; align-items:center; justify-content:space-between; gap:1.5rem; margin-bottom:1.5rem; }
.page-header h1 { margin:0; font-size:clamp(2.35rem,4vw,3.7rem); line-height:1; letter-spacing:-.04em; }
.actions { display:flex; align-items:center; gap:.65rem; }
.actions a,.actions button { min-height:42px; border-radius:.72rem; padding:.68rem .9rem; text-decoration:none; font-weight:700; font-size:.82rem; }
.primary { background:var(--button-primary-bg); color:var(--button-primary-fg); }
.secondary { border:1px solid #2f2b35; background:#0d0b10; color:#d0c9d8; cursor:pointer; }
.with-icon { display:inline-flex; align-items:center; gap:.45rem; }
.with-icon :deep(svg) { width:1rem; height:1rem; }
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
.system-status { display:inline-flex; align-items:center; gap:.55rem; border:1px solid #27342e; background:#0d1210; color:#a7c9b5; }
.system-status.problem { border-color:#4d2931; background:#160e11; color:#f0a5b0; }
.status-dot { width:.58rem; height:.58rem; border-radius:50%; background:var(--status-ok); box-shadow:0 0 11px rgba(34,197,94,.55); }
.system-status.problem .status-dot { background:var(--status-danger); box-shadow:0 0 11px rgba(239,68,68,.5); }
.system-status.warning { border-color:#4a3d22; background:#15120b; color:#f2cf8a; }
.system-status.warning .status-dot { background:var(--status-warn); box-shadow:0 0 11px rgba(245,158,11,.45); }
.setup-warnings { display:grid; margin:0; padding:0 1rem; list-style:none; }
.setup-warnings li { display:grid; grid-template-columns:1rem minmax(0,1fr) auto; align-items:center; gap:.7rem; min-height:3.25rem; border-bottom:1px solid var(--border); color:#d9cfae; font-size:.84rem; line-height:1.4; }
.setup-warnings svg { color:#f5b544; }
.setup-warnings a { display:inline-flex; align-items:center; min-height:2.75rem; padding:0 .25rem; color:#ffe2a8; font-weight:700; white-space:nowrap; }

.summary-grid { display:grid; grid-template-columns:1.6fr repeat(2,1fr); gap:.85rem; }
.summary-card { min-width:0; min-height:132px; display:grid; grid-template-columns:48px minmax(0,1fr); gap:1rem; padding:1rem 1.05rem; border:1px solid #292530; border-radius:.9rem; background:linear-gradient(145deg,var(--surface-card),#0d0b10); color:inherit; text-decoration:none; }
.summary-card:hover { border-color:#3c334a; background:#121017; }
.summary-icon,.heading-icon { display:grid; place-items:center; width:46px; height:46px; border-radius:.7rem; background:#211439; color:#a66cff; }
.summary-icon :deep(svg),.heading-icon :deep(svg) { width:1.25rem; height:1.25rem; }
.summary-body { min-width:0; }
.summary-label { display:flex; align-items:center; justify-content:space-between; gap:.75rem; color:#e4deea; font-size:.82rem; font-weight:800; }
.summary-label :deep(svg) { width:1rem; height:1rem; color:#b9a8d4; }
.summary-value { display:block; margin-top:1rem; font-size:2rem; line-height:1; letter-spacing:-.04em; }
.summary-detail { display:block; margin-top:.55rem; color:#8a8296; font-size:.76rem; }
.summary-flag { display:inline-block; margin-top:.45rem; padding:.18rem .55rem; border-radius:999px; font-size:.7rem; font-weight:800; }
.summary-flag.danger { background:#2a1218; color:#fb8a9a; }
.summary-flag.ok { background:#10261a; color:#6ee7a0; }
.summary-flag.warn { background:#2a200c; color:#f5c065; }
.next-gig-content { display:grid; grid-template-columns:56px minmax(0,1fr); gap:.8rem; margin-top:.65rem; align-items:center; }
.date-tile { display:grid; place-items:center; align-content:center; min-height:62px; border:1px solid #2e2840; border-radius:.72rem; background:#1b1624; }
.date-tile strong { font-size:1.3rem; line-height:1.05; }
.date-tile span { color:#aaa0bb; font-size:.75rem; font-weight:800; letter-spacing:.05em; }
.next-copy { min-width:0; display:grid; gap:.35rem; align-content:center; justify-items:start; }
.next-copy > strong { max-width:100%; font-size:.92rem; }
.muted { color:#a59cad; font-size:.74rem; }
.countdown { padding:.14rem .55rem; border-radius:999px; background:#1b1624; color:#cdbbea; font-size:.7rem; font-weight:800; }
.countdown.danger { background:#2a1218; color:#fb8a9a; }
.countdown.warn { background:#2a200c; color:#f5c065; }
.checklist { display:flex; flex-wrap:wrap; gap:.3rem .9rem; margin:.8rem 0 0; padding:0; list-style:none; }
.checklist li { display:inline-flex; align-items:center; gap:.35rem; color:#9a91a6; font-size:.72rem; font-weight:700; }
.checklist li :deep(svg) { width:.9rem; height:.9rem; }
.checklist li.done { color:#6ee7a0; }
.summary-empty { margin-top:1rem; color:var(--text-subtle); font-size:.8rem; }
.truncate { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

.dashboard-grid { display:grid; grid-template-columns:minmax(0,1fr); gap:.85rem; margin-top:.85rem; }
.panel { overflow:hidden; border:1px solid #292530; border-radius:.9rem; background:var(--surface-card); }
.panel-heading { display:flex; align-items:center; justify-content:space-between; gap:1rem; min-height:64px; padding:.85rem 1rem; border-bottom:1px solid #26212d; }
.heading-title { display:flex; align-items:center; gap:.75rem; min-width:0; }
.heading-icon { width:38px; height:38px; border-radius:.62rem; }
.heading-icon :deep(svg) { width:1.08rem; height:1.08rem; }
.panel-heading h2 { margin:0; font-size:1.12rem; }
.panel-heading a { display:inline-flex; align-items:center; min-height:2.75rem; gap:.35rem; color:#b45cff; font-size:.76rem; text-decoration:none; font-weight:800; white-space:nowrap; }
.panel-heading a :deep(svg) { width:.9rem; }

.attention-list { padding:0 1rem; }
.attention-row { display:grid; grid-template-columns:42px minmax(0,1fr) auto 18px; gap:.8rem; align-items:center; min-height:66px; padding:.55rem .25rem .55rem .6rem; border-bottom:1px solid var(--border); border-left:3px solid transparent; color:inherit; text-decoration:none; }
.attention-row.danger { border-left-color:var(--status-danger); }
.attention-row.warn { border-left-color:var(--status-warn); }
.attention-row:hover { background:rgba(255,255,255,.012); }
.attention-icon { display:grid; place-items:center; width:38px; height:38px; border-radius:.7rem; background:#26131b; color:#fb7185; }
.attention-icon.contract { background:#26131b; color:#fb7185; }
.attention-icon.lead { background:#2a1b0d; color:#fbbf24; }
.attention-copy { min-width:0; }
.attention-copy strong,.attention-copy span { display:block; }
.attention-copy strong { font-size:.84rem; }
.attention-copy span { margin-top:.18rem; color:#9a91a6; font-size:.74rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.attention-meta { display:inline-flex; align-items:center; gap:.4rem; color:#9f96ac; font-size:.7rem; white-space:nowrap; }
.attention-meta small { color:#aaa2b8; font-size:.66rem; font-weight:800; text-transform:uppercase; letter-spacing:.04em; }
.attention-meta :deep(svg) { width:.95rem; height:.95rem; }
.attention-more { display:flex; align-items:center; min-height:2.75rem; padding:0 .6rem; color:#b45cff; font-size:.76rem; font-weight:800; text-decoration:none; }
.row-chevron { width:1rem; height:1rem; color:#c3b5d4; }



.label-short,.detail-short,.attention-due { display:none; }

.empty { display:grid; gap:.3rem; padding:2rem 1.2rem; color:#aaa3b4; }
.empty span { color:var(--text-subtle); }
.empty.compact { grid-template-columns:auto 1fr; align-items:center; padding:1.4rem 1.2rem; }
.empty.compact :deep(svg) { width:1.4rem; height:1.4rem; color:#34d399; }
.empty.compact.calm :deep(svg) { color:#a66cff; }
.state { padding:3rem 0; color:#8f8998; }

@media (max-width: 1180px) {
  .summary-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .summary-card.next-gig { grid-column:1 / -1; }
}
@media (max-width: 780px) {
  /* Phone: a focused overview. Status row, hero gig, one KPI strip, three-item lists. */
  .page-header { align-items:stretch; flex-direction:column; gap:.85rem; margin-bottom:.85rem; }
  .page-header h1 { font-size:2.6rem; }
  .actions { width:100%; }
  .actions .system-status { display:none; }
  .actions .primary { flex:1; justify-content:center; min-height:48px; font-size:.95rem; border-radius:.85rem; }

  .summary-grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:.55rem; }
  .summary-card.next-gig { position:relative; grid-column:1 / -1; min-height:0; display:block; padding:.9rem; background:radial-gradient(120% 120% at 100% 0%,rgba(137,79,255,.22),transparent 60%),linear-gradient(145deg,var(--surface-card),#0d0b10); border-color:#3a2d55; }
  .summary-card.next-gig .summary-icon { position:absolute; left:.9rem; top:.9rem; width:40px; height:40px; }
  .summary-card.next-gig .summary-label { min-height:40px; padding-left:3.25rem; font-size:1.05rem; }
  .next-gig-content { grid-template-columns:64px minmax(0,1fr); margin-top:.7rem; }
  .date-tile { min-height:68px; }
  .date-tile strong { font-size:1.6rem; }
  .date-tile span { font-size:.8rem; }
  .next-copy > strong { font-size:1.1rem; }
  .next-copy .muted { font-size:.9rem; }
  .countdown { font-size:.82rem; padding:.2rem .65rem; }
  .checklist { gap:.4rem .9rem; margin-top:.75rem; }
  .checklist li { min-height:1.75rem; font-size:.86rem; }
  .checklist li :deep(svg) { width:1.15rem; height:1.15rem; }

  .summary-card.kpi { min-height:0; grid-template-columns:1fr; gap:0; padding:.7rem .7rem .75rem; border-radius:.85rem; }
  .summary-card.kpi .summary-icon,.summary-card.kpi .summary-label :deep(svg) { display:none; }
  .summary-card.kpi .summary-label { font-size:.8rem; font-weight:700; color:#cfc8d8; line-height:1.2; min-height:2.4em; align-items:flex-start; }
  .summary-card.kpi .summary-value { margin-top:.3rem; font-size:1.55rem; }
  .summary-card.kpi .summary-detail { margin-top:.35rem; font-size:.8rem; line-height:1.3; }
  .summary-card.kpi .summary-flag { margin-top:.35rem; padding:0; background:none; font-size:.78rem; }
  .detail-long { display:none; }
  .detail-short { display:inline; }
  .summary-card.kpi .summary-flag.danger { display:none; }

  .dashboard-grid { margin-top:.55rem; }

  .panel-heading { min-height:56px; padding:.6rem .85rem; }
  .panel-heading h2 { font-size:1.05rem; }
  .panel-heading a { font-size:.85rem; }
  .heading-icon { width:36px; height:36px; }

  .attention-list { padding-inline:.6rem; padding-bottom:.4rem; }
  .attention-more { display:none; }
  .attention-row { grid-template-columns:36px minmax(0,1fr) auto 14px; gap:.55rem; min-height:60px; padding:.5rem .3rem .5rem .5rem; }
  .attention-icon { width:36px; height:36px; }
  .attention-meta { display:none; }
  .attention-due { display:block; color:#a59cad; font-size:.8rem; white-space:nowrap; }
  .attention-copy strong { font-size:.95rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .attention-copy span { font-size:.8rem; }
  .setup-warnings { padding-inline:.6rem; }


  }
</style>
