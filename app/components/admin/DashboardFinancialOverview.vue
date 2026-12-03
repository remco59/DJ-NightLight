<script setup lang="ts">
import type { RevenueMonth } from '~~/shared/dashboard'

// "Financieel overzicht": two numbers while closed, the revenue chart once opened.
defineProps<{
  months: RevenueMonth[]
  revenueCents: number
  /** Null when the role does not see invoices (DJs). */
  outstandingCents: number | null
}>()
</script>

<template>
  <AdminDashboardSection id="financial" title="Financieel overzicht" icon="lucide:chart-column" lazy>
    <template #summary>
      <span>Deze maand: <strong>{{ formatEuro(revenueCents) }}</strong></span>
      <span v-if="outstandingCents !== null">Openstaand: <strong>{{ formatEuro(outstandingCents) }}</strong></span>
    </template>

    <div class="financial-body">
      <p class="note">Geboekte gigs, 5 maanden terug en 6 vooruit</p>
      <AdminRevenueChart :months="months" />
    </div>
  </AdminDashboardSection>
</template>

<style scoped>
.financial-body { border-top: 1px solid #26212d; }
.note { margin: 0; padding: .85rem 1.1rem 0; color: var(--text-subtle); font-size: .8rem; }
</style>
