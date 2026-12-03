/**
 * Open/closed state of a dashboard section, kept for the current browser session.
 *
 * `useState` lives for as long as the app does, so a section the owner opened stays open while
 * they move around the back office and come back, and is forgotten on a full reload.
 */
export function useDashboardSection(id: string, defaultOpen = false) {
  const state = useState<Record<string, boolean>>('dashboard-sections', () => ({}))
  return computed({
    get: () => state.value[id] ?? defaultOpen,
    set: (value: boolean) => { state.value = { ...state.value, [id]: value } },
  })
}
