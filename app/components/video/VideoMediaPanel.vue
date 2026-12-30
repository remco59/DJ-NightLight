<script setup lang="ts">
import { apiErrorMessage } from '~/utils/api-error'
import { mediaKind, type MediaKind } from '~~/shared/video-project'
import { MOTION_TEMPLATES, OFFERED_TEMPLATES, type MotionTemplateDefinition, type MotionTemplateKey } from '~~/shared/video-templates'
import { templateHasSound } from '~~/shared/template-sounds'
import { filterMediaAssets, formatMediaDuration, type MediaFilter } from '~~/shared/video-editor-ui'
import { canCancelRender, canRetryRender } from '~~/shared/video-generator'
import { labelFor, renderStatusLabels } from '~~/shared/labels'
import TemplateMotionPreview from '~/components/video/TemplateMotionPreview.vue'
import { useVideoEditor, type EditorMediaAsset } from '~/composables/useVideoEditor'
import type { MediaLibraryItem } from '~~/shared/media-library'

// Desktop shows media / templates / exports in the side panel. The mobile
// editor reuses this panel for its bottom sheets with tap-first cards instead
// of drag and drop; audio lives in the media library under the Audio filter.
const props = defineProps<{
  tab: 'media' | 'templates' | 'exports'
  mobile?: boolean
  /** Mobile "Replace" flow: tapping an asset of this kind swaps the selected clip's media. */
  replaceKind?: MediaKind | null
}>()
const emit = defineEmits<{
  refreshMedia: []
  refreshRenders: []
  templateAdded: []
  replaced: []
  cancelReplace: []
  openEdit: []
}>()

const editor = useVideoEditor()
const { state } = editor
const filter = ref<MediaFilter>('all')
const search = ref('')
const message = ref('')
// The project's media panel only lists media added to this project (plus what
// the timeline already uses); new media comes in through the shared media picker.
const pickerOpen = ref(false)
const projectMediaIds = computed(() => editor.projectMedia.value.map(asset => asset.id))

const activeFilter = computed<MediaFilter>(() => props.replaceKind || filter.value)
const filteredMedia = computed(() => filterMediaAssets(editor.projectMedia.value, activeFilter.value, search.value))
const panel = ref<HTMLElement | null>(null)
watch(() => props.tab, () => {
  if (panel.value) panel.value.scrollTop = 0
})

const templateCategory = ref<'all' | MotionTemplateDefinition['category']>('all')
const templateCategories = computed(() => [...new Set(OFFERED_TEMPLATES.map(template => template.category))])
const visibleTemplates = computed(() => OFFERED_TEMPLATES
  .filter(template => templateCategory.value === 'all' || template.category === templateCategory.value))

function addAsset(asset: EditorMediaAsset) {
  if (props.replaceKind) {
    if (editor.replaceSelectedAsset(asset)) emit('replaced')
    return
  }
  editor.addMedia(asset)
}

function addTemplate(key: MotionTemplateKey) {
  editor.addTemplate(key)
  emit('templateAdded')
}

// One template moves at a time: hovered or focused on desktop, by its play button on touch.
const movingKey = ref<MotionTemplateKey | null>(null)
let moveTimer: ReturnType<typeof setTimeout> | null = null

function move(key: MotionTemplateKey | null, delay = 0) {
  if (moveTimer) clearTimeout(moveTimer)
  moveTimer = null
  // Skimming past the cards should not start every one of them.
  if (key && delay) moveTimer = setTimeout(() => { movingKey.value = key }, delay)
  else movingKey.value = key
}

function hoverMove(key: MotionTemplateKey | null) {
  if (key && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  move(key, 180)
}
watch(() => props.tab, () => move(null))
onBeforeUnmount(() => move(null))

function addPreset(id: string) {
  editor.addPreset(id)
  emit('templateAdded')
}

async function deletePreset(id: string, name: string) {
  if (!(await confirmAction({ title: `Preset “${name}” verwijderen?`, body: 'Video’s waarin je hem al gebruikt, veranderen niet.', confirmLabel: 'Verwijderen', tone: 'danger' }))) return
  try {
    await editor.deletePreset(id)
  } catch (error) {
    state.notice = apiErrorMessage(error, 'Preset verwijderen is niet gelukt.')
  }
}

function assetTitle(asset: EditorMediaAsset) {
  return asset.title || asset.originalFilename
}

const templateGroups = computed(() => {
  const groups = new Map<string, MotionTemplateDefinition[]>()
  for (const template of OFFERED_TEMPLATES) {
    groups.set(template.category, [...(groups.get(template.category) || []), template])
  }
  return [...groups.entries()]
})

function formatDuration(ms: number | null) {
  if (!ms) return ''
  const seconds = Math.round(ms / 1000)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}


function waveformPath(peaks: number[] | undefined) {
  const values = peaks?.length ? peaks : Array.from({ length: 60 }, (_, index) => 0.3 + Math.abs(Math.sin(index * 1.7)) * 0.5)
  const step = 100 / values.length
  return values.map((value, index) => `M${(index * step).toFixed(2)} ${(20 - value * 18).toFixed(2)}V${(20 + value * 18).toFixed(2)}`).join('')
}

function dragMedia(event: DragEvent, asset: EditorMediaAsset) {
  event.dataTransfer?.setData('application/x-nightlight-media', asset.id)
  event.dataTransfer!.effectAllowed = 'copy'
}

function dragPreset(event: DragEvent, id: string) {
  event.dataTransfer?.setData('application/x-nightlight-preset', id)
  event.dataTransfer!.effectAllowed = 'copy'
}

function dragTemplate(event: DragEvent, key: string) {
  event.dataTransfer?.setData('application/x-nightlight-template', key)
  event.dataTransfer!.effectAllowed = 'copy'
}

function addToProject(assets: MediaLibraryItem[]) {
  editor.addToProject(assets.map(asset => asset.id))
  // The picker knows the new assets before the editor's copy of the library does.
  emit('refreshMedia')
}

async function retryRender(id: string) {
  try {
    await $fetch(`/api/admin/post-generator/video/${id}/retry`, { method: 'POST' })
    emit('refreshRenders')
  } catch (error) {
    message.value = apiErrorMessage(error, 'Opnieuw proberen mislukt.')
  }
}

const confirmAction = useConfirm()

async function cancelRender(id: string) {
  if (!(await confirmAction({ title: 'Deze export annuleren?', body: 'De video wordt niet verder gemaakt.', confirmLabel: 'Annuleren', cancelLabel: 'Doorgaan met exporteren', tone: 'danger' }))) return
  try {
    await $fetch(`/api/admin/post-generator/video/${id}/cancel`, { method: 'POST' })
    emit('refreshRenders')
  } catch (error) {
    message.value = apiErrorMessage(error, 'Annuleren mislukt.')
  }
}

async function deleteRender(id: string) {
  if (!(await confirmAction({ title: 'Deze export verwijderen?', body: 'Het videobestand wordt definitief verwijderd.', confirmLabel: 'Verwijderen', tone: 'danger' }))) return
  try {
    await $fetch(`/api/admin/post-generator/video/${id}`, { method: 'DELETE' })
    emit('refreshRenders')
  } catch (error) {
    message.value = apiErrorMessage(error, 'Verwijderen mislukt.')
  }
}
</script>

<template>
  <section ref="panel" class="panel" :class="{ mobile: props.mobile }">
    <AdminMediaPicker
      v-model:open="pickerOpen"
      bare
      multiple
      kind="all"
      title="Media toevoegen aan dit project"
      :exclude-ids="projectMediaIds"
      upload-tags=""
      @selected-many="addToProject"
    />

    <!-- Mobile: tap-first media library -->
    <template v-if="props.mobile && props.tab === 'media'">
      <header class="panel-head">
        <h2>{{ props.replaceKind ? 'Media vervangen' : 'Media' }}</h2>
        <button class="pill" type="button" @click="pickerOpen = true">
          <Icon name="lucide:plus" aria-hidden="true" /><span>Media toevoegen</span>
        </button>
      </header>
      <p v-if="props.replaceKind" class="replace-hint">
        <span>Tik op {{ props.replaceKind === 'image' ? 'een afbeelding' : props.replaceKind === 'audio' ? 'audio' : 'een video' }} om die in de gekozen clip te zetten.</span>
        <button type="button" @click="emit('cancelReplace')">Annuleren</button>
      </p>
      <div v-else class="chips scroll-x" role="group" aria-label="Media filteren">
        <button v-for="option in (['all', 'video', 'image', 'audio'] as const)" :key="option" type="button" :class="{ active: filter === option }" :aria-pressed="filter === option" @click="filter = option">
          {{ option === 'all' ? 'Alle' : option === 'video' ? 'Video' : option === 'image' ? 'Afbeeldingen' : 'Audio' }}
        </button>
      </div>
      <input v-model="search" class="search" type="search" placeholder="Zoek media…" aria-label="Media zoeken">
      <p v-if="message" class="message">{{ message }}</p>
      <div class="m-media-grid">
        <article v-for="asset in filteredMedia" :key="asset.id" class="m-media-card" :class="mediaKind(asset.mimeType)">
          <div v-if="mediaKind(asset.mimeType) === 'audio'" class="audio-thumb">
            <Icon name="lucide:music" aria-hidden="true" />
            <svg class="wave" viewBox="0 0 100 40" preserveAspectRatio="none"><path :d="waveformPath(asset.metadata?.peaks)" /></svg>
          </div>
          <div v-else class="thumb">
            <img v-if="asset.thumbnailUrl" :src="asset.thumbnailUrl" :alt="assetTitle(asset)" loading="lazy">
            <span v-else class="no-thumb"><Icon :name="mediaKind(asset.mimeType) === 'image' ? 'lucide:image' : 'lucide:film'" aria-hidden="true" /></span>
          </div>
          <span v-if="asset.durationMs" class="duration">{{ formatMediaDuration(asset.durationMs) }}</span>
          <button
            class="m-add"
            type="button"
            :aria-label="props.replaceKind ? `Vervangen door ${assetTitle(asset)}` : `${assetTitle(asset)} toevoegen bij de afspeelpositie`"
            @click="addAsset(asset)"
          >
            <Icon :name="props.replaceKind ? 'lucide:replace' : 'lucide:plus'" aria-hidden="true" />
          </button>
          <span class="m-title">{{ assetTitle(asset) }}</span>
        </article>
        <p v-if="!filteredMedia.length" class="empty">{{ search || activeFilter !== 'all' ? 'Geen media gevonden in dit project.' : 'Nog geen media in dit project. Voeg clips, foto’s of muziek toe uit de mediabibliotheek.' }}</p>
      </div>
    </template>

    <!-- Mobile: swipeable template cards -->
    <template v-else-if="props.mobile && props.tab === 'templates'">
      <header class="panel-head">
        <h2>Templates</h2>
        <small class="hint">Tik om toe te voegen bij de afspeelpositie</small>
      </header>
      <div class="chips scroll-x" role="group" aria-label="Templatecategorie">
        <button type="button" :class="{ active: templateCategory === 'all' }" :aria-pressed="templateCategory === 'all'" @click="templateCategory = 'all'">Alle</button>
        <button v-for="category in templateCategories" :key="category" type="button" :class="{ active: templateCategory === category }" :aria-pressed="templateCategory === category" @click="templateCategory = category">{{ category }}</button>
      </div>
      <div class="m-template-rail">
        <div v-for="template in visibleTemplates" :key="template.key" class="m-template-item">
          <button type="button" class="m-template-card" @click="addTemplate(template.key)">
            <span class="template-art" :data-template="template.key" aria-hidden="true">
              <TemplateMotionPreview v-if="movingKey === template.key" :template-key="template.key" />
            </span>
            <strong>{{ template.label }}</strong>
            <small>{{ template.category }} · {{ template.defaultDurationSeconds }}s<template v-if="templateHasSound(template)"> · geluid</template></small>
          </button>
          <button
            type="button"
            class="m-play"
            :aria-label="movingKey === template.key ? `Voorbeeld van ${template.label} stoppen` : `Voorbeeld van ${template.label} afspelen`"
            @click="move(movingKey === template.key ? null : template.key)"
          ><Icon :name="movingKey === template.key ? 'lucide:pause' : 'lucide:play'" aria-hidden="true" /></button>
        </div>
      </div>
      <div v-if="state.presets.length" class="template-group">
        <h3>Mijn presets</h3>
        <div v-for="preset in state.presets" :key="preset.id" class="preset-row">
          <button type="button" class="preset-add" @click="addPreset(preset.id)">
            <strong>{{ preset.name }}</strong>
            <small>{{ MOTION_TEMPLATES[preset.settings.templateKey]?.label }}</small>
          </button>
          <button type="button" class="ghost" :aria-label="`Preset ${preset.name} verwijderen`" @click="deletePreset(preset.id, preset.name)"><Icon name="lucide:trash-2" aria-hidden="true" /></button>
        </div>
      </div>
    </template>

    <template v-else-if="props.tab === 'media'">
      <header class="panel-head">
        <h2>Mediabibliotheek</h2>
      </header>
      <div class="chips" role="tablist">
        <button v-for="option in (['all', 'video', 'image', 'audio'] as const)" :key="option" type="button" :class="{ active: filter === option }" @click="filter = option">
          {{ option === 'all' ? 'Alle' : option === 'video' ? 'Video’s' : option === 'image' ? 'Afbeeldingen' : 'Audio' }}
        </button>
      </div>
      <input v-model="search" class="search" type="search" placeholder="Zoek media…">
      <button class="upload" type="button" @click="pickerOpen = true">
        <Icon name="lucide:plus" aria-hidden="true" />
        <span>Media toevoegen</span>
      </button>
      <p v-if="message" class="message">{{ message }}</p>

      <div class="media-grid">
        <article
          v-for="asset in filteredMedia"
          :key="asset.id"
          class="media-card"
          :class="mediaKind(asset.mimeType)"
          draggable="true"
          :title="`${asset.title || asset.originalFilename} — sleep naar de timeline of dubbelklik om toe te voegen bij de afspeelpositie`"
          @dragstart="dragMedia($event, asset)"
          @dblclick="editor.addMedia(asset)"
        >
          <div v-if="mediaKind(asset.mimeType) === 'audio'" class="audio-thumb">
            <strong><Icon name="lucide:music" aria-hidden="true" /> {{ asset.title || asset.originalFilename }}</strong>
            <svg class="wave" viewBox="0 0 100 40" preserveAspectRatio="none"><path :d="waveformPath(asset.metadata?.peaks)" /></svg>
          </div>
          <div v-else class="thumb">
            <img v-if="asset.thumbnailUrl" :src="asset.thumbnailUrl" :alt="asset.title" loading="lazy">
            <span v-else class="no-thumb"><Icon :name="mediaKind(asset.mimeType) === 'image' ? 'lucide:image' : 'lucide:film'" aria-hidden="true" /></span>
          </div>
          <span v-if="asset.durationMs" class="duration">{{ formatDuration(asset.durationMs) }}</span>
          <footer>
            <span>{{ asset.title || asset.originalFilename }}</span>
            <button
              v-if="!editor.usedAssetIds.value.has(asset.id)"
              type="button"
              title="Uit dit project halen"
              :aria-label="`${asset.title || asset.originalFilename} uit dit project halen`"
              @click="editor.removeFromProject(asset.id)"
            ><Icon name="lucide:x" aria-hidden="true" /></button>
            <button type="button" title="Toevoegen bij de afspeelpositie" @click="editor.addMedia(asset)"><Icon name="lucide:plus" aria-hidden="true" /></button>
          </footer>
        </article>
        <p v-if="!filteredMedia.length" class="empty">{{ search || filter !== 'all' ? 'Geen media gevonden in dit project.' : 'Nog geen media in dit project. Voeg clips, foto’s of muziek toe uit de mediabibliotheek.' }}</p>
      </div>
    </template>

    <template v-else-if="props.tab === 'templates'">
      <header class="panel-head">
        <h2>Motion-templates</h2>
      </header>
      <p class="hint">Sleep naar de Graphics-track of klik om toe te voegen bij de afspeelpositie. Tekst en stijl pas je aan in de inspector.</p>
      <div v-if="state.presets.length" class="template-group">
        <h3>Mijn presets</h3>
        <div v-for="preset in state.presets" :key="preset.id" class="preset-row">
          <button type="button" class="preset-add" draggable="true" @dragstart="dragPreset($event, preset.id)" @click="addPreset(preset.id)">
            <strong>{{ preset.name }}</strong>
            <small>{{ MOTION_TEMPLATES[preset.settings.templateKey]?.label }}</small>
          </button>
          <button type="button" class="ghost" title="Verwijderen" :aria-label="`Preset ${preset.name} verwijderen`" @click="deletePreset(preset.id, preset.name)"><Icon name="lucide:trash-2" aria-hidden="true" /></button>
        </div>
      </div>
      <div v-for="[category, templates] in templateGroups" :key="category" class="template-group">
        <h3>{{ category }}</h3>
        <button
          v-for="template in templates"
          :key="template.key"
          type="button"
          class="template-card"
          :data-template="template.key"
          draggable="true"
          @dragstart="dragTemplate($event, template.key)"
          @click="editor.addTemplate(template.key)"
          @mouseenter="hoverMove(template.key)"
          @mouseleave="move(null)"
          @focus="hoverMove(template.key)"
          @blur="move(null)"
        >
          <span class="template-art" :data-template="template.key" aria-hidden="true">
            <TemplateMotionPreview v-if="movingKey === template.key" :template-key="template.key" />
          </span>
          <span class="template-copy">
            <strong>{{ template.label }}</strong>
            <small>{{ template.description }}</small>
            <em>{{ template.defaultDurationSeconds }}s<template v-if="templateHasSound(template)"> · <Icon name="lucide:volume-2" aria-hidden="true" /> geluid</template></em>
          </span>
        </button>
      </div>
    </template>

    <template v-else>
      <header class="panel-head">
        <h2>Exports</h2>
        <button type="button" class="with-icon ghost" @click="emit('refreshRenders')"><Icon name="lucide:refresh-cw" aria-hidden="true" />Vernieuwen</button>
      </header>
      <p class="hint">Elke export rendert een opgeslagen momentopname van dit project met de renderworker.</p>
      <p v-if="message" class="message">{{ message }}</p>
      <ol class="renders">
        <li v-for="render in state.renders" :key="render.id" :class="render.status">
          <div class="render-row">
            <strong>{{ new Date(render.createdAt).toLocaleString('nl-NL') }}</strong>
            <span class="status">{{ labelFor(renderStatusLabels, render.status) }}</span>
          </div>
          <small>{{ render.width }}<IconTimes />{{ render.height }} · {{ render.durationSeconds }}s<template v-if="render.renderEngine"> · {{ render.renderEngine === 'intel' ? 'Intel GPU' : 'CPU' }}</template></small>
          <div v-if="render.status === 'rendering' || render.status === 'queued'" class="progress"><span :style="{ width: `${render.progress}%` }" /></div>
          <p v-if="render.error && render.status === 'failed'" class="message">{{ render.error }}</p>
          <div class="render-actions">
            <a v-if="render.videoUrl" class="with-icon" :href="render.videoUrl" target="_blank" rel="noopener"><Icon name="lucide:play" aria-hidden="true" />MP4 openen</a>
            <a v-if="render.videoUrl" class="with-icon" :href="render.videoUrl" download><Icon name="lucide:download" aria-hidden="true" />Downloaden</a>
            <button v-if="canRetryRender(render.status)" class="with-icon" type="button" @click="retryRender(render.id)"><Icon name="lucide:rotate-ccw" aria-hidden="true" />Opnieuw proberen</button>
            <button v-if="canCancelRender(render.status)" class="with-icon" type="button" @click="cancelRender(render.id)"><Icon name="lucide:circle-x" aria-hidden="true" />Annuleren</button>
            <button v-if="render.status !== 'rendering'" class="with-icon danger" type="button" @click="deleteRender(render.id)"><Icon name="lucide:trash-2" aria-hidden="true" />Verwijderen</button>
          </div>
        </li>
        <li v-if="!state.renders.length" class="empty">Nog geen exports.</li>
      </ol>
    </template>
  </section>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: .75rem;
  min-height: 0;
  padding: 1rem;
  overflow-y: auto;
}

.panel > * { flex-shrink: 0; }

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

h2 {
  margin: 0;
  font-size: 1.05rem;
}

h3 {
  margin: .5rem 0 .4rem;
  color: var(--ve-muted);
  font-size: .72rem;
  letter-spacing: .12em;
  text-transform: uppercase;
}

.hint {
  margin: 0;
  color: var(--ve-muted);
  font-size: .8rem;
  line-height: 1.4;
}

.chips {
  display: flex;
  gap: .25rem;
}

.chips button {
  padding: .35rem .7rem;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--ve-muted);
  font-size: .8rem;
  cursor: pointer;
}

.chips button.active {
  background: var(--ve-raised);
  color: var(--ve-text);
}

.search {
  width: 100%;
  padding: .55rem .75rem;
  border: 1px solid var(--ve-border);
  border-radius: 8px;
  background: var(--ve-bg);
  color: var(--ve-text);
}

.upload {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .45rem;
  padding: .65rem;
  border: 0;
  border-radius: 8px;
  background: var(--ve-accent);
  color: #fff;
  font-weight: 700;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}


.message {
  margin: 0;
  color: #fca5a5;
  font-size: .8rem;
}

.media-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: .6rem;
}

.media-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: .3rem;
  cursor: grab;
}

.thumb, .audio-thumb {
  aspect-ratio: 16 / 10;
  overflow: hidden;
  border: 1px solid var(--ve-border);
  border-radius: 8px;
  background: var(--ve-raised);
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
}

.no-thumb {
  display: grid;
  height: 100%;
  place-items: center;
  color: var(--ve-muted);
  font-size: 1.4rem;
}

.audio-thumb {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: .5rem;
}

.audio-thumb strong {
  overflow: hidden;
  font-size: .72rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.audio-thumb .wave {
  width: 100%;
  height: 40%;
}

.audio-thumb .wave path {
  stroke: #4ade80;
  stroke-width: .8;
  vector-effect: non-scaling-stroke;
}

.duration {
  position: absolute;
  top: .35rem;
  right: .35rem;
  padding: .1rem .35rem;
  border-radius: 4px;
  background: rgba(0, 0, 0, .7);
  font-size: .68rem;
  font-variant-numeric: tabular-nums;
}

.media-card footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .25rem;
  font-size: .75rem;
}

.media-card footer span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-card footer button {
  display: inline-flex;
  border: 0;
  background: none;
  color: var(--ve-muted);
  cursor: pointer;
}

.media-card footer button:hover { color: var(--ve-text); }

.empty {
  grid-column: 1 / -1;
  color: var(--ve-muted);
  font-size: .82rem;
}

.template-group {
  display: flex;
  flex-direction: column;
  gap: .45rem;
}

.template-card {
  display: grid;
  grid-template-columns: 72px 1fr;
  gap: .7rem;
  align-items: center;
  padding: .5rem;
  border: 1px solid var(--ve-border);
  border-radius: 10px;
  background: var(--ve-raised);
  color: var(--ve-text);
  text-align: left;
  cursor: grab;
}

.template-card:hover { border-color: var(--ve-accent); }

/* Real stills of each template, rendered by `npm run templates:previews`. */
.template-art {
  position: relative;
  display: block;
  aspect-ratio: 9 / 16;
  overflow: hidden;
  border-radius: 7px;
  background: #150c24 center / cover no-repeat;
}

.template-art[data-template="gig-announcement"] { background-image: url("/brand/templates/gig-announcement.webp"); }
.template-art[data-template="recap-intro"] { background-image: url("/brand/templates/recap-intro.webp"); }
.template-art[data-template="review"] { background-image: url("/brand/templates/review.webp"); }
.template-art[data-template="upcoming-gigs"] { background-image: url("/brand/templates/upcoming-gigs.webp"); }
.template-art[data-template="logo-sting"] { background-image: url("/brand/templates/logo-sting.webp"); }
.template-art[data-template="lower-third"] { background-image: url("/brand/templates/lower-third.webp"); }
.template-art[data-template="hype-title"] { background-image: url("/brand/templates/hype-title.webp"); }
.template-art[data-template="photo-drop"] { background-image: url("/brand/templates/photo-drop.webp"); }
.template-art[data-template="clip-recap"] { background-image: url("/brand/templates/clip-recap.webp"); }
.template-art[data-template="neon-logo-reveal"] { background-image: url("/brand/templates/neon-logo-reveal.webp"); }
.template-art[data-template="lightning-banner"] { background-image: url("/brand/templates/lightning-banner.webp"); }
.template-art[data-template="electric-gig-poster"] { background-image: url("/brand/templates/electric-gig-poster.webp"); }
.template-art[data-template="now-playing"] { background-image: url("/brand/templates/now-playing.webp"); }
.template-art[data-template="bolt-transition"] { background-image: url("/brand/templates/bolt-transition.webp"); }
.template-art[data-template="wait-for-it"] { background-image: url("/brand/templates/wait-for-it.webp"); }
.template-art[data-template="wait-for-it-lower-third"] { background-image: url("/brand/templates/wait-for-it-lower-third.webp"); }
.template-art[data-template="year-intro"] { background-image: url("/brand/templates/year-intro.webp"); }
.template-art[data-template="year-stats"] { background-image: url("/brand/templates/year-stats.webp"); }
.template-art[data-template="year-tour"] { background-image: url("/brand/templates/year-tour.webp"); }
.template-art[data-template="year-reel"] { background-image: url("/brand/templates/year-reel.webp"); }
.template-art[data-template="year-moment"] { background-image: url("/brand/templates/year-moment.webp"); }
.template-art[data-template="year-change"] { background-image: url("/brand/templates/year-change.webp"); }
.template-art[data-template="neon-outro"] { background-image: url("/brand/templates/neon-outro.webp"); }

.preset-row {
  display: flex;
  gap: .4rem;
}

.preset-add {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: .1rem;
  min-width: 0;
  min-height: 44px;
  padding: .5rem .65rem;
  border: 1px solid var(--ve-border);
  border-radius: 10px;
  background: var(--ve-raised);
  color: var(--ve-text);
  text-align: left;
  cursor: pointer;
}

.preset-add:hover { border-color: var(--ve-accent); }
.preset-add strong { overflow: hidden; font-size: .85rem; text-overflow: ellipsis; white-space: nowrap; }
.preset-add small { color: var(--ve-muted); font-size: .72rem; }

.template-copy {
  display: flex;
  flex-direction: column;
  gap: .15rem;
}

.template-copy strong { font-size: .85rem; }

.template-copy small {
  color: var(--ve-muted);
  font-size: .72rem;
  line-height: 1.3;
}

.template-copy em {
  color: var(--ve-muted);
  font-size: .68rem;
  font-style: normal;
}

.ghost {
  padding: .3rem .6rem;
  border: 1px solid var(--ve-border);
  border-radius: 6px;
  background: none;
  color: var(--ve-text);
  font-size: .75rem;
  cursor: pointer;
}

.renders {
  display: flex;
  flex-direction: column;
  gap: .6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.renders li {
  display: flex;
  flex-direction: column;
  gap: .3rem;
  padding: .7rem;
  border: 1px solid var(--ve-border);
  border-radius: 10px;
  background: var(--ve-raised);
  font-size: .8rem;
}

.renders li.empty {
  border: 0;
  background: none;
  color: var(--ve-muted);
}

.render-row {
  display: flex;
  justify-content: space-between;
  gap: .5rem;
}

.status {
  color: var(--ve-muted);
  text-transform: capitalize;
}

.completed .status { color: #4ade80; }
.failed .status { color: #f87171; }

.renders small { color: var(--ve-muted); }

.progress {
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--ve-border);
}

.progress span {
  display: block;
  height: 100%;
  background: var(--ve-accent);
  transition: width .3s;
}

.render-actions {
  display: flex;
  flex-wrap: wrap;
  gap: .6rem;
}

.render-actions a, .render-actions button {
  padding: 0;
  border: 0;
  background: none;
  color: #c4b5fd;
  font-size: .78rem;
  cursor: pointer;
}
/* --- Mobile tabs ---------------------------------------------------------------- */

.panel.mobile {
  gap: .65rem;
  padding: .75rem 1rem 1rem;
  overscroll-behavior: contain;
}

.mobile .panel-head { gap: .75rem; min-height: 44px; }
.mobile .panel-head .hint { font-size: .75rem; }

.pill {
  display: inline-flex;
  align-items: center;
  gap: .4rem;
  min-height: 40px;
  padding: 0 1rem;
  border: 0;
  border-radius: 999px;
  background: var(--ve-accent);
  box-shadow: 0 0 18px rgba(124, 58, 237, .45);
  color: #fff;
  font-size: .82rem;
  font-weight: 700;
  cursor: pointer;
}


.scroll-x {
  overflow-x: auto;
  scrollbar-width: none;
}

.scroll-x::-webkit-scrollbar { display: none; }

.mobile .chips { gap: .4rem; }

.mobile .chips button {
  flex: none;
  min-height: 36px;
  padding: 0 .95rem;
  border: 1px solid var(--ve-border);
  border-radius: 999px;
  font-size: .8rem;
}

.mobile .chips button.active {
  border-color: var(--ve-accent);
  background: rgba(124, 58, 237, .28);
}

.mobile .search { min-height: 44px; font-size: 16px; }

.replace-hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .6rem;
  margin: 0;
  padding: .55rem .75rem;
  border: 1px solid rgba(167, 139, 250, .4);
  border-radius: 10px;
  background: rgba(124, 58, 237, .16);
  font-size: .8rem;
}

.replace-hint button {
  min-height: 36px;
  padding: 0 .8rem;
  border: 1px solid var(--ve-border);
  border-radius: 8px;
  background: var(--ve-raised);
  color: var(--ve-text);
  cursor: pointer;
}

.m-media-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: .5rem;
}

.m-media-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: .25rem;
  min-width: 0;
}

.m-media-card .thumb, .m-media-card .audio-thumb {
  aspect-ratio: 1;
  border-radius: 10px;
}

.m-media-card .audio-thumb {
  align-items: center;
  justify-content: center;
  gap: .4rem;
  color: #4ade80;
}

.m-media-card .duration {
  top: auto;
  right: auto;
  bottom: 1.6rem;
  left: .35rem;
}

.m-title {
  overflow: hidden;
  color: var(--ve-muted);
  font-size: .7rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.m-add {
  position: absolute;
  top: .3rem;
  right: .3rem;
  display: grid;
  width: 36px;
  height: 36px;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: var(--ve-accent);
  box-shadow: 0 2px 10px rgba(0, 0, 0, .5), 0 0 12px rgba(124, 58, 237, .6);
  color: #fff;
  cursor: pointer;
}

/* Extend the tap area to the whole thumbnail. */
.m-media-card .m-add::before {
  position: absolute;
  inset: -.3rem -.3rem auto auto;
  width: 44px;
  height: 44px;
  content: "";
}

.m-add svg { width: 18px; height: 18px; }

.m-add.round {
  position: static;
  flex: none;
  width: 40px;
  height: 40px;
  box-shadow: none;
}

.m-template-rail {
  display: flex;
  gap: .7rem;
  margin: 0 -1rem;
  padding: 0 1rem .3rem;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scroll-padding: 0 1rem;
  scrollbar-width: none;
}

.m-template-rail::-webkit-scrollbar { display: none; }

.m-template-item {
  position: relative;
  flex: none;
  width: 28%;
  min-width: 96px;
  max-width: 118px;
  scroll-snap-align: start;
}

.m-play {
  position: absolute;
  top: 0;
  right: 0;
  display: grid;
  width: 44px;
  height: 44px;
  padding: 0;
  place-items: center;
  border: 0;
  background: none;
  color: #fff;
  cursor: pointer;
}

.m-play > * {
  box-sizing: content-box;
  padding: 7px;
  border-radius: 50%;
  background: rgba(0, 0, 0, .6);
}

.m-template-card {
  display: flex;
  flex-direction: column;
  gap: .3rem;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: var(--ve-text);
  text-align: left;
  cursor: pointer;
}

.m-template-card .template-art {
  border: 2px solid var(--ve-border);
  border-radius: 12px;
}

.m-template-card:focus-visible .template-art,
.m-template-card:active .template-art {
  border-color: var(--ve-accent);
  box-shadow: 0 0 16px rgba(124, 58, 237, .5);
}

.m-template-card strong { font-size: .8rem; }
.m-template-card small { color: var(--ve-muted); font-size: .7rem; }

.mobile .renders li { padding: .85rem; }

.mobile .render-actions { gap: .4rem; }

.mobile .render-actions a, .mobile .render-actions button {
  display: inline-flex;
  align-items: center;
  gap: .35rem;
  min-height: 40px;
  padding: 0 .8rem;
  border: 1px solid var(--ve-border);
  border-radius: 9px;
  background: var(--ve-panel);
  text-decoration: none;
}

.mobile .render-actions .danger { color: #fca5a5; }

.mobile .ghost { min-height: 40px; padding: 0 .8rem; }

.mobile button:focus-visible, .mobile a:focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: 2px;
}
</style>
