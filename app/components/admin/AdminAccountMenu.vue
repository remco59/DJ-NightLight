<script setup lang="ts">
import type { StaffRole } from '~~/shared/auth'
import { roleLabels } from '~~/shared/labels'

// Avatar, name and role in the top bar; opens a small menu with the account, settings, the
// public website and logging out.
const { user, clear } = useUserSession()
const route = useRoute()

const name = computed(() => user.value?.name?.trim() || 'DJ NightLight')
const initials = computed(() => {
  const parts = name.value.split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? `${parts[0]![0]}${parts[parts.length - 1]![0]}` : name.value.slice(0, 2)
  return letters.toUpperCase()
})
const role = computed(() => user.value?.role as StaffRole | undefined)
const roleLabel = computed(() => (role.value && roleLabels[role.value]) || 'DJ NightLight')
const canSettings = computed(() => role.value === 'owner' || role.value === 'manager')

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const button = ref<HTMLButtonElement | null>(null)

function close(focusButton = false) {
  open.value = false
  if (focusButton) button.value?.focus()
}
watch(() => route.fullPath, () => { open.value = false })

async function openMenu() {
  open.value = !open.value
  if (open.value) {
    await nextTick()
    root.value?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }
}

function onKeydown(event: KeyboardEvent) {
  if (!open.value) return
  if (event.key === 'Escape') { event.stopPropagation(); close(true); return }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  event.preventDefault()
  const entries = [...(root.value?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
  const index = entries.indexOf(document.activeElement as HTMLElement)
  const next = event.key === 'ArrowDown' ? (index + 1) % entries.length : (index - 1 + entries.length) % entries.length
  entries[next]?.focus()
}
function onPointerDown(event: Event) {
  if (open.value && root.value && !root.value.contains(event.target as Node)) close()
}
onMounted(() => document.addEventListener('pointerdown', onPointerDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown))

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await clear()
  await navigateTo('/admin/login')
}
</script>

<template>
  <div ref="root" class="account" @keydown="onKeydown">
    <button
      ref="button"
      type="button"
      class="trigger"
      aria-haspopup="menu"
      :aria-expanded="open"
      aria-controls="admin-account-menu"
      :aria-label="`Accountmenu van ${name}`"
      @click="openMenu"
    >
      <span class="avatar" aria-hidden="true">{{ initials }}</span>
      <span class="copy">
        <strong>{{ name }}</strong>
        <small>{{ roleLabel }}</small>
      </span>
      <Icon class="chevron" name="lucide:chevron-down" aria-hidden="true" />
    </button>

    <div v-if="open" id="admin-account-menu" class="menu glass" role="menu" :aria-label="name">
      <div class="menu-head" aria-hidden="true">
        <strong>{{ name }}</strong>
        <small>{{ user?.email }}</small>
      </div>
      <NuxtLink to="/admin/settings/account" class="item" role="menuitem" @click="close()">
        <Icon name="lucide:user-round" aria-hidden="true" />
        Mijn account
      </NuxtLink>
      <NuxtLink v-if="canSettings" to="/admin/settings" class="item" role="menuitem" @click="close()">
        <Icon name="lucide:settings" aria-hidden="true" />
        Instellingen
      </NuxtLink>
      <a href="/" class="item" role="menuitem" target="_blank" rel="noopener">
        <Icon name="lucide:external-link" aria-hidden="true" />
        Website bekijken
      </a>
      <hr>
      <button type="button" class="item logout" role="menuitem" @click="logout">
        <Icon name="lucide:log-out" aria-hidden="true" />
        Uitloggen
      </button>
    </div>
  </div>
</template>

<style scoped>
.account { position: relative; }
.trigger { display: flex; align-items: center; gap: .75rem; min-height: 2.9rem; padding: .25rem .6rem .25rem .25rem; border: 1px solid transparent; border-radius: 999px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; transition: background-color .15s ease, border-color .15s ease; }
.trigger:hover, .trigger[aria-expanded="true"] { border-color: rgba(255, 255, 255, .08); background: rgba(255, 255, 255, .04); }
.avatar { flex: none; display: grid; place-items: center; width: 2.6rem; height: 2.6rem; border-radius: 999px; background: linear-gradient(145deg, #a855f7, #6d28d9); box-shadow: 0 0 1.1rem rgba(147, 51, 234, .45), inset 0 1px 0 rgba(255, 255, 255, .25); color: #fff; font-size: .86rem; font-weight: 800; letter-spacing: .02em; }
.copy { display: grid; min-width: 0; line-height: 1.25; }
.copy strong { max-width: 11rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .92rem; }
.copy small { color: var(--text-muted); font-size: .76rem; }
.chevron { width: 1.05rem; height: 1.05rem; color: var(--text-muted); transition: transform .18s ease; }
.trigger[aria-expanded="true"] .chevron { transform: rotate(180deg); }

.menu { position: absolute; z-index: var(--z-overlay); top: calc(100% + .6rem); right: 0; min-width: 15rem; padding: .4rem; border-radius: 1rem; background: linear-gradient(155deg, rgba(255, 255, 255, .07), rgba(255, 255, 255, .02)), rgba(19, 16, 25, .985); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .09), 0 1.5rem 3.5rem rgba(0, 0, 0, .6); }
.menu-head { display: grid; gap: .1rem; padding: .55rem .7rem .6rem; }
.menu-head strong { font-size: .9rem; }
.menu-head small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-muted); font-size: .76rem; }
.item { display: flex; align-items: center; gap: .65rem; width: 100%; min-height: 2.6rem; padding: .5rem .7rem; border: 0; border-radius: .7rem; background: none; color: #e4dfea; font: inherit; font-size: .88rem; text-align: left; text-decoration: none; cursor: pointer; }
.item:hover, .item:focus-visible { background: rgba(157, 92, 255, .14); color: #fff; outline: none; }
.item :deep(svg) { width: 1rem; height: 1rem; color: #b9a3dc; }
.logout { color: #f3b4bd; }
.logout :deep(svg) { color: #f39aa6; }
hr { margin: .3rem .4rem; border: 0; border-top: 1px solid rgba(255, 255, 255, .07); }
@media (max-width: 1080px) {
  .copy, .chevron { display: none; }
  .trigger { padding: .15rem; }
}
@media (max-width: 820px) {
  .avatar { width: 2.4rem; height: 2.4rem; font-size: .8rem; }
}
</style>
