<script setup lang="ts">
// Heading of a settings section: icon chip, title and a short description, with the
// section's actions on the right. Same look as the heading inside AdminSettingsForm,
// so every settings page opens the same way.
defineProps<{
  title: string
  description?: string
  icon?: string
}>()
</script>

<template>
  <header class="admin-section-header">
    <div class="heading">
      <span v-if="icon" class="icon"><Icon :name="icon" aria-hidden="true" /></span>
      <div class="copy">
        <h2>{{ title }}</h2>
        <div v-if="description || $slots.description" class="description"><slot name="description">{{ description }}</slot></div>
      </div>
    </div>
    <div v-if="$slots.actions" class="actions"><slot name="actions" /></div>
  </header>
</template>

<style scoped>
.admin-section-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem 1.5rem; margin-bottom: 1.2rem; }
.heading { display: flex; align-items: flex-start; gap: .8rem; min-width: 0; }
.icon { display: grid; place-items: center; flex: 0 0 2.55rem; width: 2.55rem; height: 2.55rem; border-radius: .75rem; background: #28164a; color: #bd91ff; }
.copy { min-width: 0; }
h2 { margin: 0; font-size: 1.25rem; font-weight: 800; letter-spacing: -.02em; }
.description { max-width: 46rem; margin: .25rem 0 0; color: var(--text-subtle); font-size: .8rem; line-height: 1.5; }
.description :deep(p) { margin: 0; }
.actions { display: flex; flex: none; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: .6rem; }
@media (max-width: 720px) {
  .admin-section-header { flex-direction: column; align-items: stretch; }
  .actions { justify-content: flex-start; }
}
</style>
