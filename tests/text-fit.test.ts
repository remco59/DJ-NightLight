import { describe, expect, it } from 'vitest'
import { fitLines, fitSize, textEms, wrapText } from '../shared/text-fit'

describe('template text fitting', () => {
  it('measures the real letters instead of counting them', () => {
    expect(textEms('MMMM')).toBeGreaterThan(textEms('IIII') * 2)
    // Display text is drawn in capitals.
    expect(textEms('zaterdag')).toBe(textEms('ZATERDAG'))
    expect(textEms('aa', { font: 'body', spacing: 0.1 })).toBeCloseTo(textEms('aa', { font: 'body' }) + 0.2)
    // Characters the fonts do not have still take room.
    expect(textEms('🎉')).toBe(1)
  })

  it('keeps every word inside its room, up to the largest size', () => {
    for (const word of ['HARDER', 'CHRISTMAS', 'ZATERDAG', 'KERSTFEEST', 'WWWWWWWWWW', 'é']) {
      const size = fitSize(word, 820, 220, { extra: 0.3 })
      expect(size * textEms(word, { extra: 0.3 }), word).toBeLessThanOrEqual(820 + 1e-6)
      expect(size).toBeLessThanOrEqual(220)
    }
    expect(fitSize('NU', 820, 220)).toBe(220)
    expect(fitSize('', 820, 220)).toBe(220)
  })

  it('breaks a title only when that makes it clearly bigger', () => {
    expect(fitLines('NU!', 820, 200, 3).lines).toEqual(['NU!'])
    const title = fitLines('STADSCAFÉ DE CLOWN ZAANDAM', 820, 200, 3)
    expect(title.lines.length).toBeGreaterThan(1)
    expect(title.lines.join(' ')).toBe('STADSCAFÉ DE CLOWN ZAANDAM')
    for (const line of title.lines) expect(textEms(line) * title.size).toBeLessThanOrEqual(820 + 1e-6)
    expect(fitLines('', 820, 200, 3)).toEqual({ lines: [''], size: 200 })
  })

  it('wraps between words like the browser', () => {
    expect(wrapText('Een korte regel', 10_000, 44, { font: 'body' })).toEqual(['Een korte regel'])
    const lines = wrapText('VC Sneek / Eredivisie Dames', 500, 44, { font: 'body' })
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join(' ')).toBe('VC Sneek / Eredivisie Dames')
  })
})
