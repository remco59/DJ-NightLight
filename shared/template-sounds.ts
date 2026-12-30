// Sound effects that motion templates play on their hit moments (a bolt
// strike, a letter slam, a whip entrance). The files are cut from real
// recordings by scripts/sfx/process-sfx.mjs (the tick is synthesised by
// scripts/sfx/generate-tick.mjs); see public/sfx/LICENSE.txt.
//
// Cue frames live in the same frame space as the template animations in
// remotion/motion-templates.ts, a fixed 30 fps clock; graphicSoundCues() turns
// them into project frames, so a cue stays on its bolt strike at any rate.

import { itemBeats, snapToBeats } from './template-beats'
import { instantLead, templateDuration, toProjectFrames } from './template-time'
import type { GraphicItem } from './video-project'
import { listProp, selectProp, textProp, type EntranceAnimation, type ExitAnimation, type MotionTemplateDefinition, type MotionTemplateKey } from './video-templates'

/**
 * `seconds` is the file length; `hit` is where the moment of impact lies in
 * the file. A cue's frame is the frame the hit lands on, so a sound that
 * builds up first (the zap's charge) starts that long before the cue.
 * Keep both in step with scripts/sfx/process-sfx.mjs.
 */
export const TEMPLATE_SOUNDS = {
  impact: { label: 'Impact', file: 'sfx/impact.wav', seconds: 1.5, hit: 0 },
  punch: { label: 'Punch', file: 'sfx/punch.wav', seconds: 0.35, hit: 0 },
  zap: { label: 'Zap', file: 'sfx/zap.wav', seconds: 1.5, hit: 0.48 },
  crackle: { label: 'Geknetter', file: 'sfx/crackle.wav', seconds: 0.8, hit: 0.1 },
  whoosh: { label: 'Whoosh', file: 'sfx/whoosh.wav', seconds: 0.8, hit: 0 },
  swish: { label: 'Swish', file: 'sfx/swish.wav', seconds: 0.4, hit: 0.05 },
  swoosh: { label: 'Swoosh', file: 'sfx/swoosh.wav', seconds: 0.7, hit: 0 },
  glitch: { label: 'Glitch', file: 'sfx/glitch.wav', seconds: 0.45, hit: 0 },
  tick: { label: 'Tik', file: 'sfx/tick.wav', seconds: 0.2, hit: 0 },
} as const
export type TemplateSound = keyof typeof TEMPLATE_SOUNDS
export const TEMPLATE_SOUND_KEYS = Object.keys(TEMPLATE_SOUNDS) as TemplateSound[]

export type ItemSound = {
  enabled: boolean
  /** 0–1, multiplied with each cue's own level. */
  volume: number
}

export const DEFAULT_ITEM_SOUND: ItemSound = { enabled: true, volume: 0.45 }

export type SoundCue = {
  sound: TemplateSound
  /** Frame relative to the item start. */
  frame: number
  volume: number
}

type CueContext = {
  duration: number
  props: GraphicItem['templateProps']
  /** Beats of the music in template frames, for templates that follow it. */
  beats?: number[]
}

type CueSpec = { sound: TemplateSound, frame: number, volume?: number }

// --- Timing shared with the template components -----------------------------

/** Bolt Transition: the white flash peaks here, so a cut placed on it is hidden. */
export function boltTransitionMid(duration: number) {
  return Math.floor(Math.max(6, duration) / 2)
}

/** Hype Title: frames between one line punching in and the next. */
export function hypeTitlePerLine(duration: number, lineCount: number) {
  return Math.max(4, Math.floor((duration * 0.6) / Math.max(1, lineCount)))
}

/**
 * Hype Title: what punches in and when. Stacked lines arrive in the first part
 * and stay; single words share the whole length, each replacing the one before.
 */
export function hypeTitleHits(duration: number, props: GraphicItem['templateProps'], beats: number[] = []) {
  const single = selectProp('hype-title', props, 'mode') === 'single'
  const lines = listProp(props, 'lines').filter(Boolean).slice(0, 4)
  const texts = single ? lines.flatMap(line => line.split(/\s+/).filter(Boolean)) : lines
  const step = single ? Math.max(4, Math.floor(duration / Math.max(1, texts.length))) : hypeTitlePerLine(duration, texts.length)
  return { single, texts, frames: snapToBeats(texts.map((_, index) => index * step), beats) }
}

/** Clip Recap: how long each photo or clip stays on screen. */
export function clipRecapSlot(duration: number, mediaCount: number) {
  return Math.max(1, Math.floor(duration / Math.max(1, mediaCount)))
}

/** Clip Recap: the frame each photo or clip starts. */
export function clipRecapStarts(duration: number, mediaCount: number, beats: number[] = []) {
  const slot = clipRecapSlot(duration, mediaCount)
  return snapToBeats(Array.from({ length: mediaCount }, (_, index) => index * slot), beats)
}

/** Photo Drop: frames a polaroid falls before it lands. */
export const PHOTO_FALL = 12

/** Photo Drop: the photos that are filled in, bottom of the stack first. */
export function photoDropPhotos(props: GraphicItem['templateProps']) {
  return [textProp(props, 'photo'), ...listProp(props, 'photos')].filter(Boolean).slice(0, 5)
}

/** Photo Drop: the frame each polaroid lands on the stack. */
export function photoDropLandings(duration: number, count: number, beats: number[] = []) {
  const step = Math.max(8, Math.floor((duration * 0.6) / Math.max(1, count)))
  return snapToBeats(Array.from({ length: Math.max(1, count) }, (_, index) => PHOTO_FALL + index * step), beats)
}

export type WaitForItKey = Extract<MotionTemplateKey, 'wait-for-it' | 'wait-for-it-lower-third'>

export function isWaitForIt(key: MotionTemplateKey): key is WaitForItKey {
  return key === 'wait-for-it' || key === 'wait-for-it-lower-third'
}

/**
 * Wait For It: the clock ticks at even intervals from frame 0 until the drop.
 * With a flash the drop lies a short tail before the end, so the flash can fade
 * over the new shot; with a hard cut the drop is the end of the item.
 */
export function waitForItTiming(templateKey: WaitForItKey, duration: number, props: GraphicItem['templateProps']) {
  const flash = selectProp(templateKey, props, 'ending') === 'flash'
  const drop = Math.max(1, duration - (flash ? Math.min(14, Math.round(duration * 0.3)) : 0))
  // Very short items cannot fit every tick.
  const count = Math.min(drop, Number(selectProp(templateKey, props, 'ticks')))
  return { flash, drop, ticks: Array.from({ length: count }, (_, index) => Math.round((index * drop) / count)) }
}

/** Jaar Intro: the frame each digit of the year locks in; the last one is the big hit. */
export function yearIntroLocks(length: number) {
  return Array.from({ length }, (_, index) => 14 + index * 6)
}

/** Jaar in Cijfers: the frame each number slams in and starts counting. */
export function yearStatFrames(duration: number, count: number) {
  const step = Math.max(4, Math.min(20, Math.floor((duration * 0.5) / Math.max(1, count))))
  return Array.from({ length: count }, (_, index) => 14 + index * step)
}

/** Jaar Tour: the frame each gig ticks into the list. */
export function yearTourFrames(duration: number, count: number) {
  const step = Math.max(1, Math.min(8, Math.floor((duration * 0.5) / Math.max(1, count))))
  return Array.from({ length: count }, (_, index) => 14 + index * step)
}

/** Jaar Zwiep: how many landing moments the closing line stays in the middle. */
const REEL_CLOSING_SLOTS = 3

/**
 * Jaar Zwiep: the frame each gig lands in the middle, plus the closing line when there is one.
 * The first gigs hold twice as long as the last ones, so the reel speeds up. With music the
 * rows land on beats, or on halves (or quarters) of beats when there are many gigs.
 */
export function yearReelFrames(duration: number, count: number, closing: boolean, beats: number[] = []) {
  const needed = count + (closing ? REEL_CLOSING_SLOTS : 1)
  // Moments a row may land on: the beats, split until every gig has one.
  let marks = beats.filter(beat => beat < duration)
  for (let split = 0; split < 2 && marks.length > 1 && marks.length < needed; split++) {
    const period = marks[1]! - marks[0]!
    marks = marks.flatMap((mark, index) => {
      const half = Math.round((mark + (marks[index + 1] ?? mark + period)) / 2)
      return half < duration ? [mark, half] : [mark]
    })
  }
  if (marks.length < needed) {
    const slots = Math.max(needed, Math.ceil(count * 1.4) + (closing ? REEL_CLOSING_SLOTS : 1))
    marks = Array.from({ length: slots }, (_, index) => Math.round((index * duration) / slots))
  }
  const free = marks.length - (closing ? REEL_CLOSING_SLOTS : 0)
  const base = Math.floor(free / Math.max(1, count))
  const longer = free % Math.max(1, count)
  const frames = Array.from({ length: count }, (_, index) => marks[index * base + Math.min(index, longer)]!)
  return closing ? [...frames, marks[free]!] : frames
}

/** Jaarwisseling: the frame the new year locks in with a flash. */
export function yearChangeAt(duration: number) {
  return Math.round(duration * 0.45)
}

function listCount(props: CueContext['props'], key: string, max: number) {
  const value = props[key]
  return Array.isArray(value) ? Math.min(max, value.filter(entry => typeof entry === 'string' && entry).length) : 0
}

// --- Cues per template ------------------------------------------------------

/** Every tick of the clock, louder towards the drop, then the flash. */
function waitForItCues(templateKey: WaitForItKey, { duration, props }: CueContext): CueSpec[] {
  const { flash, drop, ticks } = waitForItTiming(templateKey, duration, props)
  const cues: CueSpec[] = ticks.map((frame, index) => ({ sound: 'tick', frame, volume: 0.6 + (0.4 * (index + 1)) / ticks.length }))
  return flash ? [...cues, { sound: 'impact', frame: drop }, { sound: 'zap', frame: drop, volume: 0.8 }] : cues
}

const EMBLEM_REVEAL_CUES: CueSpec[] = [
  { sound: 'impact', frame: 26 },
  { sound: 'zap', frame: 27, volume: 0.7 },
]

// Frames point at the moment a hit lands: a slam's overshoot starts bright and
// settles over a few frames, so the sound starts with it rather than after it.
// They mirror the timing in remotion/motion-templates.ts: when a template's
// animation changes, move its cues with it. The bolt frames follow from the
// logo builders there: RuleFrame strikes at start + 12, RingBadge at
// start + 14, WordmarkBuild at start + 4 + 10 × step, EmblemBuild at
// start + 8 + 10 × step.
const TEMPLATE_CUES: Record<MotionTemplateKey, (context: CueContext) => CueSpec[]> = {
  // The wordmark's bolt (step 1) strikes at 14; the date slams in the rule frame at 16.
  'gig-announcement': () => [
    { sound: 'zap', frame: 14, volume: 0.7 },
    { sound: 'punch', frame: 16, volume: 0.8 },
  ],
  // The headline slams in at 4, then the arcs start to crackle at 12.
  'recap-intro': () => [
    { sound: 'impact', frame: 4, volume: 0.9 },
    { sound: 'crackle', frame: 12, volume: 0.5 },
  ],
  // The arcs crackle at 14, then the quote arrives; the calm look has no arcs.
  'review': ({ props }) => [
    ...(selectProp('review', props, 'look') === 'calm' ? [] : [{ sound: 'crackle' as const, frame: 14, volume: 0.6 }]),
    { sound: 'punch', frame: 16, volume: 0.45 },
  ],
  // The headline's rule frame strikes its bolt.
  'upcoming-gigs': () => [{ sound: 'zap', frame: 12, volume: 0.7 }],
  // The wordmark (step 1) strikes its bolt with the white flash; the emblem builds like the Neon Logo Reveal.
  'logo-sting': ({ props }) => selectProp('logo-sting', props, 'logo') === 'emblem'
    ? EMBLEM_REVEAL_CUES
    : [
        { sound: 'impact', frame: 14 },
        { sound: 'zap', frame: 15, volume: 0.7 },
      ],
  // The emblem (step 0.6) strikes its bolt, or without a logo the rule frame does; the calm look is silent.
  'lower-third': ({ props }) => {
    if (selectProp('lower-third', props, 'look') === 'calm') return []
    return [{ sound: 'zap', frame: selectProp('lower-third', props, 'logo') === 'show' ? 14 : 12, volume: 0.6 }]
  },
  // As a banner its rule frame strikes the bolt.
  'hype-title': ({ duration, props, beats }) => selectProp('hype-title', props, 'mode') === 'banner'
    ? [{ sound: 'zap', frame: 12 }]
    : hypeTitleHits(duration, props, beats).frames.map(frame => ({ sound: 'punch', frame })),
  // Every polaroid lands with a flash; the bolt pins the last one two frames later.
  'photo-drop': ({ duration, props, beats }) => {
    const landings = photoDropLandings(duration, photoDropPhotos(props).length, beats)
    return [
      ...landings.map((frame): CueSpec => ({ sound: 'punch', frame, volume: 0.8 })),
      { sound: 'zap', frame: landings.at(-1)! + 2, volume: 0.7 },
    ]
  },
  'clip-recap': ({ duration, props, beats }) => {
    // The first shot is covered by the entrance; every later cut gets a whip and a hit.
    const cuts = clipRecapStarts(duration, listCount(props, 'media', 5), beats).slice(1).flatMap((frame): CueSpec[] => [
      { sound: 'swish', frame, volume: 0.5 },
      { sound: 'punch', frame, volume: 0.7 },
    ])
    // The title's rule frame (start 4) strikes its bolt.
    const title = typeof props.title === 'string' && props.title ? [{ sound: 'zap' as const, frame: 16, volume: 0.6 }] : []
    return [...cuts, ...title]
  },
  'neon-logo-reveal': () => EMBLEM_REVEAL_CUES,
  'lightning-banner': () => [{ sound: 'zap', frame: 12 }],
  // The header wordmark (step 1) strikes its bolt at 14; the date slams into the ring at 16.
  'electric-gig-poster': () => [
    { sound: 'zap', frame: 14, volume: 0.8 },
    { sound: 'punch', frame: 16, volume: 0.8 },
  ],
  'now-playing': () => [{ sound: 'zap', frame: 12, volume: 0.8 }],
  'bolt-transition': ({ duration }) => {
    const mid = boltTransitionMid(duration)
    return [
      { sound: 'impact', frame: Math.max(0, mid - 1) },
      { sound: 'zap', frame: mid, volume: 0.8 },
    ]
  },
  'neon-outro': () => [{ sound: 'zap', frame: 18, volume: 0.8 }],
  'wait-for-it': context => waitForItCues('wait-for-it', context),
  'wait-for-it-lower-third': context => waitForItCues('wait-for-it-lower-third', context),
  // Every digit clicks in; the last one lands with the flash and the arcs.
  'year-intro': ({ props }) => {
    const locks = yearIntroLocks(typeof props.year === 'string' ? props.year.trim().length : 0)
    return locks.flatMap((frame, index): CueSpec[] => index < locks.length - 1
      ? [{ sound: 'punch', frame, volume: 0.6 }]
      : [{ sound: 'impact', frame }, { sound: 'zap', frame, volume: 0.7 }])
  },
  // The headline's rule frame strikes its bolt at 12, then every number slams in.
  'year-stats': ({ duration, props }) => [
    { sound: 'zap', frame: 12, volume: 0.6 },
    ...yearStatFrames(duration, listCount(props, 'stats', 4)).map((frame): CueSpec => ({ sound: 'punch', frame, volume: 0.8 })),
  ],
  'year-tour': ({ duration, props }) => [
    { sound: 'zap', frame: 12, volume: 0.6 },
    ...yearTourFrames(duration, listCount(props, 'gigs', 16)).map((frame): CueSpec => ({ sound: 'tick', frame, volume: 0.7 })),
  ],
  'year-reel': ({ duration, props, beats }) => {
    const gigs = listCount(props, 'gigs', 16)
    const closing = Boolean(textProp(props, 'closing'))
    return yearReelFrames(duration, gigs, closing, beats).map((frame, index): CueSpec => index < gigs
      ? { sound: 'tick', frame, volume: 0.8 }
      : { sound: 'punch', frame, volume: 0.8 })
  },
  // The month slams into the ring at 8, then the ring's bolt strikes at 14.
  'year-moment': () => [
    { sound: 'punch', frame: 8, volume: 0.6 },
    { sound: 'zap', frame: 14, volume: 0.5 },
  ],
  'year-change': ({ duration }) => {
    const change = yearChangeAt(duration)
    return [
      { sound: 'punch', frame: 4, volume: 0.6 },
      { sound: 'impact', frame: change },
      { sound: 'zap', frame: change, volume: 0.8 },
    ]
  },
}

const ENTRANCE_SOUNDS: Partial<Record<EntranceAnimation, TemplateSound>> = {
  whip: 'whoosh',
  zoom: 'whoosh',
  glitch: 'glitch',
}

const EXIT_SOUNDS: Partial<Record<ExitAnimation, TemplateSound>> = {
  whip: 'swoosh',
  glitch: 'glitch',
}

/** The template's own hits in template frames, before entrance/exit sounds and item settings. */
export function templateCues(templateKey: MotionTemplateKey, duration: number, props: CueContext['props'] = {}, beats: number[] = []): CueSpec[] {
  return TEMPLATE_CUES[templateKey]?.({ duration, props, beats }) ?? []
}

/**
 * Whether a template plays anything once filled in, for the template browser.
 * Media fields count as filled, since Clip Recap hits on its cuts.
 */
export function templateHasSound(template: Pick<MotionTemplateDefinition, 'key' | 'fields' | 'defaults' | 'defaultDurationSeconds' | 'defaultEntrance' | 'defaultExit'>) {
  const props = { ...template.defaults }
  for (const field of template.fields) {
    if (field.kind === 'assets') props[field.key] = Array.from({ length: field.maxItems || 5 }, (_, index) => `media-${index}`)
  }
  return templateCues(template.key, Math.round(template.defaultDurationSeconds * 30), props).length > 0
    || Boolean(ENTRANCE_SOUNDS[template.defaultEntrance] || EXIT_SOUNDS[template.defaultExit])
}

/**
 * Every sound a graphic item plays, in project frames from its start. Empty when the item's
 * sound is off; items saved before template sounds existed stay silent.
 */
export function graphicSoundCues(item: Pick<GraphicItem, 'templateKey' | 'templateProps' | 'duration' | 'entrance' | 'exit' | 'entranceFrames' | 'exitFrames' | 'sound'> & Partial<Pick<GraphicItem, 'start' | 'beat' | 'instant'>>, fps: number): SoundCue[] {
  const sound = item.sound
  if (!sound?.enabled || sound.volume <= 0) return []
  const cues: CueSpec[] = []
  // Same windows as animationState() in remotion/animation.ts.
  const half = Math.max(1, Math.floor(item.duration / 2))
  const entranceSound = ENTRANCE_SOUNDS[item.entrance]
  // A graphic that is there from its first frame has no entrance, and its build-up lies before that frame.
  const lead = instantLead(item)
  if (entranceSound && !lead && Math.min(item.entranceFrames, half) > 0) cues.push({ sound: entranceSound, frame: 0, volume: 0.7 })
  cues.push(...templateCues(item.templateKey, templateDuration(item.duration, fps) + lead, item.templateProps, itemBeats(item, fps)).map(cue => ({ ...cue, frame: toProjectFrames(cue.frame - lead, fps) })))
  const exitSound = EXIT_SOUNDS[item.exit]
  const exitFrames = Math.min(item.exitFrames, half)
  if (exitSound && exitFrames > 0) cues.push({ sound: exitSound, frame: item.duration - exitFrames, volume: 0.6 })
  return cues
    .filter(cue => cue.frame >= 0 && cue.frame < item.duration)
    .map(cue => ({ sound: cue.sound, frame: Math.round(cue.frame), volume: Math.min(1, (cue.volume ?? 1) * sound.volume) }))
    .sort((a, b) => a.frame - b.frame)
}

/** Length of a sound in project frames. */
export function soundFrames(sound: TemplateSound, fps: number) {
  return Math.max(1, Math.ceil(TEMPLATE_SOUNDS[sound].seconds * fps))
}

/** Frames between the start of a sound and its hit. */
export function soundHitFrames(sound: TemplateSound, fps: number) {
  return Math.round(TEMPLATE_SOUNDS[sound].hit * fps)
}

/**
 * Where a cue's audio plays on the project timeline: it starts early enough
 * for its hit to land on `frame`, and is trimmed when that would be before
 * the start of the project.
 */
export function soundPlacement(sound: TemplateSound, frame: number, fps: number) {
  const start = frame - soundHitFrames(sound, fps)
  const trim = Math.max(0, -start)
  return { from: Math.max(0, start), trim, duration: Math.max(1, soundFrames(sound, fps) - trim) }
}
