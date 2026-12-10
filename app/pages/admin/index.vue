<script setup lang="ts">
import { nightDate } from '~~/shared/night-date'

definePageMeta({ layout: 'admin' })

const { user } = useUserSession()
const role = computed(() => user.value?.role)
const canManageGigs = computed(() => role.value === 'owner' || role.value === 'manager')
// Content editors have no gigs or money on their dashboard, only their own tools.
const seesBusiness = computed(() => role.value !== 'content_editor')
// DJs do not see invoices, so they get no money-owed card.
const seesInvoices = computed(() => role.value !== 'dj' && seesBusiness.value)
const seesFinance = computed(() => role.value === 'owner' || role.value === 'manager')
const canMakePosts = computed(() => role.value === 'owner' || role.value === 'content_editor')
const firstName = computed(() => user.value?.name?.trim().split(/\s+/)[0] || null)

const { data, status, refresh } = await useAdminDashboard({ immediate: seesBusiness.value })

const summary = computed(() => data.value?.summary)
const upcoming = computed(() => data.value?.upcoming.slice(0, 3) ?? [])

const trend = computed(() => data.value?.revenue.trendPercent ?? null)
const leadsWaiting = computed(() => summary.value?.leadsToAct ?? 0)

// The revenue card's period. The API sends eleven months back, this month and six ahead.
type Range = 'last6' | 'last12' | 'next6'
const ranges: Array<{ value: Range, label: string }> = [
  { value: 'last6', label: 'Laatste 6 maanden' },
  { value: 'last12', label: 'Laatste 12 maanden' },
  { value: 'next6', label: 'Komende 6 maanden' },
]
const range = ref<Range>('last6')
const chartMonths = computed(() => {
  const months = data.value?.revenue.months ?? []
  const current = months.findIndex(month => month.current)
  if (current < 0) return months
  if (range.value === 'last12') return months.slice(Math.max(0, current - 11), current + 1)
  if (range.value === 'next6') return months.slice(current, current + 7)
  return months.slice(Math.max(0, current - 5), current + 1)
})
const chartTotal = computed(() => chartMonths.value.reduce((sum, month) => sum + month.cents, 0))

function gigDay(value: string | Date | null) {
  return value ? dayOfMonth(nightDate(value)) : '—'
}
function gigMonth(value: string | Date | null) {
  return value ? monthShort(nightDate(value)).toLowerCase() : ''
}

// Keep the numbers fresh without a manual button: refetch every minute while the tab is visible.
let timer: ReturnType<typeof setInterval> | undefined
function refreshIfVisible() {
  if (!seesBusiness.value) return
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
    <header class="welcome">
      <div>
        <h1>Welkom terug<template v-if="firstName">, <span class="name">{{ firstName }}</span></template></h1>
        <p>{{ seesBusiness ? 'Overzicht van je boekingen, gigs en inkomsten.' : 'Je media, posts en website op één plek.' }}</p>
      </div>
      <NuxtLink v-if="canManageGigs" to="/admin/gigs?new=1" class="new-booking">
        <Icon name="lucide:plus" aria-hidden="true" />
        Nieuwe boeking
      </NuxtLink>
    </header>

    <template v-if="seesBusiness">
      <div v-if="status === 'pending' && !data" class="state">Dashboard laden…</div>

      <div v-else-if="!data" class="state" role="alert">
        Het dashboard kon niet worden geladen.
        <button type="button" class="retry" @click="() => refresh()">Opnieuw proberen</button>
      </div>

      <template v-else>
        <section class="kpis" :class="{ three: !seesInvoices }" aria-label="Kerncijfers">
          <AdminDashboardKpiCard
            label="Aankomende gigs"
            icon="lucide:calendar-days"
            to="/admin/gigs"
            :value="summary?.upcoming ?? 0"
            :trend="data.week.gigs ? 'up' : 'neutral'"
          >
            {{ data.week.gigs ? `${data.week.gigs} deze week` : 'Geen gigs deze week' }}
          </AdminDashboardKpiCard>

          <AdminDashboardKpiCard
            label="Omzet deze maand"
            icon="lucide:trending-up"
            :to="seesFinance ? '/admin/finance' : '/admin/gigs'"
            :value="formatEuro(summary?.bookedRevenueThisMonthCents ?? 0)"
            :trend="trend === null ? 'neutral' : trend >= 0 ? 'up' : 'down'"
          >
            <template v-if="trend !== null">{{ Math.abs(trend) }}% t.o.v. vorige maand</template>
            <template v-else>Geen omzet vorige maand</template>
          </AdminDashboardKpiCard>

          <AdminDashboardKpiCard
            label="Nieuwe aanvragen"
            icon="lucide:mail"
            to="/admin/gigs?status=lead"
            :value="summary?.leads ?? 0"
            :trend="leadsWaiting ? 'warn' : 'neutral'"
          >
            {{ leadsWaiting ? `${leadsWaiting} ${leadsWaiting === 1 ? 'wacht' : 'wachten'} op reactie` : 'Niets wacht op reactie' }}
          </AdminDashboardKpiCard>

          <AdminDashboardKpiCard
            v-if="seesInvoices"
            label="Openstaande facturen"
            icon="lucide:file-text"
            to="/admin/invoices"
            :value="summary?.unpaidInvoices ?? 0"
            :trend="summary?.overdueInvoices ? 'down' : 'neutral'"
          >
            {{ formatEuro(summary?.unpaidAmountCents ?? 0) }}<template v-if="summary?.overdueInvoices"> · {{ summary.overdueInvoices }} te laat</template>
          </AdminDashboardKpiCard>
        </section>

        <div class="panels">
          <section class="card glass gigs" aria-labelledby="upcoming-title">
            <header class="card-head">
              <h2 id="upcoming-title">Aankomende gigs</h2>
              <NuxtLink to="/admin/gigs" class="see-all">
                Bekijk alles
                <Icon name="lucide:chevron-right" aria-hidden="true" />
              </NuxtLink>
            </header>

            <ul v-if="upcoming.length" class="gig-list">
              <li v-for="gig in upcoming" :key="gig.id">
                <NuxtLink :to="`/admin/gigs/${gig.id}`" class="gig">
                  <span class="date-tile" aria-hidden="true">
                    <strong>{{ gigDay(gig.startsAt) }}</strong>
                    <span>{{ gigMonth(gig.startsAt) }}</span>
                  </span>
                  <span class="gig-copy">
                    <strong>{{ gig.title }}</strong>
                    <span v-if="gig.venueCity || gig.venueName" class="gig-place">
                      <Icon name="lucide:map-pin" aria-hidden="true" />
                      {{ gig.venueCity || gig.venueName }}
                    </span>
                    <span class="sr-only">{{ formatShortDate(gig.startsAt ? nightDate(gig.startsAt) : null) }}</span>
                  </span>
                  <span class="gig-time">{{ formatTimeRange(gig.startsAt, gig.endsAt) }}</span>
                </NuxtLink>
              </li>
            </ul>
            <div v-else class="empty">
              <Icon name="lucide:calendar-off" aria-hidden="true" />
              <p>Nog geen aankomende gigs.</p>
              <NuxtLink v-if="canManageGigs" to="/admin/gigs?new=1" class="see-all">Boeking toevoegen</NuxtLink>
            </div>
          </section>

          <div class="side">
            <section class="card glass revenue" aria-labelledby="revenue-title">
              <header class="card-head">
                <div>
                  <h2 id="revenue-title">Omzet</h2>
                  <p class="card-note">{{ formatEuro(chartTotal) }} geboekt{{ range === 'next6' ? ', inclusief deze maand' : '' }}</p>
                </div>
                <label class="range">
                  <span class="sr-only">Periode</span>
                  <select v-model="range">
                    <option v-for="option in ranges" :key="option.value" :value="option.value">{{ option.label }}</option>
                  </select>
                  <Icon name="lucide:chevron-down" aria-hidden="true" />
                </label>
              </header>
              <div class="chart-wrap">
                <AdminRevenueLineChart :months="chartMonths" />
              </div>
            </section>

            <NuxtLink v-if="canMakePosts" to="/admin/post-generator" class="promo glass">
              <span class="insta" aria-hidden="true"><Icon name="lucide:instagram" /></span>
              <span class="promo-copy">
                <strong>Instagram post genereren</strong>
                <span>Maak snel een post voor je volgende gig.</span>
              </span>
              <Icon class="promo-chevron" name="lucide:chevron-right" aria-hidden="true" />
            </NuxtLink>
          </div>
        </div>
      </template>
    </template>

    <div v-else class="editor-tools">
      <NuxtLink to="/admin/post-generator" class="promo glass">
        <span class="insta" aria-hidden="true"><Icon name="lucide:instagram" /></span>
        <span class="promo-copy">
          <strong>Instagram post genereren</strong>
          <span>Maak snel een post voor de volgende gig.</span>
        </span>
        <Icon class="promo-chevron" name="lucide:chevron-right" aria-hidden="true" />
      </NuxtLink>
      <NuxtLink to="/admin/media" class="promo glass">
        <span class="tool-icon" aria-hidden="true"><Icon name="lucide:images" /></span>
        <span class="promo-copy">
          <strong>Media</strong>
          <span>Foto's en video's van optredens beheren.</span>
        </span>
        <Icon class="promo-chevron" name="lucide:chevron-right" aria-hidden="true" />
      </NuxtLink>
      <NuxtLink to="/admin/social" class="promo glass">
        <span class="tool-icon" aria-hidden="true"><Icon name="lucide:share-2" /></span>
        <span class="promo-copy">
          <strong>Social</strong>
          <span>Geplande en gepubliceerde posts.</span>
        </span>
        <Icon class="promo-chevron" name="lucide:chevron-right" aria-hidden="true" />
      </NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.dashboard { display: grid; gap: 2rem; max-width: var(--admin-content-width); margin-inline: auto; }

.welcome { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 1rem 2rem; }
.welcome h1 { margin: 0; font-size: clamp(1.9rem, 3.2vw, 2.6rem); line-height: 1.1; letter-spacing: -.035em; }
.welcome .name { background: linear-gradient(100deg, #c084fc, #9d5cff 60%, #8b5cf6); -webkit-background-clip: text; background-clip: text; color: transparent; }
.welcome p { margin: .55rem 0 0; color: #bdb6c7; font-size: 1.05rem; }
.new-booking { display: inline-flex; align-items: center; justify-content: center; gap: .6rem; min-height: 3.25rem; padding: 0 1.5rem; border: 1px solid rgba(216, 180, 254, .35); border-radius: 1rem; background: linear-gradient(135deg, #a855f7, #7c3aed 55%, #6d28d9); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .28), 0 .75rem 2rem -.5rem rgba(124, 58, 237, .7); color: #fff; font-size: 1rem; font-weight: 800; text-decoration: none; transition: transform .15s ease, box-shadow .15s ease, filter .15s ease; }
.new-booking:hover { filter: brightness(1.08); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .32), 0 1rem 2.5rem -.5rem rgba(124, 58, 237, .85); }
.new-booking:active { transform: scale(.98); }
.new-booking :deep(svg) { width: 1.2rem; height: 1.2rem; }

.kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1rem; }
.kpis.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }

.panels { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); gap: 1.25rem; align-items: start; }
.side { display: grid; gap: 1.25rem; min-width: 0; }
.card { min-width: 0; padding: 1.6rem 1.75rem; border-radius: 1.5rem; }
.card-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1.25rem; }
.card-head h2 { margin: 0; font-size: 1.3rem; letter-spacing: -.02em; }
.card-note { margin: .2rem 0 0; color: var(--text-muted); font-size: .8rem; }
.see-all { display: inline-flex; align-items: center; gap: .3rem; min-height: 2.5rem; color: #cfc8d8; font-size: .95rem; text-decoration: none; transition: color .15s ease; }
.see-all:hover { color: #fff; }
.see-all :deep(svg) { width: 1.05rem; height: 1.05rem; }

.gig-list { margin: 0; padding: 0; list-style: none; }
.gig-list li + li { border-top: 1px solid rgba(255, 255, 255, .07); }
.gig { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 1.4rem; margin-inline: -.75rem; padding: 1.2rem .75rem; border-radius: 1rem; color: inherit; text-decoration: none; transition: background-color .15s ease; }
.gig:hover { background: rgba(255, 255, 255, .035); }
.gig:focus-visible { outline: 2px solid var(--electric-accent); outline-offset: -2px; }
.date-tile { display: grid; place-items: center; align-content: center; width: 4.6rem; height: 4.9rem; border: 1px solid rgba(255, 255, 255, .08); border-radius: 1rem; background: linear-gradient(160deg, rgba(255, 255, 255, .07), rgba(255, 255, 255, .02)); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .07); }
.date-tile strong { font-size: 1.7rem; line-height: 1.05; font-variant-numeric: tabular-nums; }
.date-tile span { color: var(--text-muted); font-size: .9rem; }
.gig-copy { min-width: 0; display: grid; gap: .35rem; }
.gig-copy strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 1.12rem; }
.gig-place { display: inline-flex; align-items: center; gap: .4rem; color: #bdb6c7; font-size: .95rem; }
.gig-place :deep(svg) { flex: none; width: 1.05rem; height: 1.05rem; }
.gig-time { color: #cfc8d8; font-size: 1rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
.empty { display: grid; justify-items: start; gap: .5rem; padding: 1rem 0 .5rem; color: var(--text-muted); }
.empty > :deep(svg) { width: 1.6rem; height: 1.6rem; color: #a66cff; }
.empty p { margin: 0; }

.revenue { padding-bottom: 1.4rem; }
.range { position: relative; display: inline-flex; align-items: center; }
.range select { appearance: none; min-height: 2.6rem; padding: 0 2.5rem 0 1rem; border: 1px solid rgba(255, 255, 255, .1); border-radius: .8rem; background: rgba(255, 255, 255, .04); color: var(--text); font-size: .9rem; cursor: pointer; }
.range select:hover { border-color: rgba(255, 255, 255, .2); }
.range select:focus-visible { outline: 2px solid var(--electric-accent); outline-offset: 2px; }
.range option { background: #16121c; color: var(--text); }
.range :deep(svg) { position: absolute; right: .8rem; width: 1rem; height: 1rem; color: var(--text-muted); pointer-events: none; }
.chart-wrap { height: 15rem; }

.promo { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 1.1rem; padding: 1.25rem 1.5rem; border-radius: 1.5rem; background: linear-gradient(100deg, rgba(255, 255, 255, .05), rgba(255, 255, 255, .015) 45%, rgba(147, 51, 234, .3)), rgba(18, 15, 24, .55); color: inherit; text-decoration: none; transition: transform .2s ease, box-shadow .2s ease; }
.promo:hover { transform: translateY(-2px); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .1), 0 1.5rem 3rem -1.5rem rgba(147, 51, 234, .6); }
.promo:focus-visible { outline: 2px solid var(--electric-accent); outline-offset: 3px; }
.insta, .tool-icon { display: grid; place-items: center; width: 3.4rem; height: 3.4rem; border-radius: 1rem; color: #fff; }
.insta { background: radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285aeb 90%); box-shadow: 0 .5rem 1.25rem -.3rem rgba(214, 36, 159, .55); }
.tool-icon { background: linear-gradient(150deg, rgba(157, 92, 255, .4), rgba(109, 40, 217, .2)); color: #e2d0ff; }
.insta :deep(svg), .tool-icon :deep(svg) { width: 1.7rem; height: 1.7rem; }
.promo-copy { min-width: 0; display: grid; gap: .25rem; }
.promo-copy strong { font-size: 1.08rem; }
.promo-copy span { color: #c9c2d2; font-size: .95rem; }
.promo-chevron { width: 1.3rem; height: 1.3rem; color: #d8d2e0; transition: transform .15s ease; }
.promo:hover .promo-chevron { transform: translateX(3px); }
.editor-tools { display: grid; grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr)); gap: 1.25rem; }

.state { padding: 3rem 0; color: var(--text-subtle); }
.retry { margin-left: .75rem; padding: .5rem .9rem; border: 1px solid #2f2b35; border-radius: .7rem; background: #0d0b10; color: var(--text); font: inherit; font-weight: 700; cursor: pointer; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

@media (prefers-reduced-motion: reduce) { .promo, .promo:hover { transition: none; transform: none; } }
@media (max-width: 1280px) {
  .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .kpis.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 1080px) {
  .panels { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 720px) {
  .dashboard { gap: 1.25rem; }
  .welcome p { font-size: .95rem; }
  .new-booking { flex: 1 1 100%; }
  .kpis, .kpis.three { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
  .card { padding: 1.15rem 1.1rem; border-radius: 1.2rem; }
  .gig { grid-template-columns: auto minmax(0, 1fr); gap: .9rem; padding: .95rem .75rem; }
  .gig-time { grid-column: 2; font-size: .88rem; color: var(--text-muted); }
  .date-tile { grid-row: span 2; width: 3.9rem; height: 4.2rem; }
  .date-tile strong { font-size: 1.4rem; }
  .gig-copy strong { font-size: 1rem; }
  .chart-wrap { height: 12.5rem; }
  .promo { padding: 1rem 1.1rem; border-radius: 1.2rem; }
}
@media (max-width: 420px) {
  .kpis, .kpis.three { grid-template-columns: minmax(0, 1fr); }
}
</style>
