<script setup lang="ts">
// The one page header of the back office: an optional way back, the eyebrow with its
// violet rule, the title and a short description, with the page's actions on the right.
// Every admin page uses it, so titles share size, spacing and alignment.
defineProps<{
  title?: string
  eyebrow?: string
  description?: string
  back?: { to: string, label: string }
}>()
</script>

<template>
  <header class="admin-page-header">
    <NuxtLink v-if="back" :to="back.to" class="back">
      <Icon name="lucide:arrow-left" aria-hidden="true" />
      {{ back.label }}
    </NuxtLink>
    <div class="row">
      <div class="titles">
        <p v-if="eyebrow || $slots.eyebrow" class="eyebrow"><slot name="eyebrow">{{ eyebrow }}</slot></p>
        <div class="title-line">
          <h1><slot name="title">{{ title }}</slot></h1>
          <slot name="badge" />
        </div>
        <div v-if="description || $slots.description" class="description"><slot name="description">{{ description }}</slot></div>
      </div>
      <div v-if="$slots.actions" class="actions">
        <slot name="actions" />
      </div>
    </div>
  </header>
</template>

<style scoped>
.admin-page-header { margin-bottom: 1.5rem; }
.back { display: inline-flex; align-items: center; gap: .4rem; min-height: 2.5rem; margin-bottom: .4rem; color: var(--text-muted); font-size: .86rem; text-decoration: none; }
.back:hover { color: var(--text); }
.row { display: flex; align-items: flex-end; justify-content: space-between; gap: 1rem 1.5rem; }
.titles { min-width: 0; }
.eyebrow { margin: 0 0 .55rem; }
.title-line { display: flex; align-items: center; flex-wrap: wrap; gap: .4rem .75rem; }
h1 { margin: 0; font-size: clamp(2.2rem, 4vw, 3.2rem); font-weight: 800; line-height: 1; letter-spacing: -.04em; overflow-wrap: anywhere; }
.description { max-width: 46rem; margin: .6rem 0 0; color: var(--text-subtle); font-size: .92rem; line-height: 1.5; }
.description :deep(p) { margin: 0; }
.actions { display: flex; flex: none; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: .6rem; }
@media (max-width: 720px) {
  .row { flex-direction: column; align-items: stretch; }
  .actions { justify-content: flex-start; }
  h1 { font-size: 2.2rem; }
}
</style>
