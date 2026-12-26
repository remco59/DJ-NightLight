// Holiday decorations of the festive accent styles (Kerst, Oud & Nieuw).
//
// Everything is described as plain SVG paths, so the video templates (React
// SVG) and the photo editor (canvas Path2D) draw exactly the same art. Moving
// parts are pure functions of the time in seconds: the preview, the export and
// every frame rate show the same picture.

import { MOTION_ACCENTS, type MotionAccent } from './video-templates'

export type FestiveTheme = 'christmas' | 'new-year'

export type FestiveShape = {
  /** SVG path data in the ornament's own units. */
  d: string
  fill?: string
  stroke?: string
  strokeWidth?: number
  opacity?: number
}

/** A group of shapes placed on its parent; rotation (degrees) is around (x, y). */
export type FestiveArt = {
  shapes: FestiveShape[]
  x?: number
  y?: number
  rotate?: number
  scale?: number
  /** Mirrors the shapes horizontally. */
  flip?: boolean
}

const THEMES: Partial<Record<MotionAccent, FestiveTheme>> = {
  'christmas': 'christmas',
  'new-year': 'new-year',
}

export function festiveTheme(accent: MotionAccent): FestiveTheme | null {
  return THEMES[accent] ?? null
}

/** The theme of a set of accent colours, for code that only has the colours at hand. */
export function festiveThemeOf(colors: { accent: string }): FestiveTheme | null {
  const accent = (Object.keys(THEMES) as MotionAccent[]).find(key => MOTION_ACCENTS[key].accent === colors.accent)
  return accent ? festiveTheme(accent) : null
}

/**
 * Colour corrections a theme needs. `artBrightness` lifts the hue-shifted logo
 * art, because the violet original is too dark to turn into gold by hue alone;
 * `buttonInk` keeps the label readable on the CTA button.
 */
export const FESTIVE_TUNING: Record<FestiveTheme, { artBrightness: number, buttonInk: string }> = {
  'christmas': { artBrightness: 1.1, buttonInk: '#ffffff' },
  'new-year': { artBrightness: 1.6, buttonInk: '#1c1006' },
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Deterministic pseudo-random number in [0, 1) for an index and a channel. */
function noise(index: number, channel: number) {
  let n = Math.imul(index + 1, 374761393) + Math.imul(channel + 1, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

const px = (value: number) => Math.round(value * 10) / 10

function circle(x: number, y: number, r: number) {
  return `M${px(x - r)} ${px(y)}a${px(r)} ${px(r)} 0 1 0 ${px(r * 2)} 0a${px(r)} ${px(r)} 0 1 0 ${px(-r * 2)} 0`
}

function line(x1: number, y1: number, x2: number, y2: number) {
  return `M${px(x1)} ${px(y1)}L${px(x2)} ${px(y2)}`
}

function star(x: number, y: number, r: number, points = 5, inner = 0.45) {
  return Array.from({ length: points * 2 }, (_, index) => {
    const angle = (index * Math.PI) / points - Math.PI / 2
    const radius = index % 2 ? r * inner : r
    return `${index ? 'L' : 'M'}${px(x + Math.cos(angle) * radius)} ${px(y + Math.sin(angle) * radius)}`
  }).join('') + 'Z'
}

/** Positive modulo, so wrapped positions never jump for negative values. */
function wrap(value: number, span: number) {
  return ((value % span) + span) % span
}

// ── Ornaments ───────────────────────────────────────────────────────────────

/** Santa hat, 200 wide; (0, 0) is the middle of the brim's lower edge. */
const SANTA_HAT: FestiveShape[] = [
  { d: 'M-82 -24C-74 -118 -14 -176 58 -164C112 -154 138 -112 142 -62C122 -92 98 -102 78 -94C88 -70 88 -46 82 -24Z', fill: '#dc2626' },
  { d: 'M78 -94C98 -102 122 -92 142 -62C138 -112 112 -154 58 -164C84 -146 88 -118 78 -94Z', fill: '#991b1b' },
  { d: 'M-58 -40C-50 -98 -18 -136 26 -146C-2 -122 -20 -86 -24 -40Z', fill: '#f87171', opacity: 0.55 },
  { d: 'M-88 -40C-60 -52 60 -52 88 -40C108 -34 108 0 88 4C60 14 -60 14 -88 4C-108 0 -108 -34 -88 -40Z', fill: '#ffffff' },
  { d: 'M-98 -10C-70 4 70 4 98 -10C98 -2 95 2 88 4C60 14 -60 14 -88 4C-95 2 -98 -2 -98 -10Z', fill: '#cbd5e1' },
  { d: circle(142, -50, 25), fill: '#ffffff' },
  { d: circle(148, -43, 16), fill: '#e2e8f0' },
]

/** Party hat, 150 wide; (0, 0) is the middle of its lower edge. */
const PARTY_HAT: FestiveShape[] = [
  { d: 'M-74 0L0 -196L74 0C40 20 -40 20 -74 0Z', fill: '#7c3aed' },
  { d: 'M0 -196L74 0C60 9 40 13 22 15Z', fill: '#4c1d95', opacity: 0.6 },
  { d: 'M-60 -37C-24 -22 22 -36 49 -66L38 -95C10 -66 -18 -58 -49 -66Z', fill: '#fbbf24' },
  { d: 'M-33 -109C-12 -102 10 -112 25 -130L16 -154C4 -138 -10 -132 -23 -135Z', fill: '#fbbf24' },
  { d: 'M-80 -8C-44 12 44 12 80 -8L80 8C44 30 -44 30 -80 8Z', fill: '#fde68a' },
  { d: star(0, -200, 34, 8, 0.5), fill: '#fff7d6' },
]

function hat(theme: FestiveTheme) {
  return theme === 'christmas' ? SANTA_HAT : PARTY_HAT
}

const BAUBLES = {
  red: ['#dc2626', '#7f1d1d', '#fca5a5'],
  gold: ['#eab308', '#92580a', '#fef3c7'],
  green: ['#15803d', '#064e2b', '#86efac'],
} as const

/** Christmas bauble (about 68 wide) on a thread; (0, 0) is where the thread is tied. */
function bauble(colour: keyof typeof BAUBLES, thread: number): FestiveShape[] {
  const [base, shade, light] = BAUBLES[colour]
  const y = thread + 44
  return [
    { d: line(0, 0, 0, thread), stroke: '#fde68a', strokeWidth: 2.5 },
    { d: circle(0, y, 34), fill: base },
    // Crescent of shade at the lower right, then a band and a highlight.
    { d: `M24 ${y - 24}A34 34 0 1 1 -24 ${y + 24}A40 40 0 0 0 24 ${y - 24}Z`, fill: shade, opacity: 0.75 },
    { d: `M-33 ${y - 6}Q0 ${y + 10} 33 ${y - 6}L33 ${y + 5}Q0 ${y + 21} -33 ${y + 5}Z`, fill: '#fff7ed', opacity: 0.75 },
    { d: `M-22 ${y - 12}C-20 ${y - 22} -12 ${y - 27} -4 ${y - 27}C-10 ${y - 22} -14 ${y - 18} -15 ${y - 11}Z`, fill: light },
    { d: `M-9 ${thread + 2}H9V${thread + 13}H-9Z`, fill: '#fcd34d' },
  ]
}

/** A burning sparkler head of about 120 across, centred on (0, 0). */
function sparkler(seconds: number, seed: number): FestiveShape[] {
  // The sparks jump to new places about twelve times a second.
  const tick = Math.floor(seconds * 12)
  const rays = (count: number, reach: number, channel: number) => Array.from({ length: count }, (_, index) => {
    const n = tick * 31 + index + seed * 977
    const angle = ((index + noise(n, channel)) / count) * Math.PI * 2
    const from = 8 + noise(n, channel + 1) * reach * 0.35
    const to = from + (0.35 + noise(n, channel + 2) * 0.65) * reach * 0.65
    return line(Math.cos(angle) * from, Math.sin(angle) * from, Math.cos(angle) * to, Math.sin(angle) * to)
  }).join('')
  const outer = rays(16, 74, 0)
  return [
    { d: circle(0, 0, 44), fill: '#fbbf24', opacity: 0.16 },
    { d: circle(0, 0, 22), fill: '#fde68a', opacity: 0.4 },
    { d: outer, stroke: '#f59e0b', strokeWidth: 7, opacity: 0.3 },
    { d: outer, stroke: '#fde68a', strokeWidth: 2.5 },
    { d: rays(10, 38, 5), stroke: '#ffffff', strokeWidth: 3 },
    { d: circle(0, 0, 9), fill: '#ffffff' },
  ]
}

/** A hat on its own, for hero type and the polaroid. */
export function festiveHat(theme: FestiveTheme): FestiveArt {
  return { shapes: hat(theme) }
}

/** Snow heaped on a panel's top-left corner, about 190 wide; flip it for the right corner. */
export const SNOW_DRIFT: FestiveShape[] = [
  { d: 'M-8 10C-16 -6 2 -22 28 -20C44 -32 78 -30 92 -18C116 -24 138 -14 150 -6C168 -8 184 -2 190 3C150 5 146 12 132 12C120 12 118 7 108 7C96 7 96 22 82 22C70 22 70 9 58 9C46 9 46 30 32 30C18 30 20 12 -8 10Z', fill: '#ffffff' },
  { d: 'M-8 10C20 12 18 30 32 30C46 30 46 9 58 9C70 9 70 22 82 22C96 22 96 7 108 7C118 7 120 12 132 12C146 12 150 5 190 3C150 -2 60 -2 -8 10Z', fill: '#bfdbfe', opacity: 0.6 },
]

/** Which parts of a logo are on screen and can carry an ornament. */
export type LogoOrnamentKind = 'wordmark' | 'wordmark-rules' | 'emblem' | 'emblem-ring'

/**
 * Ornaments for the logo artwork, in the coordinates of that logo's canvas
 * (see remotion/brand-logo.ts): a hat on the N, and baubles or sparklers on
 * the tips of the neon rules.
 */
export function logoOrnaments(theme: FestiveTheme, kind: LogoOrnamentKind, seconds: number): FestiveArt[] {
  const sway = (phase: number) => Math.sin(seconds * 2.1 + phase) * 5
  const hanging = (colour: keyof typeof BAUBLES, x: number, y: number, thread: number, scale: number): FestiveArt =>
    ({ shapes: bauble(colour, thread), x, y, scale, rotate: sway(x) })
  const burning = (x: number, y: number, scale: number): FestiveArt => ({ shapes: sparkler(seconds, x), x, y, scale })
  const christmas = theme === 'christmas'
  switch (kind) {
    case 'wordmark':
      return [{ shapes: hat(theme), x: 236, y: 318, scale: christmas ? 1.25 : 1.15, rotate: -20, flip: christmas }]
    case 'wordmark-rules':
      return christmas
        ? // On the very tips, clear of the support text that sits under the rules.
          [hanging('red', 148, 571, 14, 1.6), hanging('gold', 1470, 408, 8, 1.2)]
        : [burning(150, 572, 1.9), burning(1700, 146, 1.9)]
    case 'emblem':
      return [
        { shapes: hat(theme), x: 284, y: 402, scale: christmas ? 1.2 : 1.1, rotate: -22, flip: christmas },
        ...logoOrnaments(theme, 'emblem-ring', seconds),
      ]
    default:
      return christmas
        ? [hanging('red', 62, 936, 26, 1.7), hanging('gold', 190, 908, 20, 1.3)]
        : [burning(46, 940, 1.7), burning(1172, 166, 1.7)]
  }
}

/** Ornaments along the bottom neon rule on its own; `width` is the drawn width of the rule. */
export function ruleOrnaments(theme: FestiveTheme, width: number, seconds: number): FestiveArt[] {
  // The rule artwork runs from the wordmark's (135, 573) to its (1490, 405).
  const scale = width / 1302
  return logoOrnaments(theme, 'wordmark-rules', seconds)
    .map(art => ({ ...art, x: (art.x! - 196) * scale, y: (art.y! - 388) * scale, scale: art.scale! * scale }))
    // The sparkler on the top rule has nothing to hold on to here.
    .filter(art => art.y >= 0)
}

/** Decorations hanging from the top edge of the canvas, for layouts without a logo frame. */
export function topOrnaments(theme: FestiveTheme, width: number, height: number, seconds: number): FestiveArt[] {
  if (theme !== 'christmas') return []
  const drop = height / width > 1.5 ? 150 : 24
  return ([
    ['gold', 0.07, drop + 40, 1.5],
    ['red', 0.17, drop - 14, 1.9],
    ['green', 0.84, drop - 18, 1.6],
    ['red', 0.93, drop + 56, 1.8],
  ] as const).map(([colour, x, length, scale], index) => ({
    shapes: bauble(colour, length),
    x: width * x,
    y: -10,
    scale,
    rotate: Math.sin(seconds * 1.4 + index * 1.9) * 2,
  }))
}

// ── Scenery ─────────────────────────────────────────────────────────────────

const SNOW_LAYERS = {
  // Flakes per million square units, radius, fall speed (units/s) and opacity.
  back: [
    { density: 46, radius: [2, 4], speed: [55, 95], opacity: 0.55 },
    { density: 27, radius: [4, 7], speed: [100, 150], opacity: 0.8 },
  ],
  front: [
    { density: 5, radius: [7, 11], speed: [170, 230], opacity: 0.75 },
  ],
} as const

function between([from, to]: readonly [number, number], t: number) {
  return from + (to - from) * t
}

/** Six-armed snow crystal. */
function crystal(x: number, y: number, r: number, turn: number) {
  return Array.from({ length: 6 }, (_, arm) => {
    const angle = turn + (arm * Math.PI) / 3
    const point = (radius: number, offset = 0) => [x + Math.cos(angle + offset) * radius, y + Math.sin(angle + offset) * radius] as const
    const [ex, ey] = point(r)
    const [bx, by] = point(r * 0.55)
    const [lx, ly] = point(r * 0.85, 0.32)
    const [rx, ry] = point(r * 0.85, -0.32)
    return line(x, y, ex, ey) + line(bx, by, lx, ly) + line(bx, by, rx, ry)
  }).join('')
}

function snowfall(layer: keyof typeof SNOW_LAYERS, width: number, height: number, seconds: number): FestiveShape[] {
  const area = (width * height) / 1_000_000
  const fall = (index: number, channel: number, speed: number, margin: number) => ({
    x: wrap(noise(index, channel) * (width + margin * 2) + seconds * 14 + Math.sin(seconds * (0.6 + noise(index, channel + 1)) + index) * 26, width + margin * 2) - margin,
    y: wrap(noise(index, channel + 2) * (height + margin * 2) + seconds * speed, height + margin * 2) - margin,
  })
  const shapes: FestiveShape[] = SNOW_LAYERS[layer].map((spec, level) => ({
    d: Array.from({ length: Math.round(spec.density * area) }, (_, index) => {
      const size = noise(index, level * 10 + 3)
      const { x, y } = fall(index, level * 10 + (layer === 'front' ? 50 : 0), between(spec.speed, size), 20)
      return circle(x, y, between(spec.radius, size))
    }).join(''),
    fill: '#ffffff',
    opacity: spec.opacity,
  }))
  if (layer === 'front') {
    shapes.push({
      d: Array.from({ length: Math.max(3, Math.round(area * 3)) }, (_, index) => {
        const { x, y } = fall(index, 80, 90 + noise(index, 84) * 50, 40)
        return crystal(x, y, 18 + noise(index, 85) * 14, seconds * (noise(index, 86) - 0.5) * 1.6 + index)
      }).join(''),
      stroke: '#e0f2fe',
      strokeWidth: 2.6,
      opacity: 0.85,
    })
  }
  return shapes
}

const FIREWORK_COLOURS = ['#fbbf24', '#f472b6', '#c084fc', '#fef3c7', '#38bdf8'] as const
/** Seconds between bursts, the climb before one and how long it glows. */
const FIREWORK = { every: 0.55, climb: 0.5, life: 1.9 } as const

function fireworks(width: number, height: number, seconds: number): FestiveShape[] {
  const shapes: FestiveShape[] = []
  const reach = Math.min(width, height) * 0.3
  // The first bursts are already open when the graphic comes in.
  const first = Math.floor((seconds - FIREWORK.life) / FIREWORK.every)
  const last = Math.ceil((seconds + FIREWORK.climb) / FIREWORK.every)
  for (let index = first; index <= last; index++) {
    const n = index + 1000
    const age = seconds - (index + noise(n, 0) * 0.4) * FIREWORK.every
    if (age < -FIREWORK.climb || age >= FIREWORK.life) continue
    // Left and right take turns, so the text in the middle stays readable.
    const x = width * (index % 2 ? 0.7 + noise(n, 1) * 0.24 : 0.06 + noise(n, 1) * 0.24)
    const y = height * (0.07 + noise(n, 2) * (height > width ? 0.33 : 0.42))
    const colour = FIREWORK_COLOURS[wrap(index, FIREWORK_COLOURS.length)]!
    if (age < 0) {
      const t = 1 + age / FIREWORK.climb
      const at = y + (1 - t) ** 2 * height * 0.4
      shapes.push({ d: line(x, at, x, at + 70 * (1 - t) + 14), stroke: '#fde68a', strokeWidth: 4, opacity: 0.4 + t * 0.4 })
      continue
    }
    const radius = reach * (0.7 + noise(n, 3) * 0.45)
    const spread = (at: number) => 1 - Math.exp(-3.2 * Math.max(0, at))
    const rays = 30
    let trails = ''
    let sparks = ''
    for (let ray = 0; ray < rays; ray++) {
      const angle = ((ray + noise(n * 53 + ray, 4) * 0.6) / rays) * Math.PI * 2
      const length = radius * (ray % 3 === 0 ? 0.62 : 0.86 + noise(n * 53 + ray, 5) * 0.14)
      const point = (at: number) => [x + Math.cos(angle) * length * spread(at), y + Math.sin(angle) * length * spread(at) + 46 * Math.max(0, at) ** 2] as const
      const [hx, hy] = point(age)
      const [tx, ty] = point(age - 0.16 - age * 0.12)
      trails += line(tx, ty, hx, hy)
      sparks += circle(hx, hy, 3.4)
    }
    const fade = (1 - age / FIREWORK.life) ** 1.1
    shapes.push(
      // Stacked discs fade out towards the edge, like a glow.
      ...[0.18, 0.32, 0.46, 0.6, 0.74, 0.88].map(size => ({ d: circle(x, y, radius * size * spread(age * 2)), fill: colour, opacity: 0.035 * fade * fade })),
      { d: trails, stroke: colour, strokeWidth: 13, opacity: 0.22 * fade },
      { d: trails, stroke: colour, strokeWidth: 4, opacity: fade },
      { d: sparks, fill: '#ffffff', opacity: fade },
    )
    if (age < 0.18) shapes.push({ d: circle(x, y, 60 * (1 - age / 0.18) + 10), fill: '#ffffff', opacity: 0.8 * (1 - age / 0.18) })
  }
  return shapes
}

const CONFETTI_COLOURS = ['#fbbf24', '#fef3c7', '#c084fc', '#f472b6'] as const

function confetti(width: number, height: number, seconds: number, density: number, size: number, channel: number): FestiveShape[] {
  const count = Math.round(((width * height) / 1_000_000) * density)
  const paths = CONFETTI_COLOURS.map(() => '')
  for (let index = 0; index < count; index++) {
    const x = noise(index, channel) * width + Math.sin(seconds * 1.7 + index) * 34
    const y = wrap(noise(index, channel + 1) * (height + 80) + seconds * (130 + noise(index, channel + 2) * 130), height + 80) - 40
    const turn = seconds * (2 + noise(index, channel + 3) * 3) + index
    // Tumbling: the strip's height swings between its full size and its edge.
    const w = size * (0.7 + noise(index, channel + 4) * 0.6)
    const tall = w * 0.6 * Math.max(0.15, Math.abs(Math.cos(seconds * 5 + index * 1.3)))
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    const corner = (cx: number, cy: number) => `${px(x + cx * cos - cy * sin)} ${px(y + cx * sin + cy * cos)}`
    paths[index % paths.length] += `M${corner(-w / 2, -tall / 2)}L${corner(w / 2, -tall / 2)}L${corner(w / 2, tall / 2)}L${corner(-w / 2, tall / 2)}Z`
  }
  return paths.map((d, index) => ({ d, fill: CONFETTI_COLOURS[index], opacity: 0.9 }))
}

/**
 * Full-canvas scenery of a festive style. `back` belongs behind the content;
 * `front` is sparse enough to drift over it. Units are design units: the
 * canvas' short side is 1080.
 */
export function festiveScenery(theme: FestiveTheme, layer: 'back' | 'front', width: number, height: number, seconds: number): FestiveShape[] {
  if (theme === 'christmas') return snowfall(layer, width, height, seconds)
  return layer === 'back'
    ? [...fireworks(width, height, seconds), ...confetti(width, height, seconds, 18, 17, 20)]
    : confetti(width, height, seconds, 3, 28, 40)
}
