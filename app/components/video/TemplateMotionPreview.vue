<script setup lang="ts">
import type React from 'react'
import type { Root } from 'react-dom/client'
import { createGraphicItem, createVideoProject, type ProjectAssetMap, type VideoProject } from '~~/shared/video-project'
import { MOTION_TEMPLATES, type MotionTemplateKey } from '~~/shared/video-templates'

// Plays a template in its card in the template browser, with the same Remotion
// composition as the editor and the export. Mounted only while it plays.

const props = defineProps<{ templateKey: MotionTemplateKey }>()

const container = ref<HTMLElement | null>(null)
let root: Root | null = null
let gone = false

/** Blurred club lights for templates that show the user's own photos or clips. */
function sampleMedia(): ProjectAssetMap {
  const lights = [['#7c3aed', '#ff2d95', '#38bdf8'], ['#ff8d58', '#a855f7', '#1e1b4b'], ['#38bdf8', '#7c3aed', '#ff2d95'], ['#ff2d95', '#6d28d9', '#fbbf24']]
  return Object.fromEntries(lights.map(([a, b, c], index) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="675"><defs>${[a, b, c].map((color, at) => `<radialGradient id="g${at}"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`).join('')}</defs><rect width="540" height="675" fill="#0b0614"/><circle cx="110" cy="165" r="240" fill="url(#g0)"/><circle cx="410" cy="280" r="260" fill="url(#g1)"/><circle cx="240" cy="530" r="270" fill="url(#g2)"/></svg>`
    return [`sample-${index}`, { src: `data:image/svg+xml,${encodeURIComponent(svg)}`, mimeType: 'image/svg+xml', width: 540, height: 675, durationMs: null }]
  }))
}

function previewProject(assets: ProjectAssetMap): VideoProject {
  const project = createVideoProject('9:16')
  const item = createGraphicItem(props.templateKey, 0, project.fps)
  item.sound = { enabled: false, volume: 0 }
  item.backdropStyle = 'dim'
  const samples = Object.keys(assets)
  for (const field of MOTION_TEMPLATES[props.templateKey].fields) {
    if (field.kind === 'assets') item.templateProps[field.key] = samples
    if (field.key === 'photo') item.templateProps[field.key] = samples[0]!
  }
  project.background = '#150c24'
  project.tracks = [{ ...project.tracks.find(track => track.kind === 'graphics')!, items: [item] }]
  return project
}

onMounted(async () => {
  try {
    const [{ createElement }, { createRoot }, { Player }, { ProjectComposition }] = await Promise.all([
      import('react'),
      import('react-dom/client'),
      import('@remotion/player'),
      import('~~/remotion/ProjectComposition'),
    ])
    if (gone || !container.value) return
    const assets = sampleMedia()
    const project = previewProject(assets)
    root = createRoot(container.value)
    root.render(createElement(Player, {
      component: ProjectComposition as unknown as React.FC<Record<string, unknown>>,
      inputProps: { project, assets },
      durationInFrames: project.tracks[0]!.items[0]!.duration,
      compositionWidth: project.width,
      compositionHeight: project.height,
      fps: project.fps,
      style: { width: '100%', height: '100%' },
      autoPlay: true,
      loop: true,
      initiallyMuted: true,
      clickToPlay: false,
      doubleClickToFullscreen: false,
      spaceKeyToPlayOrPause: false,
      numberOfSharedAudioTags: 0,
      acknowledgeRemotionLicense: true,
    }))
  } catch (error) {
    // The still underneath stays visible.
    console.error('Template preview failed to load', error)
  }
})

onBeforeUnmount(() => {
  gone = true
  root?.unmount()
  root = null
})
</script>

<template>
  <span ref="container" class="motion" aria-hidden="true" />
</template>

<style scoped>
.motion {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
</style>
