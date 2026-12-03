<script setup lang="ts">
import type { PopoverGig } from '~~/shared/calendar'

// "Agenda": just the month while closed, the existing mini calendar once opened.
defineProps<{ gigs: PopoverGig[] }>()

const monthLabel = new Date().toLocaleDateString('nl-NL', { month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' })
</script>

<template>
  <AdminDashboardSection id="agenda" title="Agenda" icon="lucide:calendar-range" lazy>
    <template #summary><span class="month">{{ monthLabel }}</span></template>

    <div class="agenda-body">
      <AdminMiniCalendar :gigs="gigs" />
      <NuxtLink to="/admin/calendar" class="full-link">Volledige agenda <Icon name="lucide:arrow-right" aria-hidden="true" /></NuxtLink>
    </div>
  </AdminDashboardSection>
</template>

<style scoped>
.month { text-transform: capitalize; }
.agenda-body { display: grid; border-top: 1px solid #26212d; }
.agenda-body :deep(.mini-calendar) { width: 100%; max-width: 30rem; }
.full-link { display: inline-flex; align-items: center; gap: .35rem; justify-self: start; min-height: 2.75rem; margin: 0 1.1rem .8rem; padding: 0 .25rem; color: #b88cff; font-size: .84rem; font-weight: 800; text-decoration: none; transition: color .15s ease; }
.full-link:hover { color: #e0ccff; }
.full-link :deep(svg) { width: .9rem; height: .9rem; }
</style>
