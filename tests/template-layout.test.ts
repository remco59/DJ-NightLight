import { describe, expect, it } from 'vitest'
import { REEL_SAFE_ZONE, centredWidth, safeInsets } from '../shared/template-layout'

describe('template safe insets', () => {
  it('keeps content above Instagram UI on 9:16 canvases', () => {
    const safe = safeInsets(1080, 1920)
    // The same insets the editor draws as its safe-zone guide.
    expect(safe).toEqual(REEL_SAFE_ZONE)
    const side = (1080 - centredWidth(1080, 1920)) / 2
    expect(side).toBeGreaterThanOrEqual(safe.right)
  })

  it('only keeps a small margin on square, portrait and landscape canvases', () => {
    for (const [w, h] of [[1080, 1080], [1080, 1350], [1920, 1080]] as const) {
      expect(safeInsets(w, h)).toMatchObject({ top: 90, bottom: 90 })
    }
  })
})
