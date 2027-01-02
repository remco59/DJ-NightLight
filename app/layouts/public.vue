<script setup lang="ts">
import { PRESS_KIT_ZIP } from '~~/shared/press-kit'
import { absoluteUrl } from '~~/shared/seo'
// Requested together: the page below only starts rendering once the layout is done.
const [{ data }, { data: landingNavigation }, { data: press }] = await Promise.all([
  useSiteContent(),
  useFetch<{ pages: Array<{ slug: string, label: string }> }>('/api/public/landing-pages/navigation', {
    key: 'landing-navigation',
  }),
  usePressFiles(),
])
const route = useRoute()

// Canonical address and share defaults for every public page. Pages that call useSeoMeta
// themselves (title, description, image) override these.
const siteUrl = String(useRuntimeConfig().public.siteUrl)
const canonicalUrl = computed(() => absoluteUrl(siteUrl, route.path))
useHead(() => ({
  link: [{ rel: 'canonical', href: canonicalUrl.value }],
}))
useSeoMeta({
  ogUrl: () => canonicalUrl.value,
  ogType: 'website',
  ogLocale: 'nl_NL',
  ogSiteName: () => data.value?.content.brandName || 'DJ NightLight',
  twitterCard: 'summary_large_image',
  ogImage: () => data.value?.content.seoImageUrl || data.value?.content.heroImageUrl || undefined,
})
const menuOpen = ref(false)

// The header keeps a short, fixed shape: every landing page is still in the
// mobile menu and the footer, but only the first two sit in the desktop bar.
const HEADER_LANDING_PAGES = 2
const hasMedia = computed(() => Boolean(data.value?.content.gallery.some(image => image.url) || data.value?.content.showreelUrl))
// The press page only exists once the kit is on the server.
const hasPressKit = computed(() => Boolean(press.value?.files.some(file => file.name === PRESS_KIT_ZIP.name)))
const baseNav = computed(() => [
  { label: data.value?.content.publicCopy.navigation.home || 'Home', to: '/' },
  { label: data.value?.content.publicCopy.navigation.about || 'Over', to: '/about' },
  ...(hasMedia.value ? [{ label: data.value?.content.publicCopy.navigation.media || 'Media', to: '/media' }] : []),
  { label: data.value?.content.publicCopy.navigation.agenda || 'Agenda', to: '/agenda' },
])
const landingNav = computed(() => (landingNavigation.value?.pages ?? []).map(page => ({
  label: page.label,
  to: `/diensten/${page.slug}`,
})))
const nav = computed(() => [...baseNav.value, ...landingNav.value])
const headerNav = computed(() => [...baseNav.value, ...landingNav.value.slice(0, HEADER_LANDING_PAGES)])
const onBookingPage = computed(() => route.path === '/boeken')

watch(() => route.path, () => {
  menuOpen.value = false
})

// The full-screen menu behaves like a layer: Escape closes it and the page
// behind it stops scrolling.
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') menuOpen.value = false
}
watch(menuOpen, (open) => {
  document.documentElement.style.overflow = open ? 'hidden' : ''
})
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.documentElement.style.overflow = ''
})
</script>

<template>
  <div class="public-shell">
    <a class="skip-link" href="#main">Naar de inhoud</a>
    <header class="site-header">
      <NuxtLink class="brand" to="/" aria-label="DJ NightLight">
        <img class="brand-logo" src="/brand/logo/wordmark-thumb.webp" alt="DJ NightLight">
      </NuxtLink>

      <nav class="desktop-nav" aria-label="Hoofdnavigatie">
        <NuxtLink v-for="item in headerNav" :key="item.to" :to="item.to">{{ item.label }}</NuxtLink>
      </nav>

      <div class="header-actions">
        <NuxtLink class="book" to="/boeken">{{ data?.content.publicCopy.navigation.booking || 'Boeken' }} <Icon name="lucide:arrow-up-right" aria-hidden="true" /></NuxtLink>
        <button
          class="menu"
          type="button"
          :aria-expanded="menuOpen"
          aria-controls="mobile-nav"
          :aria-label="menuOpen ? data?.content.publicCopy.navigation.close : data?.content.publicCopy.navigation.menu"
          @click="menuOpen = !menuOpen"
        >
          <span>{{ menuOpen ? data?.content.publicCopy.navigation.close : data?.content.publicCopy.navigation.menu }}</span>
          <Icon :name="menuOpen ? 'lucide:x' : 'lucide:menu'" aria-hidden="true" />
        </button>
      </div>
    </header>

    <Transition name="menu-panel">
      <nav v-if="menuOpen" id="mobile-nav" class="mobile-nav" aria-label="Mobiele navigatie">
        <div class="mobile-nav-links">
          <NuxtLink v-for="(item,index) in nav" :key="item.to" :to="item.to">
            <span>{{ String(index + 1).padStart(2, '0') }}</span>
            <strong>{{ item.label }}</strong>
          </NuxtLink>
        </div>
        <NuxtLink class="mobile-book" to="/boeken">
          <span>{{ data?.content.publicCopy.navigation.mobileEyebrow }}</span>
          <strong>{{ data?.content.publicCopy.navigation.mobileBooking }} <Icon name="lucide:arrow-right" aria-hidden="true" /></strong>
        </NuxtLink>
      </nav>
    </Transition>

    <div id="main" tabindex="-1">
      <slot />
    </div>

    <footer class="footer" :class="{ compact: onBookingPage }">
      <div v-if="!onBookingPage" class="footer-primary">
        <div>
          <p class="eyebrow">{{ data?.content.publicCopy.footer.eyebrow }}</p>
          <strong>{{ data?.content.publicCopy.footer.title }}</strong>
        </div>
        <NuxtLink class="footer-cta" to="/boeken">{{ data?.content.publicCopy.footer.cta }} <Icon name="lucide:arrow-right" aria-hidden="true" /></NuxtLink>
      </div>

      <div class="footer-bottom">
        <div class="footer-brand">
          <img class="footer-brand-logo" src="/brand/logo/wordmark-thumb.webp" alt="DJ NightLight">
          <span>{{ data?.content.publicCopy.footer.location }}</span>
        </div>

        <nav class="footer-nav" aria-label="Voettekst navigatie">
          <NuxtLink v-for="item in nav" :key="item.to" :to="item.to">{{ item.label }}</NuxtLink>
        </nav>

        <div class="footer-links">
          <a v-if="data?.content.instagramUrl" :href="data.content.instagramUrl" target="_blank" rel="noreferrer"><Icon name="lucide:instagram" aria-hidden="true" />{{ data.content.publicCopy.footer.instagram }}</a>
          <a v-if="data?.content.spotifyUrl" :href="data.content.spotifyUrl" target="_blank" rel="noreferrer"><Icon name="lucide:audio-lines" aria-hidden="true" />{{ data.content.publicCopy.footer.spotify }}</a>
          <a v-if="data?.content.contactEmail" :href="`mailto:${data.content.contactEmail}`"><Icon name="lucide:mail" aria-hidden="true" />{{ data.content.publicCopy.footer.email }}</a>
          <NuxtLink v-if="hasPressKit" to="/pers"><Icon name="lucide:newspaper" aria-hidden="true" />Pers</NuxtLink>
          <NuxtLink to="/voorwaarden"><Icon name="lucide:scroll-text" aria-hidden="true" />Voorwaarden</NuxtLink>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.public-shell{min-height:100vh;background:#070709;color:var(--text);overflow:hidden}.site-header{position:fixed;top:0;left:0;right:0;z-index:var(--z-header);display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:1rem;padding:1.15rem clamp(1rem,3vw,3rem);border-bottom:1px solid rgba(255,255,255,.055);background:linear-gradient(to bottom,rgba(7,7,9,.91),rgba(7,7,9,.69));backdrop-filter:blur(16px) saturate(1.2)}.brand{display:flex;width:max-content;min-height:2.75rem;align-items:center;text-decoration:none}.brand-logo{display:block;width:clamp(8.5rem,11vw,11.5rem);height:auto;object-fit:contain;filter:drop-shadow(0 0 .8rem rgba(137,79,255,.18))}.desktop-nav{display:flex;gap:1.7rem;align-items:center}.desktop-nav a{position:relative;padding:.3rem 0;color:#9e98a4;text-decoration:none;font-size:.9rem;font-weight:520;transition:color .2s ease}.desktop-nav a::after{content:"";position:absolute;left:0;right:0;bottom:-.15rem;height:1px;background:linear-gradient(90deg,var(--electric-accent),var(--electric-soft));box-shadow:0 0 .6rem rgba(157,92,255,.45);transform:scaleX(0);transform-origin:left;transition:transform .2s ease}.desktop-nav a:hover,.desktop-nav a.router-link-active{color:#fff}.desktop-nav a.router-link-active::after{transform:scaleX(1)}.header-actions{display:flex;justify-content:flex-end;gap:.6rem}.book{display:inline-flex;align-items:center;gap:.35rem;padding:.62rem .95rem;border-radius:999px;background:#fff;color:#08080a;text-decoration:none;font-size:.84rem;font-weight:800;box-shadow:0 0 1.15rem rgba(109,40,217,.11);transition:transform .2s ease,box-shadow .2s ease}.book:hover{transform:translateY(-2px);box-shadow:0 0 1.55rem rgba(109,40,217,.24)}.book svg{font-size:.95rem}.menu{display:none;align-items:center;gap:.55rem;min-height:2.75rem;border:1px solid #3b3640;border-radius:999px;padding:.58rem .9rem;background:rgba(18,16,21,.8);color:#fff}.menu svg{font-size:1rem}.mobile-nav{position:fixed;z-index:calc(var(--z-header) - 5);inset:4.5rem 0 0;display:grid;grid-template-rows:1fr auto;padding:clamp(2rem,8vw,5rem) clamp(1rem,5vw,4rem) 2rem;background:rgba(8,7,10,.98);backdrop-filter:blur(20px);overflow:auto}.mobile-nav-links{display:grid;align-content:start}.mobile-nav-links a{display:grid;grid-template-columns:3.2rem 1fr;align-items:baseline;padding:1rem 0;border-bottom:1px solid #252129;text-decoration:none}.mobile-nav-links a:first-child{border-top:1px solid #252129}.mobile-nav-links span{color:var(--text-subtle);font-size:.75rem}.mobile-nav-links strong{font-size:clamp(2rem,10vw,4.5rem);line-height:1;letter-spacing:-.04em}.mobile-nav-links a.router-link-active strong{color:var(--electric-soft);text-shadow:0 0 1rem rgba(157,92,255,.16)}.mobile-book{display:flex;justify-content:space-between;align-items:end;gap:1rem;margin-top:2rem;padding:1.25rem 0;text-decoration:none}.mobile-book span{color:var(--text-subtle);font-size:.8rem}.mobile-book strong{font-size:1.1rem}.menu-panel-enter-active,.menu-panel-leave-active{transition:opacity .22s ease,transform .22s ease}.menu-panel-enter-from,.menu-panel-leave-to{opacity:0;transform:translateY(-.7rem)}

.footer{position:relative;padding:clamp(4.5rem,8vw,8rem) clamp(1rem,3vw,3rem) 2.5rem;border-top:1px solid #201d24;background:radial-gradient(circle at 20% 20%,rgba(94,53,190,.12),transparent 26rem),#08080a}.footer.compact{padding-top:2.5rem}.footer::before{content:"";position:absolute;top:-1px;left:clamp(1rem,3vw,3rem);width:min(12rem,32vw);height:1px;background:linear-gradient(90deg,var(--electric-accent),transparent);box-shadow:0 0 .8rem rgba(157,92,255,.3)}.footer-primary{display:flex;justify-content:space-between;gap:3rem;align-items:end;max-width:1320px;margin:0 auto;padding-bottom:clamp(4rem,8vw,7rem)}.footer-primary>div>strong{display:block;white-space:pre-line;margin-top:.75rem;font-size:clamp(2.8rem,6vw,6.5rem);line-height:.9;letter-spacing:-.04em}.footer-cta{position:relative;display:inline-flex;align-items:center;gap:.7rem;padding-bottom:.3rem;border-bottom:1px solid rgba(157,92,255,.48);color:#d8d2dc;text-decoration:none;font-size:1rem}.footer-cta::before{content:"";position:absolute;inset:-.75rem -.35rem}.footer-cta svg{transition:transform .2s ease}.footer-cta:hover svg{transform:translateX(.25rem)}.footer-bottom{display:grid;grid-template-columns:1fr auto 1fr;align-items:start;gap:2rem;max-width:1320px;margin:0 auto;padding-top:1.5rem;border-top:1px solid #201d24;color:#817b87}.footer-brand span{display:block}.footer-brand-logo{display:block;width:10.5rem;max-width:100%;height:auto;object-fit:contain;filter:drop-shadow(0 0 .7rem rgba(137,79,255,.15))}.footer-brand span{margin-top:.55rem;font-size:.8rem}.footer-nav{display:flex;gap:1.2rem;flex-wrap:wrap;justify-content:center}.footer-links{display:flex;gap:1.2rem;align-items:flex-start;justify-content:flex-end;flex-wrap:wrap}.footer a{color:#aaa4b0;text-decoration:none;font-size:.85rem}.footer a:hover{color:#fff}.footer-links a,.footer-nav a{display:inline-flex;align-items:center;gap:.4rem;min-height:2.75rem}

@media(max-width:1000px){.site-header{grid-template-columns:1fr auto}.desktop-nav{display:none}.menu{display:flex}.book{display:none}.footer-bottom{grid-template-columns:1fr 1fr}.footer-nav{display:none}}
@media(max-width:760px){.site-header{padding:.95rem 1rem}.brand-logo{width:8.75rem}.mobile-nav{inset:4rem 0 0}.footer{padding-left:1rem;padding-right:1rem}.footer-primary{display:block}.footer-primary>div>strong{font-size:clamp(3rem,14vw,5rem)}.footer-cta{margin-top:2rem}.footer-bottom{grid-template-columns:1fr;gap:1.5rem}.footer-links{justify-content:flex-start}}
@media(prefers-reduced-motion:reduce){.menu-panel-enter-active,.menu-panel-leave-active,.book,.desktop-nav a,.desktop-nav a::after,.footer-cta svg{transition:none}.book:hover,.footer-cta:hover svg{transform:none}}
</style>
