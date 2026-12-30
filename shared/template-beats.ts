// Lets the words and cuts inside a template land on the beat of the music. The
// beat grid is detected in the browser, while exports run on the server, so a
// graphic that follows the beat stores the grid it follows, in project time.
// The editor keeps that copy up to date when the music moves.

import { beatPeriod, withDownbeatAt, type BeatGrid } from './beat-grid'
import { TEMPLATE_FPS } from './template-time'
import type { AudioClipItem, GraphicItem, VideoProject } from './video-project'
import type { MotionTemplateKey } from './video-templates'

/** Templates with several hits of their own that can follow the music. */
export const BEAT_TEMPLATES: readonly MotionTemplateKey[] = ['hype-title', 'clip-recap', 'photo-drop', 'year-reel']

export type BeatGridLookup = (item: AudioClipItem) => BeatGrid | null

/** The beat under a graphic, with its downbeat in project seconds; null without music or a clear beat. */
export function beatUnder(project: VideoProject, graphic: Pick<GraphicItem, 'start' | 'duration'>, gridFor: BeatGridLookup): BeatGrid | null {
  let best: { overlap: number, clip: AudioClipItem, grid: BeatGrid } | null = null
  for (const track of project.tracks) {
    if (track.hidden || track.muted) continue
    for (const clip of track.items) {
      if (clip.type !== 'audio') continue
      const overlap = Math.min(clip.start + clip.duration, graphic.start + graphic.duration) - Math.max(clip.start, graphic.start)
      if (overlap <= 0 || (best && overlap <= best.overlap)) continue
      const grid = gridFor(clip)
      if (grid) best = { overlap, clip, grid }
    }
  }
  if (!best) return null
  const { clip, grid } = best
  const { bpm, offset } = withDownbeatAt(grid, grid.offset + (clip.start - clip.trimStart) / project.fps)
  return { bpm, offset: Math.round(offset * 10000) / 10000 }
}

/** Updates the stored beat of every graphic that follows the music; returns the same project when nothing changed. */
export function syncGraphicBeats(project: VideoProject, gridFor: BeatGridLookup): VideoProject {
  let changed = false
  const tracks = project.tracks.map((track) => {
    let touched = false
    const items = track.items.map((item) => {
      if (item.type !== 'graphic' || !item.beat) return item
      const beat = beatUnder(project, item, gridFor)
      // Not analysed yet or no music left: keep the beat that was there.
      if (!beat || (beat.bpm === item.beat.bpm && beat.offset === item.beat.offset)) return item
      touched = true
      return { ...item, beat }
    })
    if (!touched) return track
    changed = true
    return { ...track, items }
  })
  return changed ? { ...project, tracks } : project
}

/** Beats inside a graphic as whole template frames from its start; empty when it does not follow the music. */
export function itemBeats(item: Pick<GraphicItem, 'duration' | 'templateKey'> & Partial<Pick<GraphicItem, 'start' | 'beat'>>, fps: number): number[] {
  if (!item.beat || !BEAT_TEMPLATES.includes(item.templateKey)) return []
  const period = beatPeriod(item.beat)
  const start = (item.start ?? 0) / fps
  const end = start + item.duration / fps
  const beats: number[] = []
  for (let beat = Math.ceil((start - item.beat.offset) / period - 1e-6); item.beat.offset + beat * period < end; beat++) {
    beats.push(Math.max(0, Math.round((item.beat.offset + beat * period - start) * TEMPLATE_FPS)))
  }
  return beats
}

/**
 * Moves hits to their nearest beat, each on a later beat than the one before.
 * The first hit opens the template and stays put; hits after the last beat keep their own time.
 */
export function snapToBeats(frames: number[], beats: number[]) {
  let previous = -1
  return frames.map((frame, index) => {
    let snapped = frame
    if (index > 0) {
      // At least a few frames apart, or two hits read as one.
      const free = beats.filter(beat => beat >= previous + 4)
      if (free.length) snapped = free.reduce((best, beat) => Math.abs(beat - frame) < Math.abs(best - frame) ? beat : best)
      snapped = Math.max(snapped, previous + 1)
    }
    previous = snapped
    return snapped
  })
}
