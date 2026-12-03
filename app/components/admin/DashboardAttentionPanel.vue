<script setup lang="ts">
import { attentionStatusLabels } from '~~/shared/dashboard'
import type { AttentionItem, AttentionKind } from '~~/shared/dashboard'

// "Aandacht nodig": only what needs an action, most urgent first. Three rows by default; the
// rest opens on request. With nothing to do it shrinks to a single calm line.
const props = withDefaults(defineProps<{
  items: AttentionItem[]
  /** Items the API did not send at all (beyond its cap), so the count stays honest. */
  extra?: number
  limit?: number
}>(), { extra: 0, limit: 3 })

const showAll = useDashboardSection('attention-all', false)

const visible = computed(() => showAll.value ? props.items : props.items.slice(0, props.limit))
const hiddenCount = computed(() => Math.max(0, props.items.length - props.limit))
const total = computed(() => props.items.length + props.extra)
const tone = computed(() => props.items.some(item => item.urgency === 'danger') ? 'danger' : props.items.some(item => item.urgency === 'warn') ? 'warn' : 'default')

const icons: Record<AttentionKind, string> = {
  invoice: 'lucide:receipt-text',
  contract: 'lucide:file-signature',
  lead: 'lucide:user-round-plus',
  setup: 'lucide:settings',
  system: 'lucide:triangle-alert',
}

function dateLabel(value: AttentionItem['meta']) {
  return value ? formatShortDate(value) : ''
}
</script>

<template>
  <div v-if="!items.length && !extra" class="all-done" role="status">
    <span class="done-icon"><Icon name="lucide:circle-check-big" aria-hidden="true" /></span>
    <div>
      <strong>Alles bijgewerkt</strong>
      <span>Er zijn geen openstaande acties.</span>
    </div>
  </div>

  <AdminDashboardSection
    v-else
    id="attention"
    title="Aandacht nodig"
    icon="lucide:zap"
    :tone="tone"
    default-open
  >
    <template #badge>{{ total }} {{ total === 1 ? 'actie' : 'acties' }}</template>
    <template v-if="hiddenCount" #actions>
      <button type="button" class="link-button header-action" :aria-expanded="showAll" @click="showAll = !showAll">
        {{ showAll ? 'Minder tonen' : 'Alles bekijken' }}
      </button>
    </template>

    <ul class="rows">
      <li v-for="item in visible" :key="item.id">
        <NuxtLink :to="item.href" class="row" :class="item.urgency">
          <span class="row-icon"><Icon :name="icons[item.kind]" aria-hidden="true" /></span>
          <span class="row-copy">
            <strong>{{ item.title }}</strong>
            <span>{{ item.description }}</span>
          </span>
          <span class="row-meta">
            <span class="status">{{ attentionStatusLabels[item.kind] }}</span>
            <span v-if="item.dueLabel || dateLabel(item.meta)" class="due">{{ item.dueLabel || dateLabel(item.meta) }}</span>
          </span>
          <Icon class="row-chevron" name="lucide:chevron-right" aria-hidden="true" />
        </NuxtLink>
      </li>
    </ul>

    <div v-if="hiddenCount || (showAll && extra)" class="more">
      <button v-if="hiddenCount" type="button" class="link-button" :aria-expanded="showAll" @click="showAll = !showAll">
        {{ showAll ? 'Minder tonen' : `+${hiddenCount + extra} overige ${hiddenCount + extra === 1 ? 'actie' : 'acties'}` }}
      </button>
      <NuxtLink v-if="showAll && extra" to="/admin/gigs" class="link-button">+{{ extra }} nog niet getoond · open Gigs</NuxtLink>
    </div>
  </AdminDashboardSection>
</template>

<style scoped>
.all-done { display: flex; align-items: center; gap: .9rem; padding: .9rem 1.1rem; border: 1px solid #1f3a2b; border-radius: 1rem; background: #0e1612; }
.done-icon { flex: none; display: grid; place-items: center; width: 2.4rem; height: 2.4rem; border-radius: .7rem; background: #12281c; color: #6ee7a0; }
.done-icon :deep(svg) { width: 1.2rem; height: 1.2rem; }
.all-done div > * { display: block; }
.all-done strong { font-size: .98rem; }
.all-done div > span { margin-top: .1rem; color: #8fb8a0; font-size: .84rem; }

.rows { margin: 0; padding: 0 .6rem; list-style: none; border-top: 1px solid #26212d; }
.rows li + li { border-top: 1px solid #211d27; }
.row { display: grid; grid-template-columns: 2.6rem minmax(0, 1fr) auto 1rem; align-items: center; gap: .9rem; min-height: 4.5rem; padding: .7rem .5rem; margin-inline: -.1rem; border-radius: .75rem; color: inherit; text-decoration: none; transition: background-color .15s ease; }
.row:hover { background: rgba(255, 255, 255, .03); }
.row:focus-visible { outline: 2px solid var(--electric-accent); outline-offset: -2px; }
.row-icon { display: grid; place-items: center; width: 2.6rem; height: 2.6rem; border-radius: .75rem; background: #1d1925; color: #b9a8d4; }
.row-icon :deep(svg) { width: 1.2rem; height: 1.2rem; }
.row.danger .row-icon { background: #2a1218; color: #fb8a9a; }
.row.warn .row-icon { background: #2a200c; color: #f5c065; }
.row-copy { min-width: 0; display: grid; gap: .15rem; }
.row-copy strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .94rem; }
.row-copy span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-muted); font-size: .82rem; }
.row-meta { display: grid; justify-items: end; gap: .25rem; }
.status { padding: .2rem .65rem; border-radius: .5rem; background: #1d1925; color: #d4cbe0; font-size: .74rem; font-weight: 700; white-space: nowrap; }
.row.danger .status { background: #2a1218; color: #fb8a9a; }
.row.warn .status { background: #2a200c; color: #f5c065; }
.due { color: var(--text-subtle); font-size: .74rem; white-space: nowrap; }
.row-chevron { width: 1rem; height: 1rem; color: #8f879c; transition: transform .15s ease; }
.row:hover .row-chevron { transform: translateX(2px); color: var(--text); }

.more { display: flex; flex-wrap: wrap; gap: .25rem 1.25rem; padding: .25rem 1.1rem .8rem; }
.link-button { display: inline-flex; align-items: center; min-height: 2.75rem; padding: 0 .25rem; border: 0; background: none; color: #b88cff; font: inherit; font-size: .84rem; font-weight: 800; text-decoration: none; cursor: pointer; transition: color .15s ease; }
.link-button:hover { color: #e0ccff; }
.link-button:focus-visible { outline: 2px solid var(--electric-accent); border-radius: .4rem; }

@media (max-width: 720px) {
  /* On a phone the "+N overige" line under the list does the same job. */
  .header-action { display: none; }
  .rows { padding-inline: .35rem; }
  .row { grid-template-columns: 2.4rem minmax(0, 1fr) 1rem; gap: .7rem; min-height: 4.25rem; }
  .row-icon { width: 2.4rem; height: 2.4rem; }
  /* Status and deadline move under the description so the title keeps its width. */
  .row-meta { grid-column: 2; grid-row: 2; display: flex; justify-items: unset; align-items: center; gap: .6rem; }
  .row-copy { grid-column: 2; grid-row: 1; }
  .row-icon { grid-row: 1 / span 2; }
  .row-chevron { grid-column: 3; grid-row: 1 / span 2; }
}
</style>
