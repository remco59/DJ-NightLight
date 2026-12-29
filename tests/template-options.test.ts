import { describe, expect, it } from 'vitest'
import { beatUnder, itemBeats, snapToBeats, syncGraphicBeats } from '../shared/template-beats'
import { applyGigDefaults, gigTemplateKind, type TemplateGig } from '../shared/template-gigs'
import { itemFromPreset, parsePresetSettings, presetFromItem } from '../shared/template-presets'
import { clipRecapStarts, graphicSoundCues, hypeTitleHits, photoDropLandings } from '../shared/template-sounds'
import { INSTANT_TEMPLATES } from '../shared/template-time'
import { createGraphicItem, createMediaItem, createVideoProject, timelineItemSchema, type AudioClipItem, type GraphicItem, type VideoProject } from '../shared/video-project'
import {
  MOTION_TEMPLATES,
  MOTION_TEMPLATE_KEYS,
  OFFERED_TEMPLATES,
  clipQuote,
  fieldApplies,
  highlightParts,
  readingSeconds,
  selectProp,
  splitDate,
  splitTrack,
} from '../shared/video-templates'

const gig: TemplateGig = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Clubnacht',
  startsAt: '2099-12-05T21:00:00Z',
  endsAt: null,
  venueName: 'Club Nova',
  venueCity: 'Amsterdam',
  publicVisibility: true,
}

/** 120 BPM music from frame 0 with a graphic at `start`. */
function withMusic(item: GraphicItem, trimStart = 0): { project: VideoProject, audio: AudioClipItem } {
  const project = createVideoProject()
  const audio = createMediaItem({ id: '22222222-2222-4222-8222-222222222222', mimeType: 'audio/mpeg', durationMs: 60_000 }, 0, 30) as AudioClipItem
  audio.trimStart = trimStart
  project.tracks.find(track => track.kind === 'graphics')!.items = [item]
  project.tracks.find(track => track.kind === 'audio')!.items = [audio]
  return { project, audio }
}

describe('template options', () => {
  it('keeps the look of items saved before an option existed', () => {
    const before = [
      ['gig-announcement', 'layout', 'banner'],
      ['upcoming-gigs', 'highlight', 'no'],
      ['review', 'look', 'neon'],
      ['lower-third', 'logo', 'show'],
      ['lower-third', 'look', 'neon'],
      ['now-playing', 'hero', 'artist'],
      ['hype-title', 'mode', 'stack'],
      ['logo-sting', 'logo', 'wordmark'],
      ['neon-outro', 'variant', 'headline'],
      ['wait-for-it', 'clock', 'clock'],
      ['wait-for-it-lower-third', 'clock', 'clock'],
    ] as const
    for (const [key, field, look] of before) expect(selectProp(key, {}, field), `${key}.${field}`).toBe(look)
    // An unknown stored value still falls back to the default for new items.
    expect(selectProp('now-playing', { hero: 'nope' }, 'hero')).toBe('track')
  })

  it('refers to existing options and fields', () => {
    for (const template of Object.values(MOTION_TEMPLATES)) {
      for (const field of template.fields) {
        if (field.unset) expect(field.options, `${template.key}.${field.key}`).toHaveProperty(field.unset)
        if (field.kind === 'select') expect(field.options, `${template.key}.${field.key}`).toHaveProperty(String(template.defaults[field.key]))
        if (!field.showWhen) continue
        const other = template.fields.find(entry => entry.key === field.showWhen!.key)!
        for (const value of field.showWhen.values) expect(other.options).toHaveProperty(value)
      }
    }
  })

  it('offers merged templates once but keeps drawing the old ones', () => {
    const offered = OFFERED_TEMPLATES.map(template => template.key)
    for (const [old, now] of [['electric-gig-poster', 'gig-announcement'], ['lightning-banner', 'hype-title'], ['neon-logo-reveal', 'logo-sting']] as const) {
      expect(offered).not.toContain(old)
      expect(offered).toContain(now)
      expect(MOTION_TEMPLATE_KEYS).toContain(old)
      expect(MOTION_TEMPLATES[old].replacedBy).toBe(now)
    }
  })

  it('only shows fields that apply to the chosen outro', () => {
    const fields = (variant: string) => MOTION_TEMPLATES['neon-outro'].fields.filter(field => field.showWhen && fieldApplies('neon-outro', { variant }, field)).map(field => field.key)
    expect(fields('headline')).toEqual([])
    expect(fields('gig')).toEqual(['gigDate', 'gigPlace'])
    expect(fields('book')).toEqual(['bookCta'])
    expect(fields('follow')).toEqual(['followCta'])
  })

  it('fills a gig outro from the agenda', () => {
    const item = applyGigDefaults(createGraphicItem('neon-outro', 0, 30), [gig])
    expect(item.templateProps).toMatchObject({ gigDate: 'ZAT 5 DEC', gigPlace: 'CLUB NOVA · AMSTERDAM', headline: 'ALTIJD FEEST!' })
    expect(gigTemplateKind('neon-outro', { variant: 'gig' })).toBe('single')
    expect(gigTemplateKind('neon-outro', { variant: 'book' })).toBeNull()
  })

  it('splits dates and track names', () => {
    expect(splitDate('ZAT 26 APR')).toEqual({ weekday: 'ZAT', day: '26', month: 'APR' })
    expect(splitDate('5 december')).toEqual({ weekday: '', day: '5', month: 'december' })
    expect(splitDate('DATUM VOLGT')).toBeNull()
    expect(splitTrack('Midnight Voltage (Extended Mix)')).toEqual({ title: 'Midnight Voltage', version: 'Extended Mix' })
    expect(splitTrack('(You Gotta) Fight')).toEqual({ title: '(You Gotta) Fight', version: '' })
  })
})

describe('review text', () => {
  it('marks the chosen words, whatever they contain', () => {
    expect(highlightParts('Echt top! Top avond.', 'top')).toEqual([
      { text: 'Echt ', marked: false }, { text: 'top', marked: true }, { text: '! ', marked: false }, { text: 'Top', marked: true }, { text: ' avond.', marked: false },
    ])
    expect(highlightParts('Een 10+ (echt)!', '10+, (echt)').filter(part => part.marked).map(part => part.text)).toEqual(['10+', '(echt)'])
    expect(highlightParts('Niets', ' , ')).toEqual([{ text: 'Niets', marked: false }])
    for (const highlight of ['top', 'x', '.*', '\\']) expect(highlightParts('Echt top!', highlight).map(part => part.text).join('')).toBe('Echt top!')
  })

  it('gives longer quotes more time, within limits', () => {
    expect(readingSeconds('Top!')).toBe(4)
    expect(readingSeconds('woord '.repeat(20))).toBe(9)
    expect(readingSeconds('woord '.repeat(200))).toBe(14)
  })

  it('shortens a review to the field, after a sentence when it can', () => {
    expect(clipQuote('  Kort en \n goed. ')).toBe('Kort en goed.')
    const long = `${'Dit was een heel erg mooie avond met iedereen erbij en de hele zaal op de dansvloer. '.repeat(4)}`
    expect(clipQuote(long).length).toBeLessThanOrEqual(220)
    expect(clipQuote(long)).toMatch(/dansvloer\.$/)
    const single = clipQuote('woord '.repeat(80))
    expect(single.length).toBeLessThanOrEqual(220)
    expect(single).toMatch(/woord…$/)
  })
})

describe('templates on the beat', () => {
  it('moves hits to the nearest beat and keeps them in order', () => {
    expect(snapToBeats([0, 18, 36], [0, 15, 30, 45])).toEqual([0, 15, 30])
    expect(snapToBeats([0, 5, 10], [0, 15, 30, 45])).toEqual([0, 15, 30])
    expect(snapToBeats([0, 18, 36], [])).toEqual([0, 18, 36])
    // Beats run out: later hits keep going forward.
    const late = snapToBeats([0, 20, 40, 60], [0, 15])
    for (let index = 1; index < late.length; index++) expect(late[index]!).toBeGreaterThan(late[index - 1]!)
  })

  it('finds the beat of the music under a graphic, in project time', () => {
    const { project } = withMusic({ ...createGraphicItem('hype-title', 60, 30) }, 6)
    const item = project.tracks.find(track => track.kind === 'graphics')!.items[0] as GraphicItem
    // The source downbeat at 0.3 s plays at 0.1 s, as the first 6 frames are cut off.
    expect(beatUnder(project, item, () => ({ bpm: 120, offset: 0.3 }))).toEqual({ bpm: 120, offset: 0.1 })
    expect(beatUnder(project, item, () => null)).toBeNull()
    expect(beatUnder(project, { start: 5000, duration: 30 }, () => ({ bpm: 120, offset: 0 }))).toBeNull()
  })

  it('punches, cuts and drops on the beat, with their sounds', () => {
    const item: GraphicItem = { ...createGraphicItem('hype-title', 60, 30), entrance: 'none', exit: 'none', beat: { bpm: 120, offset: 0 } }
    expect(itemBeats(item, 30)).toEqual([0, 15, 30, 45, 60, 75])
    const { frames } = hypeTitleHits(90, item.templateProps, itemBeats(item, 30))
    expect(frames).toEqual([0, 15, 30])
    expect(graphicSoundCues(item, 30).map(cue => cue.frame)).toEqual(frames)
    expect(clipRecapStarts(90, 3, [0, 14, 28, 42, 56, 70, 84])).toEqual([0, 28, 56])
    expect(photoDropLandings(90, 3, [15, 30, 45, 60])[0]).toBe(12)
    // Other templates ignore a stored beat.
    expect(itemBeats({ ...createGraphicItem('neon-outro', 0, 30), beat: { bpm: 120, offset: 0 } }, 30)).toEqual([])
  })

  it('follows the music when it moves, and leaves other projects alone', () => {
    const item: GraphicItem = { ...createGraphicItem('hype-title', 60, 30), beat: { bpm: 120, offset: 0 } }
    const { project, audio } = withMusic(item)
    const grid = () => ({ bpm: 120, offset: 0 })
    expect(syncGraphicBeats(project, grid)).toBe(project)
    expect(syncGraphicBeats(project, () => null)).toBe(project)
    audio.start = 3
    const moved = syncGraphicBeats(project, grid).tracks.find(track => track.kind === 'graphics')!.items[0] as GraphicItem
    expect(moved.beat).toEqual({ bpm: 120, offset: 0.1 })
  })

  it('gives every single word its own hit', () => {
    const { texts, frames } = hypeTitleHits(100, { mode: 'single', lines: ['GOEIE MUZIEK', 'HARDER', 'SAMEN'] })
    expect(texts).toEqual(['GOEIE', 'MUZIEK', 'HARDER', 'SAMEN'])
    expect(frames).toEqual([0, 25, 50, 75])
  })
})

describe('graphics that are there at once', () => {
  it('skip the sounds of their build-up but keep the exit', () => {
    const item: GraphicItem = { ...createGraphicItem('lower-third', 0, 30), instant: true }
    expect(graphicSoundCues(item, 30).map(cue => cue.sound)).toEqual(['swoosh'])
    expect(timelineItemSchema.parse(item)).toMatchObject({ instant: true })
  })

  it('names existing templates only', () => {
    for (const key of INSTANT_TEMPLATES) expect(MOTION_TEMPLATE_KEYS).toContain(key)
  })
})

describe('template presets', () => {
  const photo = '33333333-3333-4333-8333-333333333333'

  it('keep text, style and length, but nothing that belongs to one project', () => {
    const item: GraphicItem = { ...createGraphicItem('neon-outro', 120, 30), gigId: gig.id, accent: 'christmas', beat: { bpm: 120, offset: 0 } }
    item.templateProps.headline = 'TOT SNEL'
    const settings = parsePresetSettings(presetFromItem(item, 30))
    for (const key of ['id', 'start', 'gigId', 'beat', 'keyframes']) expect(settings).not.toHaveProperty(key)
    const copy = itemFromPreset(settings, 10, 60, [], () => true)
    expect(copy).toMatchObject({ start: 10, duration: item.duration * 2, accent: 'christmas' })
    expect(copy.templateProps.headline).toBe('TOT SNEL')
    expect(copy.id).not.toBe(item.id)
    expect(timelineItemSchema.parse(copy)).toBeTruthy()
  })

  it('leave out media that was deleted, together with its start point', () => {
    const item = createGraphicItem('clip-recap', 0, 30)
    item.templateProps.media = [gig.id, photo]
    item.templateProps.mediaStarts = ['1', '4']
    const copy = itemFromPreset(presetFromItem(item, 30), 0, 30, [], id => id === photo)
    expect(copy.templateProps).toMatchObject({ media: [photo], mediaStarts: ['4'] })
  })

  it('announce the next gig instead of the one from when they were saved', () => {
    const settings = presetFromItem(createGraphicItem('gig-announcement', 0, 30), 30)
    expect(itemFromPreset(settings, 0, 30, [gig], () => true)).toMatchObject({ gigId: gig.id, templateProps: { date: 'ZAT 5 DEC' } })
    expect(itemFromPreset(settings, 0, 30, [], () => true).templateProps.date).toBe(settings.templateProps.date)
  })

  it('refuse anything that is not a valid graphic', () => {
    const settings = presetFromItem(createGraphicItem('neon-outro', 0, 30), 30)
    expect(() => parsePresetSettings({ ...settings, templateKey: 'nope' })).toThrow()
    expect(() => parsePresetSettings({ ...settings, fps: 0 })).toThrow()
    expect(() => parsePresetSettings({ type: 'audio' })).toThrow()
  })
})
