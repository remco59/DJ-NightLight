<script setup lang="ts">
// One headline number on the dashboard. The whole card is a link to where the number comes from.
defineProps<{
  label: string
  to: string
  icon: string
  /** A little more presence for the card that answers "what is next?". */
  featured?: boolean
  tone?: 'default' | 'warn' | 'danger'
}>()
</script>

<template>
  <NuxtLink :to="to" class="kpi" :class="[{ featured }, `tone-${tone ?? 'default'}`]">
    <span class="kpi-icon"><Icon :name="icon" aria-hidden="true" /></span>
    <div class="kpi-body">
      <span class="kpi-label">{{ label }}</span>
      <slot />
    </div>
    <div v-if="$slots.aside" class="kpi-aside"><slot name="aside" /></div>
  </NuxtLink>
</template>

<style scoped>
.kpi { min-width: 0; display: flex; align-items: center; gap: 1rem; min-height: 6.75rem; padding: 1.1rem 1.25rem; border: 1px solid #292530; border-radius: 1rem; background: var(--surface-card); color: inherit; text-decoration: none; transition: border-color .15s ease, background-color .15s ease, transform .15s ease; }
.kpi:hover { border-color: #3c334a; background: #130f19; }
.kpi:focus-visible { outline: 2px solid var(--electric-accent); outline-offset: 2px; }
.kpi:active { transform: scale(.995); }
.kpi.featured { border-color: #352a4d; background: radial-gradient(120% 140% at 0% 0%, rgba(137, 79, 255, .16), transparent 62%), var(--surface-card); }
.kpi.featured:hover { border-color: #4a3b6b; }
.kpi-icon { flex: none; display: grid; place-items: center; width: 3rem; height: 3rem; border-radius: .85rem; background: #1c1428; color: #a66cff; }
.kpi-icon :deep(svg) { width: 1.35rem; height: 1.35rem; }
.tone-warn .kpi-icon { background: #2a200c; color: #f5c065; }
.tone-danger .kpi-icon { background: #2a1218; color: #fb8a9a; }
.kpi-body { flex: 1 1 auto; min-width: 0; display: grid; gap: .3rem; }
.kpi-label { color: var(--text-muted); font-size: .84rem; font-weight: 600; }
.kpi-aside { flex: none; align-self: stretch; display: flex; flex-direction: column; justify-content: flex-end; align-items: flex-end; gap: .4rem; }
@media (max-width: 720px) {
  .kpi { min-height: 0; padding: .9rem 1rem; gap: .85rem; }
  .kpi-icon { width: 2.6rem; height: 2.6rem; }
}
</style>
