<script setup lang="ts">
// One headline number on the dashboard, on a glass card. The whole card links to where the
// number comes from. The `detail` slot is the line under the number (a trend or context).
defineProps<{
  label: string
  value: string | number
  to: string
  icon: string
  /** Colours the detail line: up is good news, down is bad news, warn needs attention. */
  trend?: 'up' | 'down' | 'warn' | 'neutral'
}>()
</script>

<template>
  <NuxtLink :to="to" class="kpi glass">
    <div class="kpi-top">
      <span class="kpi-label">{{ label }}</span>
      <span class="kpi-icon"><Icon :name="icon" aria-hidden="true" /></span>
    </div>
    <strong class="kpi-value">{{ value }}</strong>
    <span v-if="$slots.default" class="kpi-detail" :class="`trend-${trend ?? 'neutral'}`">
      <Icon v-if="trend === 'up'" name="lucide:arrow-up" aria-hidden="true" />
      <Icon v-else-if="trend === 'down'" name="lucide:arrow-down" aria-hidden="true" />
      <Icon v-else-if="trend === 'warn'" name="lucide:clock-alert" aria-hidden="true" />
      <span><slot /></span>
    </span>
  </NuxtLink>
</template>

<style scoped>
.kpi { min-width: 0; display: grid; align-content: start; gap: .55rem; min-height: 10rem; padding: 1.4rem 1.5rem 1.35rem; border-radius: 1.4rem; color: inherit; text-decoration: none; transition: transform .2s ease, border-color .2s ease, box-shadow .2s ease; }
.kpi:hover { transform: translateY(-2px); border-color: rgba(167, 112, 255, .3); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .1), 0 1.5rem 3rem -1.5rem rgba(124, 58, 237, .55); }
.kpi:focus-visible { outline: 2px solid var(--electric-accent); outline-offset: 3px; }
.kpi:active { transform: translateY(0) scale(.995); }
.kpi-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem; }
.kpi-label { padding-top: .2rem; color: #d3cddb; font-size: .95rem; font-weight: 500; }
.kpi-icon { flex: none; display: grid; place-items: center; width: 3rem; height: 3rem; border: 1px solid rgba(167, 112, 255, .2); border-radius: .95rem; background: linear-gradient(150deg, rgba(157, 92, 255, .32), rgba(109, 40, 217, .14)); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .12), 0 0 1.25rem rgba(124, 58, 237, .25); color: #d4b8ff; }
.kpi-icon :deep(svg) { width: 1.35rem; height: 1.35rem; }
.kpi-value { margin-top: -.35rem; font-size: clamp(2.1rem, 2.6vw, 2.75rem); font-weight: 800; line-height: 1.05; letter-spacing: -.035em; font-variant-numeric: tabular-nums; white-space: nowrap; }
.kpi-detail { display: inline-flex; align-items: center; gap: .4rem; min-width: 0; color: var(--text-muted); font-size: .88rem; }
.kpi-detail > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kpi-detail :deep(svg) { flex: none; width: 1rem; height: 1rem; }
.trend-up { color: #6ee7a0; }
.trend-down { color: #fb8a9a; }
.trend-warn { color: #f5c065; }
@media (prefers-reduced-motion: reduce) { .kpi, .kpi:hover { transition: none; transform: none; } }
@media (max-width: 720px) {
  .kpi { min-height: 0; padding: 1.1rem 1.15rem; border-radius: 1.15rem; }
  .kpi-icon { width: 2.6rem; height: 2.6rem; }
  .kpi-value { font-size: 2rem; }
}
</style>
