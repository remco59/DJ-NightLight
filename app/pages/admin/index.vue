<script setup lang="ts">
import { buildAttention } from '~~/shared/dashboard'
import type { AttentionItem, DashboardGig, DashboardSummary, DashboardSystem, RevenueMonth } from '~~/shared/dashboard'
import type { PopoverGig } from '~~/shared/calendar'

definePageMeta({ layout: 'admin' })

const { user } = useUserSession()
const canManageGigs = computed(() => user.value?.role === 'owner' || user.value?.role === 'manager')
// DJs do not see invoices, so they get no money-owed card or number.
const seesInvoices = computed(() => user.value?.role !== 'dj')
const firstName = computed(() => user.value?.name?.trim().split(/\s+/)[0] || null)

type DashboardData = {
  summary: DashboardSummary
  upcoming: DashboardGig[]
  attention: AttentionItem[]
  week: { gigs: number, bookedRevenueCents: number, invoicesDue: number, contractsOpen: number }
  nextGigChecklist: { contractSigned: boolean, questionnaireSubmitted: boolean, invoice: DashboardGig['invoice'] | null } | null
  revenue: { months: RevenueMonth[], previousMonthCents: number, trendPercent: number | null }
  calendarGigs: PopoverGig[]
  generatedAt: string
  system: DashboardSystem
}

const { data, status, refresh } = await useFetch<DashboardData>('/api/admin/dashboard')

const nextGig = computed(() => data.value?.upcoming[0] ?? null)
const attentionItems = computed(() => data.value
  ? buildAttention({
      attention: data.value.attention,
      overdueInvoices: data.value.summary.overdueInvoices,
      overdueAmountCents: data.value.summary.overdueAmountCents,
      system: data.value.system,
    })
  : [])
// Actions the API counted but did not send (it caps the list), so "+N overige" stays truthful.
const attentionExtra = computed(() => Math.max(0, (data.value?.summary.attention ?? 0) - (data.value?.attention.length ?? 0)))

const unpaidCents = computed(() => data.value?.summary.unpaidAmountCents ?? 0)
const unpaidCount = computed(() => data.value?.summary.unpaidInvoices ?? 0)
const overdueCount = computed(() => data.value?.summary.overdueInvoices ?? 0)
const overdueCents = computed(() => data.value?.summary.overdueAmountCents ?? 0)
const revenueCents = computed(() => data.value?.summary.bookedRevenueThisMonthCents ?? 0)
const trend = computed(() => data.value?.revenue.trendPercent ?? null)

// Last six months of booked revenue as a tiny bar sketch on the revenue card.
const sparkBars = computed(() => {
  const months = (data.value?.revenue.months ?? []).filter(month => !month.future).slice(-6)
  const max = Math.max(...months.map(month => month.cents), 0)
  return months.map(month => ({ key: month.key, current: month.current, height: max ? Math.max(8, Math.round((month.cents / max) * 100)) : 8 }))
})
const hasSpark = computed(() => sparkBars.value.some(bar => bar.height > 8))

// Keep the numbers fresh without a manual button: refetch every minute while the tab is visible.
const nowTick = ref(Date.now())
const updatedLabel = computed(() => {
  if (!data.value?.generatedAt) return ''
  const minutes = Math.floor((nowTick.value - new Date(data.value.generatedAt).getTime()) / 60_000)
  if (minutes < 1) return 'Zojuist bijgewerkt'
  return `Bijgewerkt ${minutes} min geleden`
})
let timer: ReturnType<typeof setInterval> | undefined
function refreshIfVisible() {
  nowTick.value = Date.now()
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

useSeoMeta({
  title: 'Dashboard — DJ NightLight',
  robots: 'noindex, nofollow',
})
</script>

<template>
  <div class="dashboard">
    <AdminDashboardHeader
      :name="firstName"
      :can-create="canManageGigs"
      :can-search="user?.role !== 'content_editor'"
      :refreshing="status === 'pending'"
      :updated-label="updatedLabel"
      @refresh="() => refresh()"
    />

    <div v-if="status === 'pending' && !data" class="state">Dashboard laden…</div>

    <div v-else-if="!data" class="state" role="alert">
      Het dashboard kon niet worden geladen.
      <button type="button" class="retry" @click="() => refresh()">Opnieuw proberen</button>
    </div>

    <template v-else>
      <section class="kpis" :class="{ two: !seesInvoices }" aria-label="Kerncijfers">
        <AdminDashboardKpiCard
          label="Volgende gig"
          icon="lucide:calendar-days"
          :to="nextGig ? `/admin/gigs/${nextGig.id}` : '/admin/gigs'"
          featured
        >
          <template v-if="nextGig">
            <strong class="kpi-title">{{ nextGig.title }}</strong>
            <span class="kpi-detail">
              <Icon name="lucide:calendar" aria-hidden="true" />
              {{ formatShortDate(nextGig.startsAt) }} · {{ formatTimeRange(nextGig.startsAt, nextGig.endsAt) }}
            </span>
            <span v-if="nextGig.countdown" class="pill" :class="nextGig.urgency">{{ nextGig.countdown }}</span>
          </template>
          <template v-else>
            <strong class="kpi-title">Niets gepland</strong>
            <span class="kpi-detail">Nog geen aankomende gig</span>
          </template>
        </AdminDashboardKpiCard>

        <AdminDashboardKpiCard
          v-if="seesInvoices"
          label="Openstaand"
          icon="lucide:receipt-text"
          to="/admin/invoices"
          :tone="overdueCents > 0 ? 'danger' : 'default'"
        >
          <strong class="kpi-value">{{ formatEuro(unpaidCents) }}</strong>
          <span v-if="overdueCount > 0 && overdueCount === unpaidCount" class="kpi-detail danger">{{ unpaidCount === 1 ? 'Factuur is' : `${unpaidCount} facturen zijn` }} te laat</span>
          <span v-else-if="overdueCount > 0" class="kpi-detail danger">{{ formatEuro(overdueCents) }} te laat</span>
          <span v-else-if="unpaidCount > 0" class="kpi-detail">{{ unpaidCount }} {{ unpaidCount === 1 ? 'factuur' : 'facturen' }}</span>
          <span v-else class="kpi-detail">Alles betaald</span>
        </AdminDashboardKpiCard>

        <AdminDashboardKpiCard label="Omzet deze maand" icon="lucide:chart-no-axes-combined" to="/admin/calendar">
          <strong class="kpi-value">{{ formatEuro(revenueCents) }}</strong>
          <span v-if="trend !== null" class="pill" :class="trend >= 0 ? 'ok' : 'warn'">
            <Icon :name="trend >= 0 ? 'lucide:arrow-up' : 'lucide:arrow-down'" aria-hidden="true" />{{ Math.abs(trend) }}% t.o.v. vorige maand
          </span>
          <span v-else class="kpi-detail">{{ revenueCents > 0 ? 'Geboekte gigs' : 'Nog niets geboekt' }}</span>
          <template v-if="hasSpark" #aside>
            <span class="spark" aria-hidden="true">
              <span v-for="bar in sparkBars" :key="bar.key" :class="{ current: bar.current }" :style="{ height: `${bar.height}%` }" />
            </span>
          </template>
        </AdminDashboardKpiCard>
      </section>

      <div class="main-grid" :class="{ split: attentionItems.length || attentionExtra }">
        <AdminDashboardAttentionPanel :items="attentionItems" :extra="attentionExtra" />
        <AdminDashboardUpcomingGigs :gigs="data.upcoming" :total="data.summary.upcoming" :can-create="canManageGigs" />
      </div>

      <AdminDashboardFinancialOverview
        :months="data.revenue.months"
        :revenue-cents="revenueCents"
        :outstanding-cents="seesInvoices ? unpaidCents : null"
      />
      <AdminDashboardAgendaPreview :gigs="data.calendarGigs" />
    </template>
  </div>
</template>

<style scoped>
.dashboard { display: grid; gap: 1rem; max-width: 1540px; margin-inline: auto; }
.dashboard > :deep(.dash-header) { margin-bottom: .75rem; }

.kpis { display: grid; grid-template-columns: 1.3fr 1fr 1.3fr; gap: 1rem; }
.kpis.two { grid-template-columns: 1.3fr 1fr; }
.kpi-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 1.2rem; letter-spacing: -.02em; }
.kpi-value { font-size: 2rem; line-height: 1; letter-spacing: -.04em; }
.kpi-detail { display: inline-flex; align-items: center; gap: .4rem; min-width: 0; color: var(--text-muted); font-size: .84rem; }
.kpi-detail :deep(svg) { flex: none; width: .95rem; height: .95rem; }
.kpi-detail.danger { color: #fb8a9a; font-weight: 700; }
.pill { display: inline-flex; align-items: center; gap: .3rem; width: max-content; padding: .2rem .65rem; border-radius: 999px; background: #1d1925; color: #d4cbe0; font-size: .74rem; font-weight: 800; white-space: nowrap; }
.pill :deep(svg) { width: .8rem; height: .8rem; }
.pill.ok { background: #10261a; color: #6ee7a0; }
.pill.warn { background: #2a200c; color: #f5c065; }
.pill.danger { background: #2a1218; color: #fb8a9a; }
.spark { display: flex; align-items: flex-end; gap: .25rem; width: 5.5rem; height: 2.75rem; }
.spark span { flex: 1; min-height: 3px; border-radius: 3px 3px 0 0; background: #3a2d5c; }
.spark span.current { background: linear-gradient(180deg, #b45cff, #7c3aed); }

.main-grid { display: grid; gap: 1rem; align-items: start; }
.main-grid.split { grid-template-columns: minmax(0, 1.15fr) minmax(0, .85fr); }

.state { padding: 3rem 0; color: var(--text-subtle); }
.retry { margin-left: .75rem; padding: .5rem .9rem; border: 1px solid #2f2b35; border-radius: .7rem; background: #0d0b10; color: var(--text); font: inherit; font-weight: 700; cursor: pointer; }

@media (max-width: 1180px) {
  .kpis, .kpis.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .kpis > :first-child { grid-column: 1 / -1; }
  .main-grid.split { grid-template-columns: 1fr; }
}
@media (max-width: 720px) {
  .dashboard { gap: .75rem; }
  .kpis, .kpis.two { grid-template-columns: 1fr; gap: .6rem; }
  .kpi-value { font-size: 1.7rem; }
  .spark { display: none; }
}
</style>
