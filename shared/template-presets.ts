// A preset is a graphic with the user's own text, style and timing, saved to
// reuse in other projects. What belongs to one project (place on the timeline,
// linked gig, beat, keyframes) is left out.

import { z } from 'zod'
import { applyGigDefaults, gigTemplateKind, type TemplateGig } from './template-gigs'
import { createGraphicItem, timelineItemSchema, type GraphicItem } from './video-project'
import { MOTION_TEMPLATES } from './video-templates'

export type TemplatePresetSettings = Omit<GraphicItem, 'id' | 'start' | 'gigId' | 'beat' | 'keyframes'> & {
  /** Frame rate the lengths are counted in. */
  fps: number
}

export type TemplatePreset = { id: string, name: string, settings: TemplatePresetSettings }

export const MAX_PRESET_NAME = 60
export const MAX_TEMPLATE_PRESETS = 100

export function presetFromItem(item: GraphicItem, fps: number): TemplatePresetSettings {
  const { id: _id, start: _start, gigId: _gigId, beat: _beat, keyframes: _keyframes, ...settings } = structuredClone(item)
  return { ...settings, fps }
}

/** Validates preset settings by the same rules as a graphic on the timeline. */
export function parsePresetSettings(value: unknown): TemplatePresetSettings {
  const { fps, ...settings } = z.object({ fps: z.number().int().min(1).max(120) }).passthrough().parse(value)
  const item = timelineItemSchema.parse({ ...settings, id: 'preset', start: 0 })
  if (item.type !== 'graphic') throw new Error('Een preset kan alleen van een template worden gemaakt')
  return presetFromItem(item as GraphicItem, fps)
}

/** A new graphic from a preset. Media that no longer exists is left empty; gig templates get the next gig. */
export function itemFromPreset(settings: TemplatePresetSettings, start: number, fps: number, gigs: TemplateGig[], hasAsset: (id: string) => boolean): GraphicItem {
  const { fps: savedFps, ...saved } = structuredClone(settings)
  const scale = (frames: number) => Math.round((frames * fps) / savedFps)
  const item: GraphicItem = {
    ...createGraphicItem(saved.templateKey, start, fps),
    ...saved,
    duration: Math.max(3, scale(saved.duration)),
    entranceFrames: Math.min(120, scale(saved.entranceFrames)),
    exitFrames: Math.min(120, scale(saved.exitFrames)),
  }
  for (const field of MOTION_TEMPLATES[item.templateKey].fields) {
    const value = item.templateProps[field.key]
    if (field.kind === 'asset' && typeof value === 'string' && value && !hasAsset(value)) item.templateProps[field.key] = ''
    if (field.kind === 'assets' && Array.isArray(value)) {
      const starts = field.startsKey ? item.templateProps[field.startsKey] : undefined
      const kept = value.map((id, index) => ({ id, start: Array.isArray(starts) ? starts[index] ?? '' : '' })).filter(entry => entry.id && hasAsset(entry.id))
      item.templateProps[field.key] = kept.map(entry => entry.id)
      if (field.startsKey) item.templateProps[field.startsKey] = kept.map(entry => entry.start)
    }
  }
  // Without an upcoming gig the preset keeps its own text.
  if (gigTemplateKind(item.templateKey, item.templateProps)) {
    const filled = applyGigDefaults({ ...item, templateProps: { ...item.templateProps } }, gigs)
    if (filled.gigId) return filled
  }
  return item
}
