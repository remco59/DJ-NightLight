<script setup lang="ts">
import { formatFileSize, PRESS_DOCUMENTS, PRESS_KIT_ZIP, PRESS_PHOTOS, PRESS_VIDEOS, pressFileUrl } from '~~/shared/press-kit'

definePageMeta({ layout: 'public' })

const [{ data: site }, { data: press }] = await Promise.all([useSiteContent(), usePressFiles()])
const files = computed(() => new Map((press.value?.files ?? []).map(file => [file.name, file])))
const zip = computed(() => files.value.get(PRESS_KIT_ZIP.name))
if (!zip.value) throw createError({ statusCode: 404, statusMessage: 'Pagina niet gevonden', fatal: true })

const url = (name: string, download = false) => pressFileUrl(name, files.value.get(name)?.version, download)
const size = (name: string) => formatFileSize(files.value.get(name)?.size ?? 0)

const videos = computed(() => PRESS_VIDEOS.filter(video => files.value.has(video.web.name)))
const documents = computed(() => PRESS_DOCUMENTS.filter(file => files.value.has(file.name)))
const photos = computed(() => PRESS_PHOTOS.filter(file => files.value.has(file.name)))
const email = computed(() => site.value?.content.contactEmail)

const facts = [
  ['Standplaats', 'Groningen'],
  ['Draait sinds', '2022'],
  ['Optredens', '300+'],
  ['Muziek', 'House, dance, disco, pop, urban, jaren 80, guilty pleasures en Nederlandse meezingers'],
  ['Schrijfwijze', 'DJ NightLight, met hoofdletters N en L, aan elkaar'],
] as const

// Starting one video pauses the others.
const videoGrid = ref<HTMLElement | null>(null)
function pauseOthers(event: Event) {
  videoGrid.value?.querySelectorAll('video').forEach((video) => {
    if (video !== event.target) video.pause()
  })
}

useSeoMeta({
  title: 'Pers — DJ NightLight',
  description: 'Perskit van DJ NightLight: bio, persfoto\'s, logo\'s, video\'s, EPK en technische rider om te downloaden.',
})
</script>

<template>
  <main class="public-page press-page">
    <div class="public-container">
      <header class="press-head">
        <p class="eyebrow">Pers</p>
        <h1 class="display-title">Perskit</h1>
        <p class="lead-copy">Alles voor een aankondiging, interview of boeking: bio, foto's, logo's, showreel, EPK en technische rider in één download.</p>
        <div class="press-actions">
          <a class="public-button" :href="url(PRESS_KIT_ZIP.name, true)"><Icon name="lucide:download" aria-hidden="true" /> Download perskit (ZIP, {{ size(PRESS_KIT_ZIP.name) }})</a>
          <a v-if="email" class="public-button secondary" :href="`mailto:${email}`"><Icon name="lucide:mail" aria-hidden="true" /> Mail met een persvraag</a>
        </div>
      </header>

      <section v-if="videos.length" class="press-section" aria-labelledby="press-video">
        <h2 id="press-video">Video</h2>
        <p class="note">Let op: de video's bevatten felle lichtflitsen.</p>
        <div ref="videoGrid" class="videos">
          <article v-for="video in videos" :key="video.web.name" class="video">
            <video controls playsinline preload="none" :aria-label="`${video.title} van DJ NightLight`" :poster="files.has(video.poster.name) ? url(video.poster.name) : undefined" :src="url(video.web.name)" @play="pauseOthers" />
            <div class="video-meta">
              <div><h3>{{ video.title }}</h3><p>{{ video.detail }}</p></div>
              <a v-if="files.has(video.original.name)" class="text-link" :href="url(video.original.name, true)" :aria-label="`Download ${video.title} (MP4, ${size(video.original.name)})`"><Icon name="lucide:download" aria-hidden="true" /> MP4, {{ size(video.original.name) }}</a>
            </div>
          </article>
        </div>
      </section>

      <section class="press-section press-about" aria-labelledby="press-bio">
        <div>
          <h2 id="press-bio">Bio</h2>
          <p>DJ NightLight is het alias van Remco, allround DJ uit Groningen. Sinds 2022 draait hij in cafés en clubs en op studentenfeesten, bruiloften en evenementen in heel Nederland.</p>
          <p>Zijn sets gaan van disco en guilty pleasures tot house, dance en Nederlandse meezingers. Hij legt ze niet vooraf vast: hij kijkt wat de zaal doet en bouwt vanuit daar verder.</p>
          <p class="note">Een langere bio en een Engelse versie zitten in de perskit.</p>
        </div>
        <dl>
          <div v-for="[label, value] in facts" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div>
        </dl>
      </section>

      <section v-if="photos.length" class="press-section" aria-labelledby="press-photos">
        <h2 id="press-photos">Persfoto's</h2>
        <p class="note">Vrij te gebruiken bij publicaties over DJ NightLight, naamsvermelding is niet nodig. In de perskit staan meer foto's, ook in hoge resolutie.</p>
        <div class="photos">
          <a v-for="photo in photos" :key="photo.name" :href="url(photo.name, true)" :aria-label="`Download foto: ${photo.alt}`">
            <img :src="url(photo.name)" alt="" width="1200" height="1800" loading="lazy">
            <span aria-hidden="true"><Icon name="lucide:download" /></span>
          </a>
        </div>
      </section>

      <section v-if="documents.length" class="press-section" aria-labelledby="press-documents">
        <h2 id="press-documents">Documenten</h2>
        <ul class="documents">
          <li v-for="file in documents" :key="file.name">
            <a :href="url(file.name, true)"><span><strong>{{ file.title }}</strong> {{ file.detail }}</span><span class="file-size">PDF, {{ size(file.name) }} <Icon name="lucide:download" aria-hidden="true" /></span></a>
          </li>
        </ul>
      </section>
    </div>
  </main>
</template>

<style scoped>
.press-head .display-title{margin-bottom:1.2rem}.press-actions{display:flex;flex-wrap:wrap;gap:.7rem;margin-top:2rem}
.press-section{margin-top:clamp(4.5rem,8vw,7.5rem)}.press-section h2{margin:0;font-size:clamp(2rem,4vw,3.2rem);line-height:1;letter-spacing:-.04em}.note{max-width:44rem;margin:.9rem 0 0;color:var(--text-muted);font-size:.92rem;line-height:1.6}
.videos{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.2rem;margin-top:1.8rem}.video video{display:block;width:100%;aspect-ratio:9/16;border:1px solid #2b2630;border-radius:1rem;background:#111014;object-fit:cover}.video-meta{display:flex;justify-content:space-between;align-items:start;gap:1rem;margin-top:.8rem}.video-meta h3{margin:0;font-size:1.05rem}.video-meta p{margin:.2rem 0 0;color:var(--text-muted);font-size:.88rem}
.text-link{display:inline-flex;align-items:center;gap:.4rem;min-height:2.75rem;color:var(--electric-soft);font-size:.88rem;text-underline-offset:.25em;white-space:nowrap}
.press-about{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:clamp(2rem,6vw,6rem);align-items:start}.press-about p:not(.note){max-width:40rem;margin:1.3rem 0 0;color:#c9c3cf;font-size:1.08rem;line-height:1.7}.press-about dl{margin:0;border-top:1px solid #29242e}.press-about dl div{display:grid;grid-template-columns:8rem 1fr;gap:1rem;padding:.95rem 0;border-bottom:1px solid #29242e}.press-about dt{color:var(--text-subtle)}.press-about dd{margin:0;line-height:1.5}
.photos{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.8rem;margin-top:1.8rem}.photos a{position:relative;display:block;overflow:hidden;border-radius:.8rem;background:#111014}.photos img{display:block;width:100%;height:auto;aspect-ratio:2/3;object-fit:cover;transition:transform .5s cubic-bezier(.2,.7,.2,1)}.photos a:hover img{transform:scale(1.03)}.photos span{position:absolute;right:.6rem;bottom:.6rem;display:grid;width:2.2rem;height:2.2rem;place-items:center;border-radius:50%;background:rgba(7,7,9,.78);color:#fff}
.documents{margin:1.5rem 0 0;padding:0;list-style:none;border-top:1px solid #29242e}.documents li{border-bottom:1px solid #29242e}.documents a{display:flex;justify-content:space-between;align-items:center;gap:1rem;min-height:3.9rem;color:var(--text-muted);text-decoration:none}.documents strong{margin-right:.4rem;color:var(--text);font-size:1.08rem}.documents a:hover strong{color:var(--electric-soft)}.file-size{display:inline-flex;align-items:center;gap:.6rem;font-size:.88rem;white-space:nowrap}
@media(max-width:900px){.photos{grid-template-columns:repeat(3,minmax(0,1fr))}.press-about{grid-template-columns:1fr}}
@media(max-width:700px){.videos{grid-template-columns:1fr;gap:2rem}.photos{grid-template-columns:repeat(2,minmax(0,1fr))}.press-actions .public-button{width:100%}}
@media(prefers-reduced-motion:reduce){.photos img{transition:none}.photos a:hover img{transform:none}}
</style>
