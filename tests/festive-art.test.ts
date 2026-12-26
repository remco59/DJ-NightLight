import { describe, expect, it } from 'vitest'
import { festiveScenery, festiveTheme, festiveThemeOf, logoOrnaments, ruleOrnaments, topOrnaments, type FestiveShape } from '../shared/festive-art'
import { createGraphicItem, createVideoProject, videoProjectSchema } from '../shared/video-project'
import { MOTION_ACCENTS, MOTION_ACCENT_KEYS, MOTION_TEMPLATE_KEYS } from '../shared/video-templates'

const THEMES = ['christmas', 'new-year'] as const
const SIZES = [[1080, 1920], [1080, 1080], [1920, 1080]] as const

function expectDrawable(shapes: FestiveShape[]) {
  for (const shape of shapes) {
    expect(shape.d).not.toMatch(/NaN|undefined|Infinity/)
    expect(shape.fill || shape.stroke).toBeTruthy()
    expect(shape.opacity ?? 1).toBeGreaterThanOrEqual(0)
    expect(shape.opacity ?? 1).toBeLessThanOrEqual(1)
  }
}

describe('festive accent styles', () => {
  it('decorates only the holiday accents', () => {
    expect(MOTION_ACCENT_KEYS.filter(key => festiveTheme(key))).toEqual([...THEMES])
    for (const key of MOTION_ACCENT_KEYS) expect(festiveThemeOf(MOTION_ACCENTS[key])).toBe(festiveTheme(key))
  })

  it('can be saved on every template', () => {
    for (const accent of THEMES) {
      const project = createVideoProject('9:16')
      project.tracks.find(track => track.kind === 'graphics')!.items = MOTION_TEMPLATE_KEYS.map((key, index) => ({ ...createGraphicItem(key, index * 300, project.fps), accent }))
      expect(videoProjectSchema.safeParse(project).success).toBe(true)
    }
  })

  it('draws valid scenery and ornaments at any moment and format', () => {
    for (const theme of THEMES) {
      for (const seconds of [0, 0.1, 0.5, 1.7, 3, 6.3, 60]) {
        for (const [width, height] of SIZES) {
          const back = festiveScenery(theme, 'back', width, height, seconds)
          expect(back.length).toBeGreaterThan(0)
          expectDrawable(back)
          expectDrawable(festiveScenery(theme, 'front', width, height, seconds))
          topOrnaments(theme, width, height, seconds).forEach(art => expectDrawable(art.shapes))
        }
        for (const kind of ['wordmark', 'wordmark-rules', 'emblem', 'emblem-ring'] as const) logoOrnaments(theme, kind, seconds).forEach(art => expectDrawable(art.shapes))
        expect(ruleOrnaments(theme, 620, seconds).length).toBeGreaterThan(0)
      }
    }
  })

  it('draws the same moment the same way, so the export matches the preview', () => {
    for (const theme of THEMES) expect(festiveScenery(theme, 'back', 1080, 1920, 2.4)).toEqual(festiveScenery(theme, 'back', 1080, 1920, 2.4))
  })
})
