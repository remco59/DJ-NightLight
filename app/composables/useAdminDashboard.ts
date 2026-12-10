import type { AttentionItem, DashboardGig, DashboardSummary, DashboardSystem, RevenueMonth } from '~~/shared/dashboard'

export type AdminDashboardData = {
  summary: DashboardSummary
  upcoming: DashboardGig[]
  attention: AttentionItem[]
  week: { gigs: number, bookedRevenueCents: number, invoicesDue: number, contractsOpen: number }
  nextGigChecklist: { contractSigned: boolean, questionnaireSubmitted: boolean, invoice: DashboardGig['invoice'] | null } | null
  revenue: { months: RevenueMonth[], previousMonthCents: number, trendPercent: number | null }
  generatedAt: string
  system: DashboardSystem
}

/**
 * The dashboard numbers, shared under one key: the dashboard page and the notification bell in
 * the top bar read the same request, so opening the dashboard does not fetch twice.
 */
export function useAdminDashboard(options: { lazy?: boolean, server?: boolean, immediate?: boolean } = {}) {
  return useFetch<AdminDashboardData>('/api/admin/dashboard', { key: 'admin-dashboard', ...options })
}
