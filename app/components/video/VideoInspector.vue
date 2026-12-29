<script setup lang="ts">
import {
  MAX_BACKDROP,
  MAX_PROJECT_SECONDS,
  VIDEO_ASPECTS,
  VIDEO_ASPECT_KEYS,
  VIDEO_FPS_OPTIONS,
  defaultCrop,
  defaultTransform,
  graphicBackdrop,
  mediaFit,
  type ItemCrop,
  type MediaFit,
  type ItemTransform,
  type TimelineItem,
  type VideoAspect,
  type VideoProject,
} from '~~/shared/video-project'
import { LUCIDE_ICONS, LUCIDE_ICON_GROUPS } from '~~/shared/lucide-icons'
import { adjacentClip, setClipTransition, updateItem } from '~~/shared/video-timeline'
import {
  TRANSITIONS,
  clipTransition,
  createTransition,
  maxTransitionFrames,
  supportsTransitions,
  transitionTotalFrames,
  type ClipTransitionEdge,
  type TransitionKey,
} from '~~/shared/video-transitions'
import {
  KEYFRAME_EASINGS,
  KEYFRAME_EASING_LABELS,
  clearKeyframes,
  hasKeyframes,
  itemOpacityAt,
  itemTransformAt,
  itemVolumeAt,
  keyframeAt,
  keyframePropsFor,
  setKeyframeEasing,
  setValueAt,
  type KeyframeEasing,
  type KeyframeProp,
} from '~~/shared/video-keyframes'
import {
  BACKDROP_STYLES,
  ENTRANCE_ANIMATIONS,
  EXIT_ANIMATIONS,
  MOTION_ACCENTS,
  MOTION_TEMPLATES,
  clipQuote,
  fieldApplies,
  iconProp,
  joinListRow,
  listProp,
  readingSeconds,
  selectProp,
  splitListRow,
  textProp,
  type TemplateField,
} from '~~/shared/video-templates'
import {
  gigFieldKeys,
  gigListProps,
  gigListRow,
  gigPickerLabel,
  gigTemplateKind,
  gigTemplateProps,
  upcomingPublicGigs,
  type TemplateGig,
} from '~~/shared/template-gigs'
import { DEFAULT_ITEM_SOUND, TEMPLATE_SOUNDS, graphicSoundCues, type ItemSound } from '~~/shared/template-sounds'
import { MOTION_BLUR_QUALITIES, MOTION_BLUR_QUALITY_KEYS, itemMoves, projectMotionBlur, type MotionBlurQuality, type ProjectMotionBlur } from '~~/shared/video-motion-blur'
import { BEAT_TEMPLATES } from '~~/shared/template-beats'
import { INSTANT_TEMPLATES } from '~~/shared/template-time'
import { MAX_PRESET_NAME } from '~~/shared/template-presets'
import { reviewStars } from '~~/shared/reviews'
import { apiErrorMessage } from '~/utils/api-error'
import ReviewPickerDialog, { type TemplateReview } from '~/components/video/ReviewPickerDialog.vue'
import GigPickerDialog from '~/components/video/GigPickerDialog.vue'
import TransitionPicker from '~/components/video/TransitionPicker.vue'
import KeyframeButton from '~/components/video/KeyframeButton.vue'
import ScrubLabel from '~/components/video/ScrubLabel.vue'
import { useWaveforms } from '~/composables/useWaveforms'
import { MAX_BPM, MIN_BPM, withDownbeatAt, type BeatGrid } from '~~/shared/beat-grid'
import { useVideoEditor } from '~/composables/useVideoEditor'

// `mobile` turns the inspector into the contextual Edit tab: touch-sized
// controls and collapsible sections instead of one long form.
const props = defineProps<{ mobile?: boolean }>()

const editor = useVideoEditor()
const { state } = editor
const sectionTag = computed(() => props.mobile ? 'details' : 'section')
const headingTag = computed(() => props.mobile ? 'summary' : 'h3')
const item = computed(() => editor.selection.value?.item || null)
const template = computed(() => item.value?.type === 'graphic' ? MOTION_TEMPLATES[item.value.templateKey] : null)
const fps = computed(() => state.project.fps)
// What the selected graphic would play with its sound on, for the hint list.
const soundCues = computed(() => {
  const current = item.value
  if (current?.type !== 'graphic') return []
  return graphicSoundCues({ ...current, sound: { ...DEFAULT_ITEM_SOUND, ...current.sound, enabled: true } }, state.project.fps)
})
const soundTrackMuted = computed(() => editor.selection.value?.track.muted ?? false)

function setSound(change: Partial<ItemSound>, key = '') {
  patch((target) => {
    if (target.type === 'graphic') target.sound = { ...DEFAULT_ITEM_SOUND, ...target.sound, ...change }
  }, key)
}

function patch(mutator: (target: TimelineItem) => void, key = '') {
  if (!item.value) return
  editor.patchItem(item.value.id, mutator, key ? `${item.value.id}:${key}` : '')
}

function seconds(frames: number) {
  return Math.round(frames / fps.value * 100) / 100
}

// Transitions: one edge at a time, so the picker is shown once.
const transitionEdge = ref<ClipTransitionEdge>('in')
const transitionClip = computed(() => item.value && supportsTransitions(item.value) ? item.value : null)
const edgeTransition = computed(() => transitionClip.value ? clipTransition(transitionClip.value, transitionEdge.value) : null)
const linkedClip = computed(() => transitionClip.value ? adjacentClip(state.project, transitionClip.value.id, transitionEdge.value) : null)

function setTransition(key: TransitionKey | null) {
  if (!transitionClip.value) return
  // Switching preset keeps a length the user already chose, unless the new one counts frames differently (see TransitionMode).
  const current = edgeTransition.value
  const keepLength = key && current && TRANSITIONS[current.key].mode === TRANSITIONS[key].mode
  const next = key ? { key, frames: keepLength ? current.frames : createTransition(key, fps.value).frames } : null
  editor.commit(setClipTransition(state.project, transitionClip.value.id, transitionEdge.value, next))
}

function setTransitionFrames(frames: number) {
  const current = edgeTransition.value
  if (!transitionClip.value || !current || !Number.isFinite(frames)) return
  const next = { ...current, frames: Math.max(1, Math.min(maxTransitionFrames(transitionClip.value, current.key), Math.round(frames))) }
  editor.commit(setClipTransition(state.project, transitionClip.value.id, transitionEdge.value, next), `${transitionClip.value.id}:transition:${transitionEdge.value}`)
}

function setTiming(key: 'start' | 'duration', value: number) {
  if (!Number.isFinite(value)) return
  if (!item.value) return
  const frames = Math.max(key === 'duration' ? 3 : 0, Math.round(value * fps.value))
  // Go through the timeline operations so clips never overlap or overrun their source.
  editor.commit(key === 'start'
    ? editor.move(item.value.id, frames)
    : editor.trim(state.project, item.value.id, 'end', frames - item.value.duration))
}

/** Values at the playhead: keyframes drive them where there are any, otherwise the static value. */
const frameInItem = computed(() => item.value ? state.frame - item.value.start : 0)
const now = computed(() => {
  const current = item.value
  if (!current) return null
  const at = frameInItem.value
  return {
    transform: 'transform' in current ? itemTransformAt(current, at) : null,
    opacity: itemOpacityAt(current, at),
    volume: itemVolumeAt(current, at),
  }
})
const tf = computed(() => now.value?.transform ?? defaultTransform())
const animatedHere = computed(() => item.value ? hasKeyframes(item.value) : false)
const keyframeHere = computed(() => {
  const current = item.value
  return current ? keyframePropsFor(current).some(prop => keyframeAt(current, prop, frameInItem.value)) : false
})
const easingHere = computed(() => {
  const current = item.value
  if (!current) return 'linear' as KeyframeEasing
  for (const prop of keyframePropsFor(current)) {
    const keyframe = keyframeAt(current, prop, frameInItem.value)
    if (keyframe) return keyframe.easing
  }
  return 'linear' as KeyframeEasing
})

function setKeyframedValue(prop: KeyframeProp, value: number, key = prop as string) {
  if (!Number.isFinite(value)) return
  patch((target) => {
    setValueAt(target, prop, state.frame - target.start, value)
  }, key)
}

function setEasing(easing: KeyframeEasing) {
  patch((target) => {
    setKeyframeEasing(target, state.frame - target.start, easing)
  }, 'easing')
}

// --- Motion blur ---------------------------------------------------------------

const blur = computed(() => projectMotionBlur(state.project))
const itemBlur = computed(() => item.value && item.value.type !== 'audio' ? item.value.motionBlur ?? blur.value.strength : 0)
const blurNote = computed(() => {
  const current = item.value
  if (!blur.value.enabled) return 'Zet motion blur eerst aan bij de projectinstellingen (kies niets in de timeline).'
  if (!current || !itemMoves(current)) return 'Dit item beweegt niet, dus er wordt geen blur toegepast. Voeg keyframes toe of kies een in-/uitanimatie.'
  return current.motionBlur === undefined ? 'Volgt de sterkte van het project.' : 'Eigen sterkte voor dit item (0% = nooit blur).'
})

function setProjectBlur(change: Partial<ProjectMotionBlur>) {
  editor.patchProject((project) => {
    project.motionBlur = { ...projectMotionBlur(project), ...change }
  }, 'motionBlur')
}

function setItemBlur(value: number | undefined) {
  patch((target) => {
    if (target.type === 'audio') return
    if (value === undefined) delete target.motionBlur
    else target.motionBlur = Math.min(1, Math.max(0, value))
  }, 'motionBlur')
}

function clearAnimation() {
  patch(target => clearKeyframes(target, keyframePropsFor(target)))
}

function setTransform(key: keyof ItemTransform, value: number) {
  setKeyframedValue(key, value, `transform.${key}`)
}

// Scrubbing a label is one undo step: the drag edits the project transiently
// from a snapshot taken when it starts.
let scrubBase: VideoProject | null = null

function scrubStart() {
  scrubBase = JSON.parse(JSON.stringify(toRaw(state.project))) as VideoProject
  editor.beginTransient()
}

function scrubTransform(key: keyof ItemTransform, value: number) {
  const id = item.value?.id
  if (!scrubBase || !id) return
  editor.transient(updateItem(scrubBase, id, (target) => {
    setValueAt(target, key, state.frame - target.start, value)
  }))
}

function scrubEnd() {
  scrubBase = null
  editor.endTransient()
}

const currentFit = computed(() => {
  const selection = editor.selection.value
  return selection && 'crop' in selection.item ? mediaFit(selection.item, selection.track.kind) : 'cover'
})

function setFit(fit: MediaFit) {
  patch((target) => {
    if ('crop' in target) target.fit = fit
  })
}

// --- Beat grid (audio) ---------------------------------------------------------

const { waveforms, gridFor } = useWaveforms()
const beatGrid = computed(() => item.value?.type === 'audio' ? gridFor(item.value) : null)
const waveformState = computed(() => {
  if (item.value?.type !== 'audio') return 'none'
  return waveforms.has(item.value.assetId) ? 'ready' : 'loading'
})
/** Source time under the playhead for the selected audio clip. */
const playheadSourceTime = computed(() => {
  const clip = item.value
  if (clip?.type !== 'audio') return 0
  return (state.frame - clip.start + clip.trimStart) / fps.value
})
const gridNote = computed(() => {
  const clip = item.value
  if (clip?.type !== 'audio') return ''
  if (waveformState.value === 'loading') return 'Track analyseren…'
  const detected = waveforms.get(clip.assetId)?.grid
  if (clip.beatGrid) return detected ? `Handmatig aangepast (gedetecteerd: ${detected.bpm.toFixed(2)} BPM).` : 'Handmatig ingesteld.'
  return detected ? 'Gedetecteerd op basis van de kicks. Clips klikken vast op deze beats.' : 'Geen duidelijke beat gevonden in deze track.'
})

function setGrid(grid: BeatGrid | undefined) {
  if (grid && (!Number.isFinite(grid.bpm) || grid.bpm < MIN_BPM / 2 || grid.bpm > MAX_BPM * 2)) return
  patch((target) => {
    if (target.type !== 'audio') return
    if (grid) target.beatGrid = { bpm: Math.round(grid.bpm * 100) / 100, offset: withDownbeatAt(grid, grid.offset).offset }
    else delete target.beatGrid
  })
}

function downbeatAtPlayhead() {
  if (beatGrid.value) setGrid(withDownbeatAt(beatGrid.value, playheadSourceTime.value))
}

function setCrop(key: keyof ItemCrop, value: number) {
  patch((target) => {
    if ('crop' in target) target.crop[key] = Math.min(0.45, Math.max(0, value / 100))
  }, `crop.${key}`)
}

function resetTransform() {
  patch((target) => {
    if ('transform' in target) target.transform = defaultTransform()
    if ('crop' in target) target.crop = defaultCrop()
    clearKeyframes(target, ['x', 'y', 'scale', 'rotation'])
  })
}

function setField(field: TemplateField, value: string | string[]) {
  patch((target) => {
    if (target.type !== 'graphic') return
    target.templateProps[field.key] = value
    // Typing over the gig's date, time or venue makes the content manual again.
    if (target.gigId && gigFieldKeys(target.templateKey).includes(field.key)) delete target.gigId
  }, `field.${field.key}`)
}

/** Fields that apply to the choices made, e.g. no button text on an outro without a button. */
const visibleFields = computed(() => {
  const current = item.value
  if (current?.type !== 'graphic' || !template.value) return []
  return template.value.fields.filter(field => fieldApplies(current.templateKey, current.templateProps, field))
})

// --- Review data -------------------------------------------------------------------

const reviewPickerOpen = ref(false)
/** Seconds the quote needs to be read, when the item is shorter than that. */
const readingTime = computed(() => {
  const current = item.value
  if (current?.type !== 'graphic' || current.templateKey !== 'review') return null
  const needed = readingSeconds(textProp(current.templateProps, 'quote'))
  return seconds(current.duration) < needed ? needed : null
})

function pickReview(review: TemplateReview) {
  reviewPickerOpen.value = false
  const current = item.value
  if (current?.type !== 'graphic') return
  const quote = clipQuote(review.comment)
  // Text and length change together, as one undo step.
  const filled = updateItem(state.project, current.id, (target) => {
    if (target.type === 'graphic') Object.assign(target.templateProps, { rating: reviewStars(review.rating), quote, highlight: '', source: review.author })
  })
  const missing = Math.round(readingSeconds(quote) * fps.value) - current.duration
  editor.commit(missing > 0 ? editor.trim(filled, current.id, 'end', missing) : filled)
}

// --- Beat and start ----------------------------------------------------------------

const followsBeat = computed(() => item.value?.type === 'graphic' && BEAT_TEMPLATES.includes(item.value.templateKey) && !(item.value.templateKey === 'hype-title' && selectProp('hype-title', item.value.templateProps, 'mode') === 'banner'))
const beatHere = computed(() => item.value?.type === 'graphic' ? editor.beatFor(item.value) : null)
const canBeInstant = computed(() => item.value?.type === 'graphic' && INSTANT_TEMPLATES.includes(item.value.templateKey))

function setBeat(on: boolean) {
  const beat = beatHere.value
  patch((target) => {
    if (target.type !== 'graphic') return
    if (on && beat) target.beat = { ...beat }
    else delete target.beat
  })
}

function setInstant(on: boolean) {
  patch((target) => {
    if (target.type !== 'graphic') return
    if (on) target.instant = true
    else delete target.instant
  })
}

// --- Presets -----------------------------------------------------------------------

const presetName = ref('')
const presetMessage = ref('')
const presetSaving = ref(false)
watch(() => item.value?.id, () => {
  presetName.value = presetMessage.value = ''
  reviewPickerOpen.value = false
})

async function savePreset() {
  const name = presetName.value.trim()
  if (item.value?.type !== 'graphic' || !name || presetSaving.value) return
  presetSaving.value = true
  try {
    await editor.savePreset(item.value, name)
    presetName.value = ''
    presetMessage.value = `“${name}” staat nu bij Templates onder Mijn presets.`
  } catch (error) {
    presetMessage.value = apiErrorMessage(error, 'Preset bewaren is niet gelukt.')
  } finally {
    presetSaving.value = false
  }
}

// --- Gig data (announce templates) ------------------------------------------------

const cropSideLabels = { top: 'Boven', right: 'Rechts', bottom: 'Onder', left: 'Links' } as const
const gigKind = computed(() => item.value?.type === 'graphic' ? gigTemplateKind(item.value.templateKey, item.value.templateProps) : null)
const linkedGigId = computed(() => item.value?.type === 'graphic' ? item.value.gigId || '' : '')
/** Only public gigs are filled in automatically; private ones can still be picked by hand. */
const publicGigs = computed(() => upcomingPublicGigs(state.gigs))
const gigNote = computed(() => {
  if (linkedGigId.value) return 'Datum, tijd en locatie komen uit deze gig. Als je ze bewerkt, schakel je over op handmatig.'
  return state.gigs.length ? 'Kies een gig om datum, tijd en locatie in te vullen.' : 'Geen aankomende geboekte gigs in de agenda.'
})

function selectGig(gig: TemplateGig | null) {
  patch((target) => {
    if (target.type !== 'graphic') return
    if (!gig) {
      delete target.gigId
      return
    }
    Object.assign(target.templateProps, gigTemplateProps(target.templateKey, gig))
    target.gigId = gig.id
  })
}

function fillNextGigs() {
  const props = gigListProps(publicGigs.value)
  patch((target) => {
    if (target.type === 'graphic') Object.assign(target.templateProps, props)
  })
}

const gigPickerField = ref<TemplateField | null>(null)
// Single-gig templates have no list field; this stand-in marks their picker as open.
const singleGigField = { key: '__gig', label: 'Gig', kind: 'text' } as TemplateField
const linkedGigLabel = computed(() => {
  if (!linkedGigId.value) return 'Gig uit de agenda kiezen…'
  const gig = state.gigs.find(entry => entry.id === linkedGigId.value)
  return gig ? gigPickerLabel(gig) : 'Gekoppelde gig (niet meer aankomend)'
})

function pickGig(field: TemplateField, gig: TemplateGig) {
  addListRow(field, gigListRow(gig).slice(0, field.maxLength || 160))
  if (listValue(field).length >= (field.maxItems || 6)) gigPickerField.value = null
}

// Reordering list rows: arrow buttons and drag and drop share one move.
const dragIndex = ref<number | null>(null)
const dragOverIndex = ref<number | null>(null)
// Only the grip starts a drag, so text in the inputs stays selectable.
const dragArmed = ref<number | null>(null)

function moveListRow(field: TemplateField, from: number, to: number) {
  const rows = [...listValue(field)]
  if (from === to || from < 0 || to < 0 || from >= rows.length || to >= rows.length) return
  const [row] = rows.splice(from, 1)
  rows.splice(to, 0, row!)
  setField(field, rows)
}

function dropListRow(field: TemplateField, to: number) {
  if (dragIndex.value !== null) moveListRow(field, dragIndex.value, to)
  dragIndex.value = dragOverIndex.value = dragArmed.value = null
}

function listValue(field: TemplateField) {
  return item.value?.type === 'graphic' ? listProp(item.value.templateProps, field.key) : []
}

function textValue(field: TemplateField) {
  return item.value?.type === 'graphic' ? textProp(item.value.templateProps, field.key) : ''
}

function iconValue(field: TemplateField) {
  return item.value?.type === 'graphic' ? iconProp(item.value.templateKey, item.value.templateProps, field.key) : null
}

function selectValue(field: TemplateField) {
  return item.value?.type === 'graphic' ? selectProp(item.value.templateKey, item.value.templateProps, field.key) : ''
}

function isVideoAsset(assetId: string) {
  return editor.mediaById.value.get(assetId)?.mimeType.startsWith('video/') ?? false
}

/** Start points live in their own list next to the media, so both change together. */
function startPoint(field: TemplateField, index: number) {
  return item.value?.type === 'graphic' && field.startsKey ? listProp(item.value.templateProps, field.startsKey)[index] ?? '' : ''
}

function setStartPoints(field: TemplateField, change: (starts: string[]) => void, key = '') {
  patch((target) => {
    if (target.type !== 'graphic' || !field.startsKey) return
    const starts = listProp(target.templateProps, field.key).map((_, index) => listProp(target.templateProps, field.startsKey!)[index] ?? '')
    change(starts)
    target.templateProps[field.startsKey] = starts
  }, key)
}

function setStartPoint(field: TemplateField, index: number, value: string) {
  const seconds = Math.max(0, Number(value) || 0)
  setStartPoints(field, (starts) => { starts[index] = seconds ? String(seconds) : '' }, `field.${field.startsKey}.${index}`)
}

function setMediaRow(field: TemplateField, index: number, value: string) {
  patch((target) => {
    if (target.type !== 'graphic') return
    const rows = [...listProp(target.templateProps, field.key)]
    rows[index] = value
    target.templateProps[field.key] = rows
    // Another clip starts at its own beginning.
    if (field.startsKey) target.templateProps[field.startsKey] = rows.map((_, row) => row === index ? '' : listProp(target.templateProps, field.startsKey!)[row] ?? '')
  })
}

function removeMediaRow(field: TemplateField, index: number) {
  patch((target) => {
    if (target.type !== 'graphic') return
    const rows = listProp(target.templateProps, field.key)
    if (field.startsKey) target.templateProps[field.startsKey] = rows.map((_, row) => listProp(target.templateProps, field.startsKey!)[row] ?? '').filter((_, row) => row !== index)
    target.templateProps[field.key] = rows.filter((_, row) => row !== index)
  })
}

function assetUrl(assetId: string) {
  return editor.mediaById.value.get(assetId)?.url || null
}

function clearAssetField(field: TemplateField, value: string | null) {
  if (!value) setField(field, '')
}

function clearListAssetField(field: TemplateField, index: number, value: string | null) {
  if (!value) setMediaRow(field, index, '')
}

function setListRow(field: TemplateField, index: number, value: string) {
  const rows = [...listValue(field)]
  rows[index] = value
  setField(field, rows)
}

/** Updates one column of a structured list row. */
function setListColumn(field: TemplateField, index: number, key: string, value: string) {
  if (!field.columns) return
  const columns = splitListRow(listValue(field)[index] || '', field.columns)
  setListRow(field, index, joinListRow({ ...columns, [key]: value }, field.columns))
}

function addListRow(field: TemplateField, value = '') {
  setField(field, [...listValue(field), value].slice(0, field.maxItems || 6))
}

function removeListRow(field: TemplateField, index: number) {
  setField(field, listValue(field).filter((_, row) => row !== index))
}

function setProjectDuration(value: number) {
  if (!Number.isFinite(value)) return
  editor.patchProject((project) => {
    project.durationFrames = Math.min(MAX_PROJECT_SECONDS * project.fps, Math.max(project.fps, Math.round(value * project.fps)))
  }, 'project.duration')
}

// Changing fps rescales every frame-based value so timing stays the same in seconds.
function setFps(value: number) {
  editor.patchProject((project) => {
    const ratio = value / project.fps
    const scale = (frames: number) => Math.round(frames * ratio)
    project.fps = value
    project.durationFrames = scale(project.durationFrames)
    for (const track of project.tracks) {
      for (const entry of track.items) {
        entry.start = scale(entry.start)
        entry.duration = Math.max(3, scale(entry.duration))
        if (entry.type === 'video' || entry.type === 'audio') entry.trimStart = scale(entry.trimStart)
        if (entry.type === 'audio') {
          entry.fadeIn = scale(entry.fadeIn)
          entry.fadeOut = scale(entry.fadeOut)
        }
        if (entry.type === 'graphic') {
          entry.entranceFrames = Math.min(120, scale(entry.entranceFrames))
          entry.exitFrames = Math.min(120, scale(entry.exitFrames))
        }
      }
    }
  })
}

const assetTitle = computed(() => {
  if (!item.value || item.value.type === 'graphic') return ''
  const asset = editor.mediaById.value.get(item.value.assetId)
  return asset?.title || asset?.originalFilename || 'Media ontbreekt'
})
</script>

<template>
  <aside class="inspector" :class="{ mobile: props.mobile }">
    <!-- Project settings when nothing is selected -->
    <template v-if="!item">
      <div v-if="props.mobile" class="empty-state">
        <Icon name="lucide:mouse-pointer-click" aria-hidden="true" />
        <p>Kies een clip, afbeelding, tekst of audio-item in de timeline om het te bewerken.</p>
      </div>
      <header v-else class="head">
        <div>
          <h2>Project</h2>
          <small>Kies een clip of graphic om te bewerken</small>
        </div>
      </header>
      <component :is="sectionTag" class="block">
        <component :is="headingTag">{{ props.mobile ? 'Projectinstellingen' : 'Uitvoer' }}</component>
        <label class="row"><span>Formaat</span>
          <select :value="state.project.aspect" @change="editor.setAspect(($event.target as HTMLSelectElement).value as VideoAspect)">
            <option v-for="key in VIDEO_ASPECT_KEYS" :key="key" :value="key">{{ VIDEO_ASPECTS[key].label }}</option>
          </select>
        </label>
        <label class="row"><span>FPS</span>
          <select :value="state.project.fps" @change="setFps(Number(($event.target as HTMLSelectElement).value))">
            <option v-for="value in VIDEO_FPS_OPTIONS" :key="value" :value="value">{{ value }} fps</option>
          </select>
        </label>
        <label class="row"><span>Achtergrond</span>
          <input type="color" :value="state.project.background" @input="editor.patchProject(project => { project.background = ($event.target as HTMLInputElement).value }, 'project.background')">
        </label>
        <label class="row check"><span>Duur volgt de timeline</span>
          <input type="checkbox" :checked="state.project.autoDuration" @change="editor.patchProject(project => { project.autoDuration = ($event.target as HTMLInputElement).checked })">
        </label>
        <label v-if="!state.project.autoDuration" class="row"><span>Duur (s)</span>
          <input type="number" min="1" :max="MAX_PROJECT_SECONDS" step="0.5" :value="seconds(state.project.durationFrames)" @change="setProjectDuration(Number(($event.target as HTMLInputElement).value))">
        </label>
        <p class="note">{{ state.project.width }}<IconTimes />{{ state.project.height }} · lengte {{ seconds(editor.duration.value) }}s</p>
        <label class="row check"><span>Veilige zones voor Reels / Stories tonen</span>
          <input type="checkbox" :checked="state.project.showSafeZones" @change="editor.patchProject(project => { project.showSafeZones = ($event.target as HTMLInputElement).checked })">
        </label>
      </component>
      <component :is="sectionTag" class="block">
        <component :is="headingTag">Motion blur</component>
        <label class="row check"><span>Motion blur in de export</span>
          <input type="checkbox" :checked="blur.enabled" @change="setProjectBlur({ enabled: ($event.target as HTMLInputElement).checked })">
        </label>
        <template v-if="blur.enabled">
          <label class="row"><span>Sterkte</span>
            <input type="range" min="0" max="1" step="0.05" :value="blur.strength" @input="setProjectBlur({ strength: Number(($event.target as HTMLInputElement).value) })">
            <output>{{ Math.round(blur.strength * 100) }}%</output>
          </label>
          <label class="row"><span>Kwaliteit</span>
            <select :value="blur.quality" @change="setProjectBlur({ quality: ($event.target as HTMLSelectElement).value as MotionBlurQuality })">
              <option v-for="key in MOTION_BLUR_QUALITY_KEYS" :key="key" :value="key">{{ MOTION_BLUR_QUALITIES[key].label }}</option>
            </select>
          </label>
        </template>
        <p class="note">Alleen items die bewegen (keyframes of in-/uitanimatie) krijgen blur. Het effect zie je in de export, niet in dit voorbeeld; hogere kwaliteit maakt het renderen trager.</p>
      </component>
      <section v-if="!props.mobile">
        <h3>Sneltoetsen</h3>
        <dl class="shortcuts">
          <dt>Spatie</dt><dd>Afspelen / pauzeren</dd>
          <dt>S</dt><dd>Splitsen bij de afspeelpositie</dd>
          <dt>Delete</dt><dd>Selectie verwijderen</dd>
          <dt>Ctrl/<Icon name="lucide:command" role="img" aria-label="Cmd" /> D</dt><dd>Dupliceren</dd>
          <dt>Ctrl/<Icon name="lucide:command" role="img" aria-label="Cmd" /> Z</dt><dd>Ongedaan maken (<Icon name="lucide:arrow-big-up" role="img" aria-label="Shift" /> om opnieuw te doen)</dd>
          <dt><Icon name="lucide:arrow-left" role="img" aria-label="Links" /> <Icon name="lucide:arrow-right" role="img" aria-label="Rechts" /></dt><dd>Eén frame verder (<Icon name="lucide:arrow-big-up" role="img" aria-label="Shift" /> één seconde)</dd>
          <dt><Icon name="lucide:arrow-big-up" role="img" aria-label="Shift" /> Delete</dt><dd>Ripple delete (gat sluiten)</dd>
          <dt>M</dt><dd>Marker toevoegen bij de afspeelpositie</dd>
          <dt>[ ]</dt><dd>Vorige / volgende marker</dd>
          <dt>\</dt><dd>Timeline passend zoomen (<Icon name="lucide:arrow-big-up" role="img" aria-label="Shift" /> gekozen clip)</dd>
        </dl>
      </section>
    </template>

    <template v-else>
      <header class="head">
        <div>
          <h2>{{ template ? template.label : assetTitle }}</h2>
          <small>{{ template ? 'Motion Graphic Template' : item.type === 'audio' ? 'Audioclip' : item.type === 'video' ? 'Videoclip' : 'Afbeelding' }}</small>
        </div>
        <button type="button" class="ghost" title="Deselecteren" aria-label="Deselecteren" @click="state.selectedId = null"><Icon name="lucide:x" aria-hidden="true" /></button>
      </header>

      <!-- Motion graphic content -->
      <component :is="sectionTag" v-if="item.type === 'graphic' && template" class="block" :open="props.mobile || undefined">
        <component :is="headingTag">Inhoud</component>
        <template v-if="gigKind === 'single'">
          <div class="stack"><span>Gig</span>
            <div class="gig-link">
              <button type="button" class="ghost grow" @click="gigPickerField = singleGigField">
                <Icon name="lucide:calendar-search" aria-hidden="true" />{{ linkedGigLabel }}
              </button>
              <button v-if="linkedGigId" type="button" class="ghost icon" title="Handmatig invullen" aria-label="Handmatig invullen" @click="selectGig(null)"><Icon name="lucide:unlink" aria-hidden="true" /></button>
            </div>
            <GigPickerDialog
              v-if="gigPickerField === singleGigField"
              single
              :selected-id="linkedGigId"
              :upcoming="state.gigs"
              @pick="selectGig($event); gigPickerField = null"
              @close="gigPickerField = null"
            />
          </div>
          <p class="note">{{ gigNote }}</p>
        </template>
        <template v-if="item.templateKey === 'review'">
          <button type="button" class="ghost" @click="reviewPickerOpen = true"><Icon name="lucide:message-square-quote" aria-hidden="true" />Kies een ontvangen review…</button>
          <ReviewPickerDialog v-if="reviewPickerOpen" @pick="pickReview" @close="reviewPickerOpen = false" />
          <button v-if="readingTime" type="button" class="ghost" @click="setTiming('duration', readingTime)"><Icon name="lucide:timer" aria-hidden="true" />Te kort om te lezen: maak {{ readingTime }}s</button>
        </template>
        <template v-for="field in visibleFields" :key="field.key">
          <label v-if="field.kind === 'text'" class="row"><span>{{ field.label }}</span>
            <input type="text" :maxlength="field.maxLength" :placeholder="field.placeholder" :value="textValue(field)" @input="setField(field, ($event.target as HTMLInputElement).value)">
          </label>
          <label v-else-if="field.kind === 'textarea'" class="stack"><span>{{ field.label }}</span>
            <textarea :maxlength="field.maxLength" :value="textValue(field)" @input="setField(field, ($event.target as HTMLTextAreaElement).value)" />
          </label>
          <label v-else-if="field.kind === 'icon'" class="row"><span>{{ field.label }}</span>
            <select :value="iconValue(field) || ''" @change="setField(field, ($event.target as HTMLSelectElement).value)">
              <option value="">Geen</option>
              <optgroup v-for="(names, group) in LUCIDE_ICON_GROUPS" :key="group" :label="group">
                <option v-for="name in names" :key="name" :value="name">{{ LUCIDE_ICONS[name].label }}</option>
              </optgroup>
            </select>
            <span class="icon-preview" aria-hidden="true"><Icon v-if="iconValue(field)" :name="`lucide:${iconValue(field)}`" /></span>
          </label>
          <label v-else-if="field.kind === 'select'" class="row"><span>{{ field.label }}</span>
            <select :value="selectValue(field)" @change="setField(field, ($event.target as HTMLSelectElement).value)">
              <option v-for="(label, value) in field.options" :key="value" :value="value">{{ label }}</option>
            </select>
          </label>
          <div v-else-if="field.kind === 'list' && field.columns" class="stack column-list">
            <span>{{ field.label }}</span>
            <div
              v-for="(row, index) in listValue(field)"
              :key="index"
              class="column-row"
              :class="{ dragging: dragIndex === index, 'drag-over': dragOverIndex === index && dragIndex !== index }"
              :draggable="dragArmed === index"
              @dragstart="dragIndex = index"
              @dragover.prevent="dragOverIndex = index"
              @drop.prevent="dropListRow(field, index)"
              @dragend="dragIndex = dragOverIndex = dragArmed = null"
            >
              <div class="row-tools">
                <span class="grip" title="Sleep om te verplaatsen" aria-hidden="true" @mousedown="dragArmed = index" @mouseup="dragArmed = null"><Icon name="lucide:grip-vertical" /></span>
                <span class="row-number">{{ index + 1 }}</span>
                <button type="button" class="ghost icon" title="Omhoog" aria-label="Omhoog" :disabled="index === 0" @click="moveListRow(field, index, index - 1)"><Icon name="lucide:chevron-up" aria-hidden="true" /></button>
                <button type="button" class="ghost icon" title="Omlaag" aria-label="Omlaag" :disabled="index === listValue(field).length - 1" @click="moveListRow(field, index, index + 1)"><Icon name="lucide:chevron-down" aria-hidden="true" /></button>
                <button type="button" class="ghost icon remove-row" title="Verwijderen" aria-label="Verwijderen" @click="removeListRow(field, index)"><Icon name="lucide:trash-2" aria-hidden="true" /></button>
              </div>
              <label v-for="column in field.columns" :key="column.key" :class="{ wide: column.wide }">
                <span>{{ column.label }}</span>
                <input type="text" :maxlength="column.maxLength" :placeholder="column.placeholder" :value="splitListRow(row, field.columns)[column.key]" @input="setListColumn(field, index, column.key, ($event.target as HTMLInputElement).value)">
              </label>
            </div>
            <button v-if="listValue(field).length < (field.maxItems || 6)" type="button" class="ghost" @click="addListRow(field)"><Icon name="lucide:plus" aria-hidden="true" />Regel toevoegen</button>
            <template v-if="gigKind === 'list'">
              <button v-if="state.gigs.length" type="button" class="ghost" :disabled="listValue(field).length >= (field.maxItems || 6)" @click="gigPickerField = field"><Icon name="lucide:calendar-plus" aria-hidden="true" />Gig uit de agenda toevoegen…</button>
              <GigPickerDialog
                v-if="gigPickerField?.key === field.key"
                :upcoming="state.gigs"
                :max="field.maxItems || 6"
                :taken="listValue(field).length"
                @pick="pickGig(field, $event)"
                @close="gigPickerField = null"
              />
              <button type="button" class="ghost" :disabled="!publicGigs.length" @click="fillNextGigs"><Icon name="lucide:calendar-sync" aria-hidden="true" />Vullen met de volgende publieke gigs</button>
              <p v-if="!publicGigs.length" class="note">Geen aankomende publieke gigs in de agenda.</p>
            </template>
          </div>
          <div v-else-if="field.kind === 'list'" class="stack">
            <span>{{ field.label }}</span>
            <div v-for="(row, index) in listValue(field)" :key="index" class="list-row">
              <input type="text" :maxlength="field.maxLength" :placeholder="field.placeholder" :value="row" @input="setListRow(field, index, ($event.target as HTMLInputElement).value)">
              <button type="button" class="ghost" title="Verwijderen" aria-label="Verwijderen" @click="removeListRow(field, index)"><Icon name="lucide:x" aria-hidden="true" /></button>
            </div>
            <button v-if="listValue(field).length < (field.maxItems || 6)" type="button" class="ghost" @click="addListRow(field)"><Icon name="lucide:plus" aria-hidden="true" />Regel toevoegen</button>
          </div>
          <AdminMediaPicker
            v-else-if="field.kind === 'asset'"
            :model-value="assetUrl(textValue(field))"
            :label="field.label"
            :allow-external="false"
            @selected="setField(field, $event.id)"
            @update:model-value="clearAssetField(field, $event)"
          />
          <div v-else-if="field.kind === 'assets'" class="stack media-list">
            <span>{{ field.label }}</span>
            <div v-for="(assetId, index) in listValue(field)" :key="index" class="media-list-row">
              <AdminMediaPicker
                :model-value="assetUrl(assetId)"
                :label="`Media ${index + 1}`"
                kind="all"
                :allow-external="false"
                @selected="setMediaRow(field, index, $event.id)"
                @update:model-value="clearListAssetField(field, index, $event)"
              />
              <label v-if="field.startsKey && isVideoAsset(assetId)" class="row"><span>Begint op (s)</span>
                <input type="number" min="0" step="0.5" placeholder="0" :value="startPoint(field, index)" @change="setStartPoint(field, index, ($event.target as HTMLInputElement).value)">
              </label>
              <button type="button" class="ghost remove-media" title="Verwijderen" aria-label="Verwijderen" @click="removeMediaRow(field, index)"><Icon name="lucide:x" aria-hidden="true" /> Verwijderen</button>
            </div>
            <button v-if="listValue(field).length < (field.maxItems || 5)" type="button" class="ghost" @click="addListRow(field)"><Icon name="lucide:plus" aria-hidden="true" />Media toevoegen</button>
          </div>
        </template>
      </component>

      <component :is="sectionTag" v-if="item.type === 'graphic'" class="block">
        <component :is="headingTag">{{ props.mobile ? 'Stijl & animatie' : 'Stijl' }}</component>
        <label class="row"><span>Accentstijl</span>
          <select :value="item.accent" @change="patch(target => { if (target.type === 'graphic') target.accent = ($event.target as HTMLSelectElement).value as typeof target.accent })">
            <option v-for="(accent, key) in MOTION_ACCENTS" :key="key" :value="key">{{ accent.label }}</option>
          </select>
        </label>
        <label class="row"><span>Achtergrond</span>
          <select :value="item.backdropStyle || 'dim'" @change="patch(target => { if (target.type === 'graphic') target.backdropStyle = ($event.target as HTMLSelectElement).value as typeof target.backdropStyle })">
            <option v-for="(label, key) in BACKDROP_STYLES" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label class="row"><span>Sterkte achtergrond</span>
          <input type="range" min="0" :max="MAX_BACKDROP" step="0.05" :value="graphicBackdrop(item)" @input="patch(target => { if (target.type === 'graphic') target.backdrop = Number(($event.target as HTMLInputElement).value) }, 'backdrop')">
          <output>{{ Math.round(graphicBackdrop(item) * 100) }}%</output>
        </label>
        <template v-if="followsBeat">
          <label class="row check"><span>Volg de beat van de muziek</span>
            <input type="checkbox" :checked="Boolean(item.beat)" :disabled="!item.beat && !beatHere" @change="setBeat(($event.target as HTMLInputElement).checked)">
          </label>
          <p v-if="!beatHere" class="note">{{ item.beat ? 'Er staat geen muziek met een duidelijke beat meer onder; de laatste beat blijft gelden.' : 'Zet muziek met een duidelijke beat onder deze template om hem te laten meelopen.' }}</p>
        </template>
        <label v-if="canBeInstant" class="row check"><span>Direct in beeld (geen opbouw)</span>
          <input type="checkbox" :checked="item.instant ?? false" @change="setInstant(($event.target as HTMLInputElement).checked)">
        </label>
        <label v-if="!(canBeInstant && item.instant)" class="row"><span>Animatie in</span>
          <select :value="item.entrance" @change="patch(target => { if (target.type === 'graphic') target.entrance = ($event.target as HTMLSelectElement).value as typeof target.entrance })">
            <option v-for="(label, key) in ENTRANCE_ANIMATIONS" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label v-if="!(canBeInstant && item.instant)" class="row"><span>Duur animatie in</span>
          <input type="range" min="0" max="60" :value="item.entranceFrames" @input="patch(target => { if (target.type === 'graphic') target.entranceFrames = Number(($event.target as HTMLInputElement).value) }, 'entranceFrames')">
          <output>{{ seconds(item.entranceFrames) }}s</output>
        </label>
        <label class="row"><span>Animatie uit</span>
          <select :value="item.exit" @change="patch(target => { if (target.type === 'graphic') target.exit = ($event.target as HTMLSelectElement).value as typeof target.exit })">
            <option v-for="(label, key) in EXIT_ANIMATIONS" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label class="row"><span>Duur animatie uit</span>
          <input type="range" min="0" max="60" :value="item.exitFrames" @input="patch(target => { if (target.type === 'graphic') target.exitFrames = Number(($event.target as HTMLInputElement).value) }, 'exitFrames')">
          <output>{{ seconds(item.exitFrames) }}s</output>
        </label>
      </component>

      <component :is="sectionTag" v-if="item.type === 'graphic'" class="block">
        <component :is="headingTag">Geluid</component>
        <template v-if="soundCues.length">
          <label class="row check"><span>Templategeluiden</span>
            <input type="checkbox" :checked="item.sound?.enabled ?? false" @change="setSound({ enabled: ($event.target as HTMLInputElement).checked })">
          </label>
          <label class="row"><span>Volume</span>
            <input type="range" min="0" max="1" step="0.01" :disabled="!item.sound?.enabled" :value="item.sound?.volume ?? DEFAULT_ITEM_SOUND.volume" @input="setSound({ volume: Number(($event.target as HTMLInputElement).value) }, 'soundVolume')">
            <output>{{ Math.round((item.sound?.volume ?? DEFAULT_ITEM_SOUND.volume) * 100) }}%</output>
          </label>
          <p class="note">{{ soundCues.map(cue => `${TEMPLATE_SOUNDS[cue.sound].label} op ${seconds(cue.frame)}s`).join(' · ') }}</p>
          <p v-if="soundTrackMuted && item.sound?.enabled" class="note">De track is gedempt, dus deze geluiden zijn niet te horen.</p>
        </template>
        <p v-else-if="canBeInstant && item.instant" class="note">Zonder opbouw speelt deze template geen geluid. Een whip- of glitch-animatie uit voegt er een toe.</p>
        <p v-else class="note">Dit template heeft geen geluidseffecten. Whip-, zoom- en glitch-animaties (in of uit) voegen er een toe.</p>
      </component>

      <component :is="sectionTag" v-if="item.type === 'graphic'" class="block">
        <component :is="headingTag">Bewaar als preset</component>
        <form class="preset-form" @submit.prevent="savePreset">
          <input v-model="presetName" type="text" :maxlength="MAX_PRESET_NAME" placeholder="Naam, bijv. Mijn outro" aria-label="Naam van de preset">
          <button type="submit" class="ghost" :disabled="!presetName.trim() || presetSaving">Bewaren</button>
        </form>
        <p class="note" aria-live="polite">{{ presetMessage || 'Bewaart tekst, stijl, animatie en duur om in elk project te gebruiken.' }}</p>
      </component>

      <!-- Transform for everything visual -->
      <component :is="sectionTag" v-if="'transform' in item" class="block">
        <component :is="headingTag">Transformatie <button type="button" class="ghost small" @click.prevent="resetTransform">Herstellen</button></component>
        <label v-if="'crop' in item" class="row"><span>Kader</span>
          <select :value="currentFit" @change="setFit(($event.target as HTMLSelectElement).value as MediaFit)">
            <option value="cover">Vullen (bijsnijden tot kader)</option>
            <option value="contain">Passend (hele clip tonen)</option>
          </select>
        </label>
        <div class="row"><span>Positie</span>
          <div class="pair">
            <label><ScrubLabel :value="tf.x" :step="1" :min="-5000" :max="5000" :precision="1" @start="scrubStart" @scrub="scrubTransform('x', $event)" @end="scrubEnd">X</ScrubLabel> <input type="number" step="10" :value="Math.round(tf.x * 10) / 10" @input="setTransform('x', Number(($event.target as HTMLInputElement).value))"></label>
            <label><ScrubLabel :value="tf.y" :step="1" :min="-5000" :max="5000" :precision="1" @start="scrubStart" @scrub="scrubTransform('y', $event)" @end="scrubEnd">Y</ScrubLabel> <input type="number" step="10" :value="Math.round(tf.y * 10) / 10" @input="setTransform('y', Number(($event.target as HTMLInputElement).value))"></label>
          </div>
          <KeyframeButton :item="item" :props="['x', 'y']" label="positie" />
        </div>
        <label class="row keyed"><ScrubLabel :value="tf.scale" :step="0.005" :min="0.1" :max="3" :precision="3" @start="scrubStart" @scrub="scrubTransform('scale', $event)" @end="scrubEnd">Schaal</ScrubLabel>
          <input type="range" min="0.1" max="3" step="0.01" :value="tf.scale" @input="setTransform('scale', Number(($event.target as HTMLInputElement).value))">
          <output>{{ Math.round(tf.scale * 100) }}%</output>
          <KeyframeButton :item="item" :props="['scale']" label="schaal" />
        </label>
        <label class="row keyed"><ScrubLabel :value="tf.rotation" :step="0.5" :min="-180" :max="180" :precision="1" @start="scrubStart" @scrub="scrubTransform('rotation', $event)" @end="scrubEnd">Rotatie</ScrubLabel>
          <input type="range" min="-180" max="180" step="1" :value="tf.rotation" @input="setTransform('rotation', Number(($event.target as HTMLInputElement).value))">
          <output>{{ Math.round(tf.rotation) }}°</output>
          <KeyframeButton :item="item" :props="['rotation']" label="rotatie" />
        </label>
        <label class="row keyed"><span>Dekking</span>
          <input type="range" min="0" max="1" step="0.01" :value="now!.opacity" @input="setKeyframedValue('opacity', Number(($event.target as HTMLInputElement).value))">
          <output>{{ Math.round(now!.opacity * 100) }}%</output>
          <KeyframeButton :item="item" :props="['opacity']" label="dekking" />
        </label>
        <template v-if="animatedHere">
          <label class="row"><span>Easing</span>
            <select :value="easingHere" :disabled="!keyframeHere" :title="keyframeHere ? '' : 'Zet de playhead op een keyframe'" @change="setEasing(($event.target as HTMLSelectElement).value as KeyframeEasing)">
              <option v-for="easing in KEYFRAME_EASINGS" :key="easing" :value="easing">{{ KEYFRAME_EASING_LABELS[easing] }}</option>
            </select>
          </label>
          <p class="note">Waarden met een keyframe volgen de animatie; wijzig je er een, dan past dat het keyframe op de playhead aan.
            <button type="button" class="ghost small" @click.prevent="clearAnimation">Animatie wissen</button></p>
        </template>
      </component>

      <component :is="sectionTag" v-if="transitionClip" class="block" :open="props.mobile || undefined">
        <component :is="headingTag">Overgang</component>
        <div class="edge-tabs" role="group" aria-label="Kant van de clip">
          <button type="button" :class="{ active: transitionEdge === 'in' }" :aria-pressed="transitionEdge === 'in'" @click="transitionEdge = 'in'">
            Begin<Icon v-if="transitionClip.transitionIn" name="lucide:check" aria-hidden="true" />
          </button>
          <button type="button" :class="{ active: transitionEdge === 'out' }" :aria-pressed="transitionEdge === 'out'" @click="transitionEdge = 'out'">
            Einde<Icon v-if="transitionClip.transitionOut" name="lucide:check" aria-hidden="true" />
          </button>
        </div>
        <TransitionPicker :model-value="edgeTransition?.key ?? null" @update:model-value="setTransition" />
        <label v-if="edgeTransition" class="row"><span>Duur</span>
          <input type="range" min="1" :max="maxTransitionFrames(transitionClip, edgeTransition.key)" :value="Math.min(edgeTransition.frames, maxTransitionFrames(transitionClip, edgeTransition.key))" @input="setTransitionFrames(Number(($event.target as HTMLInputElement).value))">
          <output>{{ seconds(transitionTotalFrames({ ...edgeTransition, frames: Math.min(edgeTransition.frames, maxTransitionFrames(transitionClip, edgeTransition.key)) })) }}s</output>
        </label>
        <p v-if="edgeTransition && linkedClip" class="note">Deze overgang loopt over de snede met de {{ transitionEdge === 'in' ? 'vorige' : 'volgende' }} clip, en geldt dus voor allebei.</p>
        <p v-else-if="edgeTransition" class="note">{{ TRANSITIONS[edgeTransition.key].description }} {{ transitionEdge === 'in' ? 'Er ligt geen clip direct voor deze clip, dus het beeld komt vanuit de achtergrond binnen.' : 'Er ligt geen clip direct achter deze clip, dus het beeld verdwijnt naar de achtergrond.' }}</p>
        <p v-else class="note">Leg twee clips direct achter elkaar en kies een overgang: die loopt over de snede. Zonder buurclip komt het beeld uit de achtergrond binnen of verdwijnt het erin.</p>
      </component>

      <component :is="sectionTag" v-if="item.type !== 'audio'" class="block">
        <component :is="headingTag">Motion blur</component>
        <label class="row keyed"><span>Sterkte</span>
          <input type="range" min="0" max="1" step="0.05" :disabled="!blur.enabled" :value="itemBlur" @input="setItemBlur(Number(($event.target as HTMLInputElement).value))">
          <output>{{ Math.round(itemBlur * 100) }}%</output>
          <button type="button" class="ghost small" :disabled="item.motionBlur === undefined" title="Sterkte van het project gebruiken" @click.prevent="setItemBlur(undefined)">Project</button>
        </label>
        <p class="note">{{ blurNote }}</p>
      </component>

      <component :is="sectionTag" v-if="'crop' in item" class="block">
        <component :is="headingTag">Bijsnijden</component>
        <label v-for="side in (['top', 'right', 'bottom', 'left'] as const)" :key="side" class="row"><span>{{ cropSideLabels[side] }}</span>
          <input type="range" min="0" max="45" step="1" :value="Math.round(item.crop[side] * 100)" @input="setCrop(side, Number(($event.target as HTMLInputElement).value))">
          <output>{{ Math.round(item.crop[side] * 100) }}%</output>
        </label>
      </component>

      <component :is="sectionTag" v-if="item.type === 'image'" class="block" :open="props.mobile || undefined">
        <component :is="headingTag">Beweging</component>
        <label class="row"><span>Ken Burns</span>
          <input type="range" min="0" max="1" step="0.05" :value="item.kenBurns" @input="patch(target => { if (target.type === 'image') target.kenBurns = Number(($event.target as HTMLInputElement).value) }, 'kenBurns')">
          <output>{{ Math.round(item.kenBurns * 100) }}%</output>
        </label>
      </component>

      <component :is="sectionTag" v-if="item.type === 'video'" class="block" :open="props.mobile || undefined">
        <component :is="headingTag">Afspelen</component>
        <label class="row"><span>Snelheid</span>
          <select :value="item.speed" @change="patch(target => { if (target.type === 'video') target.speed = Number(($event.target as HTMLSelectElement).value) })">
            <option v-for="speed in [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4]" :key="speed" :value="speed">{{ speed }}×</option>
          </select>
        </label>
        <label class="row keyed"><span>Volume</span>
          <input type="range" min="0" max="1" step="0.01" :value="now!.volume" @input="setKeyframedValue('volume', Number(($event.target as HTMLInputElement).value))">
          <output>{{ Math.round(now!.volume * 100) }}%</output>
          <KeyframeButton :item="item" :props="['volume']" label="volume" />
        </label>
        <label class="row check"><span>Audio van clip dempen</span>
          <input type="checkbox" :checked="item.muted" @change="patch(target => { if (target.type === 'video') target.muted = ($event.target as HTMLInputElement).checked })">
        </label>
      </component>

      <component :is="sectionTag" v-if="item.type === 'audio'" class="block" :open="props.mobile || undefined">
        <component :is="headingTag">Audio</component>
        <label class="row keyed"><span>Volume</span>
          <input type="range" min="0" max="1" step="0.01" :value="now!.volume" @input="setKeyframedValue('volume', Number(($event.target as HTMLInputElement).value))">
          <output>{{ Math.round(now!.volume * 100) }}%</output>
          <KeyframeButton :item="item" :props="['volume']" label="volume" />
        </label>
        <label class="row"><span>Fade in</span>
          <input type="range" min="0" :max="Math.min(item.duration, fps * 5)" :value="item.fadeIn" @input="patch(target => { if (target.type === 'audio') target.fadeIn = Number(($event.target as HTMLInputElement).value) }, 'fadeIn')">
          <output>{{ seconds(item.fadeIn) }}s</output>
        </label>
        <label class="row"><span>Fade out</span>
          <input type="range" min="0" :max="Math.min(item.duration, fps * 5)" :value="item.fadeOut" @input="patch(target => { if (target.type === 'audio') target.fadeOut = Number(($event.target as HTMLInputElement).value) }, 'fadeOut')">
          <output>{{ seconds(item.fadeOut) }}s</output>
        </label>
      </component>

      <component :is="sectionTag" v-if="item.type === 'audio'" class="block" :open="props.mobile || undefined">
        <component :is="headingTag">
          Beatgrid
          <button v-if="item.beatGrid" type="button" class="ghost small" title="Het gedetecteerde tempo en de downbeat weer gebruiken" @click.prevent="setGrid(undefined)">Gedetecteerd gebruiken</button>
        </component>
        <template v-if="beatGrid">
          <label class="row"><span>Tempo (BPM)</span>
            <input type="number" :min="MIN_BPM / 2" :max="MAX_BPM * 2" step="0.01" :value="beatGrid.bpm" @change="setGrid({ ...beatGrid, bpm: Number(($event.target as HTMLInputElement).value) })">
          </label>
          <div class="row"><span>Aanpassen</span>
            <div class="pair">
              <button type="button" class="ghost small" title="Halve tempo" @click="setGrid({ ...beatGrid, bpm: beatGrid.bpm / 2 })">½×</button>
              <button type="button" class="ghost small" title="Dubbele tempo" @click="setGrid({ ...beatGrid, bpm: beatGrid.bpm * 2 })">2×</button>
            </div>
          </div>
          <button type="button" class="ghost small wide" title="Maak de beat onder de afspeelpositie de eerste tel van een maat" @click="downbeatAtPlayhead">Downbeat op afspeelpositie zetten</button>
        </template>
        <button v-else-if="waveformState !== 'loading'" type="button" class="ghost small wide" @click="setGrid(withDownbeatAt({ bpm: 125, offset: 0 }, playheadSourceTime))">Beatgrid van 125 BPM toevoegen vanaf de afspeelpositie</button>
        <p class="note">{{ gridNote }}</p>
      </component>

      <component :is="sectionTag" class="block">
        <component :is="headingTag">Timing</component>
        <label class="row"><span>Start (s)</span>
          <input type="number" min="0" step="0.1" :value="seconds(item.start)" @change="setTiming('start', Number(($event.target as HTMLInputElement).value))">
        </label>
        <label class="row"><span>Duur (s)</span>
          <input type="number" min="0.1" step="0.1" :value="seconds(item.duration)" @change="setTiming('duration', Number(($event.target as HTMLInputElement).value))">
        </label>
        <p v-if="item.type === 'video' || item.type === 'audio'" class="note">{{ seconds(item.trimStart) }}s ingekort aan het begin van de bron.</p>
      </component>
    </template>
  </aside>
</template>

<style scoped>
.inspector {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
  border-left: 1px solid var(--ve-border);
  background: var(--ve-panel);
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: .5rem;
  padding: 1rem;
  border-bottom: 1px solid var(--ve-border);
}

h2 {
  margin: 0;
  font-size: 1rem;
}

.head small {
  color: var(--ve-muted);
  font-size: .75rem;
}

section {
  display: flex;
  flex-direction: column;
  gap: .55rem;
  padding: 1rem;
  border-bottom: 1px solid var(--ve-border);
}

h3 {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 0 .15rem;
  font-size: .85rem;
}

.row {
  display: grid;
  grid-template-columns: 38% 1fr auto;
  align-items: center;
  gap: .5rem;
  font-size: .8rem;
}

.row > span, .stack > span {
  color: var(--ve-muted);
}

.row.check {
  grid-template-columns: 1fr auto;
}

.row.keyed {
  grid-template-columns: 38% 1fr auto auto;
}

.stack {
  display: flex;
  flex-direction: column;
  gap: .35rem;
  font-size: .8rem;
}

.preset-form {
  display: flex;
  gap: .4rem;
}

.edge-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: .25rem;
  padding: .2rem;
  border: 1px solid var(--ve-border);
  border-radius: 9px;
  background: var(--ve-bg);
}

.edge-tabs button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .3rem;
  min-height: 30px;
  border: 0;
  border-radius: 7px;
  background: none;
  color: var(--ve-muted);
  font-size: .78rem;
  cursor: pointer;
}

.edge-tabs button.active {
  background: var(--ve-accent);
  color: #fff;
}

.edge-tabs button:focus-visible {
  outline: 2px solid var(--ve-accent);
  outline-offset: 1px;
}

@media (pointer: coarse) {
  .edge-tabs button { min-height: 40px; }
}

input[type="text"], input[type="number"], select, textarea {
  width: 100%;
  min-width: 0;
  padding: .45rem .55rem;
  border: 1px solid var(--ve-border);
  border-radius: 7px;
  background: var(--ve-bg);
  color: var(--ve-text);
  font-size: .8rem;
}

textarea { min-height: 70px; resize: vertical; }

input[type="range"], input[type="checkbox"] {
  accent-color: var(--ve-accent);
}

input[type="range"] { width: 100%; }

input[type="color"] {
  width: 44px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--ve-border);
  border-radius: 6px;
  background: none;
}

/* Same width as `output` so icon selects line up with the sliders. */
.row > .icon-preview {
  display: grid;
  place-items: center;
  min-width: 42px;
  color: var(--ve-text);
  font-size: 1.05rem;
}

output {
  min-width: 42px;
  color: var(--ve-muted);
  font-size: .75rem;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.pair {
  display: grid;
  grid-column: span 2;
  grid-template-columns: 1fr 1fr;
  gap: .4rem;
}

.pair label {
  display: flex;
  align-items: center;
  gap: .3rem;
  color: var(--ve-muted);
}

.list-row {
  display: flex;
  gap: .3rem;
}

.media-list, .column-list {
  gap: .7rem;
}

/* One card per structured row: short columns share a line, wide ones span it. */
.column-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: .4rem;
  padding: .55rem;
  border: 1px solid var(--ve-border);
  border-radius: 10px;
  background: var(--ve-bg);
}

.column-row label {
  display: flex;
  flex-direction: column;
  gap: .2rem;
  min-width: 0;
}

.column-row label > span {
  color: var(--ve-muted);
  font-size: .72rem;
}

.column-row .wide {
  grid-column: 1 / -1;
}

.row-tools {
  display: flex;
  align-items: center;
  gap: .25rem;
  grid-column: 1 / -1;
}

.row-tools .grip {
  display: inline-flex;
  color: var(--ve-muted);
  cursor: grab;
}

.row-tools .row-number {
  flex: 1;
  color: var(--ve-muted);
  font-size: .72rem;
}

.gig-link {
  display: flex;
  gap: .3rem;
}

.gig-link .grow {
  flex: 1;
  min-width: 0;
  justify-content: flex-start;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ghost.icon {
  padding: .25rem;
}

.ghost.icon:disabled {
  opacity: .35;
  cursor: default;
}

.column-row.dragging {
  opacity: .45;
}

.column-row.drag-over {
  border-color: var(--ve-accent, #8b5cf6);
}

.column-row .remove-row {
  color: var(--ve-muted);
}

.media-list-row {
  display: grid;
  gap: .4rem;
  padding: .55rem;
  border: 1px solid var(--ve-border);
  border-radius: 10px;
  background: var(--ve-bg);
}

.media-list-row .remove-media {
  justify-self: end;
  color: var(--ve-muted);
}

.ghost {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .3rem;
  padding: .3rem .55rem;
  border: 1px solid var(--ve-border);
  border-radius: 6px;
  background: none;
  color: var(--ve-text);
  font-size: .75rem;
  cursor: pointer;
}

.ghost.small {
  padding: .1rem .45rem;
  font-size: .7rem;
  font-weight: 400;
}

.ghost.small.wide {
  width: 100%;
  padding: .35rem .5rem;
}

.note {
  margin: 0;
  color: var(--ve-muted);
  font-size: .75rem;
}

.shortcuts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: .3rem .8rem;
  margin: 0;
  font-size: .78rem;
}

.shortcuts dt {
  color: var(--ve-text);
  font-weight: 700;
}

.shortcuts dd {
  margin: 0;
  color: var(--ve-muted);
}
/* --- Mobile Edit tab ------------------------------------------------------------ */

.inspector.mobile {
  gap: .6rem;
  padding: .75rem 1rem 1rem;
  border-left: 0;
  overscroll-behavior: contain;
}

.mobile .head {
  align-items: center;
  padding: 0;
  border-bottom: 0;
}

.mobile .head .ghost { width: 40px; height: 40px; }

.empty-state {
  display: flex;
  align-items: center;
  gap: .8rem;
  padding: 1rem;
  border: 1px dashed rgba(167, 139, 250, .35);
  border-radius: 12px;
  color: var(--ve-muted);
  font-size: .85rem;
  line-height: 1.4;
}

.empty-state svg { flex: none; width: 24px; height: 24px; color: #a78bfa; }
.empty-state p { margin: 0; }

details.block {
  border: 1px solid var(--ve-border);
  border-radius: 12px;
  background: var(--ve-raised);
}

details.block > summary {
  display: flex;
  align-items: center;
  gap: .5rem;
  min-height: 48px;
  padding: 0 .9rem;
  font-size: .88rem;
  font-weight: 700;
  list-style: none;
  cursor: pointer;
}

details.block > summary::-webkit-details-marker { display: none; }

details.block > summary::after {
  width: 8px;
  height: 8px;
  margin-left: auto;
  border-right: 2px solid var(--ve-muted);
  border-bottom: 2px solid var(--ve-muted);
  transform: rotate(45deg);
  transition: transform .15s;
  content: "";
}

details.block[open] > summary::after { transform: rotate(-135deg); }

details.block > summary .ghost { min-height: 32px; margin-left: auto; }
details.block > summary:has(.ghost)::after { margin-left: .4rem; }

details.block > :not(summary) { margin: 0 .9rem; }
details.block > :last-child { margin-bottom: .9rem; }
details.block[open] > summary { margin-bottom: .2rem; }
details.block > * + :not(summary) { margin-top: .7rem; }

.mobile .row {
  grid-template-columns: minmax(0, 1fr) auto;
  gap: .35rem .6rem;
  font-size: .85rem;
}

/* Sliders get their own full-width line under the label. */
.mobile .row:has(input[type="range"]) > input[type="range"] {
  grid-column: 1 / -1;
  grid-row: 2;
}

.mobile .row:has(input[type="range"]) > output,
.mobile .row > .icon-preview { grid-column: 2; grid-row: 1; }

.mobile .row > select,
.mobile .row > input[type="text"],
.mobile .row > input[type="number"] {
  grid-column: 1 / -1;
}

.mobile .row.check { grid-template-columns: minmax(0, 1fr) auto; min-height: 44px; }

.mobile .pair { grid-column: 1 / -1; }

.mobile input[type="text"], .mobile input[type="number"], .mobile select, .mobile textarea {
  min-height: 44px;
  padding: .55rem .7rem;
  border-radius: 9px;
  font-size: 16px;
}

.mobile input[type="range"] {
  height: 32px;
  margin: 0;
}

/* Switch-style checkboxes for touch. */
.mobile input[type="checkbox"] {
  position: relative;
  width: 46px;
  height: 28px;
  margin: 0;
  border-radius: 999px;
  background: #3f3a4d;
  transition: background .15s;
  appearance: none;
  cursor: pointer;
}

.mobile input[type="checkbox"]::after {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #fff;
  transition: transform .15s;
  content: "";
}

.mobile input[type="checkbox"]:checked { background: var(--ve-accent); }
.mobile input[type="checkbox"]:checked::after { transform: translateX(18px); }

.mobile input[type="color"] { width: 56px; height: 40px; }

.mobile .list-row .ghost { flex: none; width: 44px; min-height: 44px; }
.mobile .stack > .ghost { min-height: 40px; align-self: flex-start; }

.mobile summary:focus-visible, .mobile input:focus-visible, .mobile select:focus-visible, .mobile button:focus-visible, .mobile textarea:focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: 2px;
}
</style>
