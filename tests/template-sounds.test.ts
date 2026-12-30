import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ITEM_SOUND,
  TEMPLATE_SOUNDS,
  TEMPLATE_SOUND_KEYS,
  boltTransitionMid,
  graphicSoundCues,
  hypeTitleHits,
  soundFrames,
  soundPlacement,
  templateHasSound,
  waitForItTiming,
  yearChangeAt,
  yearReelFrames,
  yearTourFrames,
} from '../shared/template-sounds'
import { createGraphicItem, createVideoProject, parseVideoProject, type GraphicItem } from '../shared/video-project'
import { MOTION_TEMPLATES, type MotionTemplateKey } from '../shared/video-templates'

function graphic(key: MotionTemplateKey, change: Partial<GraphicItem> = {}): GraphicItem {
  return { ...createGraphicItem(key, 0, 30), ...change }
}

function frames(item: GraphicItem, fps = 30) {
  return graphicSoundCues(item, fps).map(cue => [cue.sound, cue.frame])
}

describe('template sound files', () => {
  it('ships every sound as a WAV of the declared length, with its licence', () => {
    for (const key of TEMPLATE_SOUND_KEYS) {
      const path = `public/${TEMPLATE_SOUNDS[key].file}`
      expect(existsSync(path), path).toBe(true)
      const file = readFileSync(path)
      expect(file.toString('ascii', 0, 4)).toBe('RIFF')
      expect(file.toString('ascii', 8, 12)).toBe('WAVE')
      const byteRate = file.readUInt32LE(28)
      const seconds = file.readUInt32LE(40) / byteRate
      expect(seconds, key).toBeCloseTo(TEMPLATE_SOUNDS[key].seconds, 2)
    }
    expect(existsSync('public/sfx/LICENSE.txt')).toBe(true)
  })

  it('converts sound lengths to project frames', () => {
    expect(soundFrames('impact', 30)).toBe(45)
    expect(soundFrames('impact', 60)).toBe(90)
    expect(soundFrames('punch', 24)).toBe(9)
  })

  it('starts a sound early enough for its hit to land on the cue frame', () => {
    // The zap builds for 0.48 s (14 frames) before it discharges.
    expect(soundPlacement('zap', 40, 30)).toEqual({ from: 26, trim: 0, duration: 45 })
    expect(soundPlacement('impact', 40, 30)).toEqual({ from: 40, trim: 0, duration: 45 })
    // Before the start of the project the build-up is trimmed, so the hit stays on its frame.
    expect(soundPlacement('zap', 10, 30)).toEqual({ from: 0, trim: 4, duration: 41 })
    expect(soundPlacement('zap', 0, 30).trim).toBe(14)
  })

  it('keeps every hit inside its sound', () => {
    for (const key of TEMPLATE_SOUND_KEYS) {
      expect(TEMPLATE_SOUNDS[key].hit, key).toBeGreaterThanOrEqual(0)
      expect(TEMPLATE_SOUNDS[key].hit, key).toBeLessThan(TEMPLATE_SOUNDS[key].seconds)
    }
  })
})

describe('graphic sound cues', () => {
  it('turns sound on for new graphics only', () => {
    expect(createGraphicItem('logo-sting', 0, 30).sound).toEqual(DEFAULT_ITEM_SOUND)
    expect(graphicSoundCues(graphic('logo-sting', { sound: undefined }), 30)).toEqual([])
    expect(graphicSoundCues(graphic('logo-sting', { sound: { enabled: false, volume: 1 } }), 30)).toEqual([])
    expect(graphicSoundCues(graphic('logo-sting', { sound: { enabled: true, volume: 0 } }), 30)).toEqual([])
  })

  it('lands on the template hits at the same moment, whatever the fps', () => {
    // Template animations run on a 30 fps clock; 26 frames there are 52 at 60 fps and 21 at 24 fps.
    expect(frames(graphic('neon-logo-reveal'))).toEqual([['impact', 26], ['zap', 27]])
    expect(frames(createGraphicItem('neon-logo-reveal', 0, 60), 60)).toEqual([['impact', 52], ['zap', 54]])
    expect(frames(createGraphicItem('neon-logo-reveal', 0, 24), 24)).toEqual([['impact', 21], ['zap', 22]])
    // Entrance and exit lengths are project frames already.
    const whip = { ...createGraphicItem('lower-third', 0, 60), entrance: 'whip', exit: 'whip', templateProps: { look: 'neon', logo: 'show' } } as const
    expect(frames(whip, 60)).toEqual([['whoosh', 0], ['zap', 28], ['swoosh', whip.duration - whip.exitFrames]])
  })

  it('adds entrance and exit sounds for whip, zoom and glitch', () => {
    const item = graphic('lower-third', { duration: 120, entrance: 'whip', exit: 'whip', exitFrames: 12, templateProps: { title: 'NAAM' } })
    const bolt = ['zap', 14]
    expect(frames(item)).toEqual([['whoosh', 0], bolt, ['swoosh', 108]])
    expect(frames({ ...item, entrance: 'glitch', exit: 'fade' })).toEqual([['glitch', 0], bolt])
    expect(frames({ ...item, entrance: 'fade', exit: 'none' })).toEqual([bolt])
    expect(frames({ ...item, entranceFrames: 0, exitFrames: 0 })).toEqual([bolt])
  })

  it('follows the Bolt Transition flash when the item is resized', () => {
    expect(frames(graphic('bolt-transition', { duration: 30 }))).toEqual([['impact', 14], ['zap', 15]])
    expect(frames(graphic('bolt-transition', { duration: 60 }))).toEqual([['impact', 29], ['zap', 30]])
    expect(boltTransitionMid(2)).toBe(3)
  })

  it('ticks Wait For It towards its drop', () => {
    const item = graphic('wait-for-it', { duration: 90, entrance: 'none' })
    const props = item.templateProps
    // The drop lies 14 frames before the end; the ticks divide the wait evenly.
    expect(frames(item)).toEqual([['tick', 0], ['tick', 25], ['tick', 51], ['impact', 76], ['zap', 76]])
    // A hard cut drops on the end of the item, without a hit of its own.
    expect(frames({ ...item, templateProps: { ...props, ending: 'cut' } })).toEqual([['tick', 0], ['tick', 30], ['tick', 60]])
    expect(frames({ ...item, templateProps: { ...props, ending: 'cut', ticks: '5' } })).toHaveLength(5)
    // Unknown choices fall back to the template defaults, and tiny items keep valid ticks.
    expect(waitForItTiming('wait-for-it', 90, { ticks: 'veel', ending: 'x' })).toEqual(waitForItTiming('wait-for-it', 90, props))
    for (const duration of [1, 2, 6, 15]) {
      const { drop, ticks } = waitForItTiming('wait-for-it', duration, { ...props, ticks: '10' })
      expect(ticks[0]).toBe(0)
      expect(new Set(ticks).size).toBe(ticks.length)
      expect(ticks.at(-1)!).toBeLessThan(drop)
      expect(drop).toBeLessThanOrEqual(duration)
    }
  })

  it('follows the year recap hits', () => {
    const silent = { entrance: 'none', exit: 'none' } as const
    expect(frames(graphic('year-intro', silent))).toEqual([['punch', 14], ['punch', 20], ['punch', 26], ['impact', 32], ['zap', 32]])
    expect(frames(graphic('year-intro', { ...silent, templateProps: { year: '' } }))).toEqual([])
    expect(frames(graphic('year-stats', { ...silent, duration: 150 }))).toEqual([['zap', 12], ['punch', 14], ['punch', 34], ['punch', 54]])
    expect(frames(graphic('year-change', { ...silent, duration: 150 }))).toEqual([['punch', 4], ['impact', yearChangeAt(150)], ['zap', yearChangeAt(150)]])
    // A full list still leaves time to read the last gig.
    expect(yearTourFrames(180, 16).at(-1)).toBeLessThan(180 * 0.6)
  })

  it('whips the year reel past on the beat, faster towards the end', () => {
    // 12 beats at 128 BPM: sixteen gigs and a closing line need half beats.
    const beats = Array.from({ length: 12 }, (_, index) => Math.round(index * 14.0625))
    const landings = yearReelFrames(168, 16, true, beats)
    const halves = beats.flatMap((beat, index) => [beat, Math.round((beat + (beats[index + 1] ?? beat + 14)) / 2)])
    expect(landings).toHaveLength(17)
    expect(landings[0]).toBe(0)
    expect(landings.every(frame => halves.includes(frame))).toBe(true)
    expect(landings[1]).toBe(14)
    expect(landings[15]! - landings[14]!).toBeLessThanOrEqual(8)
    expect(168 - landings[16]!).toBeGreaterThanOrEqual(20)
    // Without music, and for any number of gigs, every row gets its own moment within the item.
    for (const duration of [60, 168, 300]) {
      for (let count = 1; count <= 16; count++) {
        const frames = yearReelFrames(duration, count, count % 2 === 0)
        expect(new Set(frames).size).toBe(frames.length)
        expect(frames.at(-1)!).toBeLessThan(duration)
      }
    }
    expect(yearReelFrames(168, 0, false)).toEqual([])
    const item = graphic('year-reel', { duration: 168, entrance: 'none', exit: 'none', beat: { bpm: 128, offset: 0 }, templateProps: { headline: 'TOUR', gigs: ['1 JAN | A', '2 JAN | B'], closing: 'EINDE' } })
    expect(frames(item).map(([sound]) => sound)).toEqual(['tick', 'tick', 'punch'])
  })

  it('ends the Wait For It lower third in a hard cut unless a flash is chosen', () => {
    const item = graphic('wait-for-it-lower-third', { duration: 90, entrance: 'none' })
    expect(frames(item)).toEqual([['tick', 0], ['tick', 30], ['tick', 60]])
    expect(frames({ ...item, templateProps: { ...item.templateProps, ending: 'flash' } })).toEqual(frames(graphic('wait-for-it', { duration: 90, entrance: 'none' })))
  })

  it('punches every Hype Title line', () => {
    const item = graphic('hype-title', { duration: 90, templateProps: { lines: ['A', 'B', '', 'C'] } })
    const lineFrames = hypeTitleHits(90, { lines: ['A', 'B', 'C'] }).frames
    expect(lineFrames).toEqual([0, 18, 36])
    expect(graphicSoundCues(item, 30).filter(cue => cue.sound === 'punch').map(cue => cue.frame)).toEqual(lineFrames)
  })

  it('hits every Clip Recap cut after the first shot', () => {
    const media = ['a', 'b', 'c'].map(letter => `${letter}1111111-1111-4111-8111-111111111111`)
    expect(frames(graphic('clip-recap', { duration: 90, templateProps: { title: '', media } }))).toEqual([['swish', 30], ['punch', 30], ['swish', 60], ['punch', 60]])
    expect(frames(graphic('clip-recap', { duration: 90, templateProps: { title: '', media: [] } }))).toEqual([])
    // A title adds its rule frame's bolt strike.
    expect(frames(graphic('clip-recap', { duration: 90, templateProps: { title: 'GISTER', media } }))).toEqual([['zap', 16], ['swish', 30], ['punch', 30], ['swish', 60], ['punch', 60]])
  })

  it('drops cues past a shortened item and scales by the item volume', () => {
    expect(frames(graphic('neon-logo-reveal', { duration: 27 }))).toEqual([['impact', 26]])
    const [impact, zap] = graphicSoundCues(graphic('neon-logo-reveal', { sound: { enabled: true, volume: 0.5 } }), 30)
    expect(impact!.volume).toBe(0.5)
    expect(zap!.volume).toBeCloseTo(0.35)
  })

  it('gives every template a sound', () => {
    // Since the Electric restyle every template strikes a bolt or slams something in.
    expect(Object.values(MOTION_TEMPLATES).filter(template => !templateHasSound(template)).map(template => template.key)).toEqual([])
  })

  it('follows the restyled logo builds', () => {
    expect(frames(graphic('logo-sting'))).toEqual([['whoosh', 0], ['impact', 14], ['zap', 15]])
    expect(frames(graphic('gig-announcement'))).toEqual([['zap', 14], ['punch', 16]])
    expect(frames(graphic('photo-drop'))).toEqual([['punch', 12], ['zap', 14]])
  })
})

describe('sound in saved projects', () => {
  it('loads projects saved before template sounds existed', () => {
    const project = createVideoProject()
    const item = project.tracks[1]!.items[0] as GraphicItem
    delete item.sound
    const parsed = parseVideoProject(JSON.parse(JSON.stringify(project)))
    expect((parsed.tracks[1]!.items[0] as GraphicItem).sound).toBeUndefined()
  })

  it('validates the sound settings', () => {
    const project = createVideoProject()
    expect(() => parseVideoProject(project)).not.toThrow()
    ;(project.tracks[1]!.items[0] as GraphicItem).sound = { enabled: true, volume: 2 }
    expect(() => parseVideoProject(project)).toThrow()
  })
})
