<script setup lang="ts">
import type { StaffRole } from '~~/shared/auth'

// Back-office navigation (brand, role-filtered links, account). Rendered inside
// the admin layout's sidebar and inside the drawer of full-screen pages that
// opt out of the layout, such as the video editor. The admin layout has the account menu in
// its top bar; full-screen pages without it pass `account` to keep account and logout here.
const props = defineProps<{ account?: boolean }>()

const route = useRoute()
const { user, clear } = useUserSession()

type NavItem = { label:string;to:string;icon:string;roles:readonly StaffRole[] }
type NavGroup = { label:string;items:NavItem[] }

const allRoles: readonly StaffRole[] = ['owner','manager','dj','content_editor']
// Daily work first; configuration that is touched rarely sits under "Beheer".
const groups: NavGroup[] = [
  { label:'', items:[
    {label:'Dashboard',to:'/admin',icon:'lucide:layout-dashboard',roles:allRoles},
  ]},
  { label:'Werk', items:[
    {label:'Gigs',to:'/admin/gigs',icon:'lucide:disc-3',roles:['owner','manager','dj']},
    {label:'Facturen',to:'/admin/invoices',icon:'lucide:receipt-text',roles:['owner','manager']},
    {label:'Financiën',to:'/admin/finance',icon:'lucide:wallet',roles:['owner','manager']},
    {label:'Agenda',to:'/admin/calendar',icon:'lucide:calendar-days',roles:['owner','manager']},
    {label:'Klanten',to:'/admin/clients',icon:'lucide:users',roles:['owner','manager']},
    {label:'Locaties',to:'/admin/venues',icon:'lucide:map-pin',roles:['owner','manager']},
    {label:'Reviews',to:'/admin/reviews',icon:'lucide:star',roles:['owner','manager']},
  ]},
  { label:'Website & social', items:[
    {label:'Website',to:'/admin/content',icon:'lucide:globe',roles:['owner','content_editor']},
    {label:'Landing pages',to:'/admin/landing-pages',icon:'lucide:panels-top-left',roles:['owner','content_editor']},
    {label:'Media',to:'/admin/media',icon:'lucide:images',roles:['owner','content_editor']},
    {label:'Foto editor',to:'/admin/post-generator',icon:'lucide:image',roles:['owner','content_editor']},
    {label:'Video editor',to:'/admin/post-generator/video',icon:'lucide:video',roles:['owner','content_editor']},
    {label:'Social',to:'/admin/social',icon:'lucide:share-2',roles:['owner','content_editor']},
  ]},
]

// Everything that is configured rather than used daily lives under Instellingen.
const settingsItem: NavItem = {label:'Instellingen',to:'/admin/settings',icon:'lucide:settings',roles:['owner','manager']}

const visibleGroups = computed(() => {
  const role = user.value?.role as StaffRole | undefined
  if (!role) return []
  return groups
    .map(group => ({...group,items:group.items.filter(item=>item.roles.includes(role))}))
    .filter(group=>group.items.length)
})

const showSettings = computed(() => {
  const role = user.value?.role as StaffRole | undefined
  return Boolean(role && settingsItem.roles.includes(role))
})

// "Mijn account" is part of Instellingen but is highlighted through the profile link below.
const settingsActive = computed(() => isActive(settingsItem.to) && !isActive('/admin/settings/account'))

function isActive(to:string){
  if(to==='/admin') return route.path===to
  if(to==='/admin/post-generator') return route.path===to
  return route.path.startsWith(to)
}
async function logout(){await $fetch('/api/auth/logout',{method:'POST'});await clear();await navigateTo('/admin/login')}
</script>

<template>
  <div class="sidebar-top">
    <NuxtLink to="/admin" class="brand" aria-label="NightLight back office">
      <img class="brand-logo" src="/brand/logo/wordmark-thumb.webp" alt="DJ NightLight">
    </NuxtLink>
  </div>

  <nav class="nav" aria-label="Admin navigatie">
    <section v-for="group in visibleGroups" :key="group.label || 'dashboard'" class="nav-group">
      <p v-if="group.label">{{ group.label }}</p>
      <AdminNavLink
        v-for="item in group.items"
        :key="item.to"
        :to="item.to"
        class="nav-link"
        :class="{ active: isActive(item.to) }"
        :aria-current="isActive(item.to) ? 'page' : undefined"
      >
        <Icon :name="item.icon" aria-hidden="true" />
        {{ item.label }}
      </AdminNavLink>
    </section>
  </nav>

  <footer v-if="showSettings || props.account" class="sidebar-footer">
    <nav v-if="showSettings" class="settings-link" aria-label="Instellingen">
      <AdminNavLink
        :to="settingsItem.to"
        class="nav-link"
        :class="{ active: settingsActive }"
        :aria-current="settingsActive ? 'page' : undefined"
      >
        <Icon :name="settingsItem.icon" aria-hidden="true" />
        {{ settingsItem.label }}
      </AdminNavLink>
    </nav>

    <div v-if="props.account" class="account">
      <AdminNavLink
        to="/admin/settings/account"
        class="account-profile"
        :class="{ active: isActive('/admin/settings/account') }"
        aria-label="Mijn account"
      >
        <span class="account-avatar">{{ (user?.name || 'DJ NightLight').slice(0, 1).toUpperCase() }}</span>
        <span class="account-copy">
          <strong>{{ user?.name || 'DJ NightLight' }}</strong>
          <small>{{ user?.email }}</small>
        </span>
        <Icon name="lucide:chevron-right" aria-hidden="true" />
      </AdminNavLink>

      <button type="button" class="logout" @click="logout">
        <Icon name="lucide:log-out" aria-hidden="true" />
        Uitloggen
      </button>
    </div>
  </footer>
</template>

<style scoped>
/* Same height as the top bar, so the logo lines up with the search field. */
.sidebar-top { display: flex; align-items: center; min-height: 5rem; padding: .9rem 1.4rem; }
.brand {
  display: flex;
  align-items: center;
  text-decoration: none;
}
.brand-logo {
  width: 10rem;
  max-width: 100%;
  height: auto;
  object-fit: contain;
  filter: drop-shadow(0 0 .9rem rgba(137, 79, 255, .3));
}

.nav {
  flex: 1;
  overflow: auto;
  padding: 1rem .9rem .75rem;
  scrollbar-width: thin;
}
.nav-group { margin-top: 1.1rem; }
.nav-group:first-child { margin-top: 0; }
.nav-group p {
  margin: 0 .85rem .4rem;
  color: #847d90;
  font-size: .68rem;
  font-weight: 700;
  letter-spacing: .14em;
  text-transform: uppercase;
}
.nav-link {
  position: relative;
  display: flex;
  align-items: center;
  gap: .8rem;
  margin: .15rem 0;
  padding: .68rem .85rem;
  border: 1px solid transparent;
  border-radius: .9rem;
  color: #c4bdcd;
  text-decoration: none;
  font-size: .95rem;
  font-weight: 500;
  transition: background-color .15s ease, color .15s ease, border-color .15s ease;
}
@media (max-width: 820px) {
  .nav-link { min-height: 2.75rem; }
}
.nav-link svg { width: 1.2rem; height: 1.2rem; flex: 0 0 auto; color: #a39cae; transition: color .15s ease; }
.nav-link:hover { background: rgba(255, 255, 255, .04); color: #fff; }
.nav-link:hover svg { color: #d9c7f5; }
/* Active page: a lit violet pane, brightest at its left edge. */
.nav-link.active {
  border-color: rgba(167, 112, 255, .28);
  background:
    linear-gradient(90deg, rgba(139, 76, 255, .42), rgba(109, 40, 217, .16) 70%, rgba(109, 40, 217, .08)),
    rgba(255, 255, 255, .02);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .08), 0 .5rem 1.5rem -.6rem rgba(124, 58, 237, .55);
  color: #fff;
  font-weight: 700;
}
.nav-link.active svg { color: #fff; }
.unavailable { opacity: .4; cursor: not-allowed; }
.unavailable:hover { background: none; color: #b8b2c1; }
.unavailable:hover svg { color: var(--text-subtle); }
.account-profile.unavailable:hover { background: none; }

.sidebar-footer {
  flex: 0 0 auto;
  border-top: 1px solid rgba(255, 255, 255, .06);
}
.settings-link {
  padding: .75rem .9rem 1rem;
}

.account {
  display: grid;
  gap: .45rem;
  padding: .55rem .7rem .85rem;
}
.account-profile {
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr) auto;
  align-items: center;
  gap: .6rem;
  padding: .55rem .6rem;
  border-radius: .65rem;
  color: #fff;
  text-decoration: none;
}
.account-profile:hover,
.account-profile.active { background: #17141c; }
.account-profile > svg {
  width: .9rem;
  height: .9rem;
  color: var(--text-subtle);
}
.account-avatar {
  display: grid;
  width: 2rem;
  height: 2rem;
  place-items: center;
  border-radius: .6rem;
  background: #201b29;
  color: #c7b5de;
  font-size: .78rem;
  font-weight: 800;
}
.account-copy { min-width: 0; }
.account strong,
.account small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.account strong { font-size: .84rem; }
.account small { margin-top: .08rem; color: #817b8b; font-size: .75rem; }

.logout {
  display: flex;
  align-items: center;
  gap: .55rem;
  justify-self: start;
  border: 0;
  padding: .35rem .6rem;
  background: transparent;
  color: #a9a2b3;
  font: inherit;
  font-size: .8rem;
  cursor: pointer;
}
.logout:hover { color: #fff; }
.logout svg { width: .95rem; height: .95rem; }
</style>
