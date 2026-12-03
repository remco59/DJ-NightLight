<script setup lang="ts">
// A dashboard panel. Collapsible by default: the header is one large button that opens and
// closes the body, and the open state is remembered for the session. With `collapsible` off it
// is a plain panel with the same header, for sections that are always visible.
const props = withDefaults(defineProps<{
  id: string
  title: string
  icon: string
  collapsible?: boolean
  defaultOpen?: boolean
  /** Do not render the body until the section has been opened once. */
  lazy?: boolean
  tone?: 'default' | 'danger' | 'warn'
}>(), { collapsible: true, defaultOpen: false, lazy: false, tone: 'default' })

const stored = useDashboardSection(props.id, props.defaultOpen)
const open = computed(() => !props.collapsible || stored.value)
const rendered = ref(open.value)
watch(open, (value) => { if (value) rendered.value = true })

function toggle() {
  stored.value = !stored.value
}
</script>

<template>
  <section class="dash-section" :class="[`tone-${tone}`, { open, collapsible }]">
    <div class="head">
      <component
        :is="collapsible ? 'button' : 'div'"
        class="head-main"
        v-bind="collapsible ? { type: 'button', 'aria-expanded': open, 'aria-controls': `${id}-body`, onClick: toggle } : {}"
      >
        <span class="icon"><Icon :name="icon" aria-hidden="true" /></span>
        <h2>{{ title }}</h2>
        <span v-if="$slots.badge" class="badge"><slot name="badge" /></span>
        <span v-if="$slots.summary" class="summary"><slot name="summary" /></span>
        <Icon v-if="collapsible" class="chevron" name="lucide:chevron-down" aria-hidden="true" />
      </component>
      <div v-if="$slots.actions" class="actions"><slot name="actions" /></div>
    </div>

    <div :id="`${id}-body`" class="body" :inert="!open || undefined">
      <div class="body-inner">
        <slot v-if="!lazy || rendered" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.dash-section { min-width: 0; border: 1px solid #292530; border-radius: 1rem; background: var(--surface-card); transition: border-color .2s ease; }
.dash-section.tone-danger { border-color: #4d2931; }
.dash-section.tone-warn { border-color: #4a3d22; }
.head { display: flex; align-items: stretch; }
.head-main { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: .85rem; min-height: 4.25rem; padding: .85rem 1.1rem; border: 0; border-radius: 1rem; background: none; color: inherit; font: inherit; text-align: left; }
button.head-main { cursor: pointer; transition: background-color .15s ease; }
button.head-main:hover { background: rgba(255, 255, 255, .02); }
button.head-main:focus-visible { outline: 2px solid var(--electric-accent); outline-offset: -2px; }
.icon { flex: none; display: grid; place-items: center; width: 2.4rem; height: 2.4rem; border-radius: .7rem; background: #1c1428; color: #a66cff; }
.icon :deep(svg) { width: 1.15rem; height: 1.15rem; }
.tone-danger .icon { background: #2a1218; color: #fb8a9a; }
.tone-warn .icon { background: #2a200c; color: #f5c065; }
h2 { margin: 0; font-size: 1.1rem; letter-spacing: -.01em; white-space: nowrap; }
.badge { padding: .15rem .6rem; border-radius: 999px; background: #241838; color: #c9a8ff; font-size: .74rem; font-weight: 800; white-space: nowrap; }
.tone-danger .badge { background: #2a1218; color: #fb8a9a; }
.tone-warn .badge { background: #2a200c; color: #f5c065; }
.summary { margin-left: auto; min-width: 0; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .2rem 1.1rem; color: var(--text-muted); font-size: .84rem; }
.summary :deep(strong) { color: var(--text); font-weight: 800; }
.chevron { flex: none; width: 1.2rem; height: 1.2rem; margin-left: auto; color: var(--text-muted); transition: transform .24s ease; }
.summary + .chevron { margin-left: .25rem; }
.open .chevron { transform: rotate(180deg); }
.actions { flex: none; display: flex; align-items: center; padding-right: 1rem; }

/* Collapse by animating the grid row from 0fr to 1fr: no measured heights, and closed content
   takes no space and cannot be tabbed into. */
.body { display: grid; grid-template-rows: 0fr; visibility: hidden; transition: grid-template-rows .26s ease, visibility 0s .26s; }
.open .body { grid-template-rows: 1fr; visibility: visible; transition: grid-template-rows .26s ease, visibility 0s; }
.body-inner { min-height: 0; overflow: hidden; }
@media (prefers-reduced-motion: reduce) {
  .body, .open .body, .chevron { transition: none; }
}
@media (max-width: 720px) {
  .head-main { gap: .7rem; padding: .75rem .9rem; min-height: 3.75rem; }
  .head-main { flex-wrap: wrap; row-gap: .15rem; }
  /* The summary drops under the title, aligned with it, instead of squeezing the header. */
  .summary + .chevron { margin-left: auto; }
  .summary { order: 3; flex-basis: 100%; margin-left: 3.1rem; justify-content: flex-start; font-size: .82rem; }
}
</style>
