import { existsSync } from 'node:fs'
import { icons as lucide } from '@iconify-json/lucide'
import { describe, expect, it } from 'vitest'
import { BRAND_LOGOS } from '../remotion/brand-logo'
import { MOTION_TEMPLATE_COMPONENTS } from '../remotion/motion-templates'
import { animationState, backdropFade } from '../remotion/animation'
import { LUCIDE_ICONS } from '../shared/lucide-icons'
import { MOTION_TEMPLATE_KEYS } from '../shared/video-templates'

describe('remotion project composition', () => {
  it('implements every motion template', () => {
    expect(Object.keys(MOTION_TEMPLATE_COMPONENTS).sort()).toEqual([...MOTION_TEMPLATE_KEYS].sort())
  })

  it('ships every logo layer the electric templates animate', () => {
    for (const [logo, spec] of Object.entries(BRAND_LOGOS)) {
      for (const layer of Object.keys(spec.layers)) {
        expect(existsSync(`public/brand/logo/${logo}-${layer}.webp`), `${logo}-${layer}`).toBe(true)
      }
      expect(existsSync(`public/brand/logo/${logo}-thumb.webp`)).toBe(true)
    }
  })

  it('ships the bundled fonts with their licences', () => {
    for (const file of ['ArchivoBlack-Regular.woff2', 'Archivo-Variable.woff2', 'Archivo-Italic-Variable.woff2', 'ArchivoBlack-OFL.txt', 'Archivo-OFL.txt']) {
      expect(existsSync(`public/fonts/${file}`), file).toBe(true)
    }
  })

  it('draws the same Lucide icons as the website', () => {
    for (const [name, icon] of Object.entries(LUCIDE_ICONS)) {
      expect(icon.body, name).toBe(lucide.icons[name]?.body)
    }
  })

  it('animates entrances and exits and rests in between', () => {
    const base = { duration: 90, entrance: 'fade' as const, exit: 'fade' as const, entranceFrames: 15, exitFrames: 15 }
    expect(animationState({ ...base, frame: 0 }).opacity).toBe(0)
    expect(animationState({ ...base, frame: 45 })).toEqual({ opacity: 1, translateX: 0, translateY: 0, scale: 1, skew: 0, blur: 0 })
    expect(animationState({ ...base, frame: 80 }).opacity).toBeLessThan(1)
    expect(animationState({ ...base, frame: 89 }).opacity).toBe(0)
    expect(animationState({ ...base, frame: 0, entrance: 'none' }).opacity).toBe(1)
  })

  it('leaves gradually instead of vanishing in the last frames', () => {
    for (const exit of ['fade', 'slide-down', 'zoom-out'] as const) {
      const opacity = Array.from({ length: 12 }, (_, index) => animationState({ frame: 78 + index, duration: 90, entrance: 'none', exit, entranceFrames: 0, exitFrames: 12 }).opacity)
      expect(opacity[5]!, exit).toBeLessThan(0.7)
      for (let index = 1; index < opacity.length; index++) expect(opacity[index - 1]! - opacity[index]!, exit).toBeLessThan(0.2)
      expect(opacity.at(-1)).toBe(0)
    }
  })

  it('eases the backdrop in, also without an entrance, and follows the exit', () => {
    const base = { duration: 90, entranceFrames: 0, exitFrames: 12, minimum: 10 }
    expect(backdropFade({ ...base, frame: 0, exit: 'fade' })).toBe(0)
    expect(backdropFade({ ...base, frame: 5, exit: 'fade' })).toBeCloseTo(0.5)
    expect(backdropFade({ ...base, frame: 45, exit: 'fade' })).toBe(1)
    expect(backdropFade({ ...base, frame: 89, exit: 'fade' })).toBe(0)
    expect(backdropFade({ ...base, frame: 89, exit: 'none' })).toBe(1)
    expect(backdropFade({ ...base, frame: 1, duration: 2, exit: 'fade' })).toBeLessThanOrEqual(1)
  })

  it('clamps animation windows on very short items', () => {
    const state = animationState({ frame: 2, duration: 4, entrance: 'zoom', exit: 'zoom-out', entranceFrames: 60, exitFrames: 60 })
    expect(state.opacity).toBeGreaterThan(0)
    expect(state.opacity).toBeLessThanOrEqual(1)
  })
})
