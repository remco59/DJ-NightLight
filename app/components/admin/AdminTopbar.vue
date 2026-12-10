<script setup lang="ts">
// The top bar of every back-office page: global search (Ctrl/Cmd+K), the notification bell and
// the account menu. On a phone it also carries the logo, and search folds into a button that
// opens a full-width field under the bar.
const { user } = useUserSession()
const route = useRoute()
const canSearch = computed(() => Boolean(user.value?.role) && user.value?.role !== 'content_editor')

const searchOpen = ref(false)
const searchRow = ref<HTMLElement | null>(null)
async function toggleSearch() {
  searchOpen.value = !searchOpen.value
  if (searchOpen.value) {
    await nextTick()
    searchRow.value?.querySelector('input')?.focus()
  }
}
watch(() => route.fullPath, () => { searchOpen.value = false })
</script>

<template>
  <header class="topbar" :class="{ 'search-open': searchOpen }">
    <NuxtLink to="/admin" class="brand" aria-label="NightLight dashboard">
      <img class="brand-logo" src="/brand/logo/wordmark-thumb.webp" alt="DJ NightLight">
    </NuxtLink>

    <div v-if="canSearch" ref="searchRow" class="search-slot">
      <AdminDashboardSearch />
    </div>

    <div class="tools">
      <button
        v-if="canSearch"
        type="button"
        class="search-toggle"
        :aria-expanded="searchOpen"
        :aria-label="searchOpen ? 'Zoeken sluiten' : 'Zoeken'"
        @click="toggleSearch"
      >
        <Icon :name="searchOpen ? 'lucide:x' : 'lucide:search'" aria-hidden="true" />
      </button>
      <AdminNotifications />
      <AdminAccountMenu />
    </div>
  </header>
</template>

<style scoped>
.topbar {
  position: sticky;
  top: 0;
  z-index: var(--z-header);
  display: flex;
  align-items: center;
  gap: 1rem;
  min-height: 5rem;
  padding: .9rem clamp(1.25rem, 3vw, 2.5rem);
  border-bottom: 1px solid rgba(255, 255, 255, .06);
  background: linear-gradient(180deg, rgba(12, 10, 16, .82), rgba(12, 10, 16, .62));
  -webkit-backdrop-filter: blur(20px) saturate(140%);
  backdrop-filter: blur(20px) saturate(140%);
}
.brand { display: none; text-decoration: none; }
.brand-logo { width: 8.75rem; max-width: 42vw; height: auto; object-fit: contain; filter: drop-shadow(0 0 .75rem rgba(137, 79, 255, .18)); }
.search-slot { flex: 0 1 22rem; min-width: 0; }
.search-slot :deep(.search) { width: 100%; }
.search-slot :deep(.field) { height: 2.9rem; border-color: rgba(255, 255, 255, .08); border-radius: 999px; background: rgba(255, 255, 255, .035); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .04); }
.search-slot :deep(.field:hover) { border-color: rgba(255, 255, 255, .16); }
.search-slot :deep(.field:focus-within) { border-color: var(--electric-accent); box-shadow: 0 0 0 3px rgba(157, 92, 255, .18); }
.tools { display: flex; align-items: center; gap: .75rem; margin-left: auto; }
.search-toggle { display: none; place-items: center; width: 2.75rem; height: 2.75rem; padding: 0; border: 1px solid rgba(255, 255, 255, .08); border-radius: .9rem; background: rgba(255, 255, 255, .035); color: #d8d2e0; cursor: pointer; }
.search-toggle :deep(svg) { width: 1.2rem; height: 1.2rem; }

@media (prefers-reduced-transparency: reduce) {
  .topbar { background: #0c0a10; -webkit-backdrop-filter: none; backdrop-filter: none; }
}

@media (max-width: 820px) {
  .topbar { flex-wrap: wrap; gap: .5rem; min-height: 3.9rem; padding: .55rem 1rem; }
  .brand { display: flex; align-items: center; min-height: 2.75rem; }
  .tools { gap: .4rem; }
  .search-toggle { display: grid; }
  /* Search drops to its own full-width row under the bar while it is open. */
  .search-slot { display: none; order: 3; flex: 1 0 100%; padding-bottom: .2rem; }
  .search-open .search-slot { display: block; }
  .search-slot :deep(.search) { order: 0; }
}
</style>
