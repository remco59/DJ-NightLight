<script setup lang="ts">
import type { DashboardGig } from '~~/shared/dashboard'

// "Komende gigs": a compact list of the next three, expandable to what the API sent, with a link
// to the full agenda for the rest.
const props = withDefaults(defineProps<{
  gigs: DashboardGig[]
  /** All upcoming booked gigs, which can be more than `gigs` holds. */
  total: number
  canCreate: boolean
  limit?: number
}>(), { limit: 3 })

const showAll = useDashboardSection('upcoming-all', false)
const visible = computed(() => showAll.value ? props.gigs : props.gigs.slice(0, props.limit))
const hiddenCount = computed(() => Math.max(0, props.gigs.length - props.limit))
const beyond = computed(() => Math.max(0, props.total - props.gigs.length))
</script>

<template>
  <AdminDashboardSection id="upcoming" title="Komende gigs" icon="lucide:calendar-days" :collapsible="false">
    <template #actions>
      <NuxtLink to="/admin/calendar" class="link-button">
        Volledige agenda <Icon name="lucide:arrow-right" aria-hidden="true" />
      </NuxtLink>
    </template>

    <div v-if="!gigs.length" class="empty">
      <span class="empty-icon"><Icon name="lucide:moon-star" aria-hidden="true" /></span>
      <strong>Geen komende gigs</strong>
      <span>Nieuw geboekte gigs verschijnen hier vanzelf.</span>
      <NuxtLink v-if="canCreate" to="/admin/gigs?new=1" class="empty-action">
        <Icon name="lucide:plus" aria-hidden="true" /> Gig toevoegen
      </NuxtLink>
    </div>

    <template v-else>
      <ul class="rows">
        <li v-for="gig in visible" :key="gig.id">
          <NuxtLink :to="`/admin/gigs/${gig.id}`" class="row" :class="gig.urgency">
            <span class="date" :aria-label="formatShortDate(gig.startsAt)">
              <span>{{ weekdayShort(gig.startsAt) }}</span>
              <strong>{{ dayOfMonth(gig.startsAt) }} {{ monthShort(gig.startsAt) }}</strong>
            </span>
            <span class="copy">
              <strong>{{ gig.title }}</strong>
              <span class="time"><Icon name="lucide:clock-3" aria-hidden="true" />{{ formatTimeRange(gig.startsAt, gig.endsAt) }}<template v-if="gig.countdown"> · {{ gig.countdown }}</template></span>
            </span>
            <span class="chip" :class="gigStatusChip(gig).tone">{{ gigStatusChip(gig).label }}</span>
            <Icon class="row-chevron" name="lucide:chevron-right" aria-hidden="true" />
          </NuxtLink>
        </li>
      </ul>

      <div v-if="hiddenCount || beyond" class="more">
        <button v-if="hiddenCount" type="button" class="link-button" :aria-expanded="showAll" @click="showAll = !showAll">
          {{ showAll ? 'Minder tonen' : `Toon nog ${hiddenCount} ${hiddenCount === 1 ? 'gig' : 'gigs'}` }}
        </button>
        <NuxtLink v-if="beyond && (showAll || !hiddenCount)" to="/admin/calendar" class="link-button">
          +{{ beyond }} later in de agenda
        </NuxtLink>
      </div>
    </template>
  </AdminDashboardSection>
</template>

<style scoped>
.rows { margin: 0; padding: 0 .6rem; list-style: none; border-top: 1px solid #26212d; }
.rows li + li { border-top: 1px solid #211d27; }
.row { display: grid; grid-template-columns: 3.6rem minmax(0, 1fr) auto 1rem; align-items: center; gap: .9rem; min-height: 4.5rem; padding: .7rem .5rem; border-radius: .75rem; color: inherit; text-decoration: none; transition: background-color .15s ease; }
.row:hover { background: rgba(255, 255, 255, .03); }
.row:focus-visible { outline: 2px solid var(--electric-accent); outline-offset: -2px; }
.date { display: grid; place-items: center; align-content: center; gap: .05rem; min-height: 3.1rem; border: 1px solid #2e2840; border-radius: .7rem; background: #17121f; text-align: center; }
.date span { color: var(--text-muted); font-size: .68rem; font-weight: 800; letter-spacing: .06em; }
.date strong { font-size: .82rem; line-height: 1.15; }
.copy { min-width: 0; display: grid; gap: .2rem; }
.copy strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .94rem; }
.time { display: inline-flex; align-items: center; gap: .4rem; color: var(--text-muted); font-size: .82rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.time :deep(svg) { flex: none; width: .9rem; height: .9rem; }
.chip { padding: .22rem .7rem; border-radius: 999px; background: #1d1925; color: #d4cbe0; font-size: .74rem; font-weight: 700; white-space: nowrap; }
.chip.ok { background: #10261a; color: #6ee7a0; }
.chip.warn { background: #2a200c; color: #f5c065; }
.chip.danger { background: #2a1218; color: #fb8a9a; }
.chip.muted { background: #1a171f; color: var(--text-muted); }
.row-chevron { width: 1rem; height: 1rem; color: #8f879c; transition: transform .15s ease; }
.row:hover .row-chevron { transform: translateX(2px); color: var(--text); }

.more { display: flex; flex-wrap: wrap; gap: .25rem 1.25rem; padding: .25rem 1.1rem .8rem; }
.link-button { display: inline-flex; align-items: center; gap: .35rem; min-height: 2.75rem; padding: 0 .25rem; border: 0; background: none; color: #b88cff; font: inherit; font-size: .84rem; font-weight: 800; text-decoration: none; white-space: nowrap; cursor: pointer; transition: color .15s ease; }
.link-button:hover { color: #e0ccff; }
.link-button:focus-visible { outline: 2px solid var(--electric-accent); border-radius: .4rem; }
.link-button :deep(svg) { width: .9rem; height: .9rem; }

.empty { display: grid; justify-items: start; gap: .35rem; padding: 1.4rem 1.25rem 1.5rem; border-top: 1px solid #26212d; color: var(--text-muted); font-size: .88rem; }
.empty strong { color: var(--text); font-size: 1rem; }
.empty-icon { display: grid; place-items: center; width: 2.4rem; height: 2.4rem; margin-bottom: .35rem; border-radius: .7rem; background: #1c1428; color: #a66cff; }
.empty-icon :deep(svg) { width: 1.2rem; height: 1.2rem; }
.empty-action { display: inline-flex; align-items: center; gap: .45rem; min-height: 2.75rem; margin-top: .6rem; padding: 0 1rem; border: 1px solid #3a2f52; border-radius: .75rem; background: #17121f; color: #e0ccff; font-weight: 800; text-decoration: none; transition: border-color .15s ease, background-color .15s ease; }
.empty-action:hover { border-color: #5b4a8a; background: #1d1629; }
.empty-action :deep(svg) { width: 1rem; height: 1rem; }

@media (max-width: 720px) {
  .rows { padding-inline: .35rem; }
  .row { grid-template-columns: 3.3rem minmax(0, 1fr) 1rem; gap: .7rem; }
  .date { grid-row: 1 / span 2; }
  .copy { grid-column: 2; grid-row: 1; }
  .chip { grid-column: 2; grid-row: 2; justify-self: start; }
  .row-chevron { grid-column: 3; grid-row: 1 / span 2; }
}
</style>
