<script setup lang="ts">
import { greeting } from '~~/shared/dashboard'

// Title, a one-line context and the actions that are always within reach.
defineProps<{
  name: string | null
  canCreate: boolean
  canSearch?: boolean
  refreshing: boolean
  updatedLabel: string
}>()
defineEmits<{ refresh: [] }>()

const now = new Date()
const dateLabel = now.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' })
const hello = greeting(now)
</script>

<template>
  <header class="dash-header">
    <div class="titles">
      <p class="hello">{{ hello }}<template v-if="name">, {{ name }}</template></p>
      <h1>Dashboard</h1>
      <p class="sub">Jouw NightLight overzicht · {{ dateLabel }}</p>
    </div>
    <div class="actions">
      <AdminDashboardSearch v-if="canSearch" />
      <button type="button" class="refresh" :aria-label="`Vernieuwen. ${updatedLabel}`" :title="updatedLabel || 'Vernieuwen'" @click="$emit('refresh')">
        <Icon name="lucide:refresh-cw" :class="{ spinning: refreshing }" aria-hidden="true" />
      </button>
      <NuxtLink v-if="canCreate" to="/admin/gigs?new=1" class="new-gig">
        <Icon name="lucide:plus" aria-hidden="true" />
        Nieuwe gig
      </NuxtLink>
    </div>
  </header>
</template>

<style scoped>
.dash-header { display: flex; align-items: flex-end; justify-content: space-between; gap: 1.5rem; margin-bottom: 1.75rem; }
.hello { margin: 0 0 .35rem; color: var(--text-muted); font-size: .92rem; font-weight: 600; }
h1 { margin: 0; font-size: clamp(2.2rem, 4vw, 3.3rem); line-height: 1; letter-spacing: -.04em; }
.sub { margin: .6rem 0 0; color: var(--text-subtle); font-size: .92rem; }
.actions { display: flex; align-items: center; gap: .65rem; }
.refresh { display: grid; place-items: center; width: 2.9rem; height: 2.9rem; padding: 0; border: 1px solid #2f2b35; border-radius: .8rem; background: #0d0b10; color: var(--text-muted); cursor: pointer; transition: border-color .15s ease, color .15s ease; }
.refresh:hover { border-color: #443c52; color: var(--text); }
.refresh :deep(svg) { width: 1.1rem; height: 1.1rem; }
.spinning { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.new-gig { display: inline-flex; align-items: center; justify-content: center; gap: .5rem; min-height: 2.9rem; padding: 0 1.2rem; border-radius: .8rem; background: var(--button-primary-bg); color: var(--button-primary-fg); font-size: .92rem; font-weight: 800; text-decoration: none; transition: transform .15s ease, box-shadow .15s ease; }
.new-gig:hover { box-shadow: 0 0 0 4px rgba(157, 92, 255, .22); }
.new-gig:active { transform: scale(.98); }
.new-gig :deep(svg) { width: 1.1rem; height: 1.1rem; }
@media (prefers-reduced-motion: reduce) { .spinning { animation: none; } }
@media (max-width: 720px) {
  .dash-header { flex-direction: column; align-items: stretch; gap: 1rem; margin-bottom: 1.1rem; }
  .actions { width: 100%; flex-wrap: wrap; }
  .new-gig { flex: 1; min-height: 3rem; }
  .refresh { width: 3rem; height: 3rem; }
}
</style>
