<script setup lang="ts">
import MediaPicker from '~/components/admin/MediaPicker.vue'
import PostPreviewDialog from '~/components/post-editor/PostPreviewDialog.vue'
import PostRecentExports from '~/components/post-editor/PostRecentExports.vue'
import PostTemplateBrowser from '~/components/post-editor/PostTemplateBrowser.vue'
import SocialPublishDrawer from '~/components/social/SocialPublishDrawer.vue'
import { usePostEditor, POST_IMAGE_TYPES, type PostCanvasSelection } from '~/composables/usePostEditor'
import {
  coverImageRect,
  postImageDragDelta,
  postTemplateInfo,
  POST_PRESETS,
  type PostPreset,
  type PostTextField,
} from '~~/shared/post-generator'
import {
  fitPreviewSize,
  hitTestBoxes,
  pinchPostZoom,
  resolveSheetSnap,
  sheetSnapHeights,
  snapToCentre,
  type PostEditorSheetSnap,
} from '~~/shared/post-editor-ui'

// Phone layout of the post editor: preview-first canvas with a bottom sheet
// per tool. State lives in the shared post editor (see usePostEditor).
const editor = usePostEditor()
const {
  design,
  sourceAssetId,
  busy,
  message,
  lastRenderedUrl,
  selectedAsset,
  readyToExport,
  templates,
  brands,
  canUndo,
  canRedo,
  applyTemplate,
  resetImagePosition,
  addGigItem,
  removeGigItem,
} = editor

const router = useRouter()
const exportBlockedReason = computed(() => {
  if (readyToExport.value) return ''
  if (!selectedAsset.value) return 'Kies eerst een foto, dan kun je exporteren.'
  return 'Vul een kop in of zet de kop uit, dan kun je exporteren.'
})
const sourceSearch = ref('')
const mediaView = ref<'library' | 'recent'>('library')
// Generated posts already carry overlays; using one as a source would double them up.
const hideGenerated = ref(true)
const selection = ref<PostCanvasSelection>('none')

const template = computed(() => postTemplateInfo(design.templateKey))
const usesField = (field: PostTextField) => template.value.fields.includes(field)
const fieldLabels: Record<PostTextField, string> = {
  headline: 'Kop',
  subline: 'Ondertitel',
  date: 'Datum',
  time: 'Tijd',
  location: 'Locatie',
  cta: 'Call to action',
  gigList: 'Giglijst',
}

// Dialogs shared with the desktop editor.
const exportsOpen = ref(false)
const publishOpen = ref(false)
const publishPostIds = ref<string[]>([])
const publishImages = computed(() => publishPostIds.value.flatMap((id) => {
  const post = editor.posts.value.find(item => item.id === id)
  return post ? [post] : []
}))
const templatesOpen = ref(false)
const mediaPickerOpen = ref(false)
const previewOpen = ref(false)
const previewBusy = ref(false)
const anyDialogOpen = computed(() => exportsOpen.value || publishOpen.value || templatesOpen.value || mediaPickerOpen.value || previewOpen.value)
const selectedAssetUrl = computed(() => selectedAsset.value?.url ?? null)

function openPublish(...postIds: string[]) {
  publishPostIds.value = postIds
  exportsOpen.value = false
  publishOpen.value = true
}

/** Exports the current design first, so the published image is exactly what the canvas shows. */
async function exportAndPublish() {
  const exported = await editor.exportPost()
  if (exported) openPublish(exported.id)
}

let messageTimer: ReturnType<typeof setTimeout> | null = null
watch(message, (value) => {
  if (messageTimer) clearTimeout(messageTimer)
  if (value) messageTimer = setTimeout(() => { message.value = '' }, 8000)
})
const freshFile = ref<File | null>(null)
const freshInput = ref<HTMLInputElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const previewShellRef = ref<HTMLElement | null>(null)
const openSections = ref<number[]>([1, 2, 3])

type MobileTool = 'photo' | 'template' | 'text' | 'style' | 'export'

const mobileTool = ref<MobileTool>('text')
const mobileTabs: Array<{ key: MobileTool, label: string, title: string, icon: string, step: number }> = [
  { key: 'photo', label: 'Foto', title: 'Foto', icon: 'lucide:image', step: 1 },
  { key: 'template', label: 'Template', title: 'Templates', icon: 'lucide:layout-grid', step: 2 },
  { key: 'text', label: 'Tekst', title: 'Tekst', icon: 'lucide:type', step: 3 },
  { key: 'style', label: 'Stijl', title: 'Stijl', icon: 'lucide:palette', step: 4 },
  { key: 'export', label: 'Export', title: 'Export', icon: 'lucide:share', step: 5 },
]

const isMobile = ref(false)
const workspaceRef = ref<HTMLElement | null>(null)
const previewStageRef = ref<HTMLElement | null>(null)
const previewToolbarRef = ref<HTMLElement | null>(null)
const sheetScrollRef = ref<HTMLElement | null>(null)
const sheetSnap = ref<PostEditorSheetSnap>('closed')
const lastOpenSnap = ref<Exclude<PostEditorSheetSnap, 'closed'>>('normal')
// Height a sheet keeps while sliding away after being dragged closed.
const closedHeight = ref<number | null>(null)
const workspaceHeight = ref(0)
const toolbarHeight = ref(0)
const viewportHeight = ref(0)
const stageSize = reactive({ width: 0, height: 0 })
const templateCategory = ref('all')

// --- Template thumbnails ---------------------------------------------------------
// Rendered from the current photo and copy so each card shows the real result.
const thumbnails = ref<Record<string, string>>({})
let thumbnailTimer: ReturnType<typeof setTimeout> | null = null
let thumbnailRun = 0
let thumbnailsFor = ''

const thumbnailInputs = computed(() => {
  const { showSafeArea: _view, ...rest } = design
  return JSON.stringify({ rest, source: editor.sourceVersion.value })
})

async function renderThumbnails(inputs: string) {
  const run = ++thumbnailRun
  const next: Record<string, string> = {}
  for (const template of templates) {
    const url = await editor.renderTemplateThumbnail(template.key)
    if (run !== thumbnailRun) return
    if (url) next[template.key] = url
  }
  thumbnails.value = next
  if (Object.keys(next).length) thumbnailsFor = inputs
}

const sheetDrag = reactive({
  active: false,
  moved: false,
  pointerId: -1,
  startY: 0,
  startHeight: 0,
  height: 0,
  lastY: 0,
  lastTime: 0,
  velocity: 0,
})
let suppressHandleClick = false
let resizeObserver: ResizeObserver | null = null
let mobileQuery: MediaQueryList | null = null

const sheetOpen = computed(() => sheetSnap.value !== 'closed')

const thumbnailsNeeded = computed(() => !isMobile.value || templatesOpen.value || (sheetOpen.value && mobileTool.value === 'template'))
watch([thumbnailInputs, thumbnailsNeeded], ([inputs, needed]) => {
  if (!needed || !import.meta.client || inputs === thumbnailsFor) return
  if (thumbnailTimer) clearTimeout(thumbnailTimer)
  // Render straight away the first time; let typing settle before re-rendering all posts.
  const delay = Object.keys(thumbnails.value).length ? 450 : 0
  thumbnailTimer = setTimeout(() => void renderThumbnails(inputs).catch(() => {}), delay)
}, { immediate: true })
onBeforeUnmount(() => {
  if (thumbnailTimer) clearTimeout(thumbnailTimer)
  if (messageTimer) clearTimeout(messageTimer)
  thumbnailRun++
})
const sheetSnaps = computed(() => sheetSnapHeights({
  viewportHeight: viewportHeight.value,
  // The format controls stay reachable above even an expanded sheet.
  workspaceHeight: workspaceHeight.value - toolbarHeight.value,
}))
const sheetHeight = computed(() => {
  if (sheetDrag.active) return sheetDrag.height
  if (!sheetOpen.value && closedHeight.value !== null) return closedHeight.value
  return sheetSnaps.value[sheetOpen.value ? sheetSnap.value : lastOpenSnap.value]
})
const mobileEditorStyle = computed(() => ({
  '--sheet-height': sheetHeight.value + 'px',
  '--sheet-inset': (sheetOpen.value ? sheetSnaps.value[sheetSnap.value] : 0) + 'px',
}))
const activeToolTitle = computed(() => mobileTabs.find(tab => tab.key === mobileTool.value)?.title || '')
const templateCategories = computed(() => [...new Set(templates.map(template => template.category))])
const target = computed(() => POST_PRESETS[design.preset])
const frameFit = computed(() => fitPreviewSize({
  availableWidth: stageSize.width,
  availableHeight: stageSize.height,
  designWidth: target.value.width,
  designHeight: target.value.height,
}))
const canvasFrameStyle = computed(() => isMobile.value
  ? { width: frameFit.value.width + 'px', height: frameFit.value.height + 'px' }
  : undefined)

// Overlay geometry: export pixels to on-screen pixels.
function toScreen(box: { x: number, y: number, width: number, height: number }) {
  const ratio = frameFit.value.width / target.value.width
  return {
    left: box.x * ratio + 'px',
    top: box.y * ratio + 'px',
    width: box.width * ratio + 'px',
    height: box.height * ratio + 'px',
  }
}
const imageBoxStyle = computed(() => editor.imageRect.value ? toScreen(editor.imageRect.value) : null)
const imageOverflows = computed(() => {
  const rect = editor.imageRect.value
  return Boolean(rect && (rect.width > target.value.width + 1 || rect.height > target.value.height + 1))
})
const textBoxStyles = computed(() => editor.textBoxes.value.map(box => toScreen({
  x: box.x - 8,
  y: box.y - 6,
  width: box.width + 16,
  height: box.height + 12,
})))

// A touch that moves less than this is a tap, which selects instead of dragging.
const CLICK_SLOP = 6
const SNAP_PIXELS = 8

const dragState = reactive({
  active: false,
  moved: false,
  pointerId: -1,
  startX: 0,
  startY: 0,
  startImageX: 0,
  startImageY: 0,
})
const pinchState = reactive({
  active: false,
  startDistance: 0,
  startZoom: 1,
})
// Dragging a corner handle scales the photo around the centre of the post.
const scaleState = reactive({
  active: false,
  pointerId: -1,
  startZoom: 1,
  startDistance: 0,
  centreX: 0,
  centreY: 0,
})
const snapped = reactive({ x: false, y: false })
const gesturing = computed(() => (dragState.active && dragState.moved) || pinchState.active || scaleState.active)
const activePointers = new Map<number, { x: number, y: number }>()

const presetOptions = Object.entries(POST_PRESETS) as Array<[PostPreset, (typeof POST_PRESETS)[PostPreset]]>

const MEDIA_GRID_COUNT = 24

const matchingAssets = computed(() => {
  const q = sourceSearch.value.trim().toLowerCase()
  const all = mediaView.value === 'recent' ? editor.recentAssets.value : editor.assets.value
  const source = hideGenerated.value ? all.filter(asset => asset.source !== 'generated') : all
  if (!q) return source
  return source.filter(asset => [
    asset.title,
    asset.altText,
    asset.originalFilename,
  ].some(value => value.toLowerCase().includes(q)))
})

const filteredAssets = computed(() => {
  const items = matchingAssets.value.slice(0, MEDIA_GRID_COUNT)
  // Keep the selected photo visible even when it is further down the library.
  const selected = selectedAsset.value
  if (mediaView.value === 'library' && selected && items.length && !items.some(item => item.id === selected.id)
    && matchingAssets.value.some(item => item.id === selected.id)) {
    items.splice(items.length - 1, 1, selected)
  }
  return items
})

function isSectionOpen(step: number) {
  return openSections.value.includes(step)
}

function toggleSection(step: number) {
  if (!isSectionOpen(step)) openSections.value = [...openSections.value, step]
}

function selectMobileTool(tool: MobileTool, step: number) {
  if (sheetOpen.value && mobileTool.value === tool) {
    closeSheet()
    return
  }

  if (mobileTool.value !== tool && sheetScrollRef.value) sheetScrollRef.value.scrollTop = 0
  mobileTool.value = tool
  if (!isSectionOpen(step)) openSections.value = [...openSections.value, step]
  if (!sheetOpen.value) sheetSnap.value = 'normal'
}

function setSheetSnap(snap: PostEditorSheetSnap) {
  sheetSnap.value = snap
  if (snap !== 'closed') {
    lastOpenSnap.value = snap
    closedHeight.value = null
  }
}

function closeSheet() {
  setSheetSnap('closed')
}

function toggleSheetSize() {
  if (suppressHandleClick) {
    suppressHandleClick = false
    return
  }
  setSheetSnap(sheetSnap.value === 'expanded' ? 'normal' : 'expanded')
}

function startSheetDrag(event: PointerEvent) {
  if ((event.target as HTMLElement).closest('.sheet-close')) return
  if (event.pointerType === 'mouse' && event.button !== 0) return

  const now = performance.now()
  Object.assign(sheetDrag, {
    active: true,
    moved: false,
    pointerId: event.pointerId,
    startY: event.clientY,
    startHeight: sheetHeight.value,
    height: sheetHeight.value,
    lastY: event.clientY,
    lastTime: now,
    velocity: 0,
  })
  suppressHandleClick = false
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function moveSheetDrag(event: PointerEvent) {
  if (!sheetDrag.active || event.pointerId !== sheetDrag.pointerId) return

  const now = performance.now()
  const deltaY = sheetDrag.startY - event.clientY
  if (Math.abs(deltaY) > 6) sheetDrag.moved = true
  sheetDrag.height = Math.max(0, Math.min(sheetSnaps.value.expanded, sheetDrag.startHeight + deltaY))
  // Positive velocity means the sheet is growing (finger moving up), in px/ms.
  if (now > sheetDrag.lastTime) sheetDrag.velocity = (sheetDrag.lastY - event.clientY) / (now - sheetDrag.lastTime)
  sheetDrag.lastY = event.clientY
  sheetDrag.lastTime = now
}

function endSheetDrag(event: PointerEvent) {
  if (!sheetDrag.active || event.pointerId !== sheetDrag.pointerId) return

  const target = event.currentTarget as HTMLElement
  if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId)
  if (sheetDrag.moved) {
    suppressHandleClick = true
    const snap = resolveSheetSnap({
      height: sheetDrag.height,
      velocity: sheetDrag.velocity,
      snaps: sheetSnaps.value,
    })
    if (snap === 'closed') closedHeight.value = sheetDrag.height
    setSheetSnap(snap)
  }
  sheetDrag.active = false
  sheetDrag.pointerId = -1
}

// A tap outside the sheet closes it, like in the video editor. Drags pass
// through, so the photo can still be moved or pinched while a sheet is open.
const TAP_SLOP = 8
let outsideTap: { x: number, y: number, pointerId: number } | null = null

function onDocumentPointerDown(event: PointerEvent) {
  const target = event.target as HTMLElement | null
  const outside = Boolean(sheetOpen.value && isMobile.value && event.isPrimary && !anyDialogOpen.value
    && !target?.closest('.controls, .mobile-tool-tabs, .mobile-editor-header'))
  outsideTap = outside ? { x: event.clientX, y: event.clientY, pointerId: event.pointerId } : null
}

function onDocumentPointerMove(event: PointerEvent) {
  if (outsideTap && event.pointerId === outsideTap.pointerId
    && Math.hypot(event.clientX - outsideTap.x, event.clientY - outsideTap.y) > TAP_SLOP) outsideTap = null
}

function onDocumentPointerUp(event: PointerEvent) {
  if (outsideTap && event.pointerId === outsideTap.pointerId) closeSheet()
  outsideTap = null
}

// The handle doubles as a keyboard control: arrows resize, Escape closes.
function onHandleKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowUp') setSheetSnap('expanded')
  else if (event.key === 'ArrowDown') {
    if (sheetSnap.value === 'expanded') setSheetSnap('normal')
    else closeSheet()
  }
  else if (event.key === 'Escape') closeSheet()
  else return
  event.preventDefault()
}

function updateViewportHeight() {
  viewportHeight.value = window.visualViewport?.height || window.innerHeight
}

function updateMobile() {
  isMobile.value = Boolean(mobileQuery?.matches)
}

function measureLayout(entries: ResizeObserverEntry[]) {
  for (const entry of entries) {
    if (entry.target === workspaceRef.value) {
      workspaceHeight.value = entry.contentRect.height
    } else if (entry.target === previewToolbarRef.value) {
      toolbarHeight.value = (entry.target as HTMLElement).offsetHeight
    } else if (entry.target === previewStageRef.value) {
      stageSize.width = entry.contentRect.width
      stageSize.height = entry.contentRect.height
    }
  }
}

function chooseFreshFile(event: Event) {
  freshFile.value = (event.target as HTMLInputElement).files?.[0] || null
}

function openFilePicker() {
  freshInput.value?.click()
}

function dropFreshFile(event: DragEvent) {
  event.preventDefault()
  const file = event.dataTransfer?.files?.[0]
  if (!file) return
  if (!POST_IMAGE_TYPES.includes(file.type)) {
    message.value = 'Kies een JPEG-, PNG- of WebP-afbeelding.'
    return
  }
  freshFile.value = file
}

async function uploadFreshSource() {
  if (!freshFile.value) return
  if (await editor.uploadSource(freshFile.value)) {
    freshFile.value = null
    if (freshInput.value) freshInput.value.value = ''
  }
}

function clampCropPosition(value: number) {
  return Math.max(-1, Math.min(1, value))
}

function pointerDistance() {
  const [a, b] = [...activePointers.values()]
  if (!a || !b) return 0
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function beginDrag(pointerId: number, x: number, y: number, moved = false) {
  dragState.active = true
  dragState.moved = moved
  dragState.pointerId = pointerId
  dragState.startX = x
  dragState.startY = y
  dragState.startImageX = design.imageX
  dragState.startImageY = design.imageY
}

function startPreviewDrag(event: PointerEvent) {
  if (!canvasRef.value || !editor.sourceSize.width) return
  if (event.pointerType === 'mouse' && event.button !== 0) return

  event.preventDefault()
  // One undo step per gesture, however many pointers it uses.
  if (!activePointers.size) editor.beginTransient()
  activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  canvasRef.value.setPointerCapture(event.pointerId)

  // A second finger turns the drag into a pinch-to-zoom.
  if (activePointers.size === 2) {
    dragState.active = false
    dragState.pointerId = -1
    pinchState.active = true
    pinchState.startDistance = pointerDistance()
    pinchState.startZoom = design.zoom
    selection.value = 'image'
    return
  }

  if (activePointers.size === 1) beginDrag(event.pointerId, event.clientX, event.clientY)
}

function movePreviewDrag(event: PointerEvent) {
  const pointer = activePointers.get(event.pointerId)
  if (pointer) {
    pointer.x = event.clientX
    pointer.y = event.clientY
  }

  if (pinchState.active && pointer) {
    event.preventDefault()
    design.zoom = pinchPostZoom(pinchState.startZoom, pinchState.startDistance, pointerDistance())
    return
  }

  if (!dragState.active || event.pointerId !== dragState.pointerId || !canvasRef.value || !editor.sourceSize.width) return

  event.preventDefault()
  const deltaX = event.clientX - dragState.startX
  const deltaY = event.clientY - dragState.startY
  if (!dragState.moved) {
    if (Math.hypot(deltaX, deltaY) < CLICK_SLOP) return
    dragState.moved = true
    selection.value = 'image'
  }

  const canvasBounds = canvasRef.value.getBoundingClientRect()
  if (!canvasBounds.width || !canvasBounds.height) return

  const rendered = coverImageRect({
    sourceWidth: editor.sourceSize.width,
    sourceHeight: editor.sourceSize.height,
    targetWidth: target.value.width,
    targetHeight: target.value.height,
    zoom: design.zoom,
    imageX: 0,
    imageY: 0,
  })
  const delta = postImageDragDelta({
    deltaX,
    deltaY,
    displayWidth: canvasBounds.width,
    displayHeight: canvasBounds.height,
    targetWidth: target.value.width,
    targetHeight: target.value.height,
    renderedWidth: rendered.width,
    renderedHeight: rendered.height,
  })
  // Snap to the centre within a few screen pixels (1 unit = half the overflow).
  const ratio = canvasBounds.width / target.value.width
  const overflowX = (rendered.width - target.value.width) * ratio / 2
  const overflowY = (rendered.height - target.value.height) * ratio / 2
  const x = snapToCentre(clampCropPosition(dragState.startImageX + delta.x), overflowX > 0 ? SNAP_PIXELS / overflowX : 0)
  const y = snapToCentre(clampCropPosition(dragState.startImageY + delta.y), overflowY > 0 ? SNAP_PIXELS / overflowY : 0)
  design.imageX = x.value
  design.imageY = y.value
  snapped.x = x.snapped && overflowX > 0
  snapped.y = y.snapped && overflowY > 0
}

/** A tap selects what is under the finger: text opens the text tool, anything else the photo. */
function tapCanvas(event: PointerEvent) {
  const bounds = canvasRef.value?.getBoundingClientRect()
  if (!bounds?.width) return
  const hit = hitTestBoxes(
    editor.textBoxes.value,
    (event.clientX - bounds.left) * (target.value.width / bounds.width),
    (event.clientY - bounds.top) * (target.value.height / bounds.height),
    10,
  )
  if (hit >= 0) {
    selection.value = 'text'
    selectMobileTool('text', 3)
  } else {
    selection.value = 'image'
  }
}

function endPreviewDrag(event: PointerEvent) {
  if (!activePointers.delete(event.pointerId)) return
  if (canvasRef.value?.hasPointerCapture(event.pointerId)) {
    canvasRef.value.releasePointerCapture(event.pointerId)
  }

  if (pinchState.active) {
    if (activePointers.size >= 2) return
    pinchState.active = false
    // Continue dragging with the finger that stays down, without a jump.
    const [remaining] = [...activePointers.entries()]
    if (remaining) beginDrag(remaining[0], remaining[1].x, remaining[1].y, true)
    else editor.endTransient()
    return
  }

  const wasTap = event.pointerId === dragState.pointerId && !dragState.moved && event.type === 'pointerup'
  if (event.pointerId === dragState.pointerId) {
    dragState.active = false
    dragState.moved = false
    dragState.pointerId = -1
  }
  snapped.x = false
  snapped.y = false
  if (!activePointers.size) editor.endTransient()
  if (wasTap) tapCanvas(event)
}

function startHandle(event: PointerEvent) {
  const bounds = canvasRef.value?.getBoundingClientRect()
  if (!bounds) return
  event.preventDefault()
  event.stopPropagation()
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  const centreX = bounds.left + bounds.width / 2
  const centreY = bounds.top + bounds.height / 2
  Object.assign(scaleState, {
    active: true,
    pointerId: event.pointerId,
    startZoom: design.zoom,
    centreX,
    centreY,
    startDistance: Math.hypot(event.clientX - centreX, event.clientY - centreY),
  })
  editor.beginTransient()
}

function moveHandle(event: PointerEvent) {
  if (!scaleState.active || event.pointerId !== scaleState.pointerId) return
  const distance = Math.hypot(event.clientX - scaleState.centreX, event.clientY - scaleState.centreY)
  design.zoom = pinchPostZoom(scaleState.startZoom, scaleState.startDistance, distance)
}

function endHandle(event: PointerEvent) {
  if (!scaleState.active || event.pointerId !== scaleState.pointerId) return
  const handle = event.currentTarget as HTMLElement
  if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId)
  scaleState.active = false
  scaleState.pointerId = -1
  editor.endTransient()
}

onMounted(() => {
  if (canvasRef.value) editor.registerCanvas(canvasRef.value)
  mobileQuery = window.matchMedia('(max-width: 720px)')
  updateMobile()
  mobileQuery.addEventListener('change', updateMobile)
  updateViewportHeight()
  window.visualViewport?.addEventListener('resize', updateViewportHeight)
  window.addEventListener('resize', updateViewportHeight)
  document.addEventListener('pointerdown', onDocumentPointerDown, true)
  document.addEventListener('pointermove', onDocumentPointerMove, true)
  document.addEventListener('pointerup', onDocumentPointerUp, true)
  resizeObserver = new ResizeObserver(measureLayout)
  if (workspaceRef.value) resizeObserver.observe(workspaceRef.value)
  if (previewStageRef.value) resizeObserver.observe(previewStageRef.value)
  if (previewToolbarRef.value) resizeObserver.observe(previewToolbarRef.value)
})

// The canvas only exists once a photo is selected.
watch(canvasRef, (canvas, previous) => {
  if (previous) editor.unregisterCanvas(previous)
  if (canvas) editor.registerCanvas(canvas)
})

onBeforeUnmount(() => {
  if (canvasRef.value) editor.unregisterCanvas(canvasRef.value)
  resizeObserver?.disconnect()
  mobileQuery?.removeEventListener('change', updateMobile)
  window.visualViewport?.removeEventListener('resize', updateViewportHeight)
  window.removeEventListener('resize', updateViewportHeight)
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  document.removeEventListener('pointermove', onDocumentPointerMove, true)
  document.removeEventListener('pointerup', onDocumentPointerUp, true)
})

function setPreset(preset: PostPreset) {
  design.preset = preset
}

async function toggleFullscreen() {
  if (!previewShellRef.value || !import.meta.client) return
  if (document.fullscreenElement) {
    await document.exitFullscreen()
    return
  }
  await previewShellRef.value.requestFullscreen()
}
</script>

<template>
  <div class="page" :class="{ 'sheet-open': sheetOpen }" :style="mobileEditorStyle">
    <header class="mobile-editor-header">
      <button class="mobile-back-button" type="button" aria-label="Ga terug" @click="router.back()"><Icon name="lucide:arrow-left" aria-hidden="true" /></button>
      <h1 class="mobile-editor-title">Postgenerator</h1>
      <div class="mobile-history" role="group" aria-label="Geschiedenis">
        <button type="button" class="mobile-history-button" aria-label="Ongedaan maken" :disabled="!canUndo" @click="editor.undo()">
          <Icon name="lucide:undo-2" aria-hidden="true" />
        </button>
        <button type="button" class="mobile-history-button" aria-label="Opnieuw" :disabled="!canRedo" @click="editor.redo()">
          <Icon name="lucide:redo-2" aria-hidden="true" />
        </button>
      </div>
      <button
        class="mobile-export-button"
        type="button"
        :disabled="busy === 'render' || !readyToExport"
        :aria-describedby="exportBlockedReason ? 'export-blocked-reason' : undefined"
        @click="editor.exportPost"
      >
        {{ busy === 'render' ? 'Bezig…' : 'Export' }}
      </button>
    </header>

    <p v-if="exportBlockedReason && !message" id="export-blocked-reason" class="message export-hint mobile-only">{{ exportBlockedReason }}</p>
    <p v-if="message" class="message" role="status">
      <span>
        {{ message }}
        <a v-if="lastRenderedUrl && busy !== 'render'" class="mobile-only message-download" :href="lastRenderedUrl" download="nightlight-post.png">PNG downloaden</a>
      </span>
      <button type="button" class="message-close" aria-label="Sluiten" @click="message = ''"><Icon name="lucide:x" aria-hidden="true" /></button>
    </p>

    <div ref="workspaceRef" class="workspace">
      <aside
        class="controls"
        :class="['mobile-tool-' + mobileTool, 'sheet-' + sheetSnap, { 'sheet-dragging': sheetDrag.active }]"
        :aria-label="isMobile ? activeToolTitle : undefined"
      >
        <div
          class="mobile-sheet-head"
          @pointerdown="startSheetDrag"
          @pointermove="moveSheetDrag"
          @pointerup="endSheetDrag"
          @pointercancel="endSheetDrag"
        >
          <button
            class="sheet-handle"
            type="button"
            :aria-label="sheetSnap === 'expanded' ? 'Paneel verkleinen' : 'Paneel vergroten'"
            @click="toggleSheetSize"
            @keydown="onHandleKeydown"
          >
            <span />
          </button>
          <div class="sheet-title-row">
            <strong>{{ activeToolTitle }}</strong>
            <button class="sheet-close" type="button" aria-label="Paneel sluiten" @click="closeSheet">
              <Icon name="lucide:x" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div ref="sheetScrollRef" class="controls-scroll">
        <section class="workflow-card">
          <button
            class="section-heading"
            type="button"
            :aria-expanded="isSectionOpen(1)"
            @click="toggleSection(1)"
          >
            <span class="step-number">1</span>
            <span class="section-title">
              <strong>Bronfoto</strong>
              <small>Kies of upload een foto</small>
            </span>
            <Icon class="chevron" :name="isSectionOpen(1) ? 'lucide:chevron-up' : 'lucide:chevron-down'" aria-hidden="true" />
          </button>

          <div v-if="isSectionOpen(1)" class="section-body">
            <input
              ref="freshInput"
              class="file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              @change="chooseFreshFile"
            >

            <button
              class="upload-zone"
              type="button"
              @click="openFilePicker"
              @dragover.prevent
              @drop="dropFreshFile"
            >
              <span class="upload-icon"><Icon name="lucide:upload" aria-hidden="true" /></span>
              <span>
                <strong>{{ freshFile ? freshFile.name : 'Nieuwe uploaden' }}</strong>
                <small>{{ freshFile ? 'Klaar om aan de mediabibliotheek toe te voegen' : 'Kies een bestand of sleep het hierheen' }}</small>
              </span>
            </button>

            <button
              v-if="freshFile"
              class="upload-confirm"
              type="button"
              :disabled="busy === 'upload'"
              @click="uploadFreshSource"
            >
              {{ busy === 'upload' ? 'Uploaden…' : 'Foto aan bibliotheek toevoegen' }}
            </button>

            <div class="search-wrap">
              <Icon class="search-icon" name="lucide:search" aria-hidden="true" />
              <input v-model="sourceSearch" type="search" placeholder="Zoek in de mediabibliotheek…">
              <button v-if="sourceSearch" type="button" aria-label="Zoekopdracht wissen" @click="sourceSearch = ''"><Icon name="lucide:x" aria-hidden="true" /></button>
            </div>

            <div class="chip-row segmented media-view" role="group" aria-label="Mediabron">
              <button type="button" class="chip" :class="{ active: mediaView === 'library' }" :aria-pressed="mediaView === 'library'" @click="mediaView = 'library'">Bibliotheek</button>
              <button type="button" class="chip" :class="{ active: mediaView === 'recent' }" :aria-pressed="mediaView === 'recent'" @click="mediaView = 'recent'">Recent gebruikt</button>
            </div>

            <div class="media-meta">
              <label class="filter-toggle">
                <input v-model="hideGenerated" type="checkbox">
                <span>Gegenereerde posts verbergen</span>
              </label>
              <small>{{ matchingAssets.length }} foto’s</small>
            </div>

            <div v-if="filteredAssets.length" class="media-grid">
              <button
                v-for="asset in filteredAssets"
                :key="asset.id"
                type="button"
                class="media-option"
                :class="{ active: sourceAssetId === asset.id }"
                :title="asset.title || asset.originalFilename"
                @click="sourceAssetId = asset.id"
              >
                <img :src="asset.thumbnailUrl" :alt="asset.altText || asset.title">
                <span v-if="sourceAssetId === asset.id" class="selected-mark"><Icon name="lucide:check" aria-hidden="true" /></span>
              </button>
            </div>
            <p v-else class="empty-note">
              {{ mediaView === 'recent' ? 'Foto’s die je in een export gebruikt, verschijnen hier.' : 'Geen foto’s gevonden.' }}
            </p>

            <button class="browse-button" type="button" @click="mediaPickerOpen = true">
              Alles bekijken <Icon name="lucide:arrow-right" aria-hidden="true" />
            </button>

            <div class="mobile-only photo-adjust">
              <div class="subheading-row">
                <strong>Positie</strong>
                <button class="with-icon reset-position" type="button" @click="resetImagePosition">
                  <Icon name="lucide:rotate-ccw" aria-hidden="true" />Herstellen
                </button>
              </div>
              <p class="photo-adjust-hint"><Icon name="lucide:move" aria-hidden="true" /> Sleep de foto om te verplaatsen, knijp om te zoomen.</p>
              <label>
                <span class="label-row"><span>Schaal</span><small>{{ design.zoom.toFixed(2) }}<IconTimes /></small></span>
                <input v-model.number="design.zoom" type="range" min="1" max="3" step=".02">
              </label>
              <label>
                <span>Horizontaal</span>
                <input v-model.number="design.imageX" type="range" min="-1" max="1" step=".02">
              </label>
              <label>
                <span>Verticaal</span>
                <input v-model.number="design.imageY" type="range" min="-1" max="1" step=".02">
              </label>
            </div>
          </div>
        </section>

        <section class="workflow-card">
          <button
            class="section-heading"
            type="button"
            :aria-expanded="isSectionOpen(2)"
            @click="toggleSection(2)"
          >
            <span class="step-number">2</span>
            <span class="section-title">
              <strong>Formaat & templates</strong>
              <small>Kies een formaat en visuele stijl</small>
            </span>
            <Icon class="chevron" :name="isSectionOpen(2) ? 'lucide:chevron-up' : 'lucide:chevron-down'" aria-hidden="true" />
          </button>

          <div v-if="isSectionOpen(2)" class="section-body">
            <div class="format-grid">
              <button
                v-for="[key, preset] in presetOptions"
                :key="key"
                type="button"
                class="format-card"
                :class="{ active: design.preset === key }"
                @click="setPreset(key)"
              >
                <span class="format-icon" :data-format="key" />
                <span>
                  <strong>{{ preset.label }}</strong>
                  <small>{{ key === 'square' ? 'Vierkant' : key === 'portrait' ? 'Staand' : 'Story' }}</small>
                  <em>{{ preset.width }}<IconTimes />{{ preset.height }}</em>
                </span>
              </button>
            </div>

            <div class="subheading-row">
              <strong>Templates</strong>
              <small>Visuele stijl</small>
            </div>

            <div class="mobile-only template-chips" role="group" aria-label="Template categorie">
              <button
                type="button"
                class="chip"
                :class="{ active: templateCategory === 'all' }"
                :aria-pressed="templateCategory === 'all'"
                @click="templateCategory = 'all'"
              >
                Alle
              </button>
              <button
                v-for="category in templateCategories"
                :key="category"
                type="button"
                class="chip"
                :class="{ active: templateCategory === category }"
                :aria-pressed="templateCategory === category"
                @click="templateCategory = category"
              >
                {{ category }}
              </button>
            </div>

            <button class="browse-button" type="button" @click="templatesOpen = true">
              Alle templates bekijken ({{ templates.length }}) <Icon name="lucide:arrow-right" aria-hidden="true" />
            </button>

            <div class="template-grid">
              <button
                v-for="item in templates"
                :key="item.key"
                type="button"
                class="template-card"
                :class="{
                  active: design.templateKey === item.key,
                  'mobile-filtered-out': templateCategory !== 'all' && item.category !== templateCategory,
                }"
                @click="applyTemplate(item.key)"
              >
                <span class="template-shot">
                  <img v-if="thumbnails[item.key]" :src="thumbnails[item.key]" alt="" draggable="false">
                  <span v-else class="template-placeholder">
                    <span class="template-logo">NIGHTLIGHT</span>
                    <span class="template-headline">{{ item.label }}</span>
                  </span>
                  <span class="template-category">{{ item.category }}</span>
                </span>
                <span class="template-copy">
                  <span class="template-copy-head">
                    <strong>{{ item.label }}</strong>
                    <em>{{ item.category }}</em>
                  </span>
                  <small>{{ item.description }}</small>
                </span>
              </button>
            </div>

            <div class="template-info">
              <div class="subheading-row">
                <strong>{{ template.label }}</strong>
                <small>{{ template.category }}</small>
              </div>
              <p>{{ template.description }}</p>
              <dl>
                <div>
                  <dt>Tekstvelden</dt>
                  <dd>{{ template.fields.map(field => fieldLabels[field]).join(', ') }}</dd>
                </div>
                <div>
                  <dt>Tekstopmaak</dt>
                  <dd>{{ template.flexibleText ? 'Uitlijning en positie instelbaar' : 'Gecentreerd, bepaald door het template' }}</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        <section class="workflow-card">
          <button
            class="section-heading"
            type="button"
            :aria-expanded="isSectionOpen(3)"
            @click="toggleSection(3)"
          >
            <span class="step-number">3</span>
            <span class="section-title">
              <strong class="mobile-labelable" data-mobile-label="Tekst">Tekst</strong>
              <small class="mobile-labelable" data-mobile-label="Bewerk de tekst op je post.">Voeg tekst en merkgegevens toe</small>
            </span>
            <Icon class="chevron" :name="isSectionOpen(3) ? 'lucide:chevron-up' : 'lucide:chevron-down'" aria-hidden="true" />
          </button>

          <div v-if="isSectionOpen(3)" class="section-body form-stack">
            <div v-if="usesField('headline')" class="field">
              <div class="label-row">
                <span class="mobile-only field-icon"><Icon name="lucide:type" aria-hidden="true" /></span>
                <span class="field-name">
                  <span class="field-label mobile-labelable" data-mobile-label="Titel">Kop</span>
                  <small class="mobile-only field-hint">De hoofdtekst op je post.</small>
                </span>
                <span class="field-actions">
                  <small>{{ design.headline.length }}/180</small>
                  <label class="field-toggle">
                    <input v-model="design.visibility.headline" type="checkbox">
                    <span>{{ design.visibility.headline ? 'Zichtbaar' : 'Verborgen' }}</span>
                  </label>
                </span>
              </div>
              <textarea v-model="design.headline" rows="2" maxlength="180" :disabled="!design.visibility.headline" />
            </div>

            <div v-if="usesField('subline')" class="field">
              <div class="label-row">
                <span class="mobile-only field-icon"><Icon name="lucide:align-left" aria-hidden="true" /></span>
                <span class="field-name">
                  <span class="field-label mobile-labelable" data-mobile-label="Subtitel">Ondertitel</span>
                  <small class="mobile-only field-hint">Een extra regel onder de headline.</small>
                </span>
                <span class="field-actions">
                  <small>{{ design.subline.length }}/260</small>
                  <label class="field-toggle">
                    <input v-model="design.visibility.subline" type="checkbox">
                    <span>{{ design.visibility.subline ? 'Zichtbaar' : 'Verborgen' }}</span>
                  </label>
                </span>
              </div>
              <textarea v-model="design.subline" rows="2" maxlength="260" :disabled="!design.visibility.subline" />
            </div>

            <div v-if="usesField('date') || usesField('time')" class="two">
              <div v-if="usesField('date')" class="field">
                <div class="label-row">
                  <span class="mobile-only field-icon"><Icon name="lucide:calendar" aria-hidden="true" /></span>
                  <span class="field-name">
                    <span class="field-label mobile-labelable" data-mobile-label="Datum">Datum</span>
                    <small class="mobile-only field-hint">Wanneer het is.</small>
                  </span>
                  <label class="field-toggle">
                    <input v-model="design.visibility.date" type="checkbox">
                    <span>{{ design.visibility.date ? 'Zichtbaar' : 'Verborgen' }}</span>
                  </label>
                </div>
                <input v-model="design.dateText" maxlength="160" placeholder="12 DEC" :disabled="!design.visibility.date">
              </div>

              <div v-if="usesField('time')" class="field">
                <div class="label-row">
                  <span class="mobile-only field-icon"><Icon name="lucide:clock" aria-hidden="true" /></span>
                  <span class="field-name">
                    <span class="field-label mobile-labelable" data-mobile-label="Tijd">Tijd</span>
                    <small class="mobile-only field-hint">Begin- en eindtijd.</small>
                  </span>
                  <label class="field-toggle">
                    <input v-model="design.visibility.time" type="checkbox">
                    <span>{{ design.visibility.time ? 'Zichtbaar' : 'Verborgen' }}</span>
                  </label>
                </div>
                <input v-model="design.timeText" maxlength="80" placeholder="22:00 – 02:00" :disabled="!design.visibility.time">
              </div>
            </div>

            <div v-if="usesField('location')" class="field">
              <div class="label-row">
                <span class="mobile-only field-icon"><Icon name="lucide:map-pin" aria-hidden="true" /></span>
                <span class="field-name">
                  <span class="field-label mobile-labelable" data-mobile-label="Locatie">Locatie</span>
                  <small class="mobile-only field-hint">Laat zien waar het is.</small>
                </span>
                <label class="field-toggle">
                  <input v-model="design.visibility.location" type="checkbox">
                  <span>{{ design.visibility.location ? 'Zichtbaar' : 'Verborgen' }}</span>
                </label>
              </div>
              <input v-model="design.locationText" maxlength="160" placeholder="Groningen" :disabled="!design.visibility.location">
            </div>

            <div v-if="usesField('cta')" class="field">
              <div class="label-row">
                <span class="mobile-only field-icon"><Icon name="lucide:megaphone" aria-hidden="true" /></span>
                <span class="field-name">
                  <span class="field-label">Call to action</span>
                  <small class="mobile-only field-hint">Een afsluitende oproep.</small>
                </span>
                <label class="field-toggle">
                  <input v-model="design.visibility.cta" type="checkbox">
                  <span>{{ design.visibility.cta ? 'Zichtbaar' : 'Verborgen' }}</span>
                </label>
              </div>
              <input v-model="design.ctaText" maxlength="180" placeholder="TOT DAN!" :disabled="!design.visibility.cta">
            </div>

            <div v-if="usesField('gigList')" class="gig-list-editor">
              <div class="gig-list-head">
                <div>
                  <strong>Aankomende gigs</strong>
                  <small>Bewerk maximaal zes regels voor het planningstemplate.</small>
                </div>
                <label class="field-toggle">
                  <input v-model="design.visibility.gigList" type="checkbox">
                  <span>{{ design.visibility.gigList ? 'Zichtbaar' : 'Verborgen' }}</span>
                </label>
              </div>

              <div class="gig-list-rows" :class="{ disabled: !design.visibility.gigList }">
                <article v-for="(item, index) in design.gigItems" :key="index" class="gig-row">
                  <div class="gig-row-head">
                    <label class="row-toggle">
                      <input v-model="item.enabled" type="checkbox" :disabled="!design.visibility.gigList">
                      <span>Gig {{ index + 1 }}</span>
                    </label>
                    <button type="button" :disabled="design.gigItems.length <= 1" @click="removeGigItem(index)">Verwijderen</button>
                  </div>
                  <div class="gig-row-fields">
                    <input v-model="item.dateText" maxlength="40" placeholder="06 DEC" :disabled="!design.visibility.gigList || !item.enabled">
                    <input v-model="item.title" maxlength="120" placeholder="Eredivisie Dames" :disabled="!design.visibility.gigList || !item.enabled">
                    <input v-model="item.locationText" maxlength="120" placeholder="VC Sneek" :disabled="!design.visibility.gigList || !item.enabled">
                  </div>
                </article>
              </div>

              <button
                class="add-gig"
                type="button"
                :disabled="design.gigItems.length >= 6"
                @click="addGigItem"
              >
                + Gig toevoegen
              </button>
            </div>

            <div class="field">
              <div class="label-row">
                <span class="mobile-only field-icon"><Icon name="lucide:tag" aria-hidden="true" /></span>
                <span class="field-name">
                  <span class="field-label">Merklabel</span>
                  <small class="mobile-only field-hint">Het merklabel bovenin.</small>
                </span>
                <label class="field-toggle">
                  <input v-model="design.visibility.logo" type="checkbox">
                  <span>{{ design.visibility.logo ? 'Zichtbaar' : 'Verborgen' }}</span>
                </label>
              </div>
              <input v-model="design.logoText" maxlength="80" :disabled="!design.visibility.logo">
            </div>

            <div class="field brand-field">
              <span>Huisstijl</span>
              <select v-model="design.brandPreset">
                <option v-for="brand in brands" :key="brand.key" :value="brand.key">{{ brand.label }}</option>
              </select>
            </div>
          </div>
        </section>

        <section class="workflow-card">
          <button
            class="section-heading"
            type="button"
            :aria-expanded="isSectionOpen(4)"
            @click="toggleSection(4)"
          >
            <span class="step-number">4</span>
            <span class="section-title">
              <strong>Uitsnede & stijl</strong>
              <small>Pas de uitsnede, positie en visuele stijl aan</small>
            </span>
            <Icon class="chevron" :name="isSectionOpen(4) ? 'lucide:chevron-up' : 'lucide:chevron-down'" aria-hidden="true" />
          </button>

          <div v-if="isSectionOpen(4)" class="section-body form-stack">
            <label class="crop-control">
              <span class="label-row"><span>Zoom</span><small>{{ design.zoom.toFixed(2) }}<IconTimes /></small></span>
              <input v-model.number="design.zoom" type="range" min="1" max="3" step=".02">
            </label>
            <label class="crop-control">
              <span>Horizontale positie</span>
              <input v-model.number="design.imageX" type="range" min="-1" max="1" step=".02">
            </label>
            <label class="crop-control">
              <span>Verticale positie</span>
              <input v-model.number="design.imageY" type="range" min="-1" max="1" step=".02">
            </label>
            <label>
              <span class="label-row"><span>Overlay</span><small>{{ Math.round(design.overlayOpacity * 100) }}%</small></span>
              <input v-model.number="design.overlayOpacity" type="range" min="0" max=".9" step=".02">
            </label>
            <div class="mobile-only style-group">
              <span>Merk</span>
              <div class="chip-row">
                <button
                  v-for="brand in brands"
                  :key="brand.key"
                  type="button"
                  class="chip brand-chip"
                  :class="{ active: design.brandPreset === brand.key }"
                  :aria-pressed="design.brandPreset === brand.key"
                  @click="design.brandPreset = brand.key"
                >
                  <i :style="{ background: brand.colors[0] }" />{{ brand.label }}
                </button>
              </div>
            </div>
            <p v-if="!template.flexibleText" class="mobile-only style-note">
              {{ template.label }} centreert de tekst; uitlijning en positie worden bepaald door het template.
            </p>
            <div v-if="template.flexibleText" class="mobile-only style-group">
              <span>Uitlijning</span>
              <div class="chip-row segmented">
                <button
                  v-for="option in [{ key: 'left', label: 'Links', icon: 'lucide:align-left' }, { key: 'center', label: 'Midden', icon: 'lucide:align-center' }, { key: 'right', label: 'Rechts', icon: 'lucide:align-right' }] as const"
                  :key="option.key"
                  type="button"
                  class="chip"
                  :class="{ active: design.textAlign === option.key }"
                  :aria-pressed="design.textAlign === option.key"
                  @click="design.textAlign = option.key"
                >
                  <Icon :name="option.icon" aria-hidden="true" />{{ option.label }}
                </button>
              </div>
            </div>
            <div v-if="template.flexibleText" class="mobile-only style-group">
              <span>Tekstpositie</span>
              <div class="chip-row segmented">
                <button
                  v-for="option in [{ key: 'top', label: 'Boven' }, { key: 'middle', label: 'Midden' }, { key: 'bottom', label: 'Onder' }] as const"
                  :key="option.key"
                  type="button"
                  class="chip"
                  :class="{ active: design.textPosition === option.key }"
                  :aria-pressed="design.textPosition === option.key"
                  @click="design.textPosition = option.key"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>
            <p class="mobile-only style-note">
              {{ template.flexibleText
                ? 'Fades, kaders en panelen komen uit het template en volgen de sterkte van de overlay.'
                : 'Campagnetextuur, gloed en penseelaccenten komen uit het template en volgen de sterkte van de overlay.' }}
            </p>
            <div v-if="template.flexibleText" class="two text-layout">
              <label>
                <span>Tekstuitlijning</span>
                <select v-model="design.textAlign">
                  <option value="left">Links</option>
                  <option value="center">Midden</option>
                  <option value="right">Rechts</option>
                </select>
              </label>
              <label>
                <span>Tekstpositie</span>
                <select v-model="design.textPosition">
                  <option value="top">Boven</option>
                  <option value="middle">Midden</option>
                  <option value="bottom">Onder</option>
                </select>
              </label>
            </div>
          </div>
        </section>

        <section class="workflow-card">
          <button
            class="section-heading"
            type="button"
            :aria-expanded="isSectionOpen(5)"
            @click="toggleSection(5)"
          >
            <span class="step-number">5</span>
            <span class="section-title">
              <strong>Export</strong>
              <small>Voorbeeld, exporteren en publiceren</small>
            </span>
            <Icon class="chevron" :name="isSectionOpen(5) ? 'lucide:chevron-up' : 'lucide:chevron-down'" aria-hidden="true" />
          </button>

          <div v-if="isSectionOpen(5)" class="section-body export-actions">
            <p v-if="exportBlockedReason" class="export-note">{{ exportBlockedReason }}</p>
            <button class="export-action primary" type="button" :disabled="busy === 'render' || !readyToExport" @click="editor.exportPost()">
              <Icon name="lucide:download" aria-hidden="true" />{{ busy === 'render' ? 'Exporteren…' : 'Post exporteren' }}
            </button>
            <button class="export-action" type="button" :disabled="previewBusy || !selectedAsset" @click="previewOpen = true">
              <Icon name="lucide:eye" aria-hidden="true" />{{ previewBusy ? 'Renderen…' : 'Voorbeeld zonder hulplijnen' }}
            </button>
            <button class="export-action" type="button" :disabled="busy === 'render' || !readyToExport" @click="exportAndPublish">
              <Icon name="lucide:send" aria-hidden="true" />Exporteren en publiceren
            </button>
            <button class="export-action" type="button" aria-haspopup="dialog" @click="exportsOpen = true">
              <Icon name="lucide:history" aria-hidden="true" />Recente exports
              <span v-if="editor.posts.value.length" class="export-count">{{ editor.posts.value.length }}</span>
            </button>
          </div>
        </section>

        </div>
      </aside>

      <section class="stage-stack" aria-label="Voorbeeld">
        <section ref="previewShellRef" class="preview-shell">
          <div ref="previewToolbarRef" class="preview-toolbar">
            <div>
              <strong>Voorbeeld</strong>
              <small>Zie hoe je post eruitziet op Instagram.</small>
            </div>

            <div class="preview-tools">
              <select v-model="design.preset" aria-label="Formaat voorbeeld">
                <option v-for="[key, preset] in presetOptions" :key="key" :value="key">
                  Instagram {{ preset.label }}
                </option>
              </select>
              <label class="toggle-control">
                <input v-model="design.showSafeArea" type="checkbox">
                <span class="toggle-track"><span /></span>
                <small>Veilige zone</small>
              </label>
              <button class="icon-button" type="button" title="Voorbeeld op volledig scherm" @click="toggleFullscreen">⤢</button>
            </div>
          </div>

          <div ref="previewStageRef" class="preview-stage" @pointerdown.self="selection = 'none'">
            <div v-if="selectedAsset" class="canvas-frame" :class="{ selected: selection === 'image' }" :data-preset="design.preset" :style="canvasFrameStyle">
              <canvas
                ref="canvasRef"
                class="preview-canvas"
                :class="{ dragging: gesturing }"
                title="Sleep de foto om hem te verplaatsen, tik op tekst om die te bewerken"
                @pointerdown="startPreviewDrag"
                @pointermove="movePreviewDrag"
                @pointerup="endPreviewDrag"
                @pointercancel="endPreviewDrag"
                @lostpointercapture="endPreviewDrag"
              />

              <div class="overlay" aria-hidden="true">
                <!-- Full photo extent while it is selected, including the part outside the post. -->
                <div v-if="selection === 'image' && imageOverflows && imageBoxStyle" class="image-extent" :style="imageBoxStyle" />
                <template v-if="selection === 'text'">
                  <div v-for="(style, index) in textBoxStyles" :key="index" class="text-box" :style="style" />
                </template>
                <template v-if="dragState.active && dragState.moved">
                  <div class="guide vertical" :class="{ snapped: snapped.x }" />
                  <div class="guide horizontal" :class="{ snapped: snapped.y }" />
                </template>
              </div>

              <template v-if="selection === 'image'">
                <span
                  v-for="corner in ['nw', 'ne', 'sw', 'se']"
                  :key="corner"
                  class="handle"
                  :class="corner"
                  aria-hidden="true"
                  @pointerdown="startHandle"
                  @pointermove="moveHandle"
                  @pointerup="endHandle"
                  @pointercancel="endHandle"
                />
              </template>

              <span class="drag-hint" :class="{ active: gesturing }">
                <Icon name="lucide:move" aria-hidden="true" />
                {{ scaleState.active || pinchState.active ? `Schaal ${Math.round(design.zoom * 100)}%` : gesturing ? 'Foto verplaatsen' : 'Sleep om te verplaatsen · tik op tekst om die te bewerken' }}
              </span>
            </div>
            <div v-else class="no-source">
              <span class="empty-icon"><Icon name="lucide:image" aria-hidden="true" /></span>
              <strong>Kies een bronfoto</strong>
              <small>Kies een afbeelding uit de mediabibliotheek of upload een nieuwe foto.</small>
            </div>
          </div>

        </section>

      </section>

    </div>

    <nav class="mobile-tool-tabs" aria-label="Editorgereedschap">
      <button
        v-for="tab in mobileTabs"
        :key="tab.key"
        class="mobile-tool-tab"
        :class="{ active: sheetOpen && mobileTool === tab.key }"
        type="button"
        :aria-expanded="sheetOpen && mobileTool === tab.key"
        @click="selectMobileTool(tab.key, tab.step)"
      >
        <span class="mobile-tab-icon" aria-hidden="true"><Icon :name="tab.icon" /></span>
        <span>{{ tab.label }}</span>
      </button>
    </nav>

    <PostRecentExports v-model:open="exportsOpen" @publish="openPublish($event.id)" @publish-carousel="openPublish(...$event.map(post => post.id))" />
    <SocialPublishDrawer v-model:open="publishOpen" :images="publishImages" @published="editor.refresh()" />
    <PostTemplateBrowser v-model:open="templatesOpen" :thumbnails="thumbnails" />
    <MediaPicker
      v-model:open="mediaPickerOpen"
      :model-value="selectedAssetUrl"
      label="Bronfoto"
      bare
      :allow-external="false"
      upload-tags="post-generator"
      @selected="asset => editor.selectAsset(asset.id)"
    />
    <PostPreviewDialog v-model:open="previewOpen" v-model:busy="previewBusy" @export="editor.exportPost()" />
  </div>
</template>

<style scoped>
.page {
  width: 100%;
  max-width: 1480px;
  min-width: 0;
  margin: 0 auto;
  padding-bottom: 2rem;
}

.mobile-editor-header,
.mobile-tool-tabs {
  display: none;
}

.mobile-history {
  display: flex;
  gap: .3rem;
}

/* Mobile sheet chrome and mobile-only controls; the desktop layout ignores the
   sheet wrapper so the accordion cards stay direct grid items. */
.mobile-sheet-head,
.mobile-only {
  display: none;
}

.controls-scroll {
  display: contents;
}

.preview-toolbar,
.preview-tools,
.media-meta,
.subheading-row,
.label-row {
  display: flex;
  align-items: center;
}

h1 {
  margin: .35rem 0 .3rem;
  font-size: clamp(2.4rem, 4vw, 4rem);
  line-height: .98;
  letter-spacing: -.04em;
}

h2 {
  margin: .12rem 0 .2rem;
  font-size: 1.25rem;
}

button,
input,
textarea,
select {
  border: 1px solid #39313f;
  border-radius: .68rem;
  background: #17141b;
  color: #fff;
  font: inherit;
}

button {
  cursor: pointer;
}

button:disabled {
  opacity: .45;
  cursor: not-allowed;
}

input,
textarea,
select {
  width: 100%;
  padding: .72rem .78rem;
  outline: none;
}

input:focus,
textarea:focus,
select:focus {
  border-color: #7651a2;
  box-shadow: 0 0 0 3px rgba(157,92,255,.09);
}

textarea {
  resize: vertical;
}

input[type='range'] {
  accent-color: #a66bff;
  padding: 0;
}

.message {
  margin: 0 0 1rem;
  padding: .85rem 1rem;
  border: 1px solid #4a3c58;
  border-radius: .8rem;
  background: #17121d;
  color: #d8ccdf;
}

.workspace {
  display: grid;
  grid-template-columns: minmax(320px, 370px) minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}

.controls {
  min-width: 0;
  max-height: calc(100vh - 8rem);
  max-height: calc(100dvh - 8rem);
  display: grid;
  align-content: start;
  gap: .7rem;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: .25rem;
  scrollbar-gutter: stable;
}

.workspace > * {
  min-width: 0;
}

.workflow-card,
.preview-shell {
  border: 1px solid #2e2834;
  border-radius: 1rem;
  background: #111014;
  box-shadow: 0 14px 40px rgba(0,0,0,.08);
}

.workflow-card {
  overflow: hidden;
}

.section-heading {
  width: 100%;
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: .72rem;
  padding: .9rem;
  border: 0;
  border-radius: 0;
  background: transparent;
  text-align: left;
}

.step-number {
  width: 2rem;
  height: 2rem;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: linear-gradient(145deg, #c4a3ff, #8b5cf6);
  color: #140d1d;
  font-weight: 900;
}

.section-title {
  display: grid;
  gap: .12rem;
}

.section-title strong {
  font-size: .9rem;
}

.section-title small,
.template-copy small,
.format-card small,
.format-card em,
.media-meta small,
.preview-toolbar small,
.toggle-control small,
.no-source small {
  color: #8f8797;
  font-size: .72rem;
  font-style: normal;
}

.chevron {
  color: #847a8d;
  font-size: 1rem;
}

.section-body {
  padding: 0 .9rem .9rem;
  border-top: 1px solid #26212b;
}

.file-input {
  display: none;
}

.upload-zone {
  width: 100%;
  display: flex;
  gap: .8rem;
  align-items: center;
  margin-top: .8rem;
  padding: .85rem;
  border: 1px dashed #554661;
  background: #15111a;
  text-align: left;
}

.upload-zone > span:last-child {
  display: grid;
  gap: .12rem;
  min-width: 0;
}

.upload-zone strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.upload-zone small {
  color: #8f8797;
}

.upload-icon {
  flex: 0 0 auto;
  width: 2.35rem;
  height: 2.35rem;
  display: grid;
  place-items: center;
  border-radius: .65rem;
  background: #261a34;
  color: #c5a5ff;
  font-size: 1.15rem;
}

.upload-confirm {
  width: 100%;
  margin-top: .5rem;
  padding: .65rem .8rem;
  border-color: #654889;
  background: #25192f;
  font-weight: 700;
}

.search-wrap {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: .4rem;
  margin-top: .8rem;
  padding: 0 .65rem;
  border: 1px solid #39313f;
  border-radius: .68rem;
  background: #17141b;
}

.search-wrap input {
  border: 0;
  padding-left: .2rem;
  background: transparent;
  box-shadow: none;
}

.search-wrap .search-icon {
  color: #9a93a4;
}

.search-wrap button {
  display: flex;
  border: 0;
  background: transparent;
  color: #a79eae;
  padding: .35rem;
}

.media-meta,
.subheading-row,
.label-row {
  justify-content: space-between;
}

.media-meta {
  margin-top: .75rem;
  color: #c9c0d0;
  font-size: .75rem;
}

.media-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: .38rem;
  margin-top: .55rem;
  max-height: 188px;
  overflow: auto;
}

.media-option {
  position: relative;
  padding: 0;
  overflow: hidden;
  aspect-ratio: 1;
  border-radius: .52rem;
  background: #08070a;
}

.media-option.active {
  border-color: #a66bff;
  box-shadow: 0 0 0 2px rgba(166,107,255,.2);
}

.media-option img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.selected-mark {
  position: absolute;
  top: .25rem;
  right: .25rem;
  width: 1.2rem;
  height: 1.2rem;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: #fff;
  color: #17121d;
  font-size: .7rem;
  font-weight: 900;
}

.format-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: .45rem;
  margin-top: .8rem;
}

.format-card {
  min-width: 0;
  display: flex;
  gap: .55rem;
  align-items: center;
  padding: .65rem;
  text-align: left;
}

.format-card > span:last-child {
  min-width: 0;
  display: grid;
  gap: .04rem;
}

.format-card.active,
.template-card.active {
  border-color: #9b65e4;
  background: #24182f;
  box-shadow: inset 0 0 0 1px rgba(157,92,255,.14);
}

.format-icon {
  width: 1.15rem;
  height: 1.15rem;
  flex: 0 0 auto;
  border: 1.5px solid #9687a3;
  border-radius: .2rem;
}

.format-icon[data-format='portrait'] {
  width: .9rem;
  height: 1.18rem;
}

.format-icon[data-format='story'] {
  width: .68rem;
  height: 1.2rem;
}

.subheading-row {
  margin: .95rem 0 .5rem;
  color: #cfc6d5;
  font-size: .78rem;
}

.template-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: .55rem;
}

.template-card {
  min-width: 0;
  padding: .35rem;
  text-align: left;
  overflow: hidden;
}

.template-shot {
  position: relative;
  display: block;
  aspect-ratio: 4 / 5;
  overflow: hidden;
  border-radius: .45rem;
  background: #0b0a0e;
}

.template-category {
  position: absolute;
  top: .4rem;
  right: .4rem;
  z-index: 3;
  padding: .16rem .3rem;
  border-radius: 999px;
  background: rgba(8,6,11,.72);
  color: #d9cde4;
  font-size: .42rem;
  font-weight: 800;
  letter-spacing: .04em;
  text-transform: uppercase;
  backdrop-filter: blur(8px);
}

.template-shot img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.template-placeholder {
  position: absolute;
  inset: 0;
  display: grid;
  align-content: space-between;
  padding: .45rem;
  color: #fff;
  background:
    radial-gradient(circle at 70% 20%, rgba(157,92,255,.35), transparent 60%),
    linear-gradient(180deg, #1a1422, #09080c);
}

.template-logo {
  font-size: .42rem;
  font-weight: 900;
  letter-spacing: .04em;
}

.template-headline {
  font-size: .62rem;
  line-height: .92;
  font-weight: 950;
  text-transform: uppercase;
}

.template-copy {
  display: grid;
  gap: .08rem;
  padding: .45rem .2rem .2rem;
}

.template-copy-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: .3rem;
}

.template-copy-head em {
  color: #9b82ad;
  font-size: .54rem;
  font-style: normal;
  text-transform: uppercase;
  letter-spacing: .05em;
}

.template-copy small {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.form-stack > label,
.form-stack .field {
  display: grid;
  gap: .35rem;
  margin-top: .75rem;
  color: #bcb2c4;
  font-size: .78rem;
}

.field-actions {
  display: flex;
  align-items: center;
  gap: .45rem;
}

.field-toggle,
.row-toggle {
  display: inline-flex;
  align-items: center;
  gap: .3rem;
  margin: 0;
  color: #aaa0b3;
  font-size: .65rem;
  cursor: pointer;
}

.field-toggle input,
.row-toggle input {
  width: auto;
  margin: 0;
  accent-color: #9d5cff;
}

.field input:disabled,
.field textarea:disabled,
.gig-row-fields input:disabled {
  opacity: .45;
}

.gig-list-editor {
  margin-top: .9rem;
  padding: .75rem;
  border: 1px solid #332b39;
  border-radius: .75rem;
  background: #0e0c11;
}

.gig-list-head,
.gig-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .6rem;
}

.gig-list-head > div {
  display: grid;
  gap: .12rem;
}

.gig-list-head small {
  color: #8e8496;
}

.gig-list-rows {
  display: grid;
  gap: .55rem;
  margin-top: .7rem;
}

.gig-list-rows.disabled {
  opacity: .62;
}

.gig-row {
  padding: .58rem;
  border: 1px solid #2e2734;
  border-radius: .65rem;
  background: #141117;
}

.gig-row-head button {
  padding: .28rem .4rem;
  border: 0;
  background: transparent;
  color: #8f8497;
  font-size: .62rem;
}

.gig-row-fields {
  display: grid;
  grid-template-columns: .72fr 1.35fr 1.2fr;
  gap: .35rem;
  margin-top: .45rem;
}

.gig-row-fields input {
  min-width: 0;
  padding: .55rem;
  font-size: .7rem;
}

.add-gig {
  width: 100%;
  margin-top: .6rem;
  padding: .58rem;
  border-style: dashed;
  color: #c4abd8;
  background: #15101b;
}

.two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: .6rem;
}

.stage-stack {
  min-width: 0;
  max-height: calc(100vh - 8rem);
  max-height: calc(100dvh - 8rem);
  display: grid;
  align-content: start;
  gap: 1rem;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-gutter: stable;
}

.preview-shell {
  min-width: 0;
  overflow: hidden;
}

.preview-toolbar {
  justify-content: space-between;
  gap: 1rem;
  padding: .85rem 1rem;
  border-bottom: 1px solid #29232f;
}

.preview-toolbar > div:first-child {
  display: grid;
  gap: .12rem;
}

.preview-tools {
  min-width: 0;
  gap: .45rem;
  justify-content: flex-end;
  flex-wrap: wrap;
}

.preview-tools select {
  width: auto;
  min-width: 150px;
  padding: .55rem .65rem;
  font-size: .75rem;
}

.toggle-control {
  display: flex;
  align-items: center;
  gap: .4rem;
  cursor: pointer;
}

.toggle-control input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.toggle-track {
  width: 2rem;
  height: 1.05rem;
  padding: .15rem;
  border-radius: 999px;
  background: #39313f;
  transition: background .16s ease;
}

.toggle-track span {
  width: .75rem;
  height: .75rem;
  display: block;
  border-radius: 50%;
  background: #fff;
  transition: transform .16s ease;
}

.toggle-control input:checked + .toggle-track {
  background: #8b5cf6;
}

.toggle-control input:checked + .toggle-track span {
  transform: translateX(.95rem);
}

.icon-button {
  width: 2.3rem;
  height: 2.3rem;
  padding: 0;
  display: grid;
  place-items: center;
  font-size: 1rem;
}

.preview-stage {
  min-height: 610px;
  display: grid;
  place-items: center;
  padding: 1.4rem;
  background:
    radial-gradient(circle at 50% 30%, rgba(80,48,103,.24), transparent 45%),
    linear-gradient(145deg, #0b0a0d, #111014);
}

.canvas-frame {
  position: relative;
  display: grid;
  place-items: center;
  width: min(100%, 720px);
  max-height: 74vh;
}

.overlay {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}

.image-extent {
  position: absolute;
  border: 1px dashed rgba(201, 165, 255, .85);
  background: rgba(124, 58, 237, .08);
}

.text-box {
  position: absolute;
  border: 1.5px solid rgba(201, 165, 255, .95);
  border-radius: .2rem;
  background: rgba(124, 58, 237, .12);
}

.guide {
  position: absolute;
  background: rgba(255, 255, 255, .4);
}

.guide.vertical {
  top: 0;
  bottom: 0;
  left: 50%;
  width: 1px;
}

.guide.horizontal {
  left: 0;
  right: 0;
  top: 50%;
  height: 1px;
}

.guide.snapped {
  background: #c9a5ff;
  box-shadow: 0 0 6px rgba(201, 165, 255, .9);
}

.handle {
  position: absolute;
  z-index: 3;
  width: 2.75rem;
  height: 2.75rem;
  display: grid;
  place-items: center;
  touch-action: none;
  cursor: nwse-resize;
}

.handle::after {
  content: '';
  width: .85rem;
  height: .85rem;
  border: 2px solid #c9a5ff;
  border-radius: 50%;
  background: #17101f;
  box-shadow: 0 2px 8px rgba(0, 0, 0, .5);
}

.handle.nw { top: -1.375rem; left: -1.375rem; }
.handle.ne { top: -1.375rem; right: -1.375rem; cursor: nesw-resize; }
.handle.sw { bottom: -1.375rem; left: -1.375rem; cursor: nesw-resize; }
.handle.se { bottom: -1.375rem; right: -1.375rem; }

.preview-canvas {
  display: block;
  width: auto;
  max-width: 100%;
  max-height: 70vh;
  border-radius: .4rem;
  box-shadow: 0 28px 76px rgba(0,0,0,.55);
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.preview-canvas.dragging {
  cursor: grabbing;
}

.drag-hint {
  position: absolute;
  left: 50%;
  bottom: .85rem;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: .38rem;
  padding: .42rem .62rem;
  border: 1px solid rgba(255,255,255,.14);
  border-radius: 999px;
  background: rgba(10,8,13,.76);
  color: #d9d0df;
  font-size: .68rem;
  font-weight: 700;
  pointer-events: none;
  transform: translateX(-50%);
  backdrop-filter: blur(10px);
  box-shadow: 0 8px 24px rgba(0,0,0,.24);
  transition: opacity .16s ease, background .16s ease;
}

.drag-hint.active {
  background: rgba(94,49,139,.86);
  color: #fff;
}

.no-source {
  display: grid;
  justify-items: center;
  gap: .4rem;
  color: #c9c0d0;
  text-align: center;
}

.empty-icon {
  width: 3rem;
  height: 3rem;
  display: grid;
  place-items: center;
  border-radius: .8rem;
  background: #1c1721;
  color: #a98ac8;
  font-size: 1.25rem;
}

.preview-shell:fullscreen {
  display: grid;
  grid-template-rows: auto 1fr auto;
  border-radius: 0;
  background: #09080b;
}

.preview-shell:fullscreen .preview-stage {
  min-height: 0;
}

.preview-shell:fullscreen .preview-canvas {
  max-height: calc(100vh - 150px);
}

@media (max-width: 1180px) {
  .workspace {
    grid-template-columns: minmax(300px, 340px) minmax(0, 1fr);
  }
}

@media (max-width: 980px) {

  .workspace {
    grid-template-columns: 1fr;
  }

  .stage-stack {
    order: 1;
    max-height: none;
    overflow: visible;
    scrollbar-gutter: auto;
  }

  .controls {
    order: 2;
    max-height: none;
    overflow: visible;
    padding-right: 0;
    scrollbar-gutter: auto;
  }

  .preview-stage {
    min-height: 500px;
  }
}

@media (max-width: 720px) {
  /* Preview-first canvas with a bottom sheet per tool. The sheet height and
     the space it takes from the preview come from the script as
     --sheet-height and --sheet-inset. */
  .page {
    --mobile-editor-tabs-height: 4.6rem;
    --sheet-ease: cubic-bezier(.22, .8, .24, 1);
    --sheet-duration: .25s;
    width: 100%;
    max-width: 100%;
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding-bottom: 0;
  }

  .mobile-editor-header {
    position: relative;
    z-index: 40;
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: 2.75rem minmax(0, 1fr) auto auto;
    align-items: center;
    gap: .55rem;
    min-height: 3.7rem;
    margin: 0;
    padding: .35rem .15rem;
    border-bottom: 1px solid rgba(74, 62, 84, .72);
    background: rgba(10, 8, 13, .96);
    backdrop-filter: blur(18px);
  }

  .mobile-editor-header .mobile-editor-title {
    margin: 0;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 1.05rem;
    letter-spacing: -.02em;
  }

  .mobile-back-button,
  .mobile-export-button,
  .mobile-history-button {
    min-height: 2.75rem;
    border-radius: .78rem;
  }

  .mobile-history-button {
    width: 2.75rem;
    display: grid;
    place-items: center;
    padding: 0;
    border-color: #342d3b;
    background: #151219;
    font-size: 1.15rem;
  }

  .mobile-back-button {
    width: 2.75rem;
    padding: 0;
    border-color: #342d3b;
    background: #151219;
    font-size: 1.2rem;
  }

  .mobile-export-button {
    padding: 0 .9rem;
    border-color: var(--button-primary-border);
    background: var(--button-primary-bg);
    color: var(--button-primary-fg);
    font-size: .78rem;
    font-weight: 850;
    box-shadow: var(--button-primary-glow);
  }

  .message {
    position: fixed;
    top: .75rem;
    left: .75rem;
    right: .75rem;
    z-index: 70;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: .6rem;
    margin: 0;
    box-shadow: 0 16px 42px rgba(0, 0, 0, .42);
  }

  .message-close {
    flex: 0 0 auto;
    width: 2.25rem;
    height: 2.25rem;
    min-height: 2.25rem;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    background: transparent;
    color: #a79eae;
  }

  /* A standing hint, not a toast: it sits under the header until export is possible. */
  .message.export-hint {
    position: static;
    flex: 0 0 auto;
    margin: .5rem .75rem 0;
    padding: .5rem .75rem;
    box-shadow: none;
    font-size: .8rem;
  }

  .message-download {
    display: inline-block;
    margin-left: .35rem;
    color: #c9a5ff;
    font-weight: 800;
  }

  .workspace {
    position: relative;
    flex: 1 1 auto;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    min-height: 0;
    display: block;
    overflow: hidden;
  }

  /* Canvas */

  .stage-stack {
    position: absolute;
    inset: 0;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    max-height: none;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    scrollbar-gutter: auto;
  }

  .preview-shell {
    flex: 1 1 auto;
    width: 100%;
    max-width: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }

  .preview-toolbar {
    flex: 0 0 auto;
    gap: .4rem;
    padding: .55rem 0;
    border-bottom: 0;
  }

  .preview-toolbar > div:first-child {
    display: none;
  }

  .preview-tools {
    width: 100%;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    gap: .38rem;
    justify-content: stretch;
    flex-wrap: nowrap;
  }

  .preview-tools select {
    width: 100%;
    min-width: 0;
    min-height: 2.75rem;
    padding: .5rem .62rem;
  }

  .toggle-control {
    min-height: 2.75rem;
    padding: 0 .6rem;
    border: 1px solid #39313f;
    border-radius: .68rem;
    background: #17141b;
  }

  .toggle-control small {
    display: inline;
    white-space: nowrap;
  }

  .icon-button {
    width: 2.75rem;
    height: 2.75rem;
  }

  .preview-stage {
    flex: 1 1 auto;
    width: 100%;
    min-height: 0;
    padding: .35rem 0 calc(var(--sheet-inset, 0px) + .75rem);
    overflow: hidden;
    background: transparent;
    transition: padding-bottom var(--sheet-duration) var(--sheet-ease);
  }

  .page:not(.sheet-open) .preview-stage {
    padding-bottom: 1rem;
  }

  /* Sized by the script so the whole post always fits the free space. The
     frame does not clip, so the photo outline and handles can stick out. */
  .canvas-frame {
    width: 0;
    height: 0;
    max-width: 100%;
    max-height: 100%;
    overflow: visible;
    border-radius: .55rem;
    box-shadow:
      0 0 0 1px rgba(157, 92, 255, .55),
      0 0 34px rgba(124, 58, 237, .32);
  }

  .preview-canvas {
    width: 100%;
    max-width: none;
    height: 100%;
    max-height: none;
    border-radius: .55rem;
    box-shadow: none;
  }

  .drag-hint {
    bottom: .45rem;
    max-width: calc(100% - 1rem);
    white-space: nowrap;
    opacity: 0;
  }

  .drag-hint.active {
    opacity: 1;
  }

  /* Bottom sheet */

  .controls {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 30;
    order: initial;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    height: var(--sheet-height, 0px);
    max-height: 100%;
    display: flex;
    flex-direction: column;
    gap: 0;
    padding: 0;
    overflow: hidden;
    border: 1px solid rgba(167, 139, 250, .22);
    border-bottom: 0;
    border-radius: 22px 22px 0 0;
    background: #111018;
    box-shadow: 0 -14px 40px rgba(0, 0, 0, .55), 0 -1px 24px rgba(124, 58, 237, .18);
    scrollbar-gutter: auto;
    transform: translateY(0);
    transition:
      height var(--sheet-duration) var(--sheet-ease),
      transform var(--sheet-duration) var(--sheet-ease),
      visibility 0s linear 0s;
  }

  .controls.sheet-closed {
    visibility: hidden;
    transform: translateY(calc(100% + 1rem));
    transition:
      height var(--sheet-duration) var(--sheet-ease),
      transform var(--sheet-duration) var(--sheet-ease),
      visibility 0s linear var(--sheet-duration);
  }

  .controls.sheet-dragging {
    transition: none;
  }

  .mobile-sheet-head {
    flex: 0 0 auto;
    display: grid;
    padding: 0 1rem .35rem 1.15rem;
    touch-action: none;
    user-select: none;
    cursor: grab;
  }

  .sheet-handle {
    justify-self: center;
    width: 4rem;
    min-height: 1.4rem;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: grab;
  }

  .sheet-handle span {
    width: 52px;
    height: 5px;
    border-radius: 3px;
    background: rgba(255, 255, 255, .28);
  }

  .sheet-handle:focus-visible {
    outline: 2px solid #c4b5fd;
    outline-offset: -2px;
  }

  .sheet-title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: .75rem;
  }

  .sheet-title-row strong {
    font-size: 1.15rem;
    font-weight: 700;
  }

  .controls .sheet-close {
    width: 2.25rem;
    height: 2.25rem;
    min-height: 2.25rem;
    display: grid;
    place-items: center;
    padding: 0;
    border-color: rgba(255, 255, 255, .08);
    border-radius: 50%;
    background: transparent;
    color: #e8e1ed;
    font-size: 1.15rem;
  }

  .controls-scroll {
    flex: 1 1 auto;
    min-height: 0;
    display: block;
    overflow-x: hidden;
    overflow-y: auto;
    padding: 0 0 .75rem;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
  }

  .controls-scroll > .workflow-card {
    display: none;
  }

  .controls.mobile-tool-photo .workflow-card:nth-child(1),
  .controls.mobile-tool-template .workflow-card:nth-child(2),
  .controls.mobile-tool-text .workflow-card:nth-child(3),
  .controls.mobile-tool-style .workflow-card:nth-child(4),
  .controls.mobile-tool-export .workflow-card:nth-child(5) {
    display: block;
  }

  .workflow-card {
    width: 100%;
    max-width: 100%;
    overflow: visible;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }

  /* The sheet has its own title; the accordion headings are desktop-only. */
  .section-heading {
    display: none;
  }

  .section-body {
    padding: .25rem 1rem .5rem;
    border-top: 0;
  }

  .controls input:not([type='checkbox']):not([type='range']),
  .controls textarea,
  .controls select,
  .controls button {
    min-height: 2.75rem;
  }

  .controls .sheet-handle {
    min-height: 1.4rem;
  }

  .mobile-only {
    display: revert;
  }

  .subheading-row {
    justify-content: space-between;
    gap: .6rem;
  }

  .chip-row,
  .template-chips {
    display: flex;
    gap: .45rem;
    max-width: 100%;
    overflow-x: auto;
    padding: .1rem 0;
    scrollbar-width: none;
  }

  .chip {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: .4rem;
    min-height: 2.6rem;
    padding: 0 1.05rem;
    border-color: #3a3241;
    border-radius: 999px;
    background: transparent;
    color: #d8d0de;
    font-size: .82rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .chip.active {
    border-color: #9d5cff;
    background: linear-gradient(135deg, #7c3aed, #a855f7);
    color: #fff;
  }

  /* Foto */

  .upload-zone {
    min-height: 3.4rem;
    margin-top: .15rem;
    padding: .62rem .7rem;
  }

  .upload-icon {
    width: 2.15rem;
    height: 2.15rem;
  }

  .search-wrap {
    min-height: 2.85rem;
    margin-top: .65rem;
  }

  .media-grid {
    display: flex;
    gap: .48rem;
    max-width: 100%;
    max-height: none;
    overflow-x: auto;
    overflow-y: hidden;
    padding: 0 0 .35rem;
    scroll-snap-type: x proximity;
  }

  .media-option {
    flex: 0 0 4.65rem;
    scroll-snap-align: start;
  }

  .media-view {
    margin-top: .65rem;
  }

  .filter-toggle {
    display: inline-flex;
    align-items: center;
    gap: .5rem;
    min-height: 2.75rem;
    color: #c9c0d0;
    font-size: .78rem;
    cursor: pointer;
  }

  .filter-toggle input {
    width: 1.1rem;
    height: 1.1rem;
    min-height: 1.1rem;
    margin: 0;
    padding: 0;
    accent-color: #9d5cff;
  }

  .empty-note {
    margin: .75rem 0 0;
    color: #8f8797;
    font-size: .78rem;
  }

  .browse-button {
    display: inline-flex;
    align-items: center;
    gap: .4rem;
    margin-top: .35rem;
    padding: 0 .85rem;
    border-color: #3a3241;
    background: transparent;
    color: #c9a5ff;
    font-size: .8rem;
    font-weight: 700;
  }

  .template-chips + .browse-button {
    margin: 0 0 .65rem;
  }

  .photo-adjust {
    display: grid;
    gap: .55rem;
    margin-top: .9rem;
    padding-top: .8rem;
    border-top: 1px solid #29232f;
    color: #bcb2c4;
    font-size: .78rem;
  }

  .photo-adjust label {
    display: grid;
    gap: .3rem;
  }

  .reset-position {
    min-height: 2.3rem !important;
    padding: 0 .75rem;
    font-size: .75rem;
  }

  .photo-adjust-hint {
    display: flex;
    align-items: center;
    gap: .4rem;
    margin: 0;
    color: #8f8797;
    font-size: .72rem;
  }

  /* Template */

  .format-grid,
  .section-body > .subheading-row {
    display: none;
  }

  .template-chips {
    margin-bottom: .85rem;
  }

  .template-grid {
    display: flex;
    gap: .6rem;
    max-width: 100%;
    overflow-x: auto;
    padding-bottom: .35rem;
    scroll-snap-type: x proximity;
  }

  .template-card {
    flex: 0 0 min(30vw, 9.5rem);
    padding: 0;
    border: 0;
    background: transparent;
    scroll-snap-align: start;
  }

  .template-card.mobile-filtered-out {
    display: none;
  }

  .template-card .template-shot {
    border: 2px solid #2f2836;
    border-radius: .8rem;
  }

  .template-card.active .template-shot {
    border-color: #a66bff;
    box-shadow: 0 0 0 2px rgba(166, 107, 255, .25), 0 10px 26px rgba(124, 58, 237, .28);
  }

  .template-card.active {
    background: transparent;
    box-shadow: none;
  }

  .template-category {
    display: none;
  }

  .template-info {
    display: grid;
    gap: .5rem;
    margin-top: .9rem;
    padding: .8rem;
    border: 1px solid #2e2834;
    border-radius: .8rem;
    background: #0e0c11;
    color: #bcb2c4;
    font-size: .78rem;
  }

  .template-info .subheading-row {
    margin: 0;
    color: #f3eef7;
  }

  .template-info p {
    margin: 0;
    color: #8f8797;
  }

  .template-info dl {
    display: grid;
    gap: .45rem;
    margin: 0;
  }

  .template-info dt {
    color: #8f8797;
    font-size: .68rem;
    letter-spacing: .06em;
    text-transform: uppercase;
  }

  .template-info dd {
    margin: .1rem 0 0;
  }

  .template-copy {
    padding: .45rem .1rem 0;
  }

  .template-copy-head em,
  .template-copy small {
    display: none;
  }

  .template-copy-head strong {
    color: #cfc7d5;
    font-size: .8rem;
    font-weight: 600;
  }

  /* Tekst */

  .controls.mobile-tool-text .form-stack {
    display: grid;
    gap: .95rem;
  }

  .controls.mobile-tool-text .form-stack > .two {
    display: grid;
    grid-template-columns: 1fr;
    gap: .95rem;
  }

  .form-stack .field {
    margin: 0;
  }

  .controls.mobile-tool-text .field:not(.brand-field) {
    display: grid;
    grid-template-columns: 2.9rem minmax(0, 1fr);
    column-gap: .8rem;
    row-gap: .45rem;
  }

  .controls.mobile-tool-text .field > .label-row {
    display: contents;
  }

  .field-icon {
    grid-column: 1;
    grid-row: 1 / span 2;
    align-self: start;
    width: 2.9rem;
    height: 2.9rem;
    display: grid;
    place-items: center;
    border: 1px solid #3a3241;
    border-radius: .75rem;
    background: #151219;
    color: #e8e1ed;
    font-size: 1.15rem;
  }

  .controls.mobile-tool-text .field-name {
    grid-column: 2;
    grid-row: 1;
    display: grid;
    gap: .1rem;
    min-width: 0;
    padding-right: 7.5rem;
  }

  .field-label {
    color: #f3eef7;
    font-size: .88rem;
    font-weight: 800;
  }

  .field-hint {
    color: #8f8797;
    font-size: .74rem;
  }

  .controls.mobile-tool-text .field > .label-row > .field-toggle,
  .controls.mobile-tool-text .field-actions {
    grid-column: 2;
    grid-row: 1;
    justify-self: end;
    align-self: start;
  }

  .controls.mobile-tool-text .field-actions > small {
    display: none;
  }

  .controls.mobile-tool-text .field > input,
  .controls.mobile-tool-text .field > textarea {
    grid-column: 2;
    grid-row: 2;
    min-width: 0;
    min-height: 2.9rem;
    padding: .6rem .75rem;
    border-color: #3a3241;
    background: #0f0d12;
    font-size: .88rem;
  }

  .controls.mobile-tool-text textarea {
    height: 2.9rem;
    resize: none;
  }

  .brand-field {
    display: none !important;
  }

  .field-toggle {
    gap: .5rem;
    color: #d8d0de;
    font-size: .8rem;
  }

  .field-toggle span {
    display: none;
  }

  .field-toggle::after {
    content: 'Weergeven';
  }

  .field-toggle input,
  .row-toggle input {
    position: relative;
    width: 2.6rem;
    height: 1.45rem;
    min-height: 1.45rem !important;
    margin: 0;
    padding: 0;
    appearance: none;
    border: 0;
    border-radius: 999px;
    background: #39313f;
    cursor: pointer;
    transition: background .16s ease;
  }

  .field-toggle input::after,
  .row-toggle input::after {
    content: '';
    position: absolute;
    top: .2rem;
    left: .2rem;
    width: 1.05rem;
    height: 1.05rem;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, .35);
    transition: transform .16s ease;
  }

  .field-toggle input:checked,
  .row-toggle input:checked {
    background: #8b5cf6;
  }

  .field-toggle input:checked::after,
  .row-toggle input:checked::after {
    transform: translateX(1.15rem);
  }

  .gig-list-editor {
    margin-top: 0;
  }

  .gig-row-fields,
  .two {
    grid-template-columns: 1fr;
  }

  /* Stijl: position moves to Foto, selects become chips. */

  .crop-control,
  .text-layout {
    display: none !important;
  }

  .style-group {
    display: grid;
    gap: .45rem;
    color: #bcb2c4;
    font-size: .78rem;
  }

  .style-note {
    margin: .9rem 0 0;
    color: #8f8797;
    font-size: .74rem;
  }

  /* Export */

  .export-actions {
    display: grid;
    gap: .55rem;
    padding-top: .5rem;
  }

  .export-note {
    margin: 0;
    color: #8f8797;
    font-size: .78rem;
  }

  .export-action {
    display: flex;
    align-items: center;
    gap: .6rem;
    padding: 0 1rem;
    border-color: #3a3241;
    border-radius: .8rem;
    background: #151219;
    font-size: .88rem;
    font-weight: 700;
    text-align: left;
  }

  .export-action.primary {
    border-color: var(--button-primary-border);
    background: var(--button-primary-bg);
    color: var(--button-primary-fg);
    box-shadow: var(--button-primary-glow);
  }

  .export-count {
    margin-left: auto;
    min-width: 1.4rem;
    padding: .05rem .4rem;
    border-radius: 999px;
    background: #221d29;
    color: #b8afc2;
    font-size: .7rem;
    text-align: center;
  }

  .form-stack > .style-group,
  .form-stack > label {
    margin-top: .9rem;
  }

  .form-stack > .crop-control + label:not(.crop-control) {
    margin-top: 0;
  }

  .segmented .chip {
    flex: 1 1 0;
    padding: 0 .6rem;
  }

  .brand-chip i {
    width: .8rem;
    height: .8rem;
    border-radius: 50%;
    box-shadow: 0 0 0 2px rgba(255, 255, 255, .18);
  }

  /* Bottom toolbar */

  .mobile-tool-tabs {
    position: relative;
    inset: auto;
    z-index: 45;
    flex: 0 0 auto;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: .2rem;
    min-height: calc(var(--mobile-editor-tabs-height) + env(safe-area-inset-bottom));
    padding: .45rem .3rem calc(.45rem + env(safe-area-inset-bottom));
    overflow: hidden;
    border-top: 1px solid rgba(68, 57, 77, .9);
    background: rgba(11, 9, 14, .98);
    backdrop-filter: blur(18px);
    box-shadow: 0 -12px 34px rgba(0, 0, 0, .22);
  }

  .mobile-tool-tab {
    min-width: 0;
    min-height: 3.6rem;
    display: grid;
    grid-template-rows: 1.8rem auto;
    place-items: center;
    gap: .15rem;
    padding: .25rem .05rem;
    overflow: hidden;
    border: 1px solid transparent;
    border-radius: .9rem;
    background: transparent;
    color: #a79dad;
    font-size: .72rem;
    transition: background .16s ease, color .16s ease, border-color .16s ease;
  }

  .mobile-tool-tab > span:last-child {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mobile-tab-icon {
    display: grid;
    place-items: center;
    color: #d8d0de;
    font-size: 1.35rem;
  }

  .mobile-tool-tab.active {
    border-color: rgba(157, 92, 255, .55);
    background: rgba(124, 58, 237, .18);
    color: #c9a5ff;
  }

  .mobile-tool-tab.active .mobile-tab-icon {
    color: #c9a5ff;
  }
}

@media (max-width: 720px) and (prefers-reduced-motion: reduce) {
  .page {
    --sheet-duration: 0s;
  }
}

@media (max-width: 520px) {
  .drag-hint {
    font-size: .62rem;
  }
}
</style>
