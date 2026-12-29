import type React from 'react'
import { createElement as h, Fragment } from 'react'
import { AbsoluteFill, Img, interpolate, random, Sequence, staticFile, useVideoConfig } from 'remotion'
import type { GraphicItem, ProjectAssetMap } from '../shared/video-project'
import type { LucideIconName } from '../shared/lucide-icons'
import { MOTION_ACCENTS, countUp, iconProp, listProp, parseGigRow, parseStatRow, parseTourRow, selectProp, textProp, type MotionTemplateKey } from '../shared/video-templates'
import { FESTIVE_TUNING, festiveThemeOf as themeOf, logoOrnaments, ruleOrnaments, topOrnaments, type LogoOrnamentKind } from '../shared/festive-art'
import { boltTransitionMid, clipRecapSlot, hypeTitlePerLine, waitForItTiming, yearChangeAt, yearIntroLocks, yearStatFrames, yearTourFrames, type WaitForItKey } from '../shared/template-sounds'
import { centredWidth, isTall, safeInsets } from '../shared/template-layout'
import { TEMPLATE_FPS, toProjectFrames } from '../shared/template-time'
import { fitLines, fitSize, textEms, wrapText } from '../shared/text-fit'
import { stagger } from './animation'
import { BRAND_LOGOS, type BrandLogo } from './brand-logo'
import { FestiveOrnaments, FestiveScenery, Hat, SnowDrifts, TextHat } from './festive'
import { BODY_FONT_FAMILY, DISPLAY_FONT_FAMILY } from './fonts'
import { LucideIcon } from './lucide-icon'
import { MediaFill } from './media'

// NightLight motion templates. Every template lays out on a virtual canvas
// whose short side is 1080px so the same design scales to any aspect ratio.
//
// All templates share one Electric look built from the real NightLight logo
// artwork. scripts/brand/extract-logo-layers.py cuts both logo files into
// layers (every letter, the bolt, the ring frame, the neon rules and the
// electric arcs) that stack back into the exact logo; templates build, strike
// and crackle with those layers. Custom text gets the logo's white-to-violet
// gradient and sits between the logo's own neon rules.

export type TemplateRenderProps = {
  /** The item with its duration in template frames. */
  item: GraphicItem
  /** Template frame (30 fps clock, see template-time.ts) relative to the item start; may be fractional. */
  frame: number
  /** Virtual canvas size (short side = 1080). */
  width: number
  height: number
  assets: ProjectAssetMap
}

type Colors = (typeof MOTION_ACCENTS)[keyof typeof MOTION_ACCENTS]

const display: React.CSSProperties = {
  fontFamily: DISPLAY_FONT_FAMILY,
  fontWeight: 900,
  fontStyle: 'italic',
  textTransform: 'uppercase',
  color: '#fff',
}

const body: React.CSSProperties = {
  fontFamily: BODY_FONT_FAMILY,
  color: '#fff',
}

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

function colorsFor(item: GraphicItem): Colors {
  return MOTION_ACCENTS[item.accent] || MOTION_ACCENTS['neon-purple']
}

function glow(colors: Colors, size = 34) {
  return `0 0 ${size}px ${colors.glow}cc, 0 18px 50px rgba(0,0,0,.65)`
}

function iconOf(item: GraphicItem, key: string) {
  return iconProp(item.templateKey, item.templateProps, key)
}

/** CTA text followed by its icon; a typed trailing arrow makes way for the icon. */
function ctaLabel(text: string, icon: LucideIconName | null) {
  if (!icon) return text
  return h(
    Fragment,
    null,
    text.replace(/\s*(?:->|[→>])$/, ''),
    h(LucideIcon, { name: icon, style: { marginLeft: '0.3em', verticalAlign: '-0.12em' } }),
  )
}

// ── Hierarchy ───────────────────────────────────────────────────────────────
//
// Every template ranks its text on the same four levels so they read alike:
//   1 hero     the one thing to get in a second: gradient type between the
//              logo's neon rules (bandText), or the date in the ring badge
//   2 facts    what / when / where: white display type at TYPE.fact, in an
//              InfoPanel or as a LeadIn line
//   3 support  presenter line, source, handle, counters: Kicker, TYPE.support
//   action     the CTA: a Pill, never more than one, always at the bottom
// Text is read on a phone, where 1080 units are about 390 points wide: nothing
// goes below TYPE.support unless a long text has to shrink to fit.
// The logo's bolt strikes once per screen, so it never competes with the hero.

const TYPE = { fact: 44, lead: 54, support: 38, cta: 40 } as const

// ── Logo building blocks ────────────────────────────────────────────────────

const EMBLEM_LETTERS = ['n1', 'i1', 'g1', 'h1', 't1', 'l2', 'i2', 'g2', 'h2', 't2'] as const
const WORDMARK_LETTERS = ['n', 'i', 'g', 'h', 't', 'l', 'i2', 'g2', 'h2', 't2'] as const
/** Ring centre and inner radius on the emblem canvas. */
const EMBLEM_RING = { x: 581, y: 552, radius: 380 }
/** Letter band of the wordmark: centre, size and tilt of the space between its rules. */
const WORDMARK_BAND = { x: 930, y: 348, width: 1260, height: 216, rotate: -6.2 }
/** Vertical span of the wordmark rules, used to crop the rule frame. */
const WORDMARK_RULES = { top: 95, bottom: 605 }
/** Dominant hue of the logo artwork. */
const LOGO_HUE = 268
/** Text and panels lean with the logo. */
const TILT = `rotate(${WORDMARK_BAND.rotate}deg)`

/**
 * Logo-style type: white at the top fading into the accent at the bottom.
 * `deep` starts in the accent instead, for alternating lines.
 */
function gradientText(colors: Colors, glowSize = 22, deep = false): React.CSSProperties {
  return {
    ...display,
    color: 'transparent',
    backgroundImage: deep
      ? `linear-gradient(180deg, ${colors.soft} 12%, ${colors.accent} 55%, ${colors.glow} 88%)`
      : `linear-gradient(180deg, #ffffff 12%, ${colors.soft} 44%, ${colors.accent} 88%)`,
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    // The gradient only paints inside the box, while slanted letters lean out of it and
    // accents rise above it: pad the box, and take most of that back as margin.
    padding: '0.18em 0.26em',
    margin: '-0.18em',
    filter: `drop-shadow(0 0 ${glowSize}px ${colors.glow}) drop-shadow(0 12px 30px rgba(0,0,0,.7))`,
  }
}

function hueOf(hex: string) {
  const [r, g, b] = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const delta = max - Math.min(r, g, b)
  if (!delta) return LOGO_HUE
  const hue = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4
  return (hue * 60 + 360) % 360
}

/** Shifts the violet artwork towards the chosen accent; the logo's own violet stays untouched. */
function artTint(colors: Colors) {
  if (colors === MOTION_ACCENTS.mono) return 'grayscale(1) brightness(1.15)'
  const shift = ((hueOf(colors.accent) - LOGO_HUE + 540) % 360) - 180
  if (Math.abs(shift) < 12) return undefined
  const theme = themeOf(colors)
  return `hue-rotate(${Math.round(shift)}deg)${theme ? ` brightness(${FESTIVE_TUNING[theme].artBrightness})` : ''}`
}

/** 0→1 over `length` frames starting at `start`. */
function reveal(frame: number, start: number, length = 10) {
  return stagger(frame - start, 0, 0, length)
}

/** Neon-tube flicker once a light has switched on. */
function flicker(frame: number, seed: string, from: number) {
  if (frame < from) return 0
  const roll = random(`${seed}-${Math.floor(frame / 2)}`)
  return roll > 0.3 ? 1 : roll > 0.12 ? 0.45 : 0
}

/** Arcs in a complete logo: they never go dark, or the gap they leave in its glow would show. */
function steadyArcs(frame: number, seed: string, from: number) {
  return frame < from ? 0 : Math.max(0.7, flicker(frame, seed, from))
}

/**
 * Something hitting its place: overshoot, then a bright flash that settles.
 * `base` transforms and filters are kept underneath the hit.
 */
function slam(t: number, from = 1.5, base: React.CSSProperties = {}): React.CSSProperties {
  return {
    ...base,
    opacity: Math.min(1, t * 1.6),
    transform: [base.transform, `scale(${interpolate(t, [0, 1], [from, 1])})`].filter(Boolean).join(' '),
    filter: [t < 1 ? `brightness(${1 + (1 - t) * 1.8})` : '', base.filter].filter(Boolean).join(' ') || undefined,
  }
}

/** Wipes text in from the left with a soft edge, leaving room for its glow and shadow on every side. */
const SoftWipe: React.FC<{ progress: number, children?: React.ReactNode }> = ({ progress, children }) => {
  const edge = progress * 125
  const mask = progress < 1 ? `linear-gradient(98deg, #000 ${edge - 25}%, transparent ${edge}%)` : undefined
  return h('div', { style: { flexShrink: 0, padding: 100, margin: -100, WebkitMaskImage: mask, maskImage: mask } }, children)
}

function ringMask(t: number): React.CSSProperties {
  if (t >= 1) return {}
  const mask = `conic-gradient(from -150deg, #000 ${t * 360}deg, transparent ${t * 360}deg)`
  return { WebkitMaskImage: mask, maskImage: mask }
}

type LayerStyle = (layer: string) => React.CSSProperties | null

/** Layer filter that shows a single layer of a logo. */
const only = (keep: string): LayerStyle => name => (name === keep ? {} : null)

/** The logo rebuilt from its layers. `layer` styles each layer; returning null hides it. */
const LogoArt: React.FC<{
  logo: BrandLogo
  width: number
  colors: Colors
  layer?: LayerStyle
  style?: React.CSSProperties
  /** Draw the versions with soft edges, for layers shown without the rest of the logo. */
  solo?: boolean
  /** Parts of the logo that carry holiday ornaments in a festive style, appearing at `from`. */
  ornaments?: { kind: LogoOrnamentKind, frame: number, from: number }
}> = ({ logo, width, colors, layer, style, solo, ornaments }) => {
  const spec = BRAND_LOGOS[logo]
  const scale = width / spec.width
  const theme = themeOf(colors)
  const art = h(
    'div',
    { style: { position: 'relative', width, height: spec.height * scale, filter: artTint(colors), ...(theme ? undefined : style) } },
    Object.entries(spec.layers).map(([name, [x, y, w, hh]]) => {
      const extra = layer ? layer(name) : {}
      if (extra === null) return null
      return h(Img, {
        key: name,
        src: staticFile(`brand/logo/${logo}-${name}${solo ? '-solo' : ''}.webp`),
        style: { position: 'absolute', left: x * scale, top: y * scale, width: w * scale, height: hh * scale, maxWidth: 'none', ...extra },
      })
    }),
  )
  if (!theme) return art
  // Outside the tinted box, so the ornaments keep their own colours.
  return h(
    'div',
    { style: { position: 'relative', width, height: spec.height * scale, ...style } },
    art,
    ornaments
      ? h(FestiveOrnaments, { art: logoOrnaments(theme, ornaments.kind, ornaments.frame / TEMPLATE_FPS), scale, style: { opacity: reveal(ornaments.frame, ornaments.from, 8) } })
      : null,
  )
}

/** The logo's electric arcs on their own, centred on the parent and crackling. */
const ArcBurst: React.FC<{
  colors: Colors
  width: number
  opacity: number
  logo?: BrandLogo
}> = ({ colors, width, opacity, logo = 'wordmark' }) =>
  h(
    AbsoluteFill,
    { style: { alignItems: 'center', justifyContent: 'center', opacity, pointerEvents: 'none' } },
    h(LogoArt, { logo, width, colors, solo: true, layer: only('arcs'), style: { position: 'absolute' } }),
  )

/**
 * The wordmark's own neon rules (plus its bolt and arcs when asked) with custom
 * content in the letter band between them. Cropped to the rules for layout;
 * the bolt and arcs spill over.
 */
const RuleFrame: React.FC<{
  colors: Colors
  width: number
  frame: number
  start?: number
  seed: string
  bolt?: boolean
  arcs?: boolean
  content: (band: { width: number, height: number }) => React.ReactNode
}> = ({ colors, width, frame, start = 0, seed, bolt = true, arcs = true, content }) => {
  const scale = width / BRAND_LOGOS.wordmark.width
  const top = reveal(frame, start, 12)
  const bottom = reveal(frame, start + 2, 12)
  const strike = reveal(frame, start + 12, 6)
  const band = { width: WORDMARK_BAND.width * scale, height: WORDMARK_BAND.height * scale }
  return h(
    'div',
    { style: { position: 'relative', width, height: (WORDMARK_RULES.bottom - WORDMARK_RULES.top) * scale } },
    h(LogoArt, {
      logo: 'wordmark',
      width,
      colors,
      solo: true,
      style: { position: 'absolute', left: 0, top: -WORDMARK_RULES.top * scale },
      ornaments: { kind: 'wordmark-rules', frame, from: start + 12 },
      layer: (name) => {
        if (name === 'rule-top') return { clipPath: `inset(-20% ${(1 - top) * 100}% -20% 0)` }
        if (name === 'rule-bottom') return { clipPath: `inset(-20% 0 -20% ${(1 - bottom) * 100}%)` }
        if (name === 'bolt' && bolt) return { ...slam(strike, 1.8), opacity: strike * (frame >= start + 18 ? Math.max(0.55, flicker(frame, `${seed}-bolt`, 0)) : 1) }
        if (name === 'arcs' && arcs) return { opacity: flicker(frame, `${seed}-arcs`, start + 14) }
        return null
      },
    }),
    h(
      'div',
      {
        style: {
          position: 'absolute',
          left: (WORDMARK_BAND.x - WORDMARK_BAND.width / 2) * scale,
          top: (WORDMARK_BAND.y - WORDMARK_RULES.top - WORDMARK_BAND.height / 2) * scale,
          width: band.width,
          height: band.height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transform: TILT,
        },
      },
      content(band),
    ),
  )
}

/** Room in em that slanted gradient text takes besides its letters: its padding and the lean of the last letter. */
const LEAN = 0.3

/** How far band text may run past the letter band on both sides together; the rules are longer than the band. */
const BAND_OVERHANG = 1.08

function bandSize(band: { width: number, height: number }, text: string) {
  return fitSize(text, band.width * BAND_OVERHANG, band.height * 0.86, { extra: LEAN })
}

/** Width of a rule frame starting at `left` whose band text ends at the right inset; its neon may run past. */
function ruleFrameWidth(left: number, right: number, max: number) {
  const bandEnd = (WORDMARK_BAND.x + (WORDMARK_BAND.width * BAND_OVERHANG) / 2) / BRAND_LOGOS.wordmark.width
  return Math.min(max, (right - left) / bandEnd)
}

/**
 * A soft dark patch behind the (positioned) parent's text, for templates that
 * leave the footage undimmed: light or busy shots would swallow the text.
 */
const TextShade: React.FC<{ opacity: number }> = ({ opacity }) =>
  h('div', {
    style: {
      position: 'absolute',
      inset: '-60% -22%',
      background: 'radial-gradient(closest-side, rgba(5,3,10,.7) 0%, rgba(5,3,10,.62) 35%, rgba(5,3,10,.34) 62%, rgba(5,3,10,.1) 84%, transparent 100%)',
      transform: TILT,
      opacity,
    },
  })

/** Custom text sized to fill a rule-frame band. */
function bandText(colors: Colors, band: { width: number, height: number }, text: string, reveal01: number): React.ReactNode {
  return h(
    SoftWipe,
    { progress: reveal01 },
    h(
      'div',
      {
        style: {
          ...gradientText(colors, Math.max(10, band.height * 0.14)),
          fontSize: bandSize(band, text),
          lineHeight: 1,
          letterSpacing: -2,
          whiteSpace: 'nowrap',
          transform: 'skewX(-8deg)',
        },
      },
      text,
    ),
  )
}

/** The wordmark's bottom neon rule on its own, wiping in from the left. */
const NeonRule: React.FC<{
  colors: Colors
  width: number
  progress: number
  style?: React.CSSProperties
}> = ({ colors, width, progress, style }) => {
  const [, , w, hh] = BRAND_LOGOS.wordmark.layers['rule-bottom']
  return h(Img, {
    src: staticFile('brand/logo/wordmark-rule-bottom-solo.webp'),
    style: {
      display: 'block',
      width,
      height: (width * hh) / w,
      maxWidth: 'none',
      filter: artTint(colors),
      clipPath: `inset(-20% ${(1 - progress) * 100}% -20% 0)`,
      ...style,
    },
  })
}

/** The emblem's ring (with its bolt and arcs) as a badge around custom content. */
const RingBadge: React.FC<{
  colors: Colors
  width: number
  frame: number
  start: number
  seed: string
  /** Strike the emblem's bolt; off when another bolt already strikes on screen. */
  bolt?: boolean
  children?: React.ReactNode
}> = ({ colors, width, frame, start, seed, bolt = true, children }) => {
  const scale = width / BRAND_LOGOS.emblem.width
  const ring = reveal(frame, start, 18)
  return h(
    'div',
    { style: { position: 'relative', width, height: BRAND_LOGOS.emblem.height * scale } },
    h(
      'div',
      {
        style: {
          position: 'absolute',
          left: (EMBLEM_RING.x - EMBLEM_RING.radius) * scale,
          top: (EMBLEM_RING.y - EMBLEM_RING.radius) * scale,
          width: EMBLEM_RING.radius * 2 * scale,
          height: EMBLEM_RING.radius * 2 * scale,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        },
      },
      children,
    ),
    h(LogoArt, {
      logo: 'emblem',
      width,
      colors,
      solo: true,
      style: { position: 'absolute', left: 0, top: 0 },
      ornaments: { kind: 'emblem-ring', frame, from: start + 16 },
      layer: (name) => {
        if (name === 'frame') return ringMask(ring)
        if (name === 'bolt') return bolt ? slam(reveal(frame, start + 14, 6), 1.8) : null
        if (name === 'arcs') return { opacity: flicker(frame, `${seed}-arcs`, start + 18) }
        return null
      },
    }),
  )
}

/** The full wordmark, letters slamming in `step` frames apart, then the bolt. */
const WordmarkBuild: React.FC<{
  colors: Colors
  width: number
  frame: number
  start: number
  seed: string
  step?: number
}> = ({ colors, width, frame, start, seed, step = 2 }) => {
  const boltAt = start + 4 + WORDMARK_LETTERS.length * step
  return h(LogoArt, {
    logo: 'wordmark',
    width,
    colors,
    ornaments: { kind: 'wordmark', frame, from: start + 12 },
    layer: (name) => {
      if (name === 'rule-top') return { clipPath: `inset(-20% ${(1 - reveal(frame, start, 12)) * 100}% -20% 0)` }
      if (name === 'rule-bottom') return { clipPath: `inset(-20% 0 -20% ${(1 - reveal(frame, start + 2, 12)) * 100}%)` }
      if (name === 'bolt') return slam(reveal(frame, boltAt, 6), 1.8)
      if (name === 'arcs') return { opacity: steadyArcs(frame, `${seed}-arcs`, boltAt + 2) }
      const index = WORDMARK_LETTERS.indexOf(name as typeof WORDMARK_LETTERS[number])
      return slam(reveal(frame, start + 4 + index * step, 8))
    },
  })
}

/** The full emblem: the ring draws, letters slam in `step` frames apart, then the bolt. */
const EmblemBuild: React.FC<{
  colors: Colors
  width: number
  frame: number
  start?: number
  seed: string
  step?: number
}> = ({ colors, width, frame, start = 0, seed, step = 1 }) => {
  const ring = reveal(frame, start, 16)
  const boltAt = start + 8 + EMBLEM_LETTERS.length * step
  return h(LogoArt, {
    logo: 'emblem',
    width,
    colors,
    ornaments: { kind: 'emblem', frame, from: start + 14 },
    layer: (name) => {
      if (name === 'frame') return ringMask(ring)
      if (name === 'bolt') return slam(reveal(frame, boltAt, 6), 1.8)
      if (name === 'arcs') return { opacity: steadyArcs(frame, `${seed}-arcs`, boltAt + 2) }
      const index = EMBLEM_LETTERS.indexOf(name as typeof EMBLEM_LETTERS[number])
      return slam(reveal(frame, start + 4 + index * step, 8))
    },
  })
}

/** Dark glass panel with a neon edge, skewed like the logo's type. */
const NeonPanel: React.FC<{
  colors: Colors
  /** Horizontal skew in degrees; 0 gives a straight box. */
  skew?: number
  style?: React.CSSProperties
  children?: React.ReactNode
}> = ({ colors, skew = -12, style, children }) =>
  h(
    'div',
    {
      style: {
        position: 'relative',
        padding: '18px 42px',
        background: 'rgba(6,4,10,.84)',
        border: `2px solid ${colors.accent}aa`,
        boxShadow: `0 0 36px ${colors.glow}55, inset 0 0 22px ${colors.glow}33`,
        transform: skew ? `skewX(${skew}deg)` : undefined,
        ...style,
      },
    },
    skew ? h('div', { style: { transform: `skewX(${-skew}deg)` } }, children) : children,
    themeOf(colors) === 'christmas' ? h(SnowDrifts) : null,
  )

/** A neon-tube edge for a box: it switches on at `from` and then flickers. */
function electricEdge(colors: Colors, frame: number, seed: string, from: number): React.CSSProperties {
  const on = frame < from ? 0 : Math.max(0.6, flicker(frame, seed, from))
  return {
    border: `3px solid ${colors.soft}`,
    boxShadow: [
      `0 0 0 ${5 * on}px ${colors.accent}`,
      `0 0 ${26 * on}px ${6 * on}px ${colors.glow}`,
      `0 0 ${90 * on}px ${16 * on}px ${colors.glow}99`,
      `inset 0 0 ${26 * on}px ${colors.accent}66`,
    ].join(', '),
  }
}

/** The logo's arcs crackling around the edges of the (positioned) parent box. */
const EdgeArcs: React.FC<{
  colors: Colors
  frame: number
  seed: string
  from: number
}> = ({ colors, frame, seed, from }) =>
  h(
    Fragment,
    null,
    [0, 180].map(turn =>
      h(Img, {
        key: turn,
        src: staticFile('brand/logo/emblem-arcs-solo.webp'),
        style: {
          position: 'absolute',
          left: '-14%',
          top: '-12%',
          width: '128%',
          height: '124%',
          maxWidth: 'none',
          filter: artTint(colors),
          transform: `rotate(${turn}deg)`,
          opacity: flicker(frame, `${seed}-${turn}`, from),
        },
      }),
    ),
  )

/** Skewed call-to-action tag in the logo's violet. The only element styled as a button. */
const Pill: React.FC<{
  colors: Colors
  children?: React.ReactNode
  style?: React.CSSProperties
}> = ({ colors, children, style }) => {
  const theme = themeOf(colors)
  return h(
    'div',
    {
      style: {
        ...display,
        position: 'relative',
        display: 'inline-block',
        padding: '18px 52px',
        background: `linear-gradient(90deg, ${colors.glow}, ${colors.accent})`,
        transform: 'skewX(-12deg) rotate(-3deg)',
        fontSize: TYPE.cta,
        letterSpacing: 2,
        color: theme ? FESTIVE_TUNING[theme].buttonInk : '#fff',
        boxShadow: `0 0 30px ${colors.glow}aa`,
        ...style,
      },
    },
    children,
    theme === 'christmas' ? h(SnowDrifts, { scale: 0.75 }) : null,
  )
}

/** Letter spacing of support text in em. */
const KICKER_SPACING = 0.14

/** Size at which a support line fits `room` on one line; very long lines wrap instead of getting tiny. */
function kickerSize(text: string, room: number) {
  return Math.max(TYPE.support * 0.8, fitSize(text, room, TYPE.support, { font: 'body', spacing: KICKER_SPACING }))
}

/** Support text (level 3): small, letter-spaced, in the soft accent. */
const Kicker: React.FC<{
  colors: Colors
  size?: number
  style?: React.CSSProperties
  children?: React.ReactNode
}> = ({ colors, size = TYPE.support, style, children }) =>
  h('div', { style: { ...body, fontSize: size, fontWeight: 800, letterSpacing: size * KICKER_SPACING, color: colors.soft, textShadow: `0 0 16px ${colors.glow}`, ...style } }, children)

const EqBars: React.FC<{
  colors: Colors
  frame: number
}> = ({ colors, frame }) =>
  h(
    'div',
    { style: { display: 'flex', alignItems: 'flex-end', gap: 6, height: 38 } },
    Array.from({ length: 5 }, (_, index) =>
      h('div', {
        key: index,
        style: {
          width: 9,
          height: 8 + Math.abs(Math.sin(frame / (3 + index * 0.7) + index * 1.7)) * 30,
          borderRadius: 3,
          background: `linear-gradient(180deg, #fff, ${colors.accent})`,
          boxShadow: `0 0 10px ${colors.glow}`,
        },
      }),
    ),
  )

/** The wordmark once, small, with the presenter line: the header of every announcement. */
const LogoHeader: React.FC<{
  colors: Colors
  width: number
  frame: number
  seed: string
  align?: 'center' | 'flex-start'
}> = ({ colors, width, frame, seed, align = 'center' }) =>
  h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', alignItems: align } },
    h(WordmarkBuild, { colors, width, frame, start: 0, seed, step: 1 }),
    h(Kicker, { colors, style: { marginTop: -6, opacity: reveal(frame, 16, 10) } }, 'PRESENTEERT'),
  )

/** Level 2 line above the hero: white display type that slams in on the beat. */
const LeadIn: React.FC<{
  colors: Colors
  frame: number
  start: number
  size?: number
  /** Width the line has to fit in. */
  room: number
  text: string
}> = ({ colors, frame, start, size = TYPE.lead, room, text }) =>
  h(
    'div',
    {
      style: slam(reveal(frame, start, 8), 1.3, {
        ...display,
        maxWidth: room,
        fontSize: Math.max(size * 0.7, fitSize(text, room, size, { spacing: 0.04, extra: LEAN })),
        lineHeight: 1,
        letterSpacing: 2,
        textAlign: 'center',
        textShadow: glow(colors, 26),
        transform: `${TILT} skewX(-8deg)`,
      }),
    },
    text,
  )

type InfoRowData = { key: string, icon: LucideIconName | null, text: string, detail?: string }

/** Level 2 facts (time, place, ...) as icon + white text rows in a neon panel. */
const InfoPanel: React.FC<{
  colors: Colors
  frame: number
  start: number
  rows: InfoRowData[]
  /** Widest the whole panel may get. */
  room: number
}> = ({ colors, frame, start, rows, room }) => {
  // Keep the text column aligned when only some rows have an icon.
  const withIcons = rows.some(row => row.icon)
  // What is left next to the padding, the icons and the slant of the box.
  const textRoom = room - 130 - (withIcons ? 66 : 0)
  return h(
    NeonPanel,
    { colors, style: { padding: '26px 48px', minWidth: Math.min(560, room), maxWidth: room, opacity: reveal(frame, start, 10) } },
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', gap: 20 } },
      rows.map((row, index) => {
        const t = reveal(frame, start + 2 + index * 3, 10)
        return h(
          'div',
          { key: row.key, style: { display: 'flex', gap: 22, alignItems: 'center', opacity: t, transform: `translateX(${(1 - t) * -40}px)` } },
          withIcons
            ? h('span', { style: { display: 'flex', justifyContent: 'center', width: 44, flexShrink: 0, color: colors.soft, filter: `drop-shadow(0 0 10px ${colors.glow})` } }, row.icon ? h(LucideIcon, { name: row.icon, size: TYPE.fact }) : null)
            : null,
          h(
            'div',
            null,
            h('div', { style: { ...display, fontStyle: 'normal', fontSize: Math.max(TYPE.support * 0.85, fitSize(row.text, textRoom, TYPE.fact)), lineHeight: 1.1, whiteSpace: 'pre-line' } }, row.text),
            row.detail ? h(Kicker, { colors, size: kickerSize(row.detail, textRoom), style: { marginTop: 6 } }, row.detail) : null,
          ),
        )
      }),
    ),
  )
}

/** The template's single action: a Pill that slams in. */
const CtaButton: React.FC<{
  colors: Colors
  frame: number
  start: number
  icon: LucideIconName | null
  label: string
}> = ({ colors, frame, start, icon, label }) =>
  h(
    'div',
    { style: { opacity: reveal(frame, start, 10), transform: `scale(${interpolate(reveal(frame, start, 10), [0, 1], [1.4, 1])})` } },
    h(Pill, { colors }, ctaLabel(label, icon)),
  )

// ── Templates ───────────────────────────────────────────────────────────────
//
// Each template's hit moments (slams, bolt strikes, flashes, cuts) have sound
// cues in shared/template-sounds.ts at the same frames; move them together.

const GigAnnouncement: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const props = item.templateProps
  const headline = textProp(props, 'headline')
  const date = textProp(props, 'date')
  const cta = textProp(props, 'cta')
  const location = textProp(props, 'location')
  const facts: InfoRowData[] = [
    { key: 'time', icon: iconOf(item, 'timeIcon'), text: textProp(props, 'time') },
    { key: 'venue', icon: iconOf(item, 'venueIcon'), text: textProp(props, 'venue') || location, detail: textProp(props, 'venue') ? location : '' },
  ].filter(row => row.text)
  const landscape = width > height
  const safe = safeInsets(width, height)
  const room = landscape ? 860 : centredWidth(width, height)
  // Square canvases get a tighter stack so the CTA keeps clear of the edge.
  const k = !landscape && height < 1400 ? 0.8 : 1
  const heroAt = 12
  const title = h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 } },
    headline ? h(LeadIn, { colors, frame, start: 8, size: TYPE.lead * k, room, text: headline }) : null,
    date
      ? h(RuleFrame, { colors, width: Math.min(width - 60, landscape ? 900 : 1040) * (landscape ? 1 : Math.max(k, 0.9)), frame, start: heroAt, bolt: false, seed: `gig-hero-${item.id}`, content: band => bandText(colors, band, date, reveal(frame, heroAt + 4, 12)) })
      : null,
  )
  const header = h(LogoHeader, { colors, width: (landscape ? 440 : 480) * k, frame, seed: `gig-mark-${item.id}` })
  const bottom = h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 30, transform: k < 1 ? `scale(${k})` : undefined, transformOrigin: 'bottom center' } },
    facts.length ? h(InfoPanel, { colors, frame, start: 26, rows: facts, room: Math.min(room, 860) }) : null,
    cta ? h(CtaButton, { colors, frame, start: 38, icon: iconOf(item, 'ctaIcon'), label: cta }) : null,
  )
  if (landscape) {
    return h(
      AbsoluteFill,
      { style: { padding: '70px 110px', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 60 } },
      h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 40 } }, header, title),
      bottom,
    )
  }
  return h(
    AbsoluteFill,
    { style: { padding: k < 1 ? '40px 40px 70px' : `${safe.top}px 40px ${safe.bottom}px`, alignItems: 'center' } },
    header,
    // Hero, facts and CTA read as one group in the space below the logo.
    h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: k < 1 ? 40 : 70 } }, title, bottom),
  )
}

const RecapIntro: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const theme = themeOf(colors)
  const props = item.templateProps
  const headline = textProp(props, 'headline')
  const room = Math.min(centredWidth(width, height), 1300)
  const { lines, size: headlineSize } = fitLines(headline, room, 200, 3, { extra: LEAN })
  const kicker = textProp(props, 'kicker')
  const meta = textProp(props, 'meta')
  const hit = reveal(frame, 4, 8)
  // RGB-split glitch on the beat, in the logo's colours.
  const split = interpolate(frame % 24, [0, 3, 6], [10, 0, 0], { extrapolateRight: 'clamp' })
  return h(
    AbsoluteFill,
    { style: { alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 80, gap: 30 } },
    kicker ? h(Kicker, { colors, size: kickerSize(kicker, room), style: { opacity: reveal(frame, 0, 8) } }, kicker) : null,
    h(
      'div',
      { style: { position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', transform: TILT } },
      h(ArcBurst, { colors, width: Math.min(width * 1.05, 1500), opacity: flicker(frame, `recap-arcs-${item.id}`, 12) }),
      h(
        'div',
        {
          style: slam(hit, 1.6, {
            ...gradientText(colors, 30),
            position: 'relative',
            fontSize: headlineSize,
            lineHeight: 0.9,
            letterSpacing: -6,
            whiteSpace: 'pre',
            transform: 'skewX(-8deg)',
            filter: `drop-shadow(${split}px 0 0 ${colors.glow}) drop-shadow(${-split}px 0 0 ${colors.soft}) drop-shadow(0 0 30px ${colors.glow}) drop-shadow(0 12px 30px rgba(0,0,0,.7))`,
          }),
        },
        theme && headline ? h(TextHat, { theme, fontSize: headlineSize }) : null,
        lines.join('\n'),
      ),
      theme
        ? h(
            'div',
            { style: { position: 'relative', width: 620 } },
            h(FestiveOrnaments, { art: ruleOrnaments(theme, 620, frame / TEMPLATE_FPS), style: { top: -20, opacity: reveal(frame, 22, 8) } }),
          )
        : null,
      h(NeonRule, { colors, width: 620, progress: reveal(frame, 12, 14), style: { marginTop: -20 } }),
    ),
    meta
      ? h('div', { style: { ...display, fontStyle: 'normal', maxWidth: room, fontSize: Math.max(TYPE.support * 0.85, fitSize(meta, room, TYPE.fact)), textShadow: glow(colors, 26), transform: TILT, opacity: reveal(frame, 18, 10) } }, meta)
      : null,
  )
}


// Stars are drawn as SVG: the star glyph is missing from Archivo and from the
// render container's system fonts, so text stars exported as empty boxes.
const STAR_PATH = 'M12 2.5l2.95 6.1 6.7.9-4.9 4.65 1.2 6.65L12 17.6l-5.95 3.2 1.2-6.65-4.9-4.65 6.7-.9z'

/** `★★☆` style text (or a bare number) → filled flags, max 5. */
function parseStars(rating: string): boolean[] {
  const filled = [...rating].filter(char => char === '★' || char === '⭐').length
  const empty = [...rating].filter(char => char === '☆').length
  if (filled + empty > 0) return [...Array(Math.min(5, filled + empty))].map((_, index) => index < filled)
  const number = Number.parseInt(rating, 10)
  return Number.isFinite(number) && number > 0 ? [...Array(5)].map((_, index) => index < Math.min(5, number)) : []
}

const ReviewQuote: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const theme = themeOf(colors)
  const stars = parseStars(textProp(item.templateProps, 'rating') ?? '')
  const quote = textProp(item.templateProps, 'quote')
  const source = textProp(item.templateProps, 'source')
  const safe = safeInsets(width, height)
  const landscape = width > height
  const contentWidth = Math.min(centredWidth(width, height), landscape ? 1100 : 900)
  const quoteSize = landscape ? 52 : isTall(width, height) ? 62 : 54
  const ratingWidth = Math.min(contentWidth * .5, 460)

  return h(
    AbsoluteFill,
    {
      style: {
        padding: `${safe.top}px 0 ${safe.bottom}px`,
        alignItems: 'center',
        justifyContent: 'center',
      },
    },
    h(ArcBurst, {
      colors,
      width: Math.max(width, height) * 1.02,
      opacity: flicker(frame, `review-arcs-${item.id}`, 14) * .45,
    }),
    theme ? h(FestiveOrnaments, { art: topOrnaments(theme, width, height, frame / TEMPLATE_FPS) }) : null,
    h(
      'div',
      {
        style: {
          width: contentWidth,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          transform: TILT,
        },
      },
      stars.length
        ? h(
            'div',
            {
              style: {
                display: 'flex',
                gap: 14,
                color: colors.soft,
                filter: `drop-shadow(0 0 14px ${colors.glow})`,
                opacity: reveal(frame, 4, 10),
              },
            },
            stars.map((filled, index) =>
              h(
                'svg',
                { key: index, width: 48, height: 48, viewBox: '0 0 24 24', style: { display: 'block' } },
                h('path', {
                  d: STAR_PATH,
                  fill: filled ? 'currentColor' : 'none',
                  stroke: 'currentColor',
                  strokeWidth: 1.6,
                  strokeLinejoin: 'round',
                }),
              ),
            ),
          )
        : null,
      h(NeonRule, { colors, width: ratingWidth, progress: reveal(frame, 8, 14), style: { marginTop: 14 } }),
      quote
        ? h(
            'div',
            {
              style: {
                ...body,
                marginTop: 40,
                maxWidth: contentWidth,
                color: '#fff',
                fontSize: quoteSize,
                fontWeight: 800,
                lineHeight: 1.14,
                textShadow: '0 12px 38px rgba(0,0,0,.78)',
                opacity: reveal(frame, 16, 14),
                transform: `translateY(${interpolate(reveal(frame, 16, 14), [0, 1], [34, 0])}px)`,
              },
            },
            '“',
            quote,
            '”',
          )
        : null,
      source
        ? h(
            Kicker,
            {
              colors,
              size: kickerSize(source.toUpperCase(), contentWidth),
              style: {
                marginTop: 42,
                maxWidth: contentWidth,
                lineHeight: 1.35,
                opacity: reveal(frame, 28, 10),
              },
            },
            source.toUpperCase(),
          )
        : null,
    ),
  )
}

const UpcomingGigs: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const props = item.templateProps
  const gigs = listProp(props, 'gigs')
    .map(parseGigRow)
    .filter(gig => gig.date || gig.title)
    .slice(0, 6)
  const landscape = width > height
  const safe = safeInsets(width, height)
  const headline = textProp(props, 'headline')
  const cta = textProp(props, 'cta')
  const listAt = 16
  const header = h(
    'div',
    { key: 'header', style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 } },
    h(RuleFrame, { colors, width: landscape ? 760 : Math.min(width - 60, 900), frame, seed: `gigs-rules-${item.id}`, content: band => bandText(colors, band, headline, reveal(frame, 4, 12)) }),
    textProp(props, 'kicker') ? h(Kicker, { colors, style: { transform: TILT, opacity: reveal(frame, 12, 10) } }, textProp(props, 'kicker')) : null,
  )
  const dateIcon = iconOf(item, 'dateIcon')
  const timeIcon = iconOf(item, 'timeIcon')
  const placeIcon = iconOf(item, 'placeIcon')
  // Instagram's buttons sit on the right, so the whole column moves with the safe area.
  const tall = isTall(width, height)
  const padding = tall ? safe : { top: safe.top - 60, bottom: safe.bottom, left: 70, right: 70 }
  const listWidth = landscape ? 860 : Math.min(900, width - padding.left - padding.right)
  const dateColumn = dateIcon ? 250 : 205
  // Six gigs or long names first take the air between the rows; only then does the text shrink.
  const listSpace = (landscape ? height - 160 : height - padding.top - padding.bottom - 460) - 26
  const textHeight = (scale: number) => gigs.reduce((sum, gig) => {
    const titleRoom = listWidth - (80 + dateColumn + 24) * scale
    const lines = wrapText(gig.title, titleRoom, TYPE.fact * scale, { font: 'body' }).length
    return sum + (lines * TYPE.fact * 1.1 + (gig.time || gig.place ? 10 + TYPE.support * 1.2 : 0)) * scale
  }, 0)
  const MIN_ROW_PADDING = 12
  let k = 1
  while (k > 0.5 && textHeight(k) + gigs.length * 2 * MIN_ROW_PADDING * k > listSpace) k -= 0.02
  const rowPadding = Math.max(MIN_ROW_PADDING, Math.min(30, (listSpace - textHeight(k)) / Math.max(1, gigs.length * 2) / k))
  const dateSize = 42 * k
  const iconStyle = (size: number): React.CSSProperties => ({ display: 'flex', flexShrink: 0, color: colors.soft, filter: `drop-shadow(0 0 8px ${colors.glow})`, fontSize: size })
  // A straight card, so long lists keep their icons inside, with the electric edge.
  const rows = gigs.map((gig, index) => {
      const meta = [
        { key: 'time', icon: timeIcon, text: gig.time },
        { key: 'place', icon: placeIcon, text: gig.place },
      ].filter(part => part.text)
      return h(
        'div',
        {
          key: `${gig.date}-${index}`,
          style: {
            display: 'grid',
            gridTemplateColumns: `${dateColumn * k}px 1fr`,
            gap: 24 * k,
            alignItems: 'center',
            padding: `${rowPadding * k}px 0`,
            borderBottom: index === gigs.length - 1 ? 'none' : `1px solid ${colors.accent}40`,
            opacity: reveal(frame, listAt + index * 4, 10),
            transform: `translateX(${(1 - reveal(frame, listAt + index * 4, 10)) * 80}px)`,
          },
        },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 14 * k } },
          dateIcon ? h('span', { style: iconStyle(38 * k) }, h(LucideIcon, { name: dateIcon })) : null,
          h(
            'div',
            null,
            // Same italic as the date and indented along its slant, so both start on one line.
            gig.day ? h('div', { style: { ...display, fontSize: 30 * k, letterSpacing: 4 * k, color: colors.soft, lineHeight: 1.1, paddingLeft: dateSize * 0.28 } }, gig.day) : null,
            h('div', { style: { ...gradientText(colors, 14), fontSize: dateSize, lineHeight: 1.05, whiteSpace: 'nowrap' } }, gig.date),
          ),
        ),
        h(
          'div',
          { style: { minWidth: 0 } },
          h('div', { style: { ...body, fontSize: TYPE.fact * k, fontWeight: 900, lineHeight: 1.1 } }, gig.title),
          meta.length
            ? h(
                'div',
                { style: { display: 'flex', flexWrap: 'wrap', columnGap: 26 * k, rowGap: 4 * k, marginTop: 10 * k } },
                meta.map(part =>
                  h(
                    'span',
                    { key: part.key, style: { ...body, display: 'flex', alignItems: 'center', gap: 10 * k, fontSize: TYPE.support * k, fontWeight: part.key === 'time' ? 800 : 500, color: colors.soft } },
                    part.icon ? h('span', { style: iconStyle(32 * k) }, h(LucideIcon, { name: part.icon })) : null,
                    part.text,
                  ),
                ),
              )
            : null,
        ),
      )
    })
  const list = h(
    'div',
    { key: 'list', style: { position: 'relative', width: '100%', maxWidth: listWidth, opacity: reveal(frame, listAt - 2, 8) } },
    h(EdgeArcs, { colors, frame, seed: `gigs-arcs-${item.id}`, from: listAt + 4 }),
    h(
      NeonPanel,
      { colors, skew: 0, style: { position: 'relative', padding: `${10 * k}px ${40 * k}px`, ...electricEdge(colors, frame, `gigs-edge-${item.id}`, listAt) } },
      rows,
    ),
  )
  const ctaAt = listAt + gigs.length * 4 + 4
  const ctaNode = cta ? h(CtaButton, { key: 'cta', colors, frame, start: ctaAt, icon: iconOf(item, 'ctaIcon'), label: cta }) : null
  if (landscape) {
    return h(
      AbsoluteFill,
      { style: { padding: '70px 100px', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 60 } },
      h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 40 } }, header, ctaNode),
      list,
    )
  }
  return h(
    AbsoluteFill,
    { style: { padding: `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`, alignItems: 'center', gap: 30 } },
    header,
    list,
    ctaNode ? h('div', { style: { marginTop: 'auto' } }, ctaNode) : null,
  )
}

/** Symmetric waveform under the logo sting, in the logo's gradient. */
const WaveMark: React.FC<{
  colors: Colors
  frame: number
  start: number
  height: number
}> = ({ colors, frame, start, height }) => {
  const bars = 15
  return h(
    'div',
    { style: { display: 'flex', alignItems: 'center', gap: height * 0.09, height } },
    Array.from({ length: bars }, (_, index) => {
      const center = 1 - Math.abs(index - (bars - 1) / 2) / ((bars - 1) / 2)
      const level = (0.15 + center * 0.7 + Math.sin(frame / 3 + index) * 0.12) * reveal(frame, start + Math.abs(index - (bars - 1) / 2), 10)
      return h('div', {
        key: index,
        style: {
          width: height * 0.08,
          height: Math.max(4, level * height),
          borderRadius: height,
          background: `linear-gradient(180deg, #fff, ${colors.soft} 40%, ${colors.accent})`,
          boxShadow: `0 0 12px ${colors.glow}`,
        },
      })
    }),
  )
}

const LogoSting: React.FC<TemplateRenderProps> = ({ item, frame, width }) => {
  const colors = colorsFor(item)
  const kicker = textProp(item.templateProps, 'title')
  const tagline = textProp(item.templateProps, 'tagline')
  // Fast build: the bolt strikes at frame 14 with a flash.
  const flash = interpolate(frame, [14, 16, 26], [0, 0.45, 0], clamp)
  return h(
    AbsoluteFill,
    { style: { alignItems: 'center', justifyContent: 'center', gap: 16 } },
    h(AbsoluteFill, { style: { background: `radial-gradient(circle, ${colors.glow}55, transparent 60%)`, opacity: reveal(frame, 0, 20) } }),
    kicker ? h(Kicker, { colors, style: { transform: TILT, opacity: reveal(frame, 2, 8) } }, kicker) : null,
    h(WordmarkBuild, { colors, width: Math.min(width - 80, 1000), frame, start: 0, seed: `sting-${item.id}`, step: 1 }),
    h(WaveMark, { colors, frame, start: 12, height: 90 }),
    tagline ? h(Kicker, { colors, size: kickerSize(tagline, 820), style: { opacity: reveal(frame, 18, 10) } }, tagline) : null,
    h(AbsoluteFill, { style: { background: `radial-gradient(circle, #ffffff, ${colors.soft})`, opacity: flash } }),
  )
}

const LowerThird: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const title = textProp(item.templateProps, 'title')
  const subtitle = textProp(item.templateProps, 'subtitle')
  const safe = safeInsets(width, height)
  const emblemWidth = 200
  const overlap = 60
  const frameWidth = ruleFrameWidth(safe.left + emblemWidth - overlap, width - safe.right, 860)
  return h(
    AbsoluteFill,
    null,
    h(
      'div',
      { style: { position: 'absolute', left: safe.left, bottom: safe.bottom + 30, display: 'flex', alignItems: 'center' } },
      h(TextShade, { opacity: reveal(frame, 0, 10) }),
      h(EmblemBuild, { colors, width: emblemWidth, frame, seed: `lt-emblem-${item.id}`, step: 0.6 }),
      h(
        'div',
        { style: { position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', marginLeft: -overlap } },
        h(RuleFrame, { colors, width: frameWidth, frame, start: 4, seed: `lt-rules-${item.id}`, bolt: false, arcs: false, content: band => bandText(colors, band, title, reveal(frame, 8, 12)) }),
        subtitle
          ? h(Kicker, { colors, size: kickerSize(subtitle, frameWidth * 0.76), style: { maxWidth: frameWidth * 0.78, marginTop: -6, marginLeft: frameWidth * 0.12, transform: TILT, opacity: reveal(frame, 14, 10) } }, subtitle)
          : null,
      ),
    ),
  )
}

const HypeTitle: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const theme = themeOf(colors)
  const lines = listProp(item.templateProps, 'lines').filter(Boolean).slice(0, 4)
  const safe = safeInsets(width, height)
  const room = Math.min(centredWidth(width, height), 1300)
  const fitted = lines.map(line => fitLines(line, room, 220, 2, { extra: LEAN }))
  // Four big lines may be taller than the canvas has room for.
  const stack = fitted.reduce((sum, line) => sum + line.size * line.lines.length * 0.92, 0)
  const shrink = Math.min(1, (height - safe.top - safe.bottom) / Math.max(1, stack))
  // Shared with the sound cues so every punch lands on its line.
  const perLine = hypeTitlePerLine(item.duration, lines.length)
  // Every line hits with a flash and a burst of the logo's arcs.
  const hits = Math.min(lines.length, Math.floor(frame / perLine) + 1)
  const sinceHit = frame - (hits - 1) * perLine
  const flash = lines.length ? interpolate(sinceHit, [0, 1, 7], [0, 0.28, 0], clamp) : 0
  const arcs = sinceHit < 9 ? flicker(frame, `hype-arcs-${item.id}`, 0) : 0.3 * flicker(frame, `hype-idle-${item.id}`, 0)
  return h(
    AbsoluteFill,
    { style: { alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 60 } },
    h(ArcBurst, { colors, width: Math.min(width * 1.1, 1700), opacity: arcs }),
    h(
      'div',
      { style: { transform: TILT, display: 'flex', flexDirection: 'column', alignItems: 'center' } },
      lines.map((line, index) => {
        const local = frame - index * perLine
        if (local < 0) return null
        const fontSize = fitted[index]!.size * shrink
        const punch = interpolate(local, [0, 4, 8], [1.6, 0.94, 1], { extrapolateRight: 'clamp' })
        return h(
          'div',
          {
            key: `${line}-${index}`,
            style: {
              ...gradientText(colors, 36, index % 2 === 1),
              fontSize,
              whiteSpace: 'pre',
              lineHeight: 0.92,
              letterSpacing: -5,
              transform: `skewX(-8deg) scale(${punch})`,
              filter: `${local < 6 ? `brightness(${1 + (6 - local) * 0.25}) ` : ''}drop-shadow(0 0 36px ${colors.glow}) drop-shadow(0 12px 30px rgba(0,0,0,.7))`,
            },
          },
          theme && index === 0 ? h(TextHat, { theme, fontSize }) : null,
          fitted[index]!.lines.join('\n'),
        )
      }),
    ),
    h(AbsoluteFill, { style: { background: colors.soft, opacity: flash } }),
  )
}

const PhotoDrop: React.FC<TemplateRenderProps> = ({ item, frame, height, assets }) => {
  const colors = colorsFor(item)
  const theme = themeOf(colors)
  const assetId = textProp(item.templateProps, 'photo')
  const caption = textProp(item.templateProps, 'caption')
  const cardWidth = 760
  const cardHeight = cardWidth - 56 + 138
  const drop = reveal(frame, 0, 16)
  // Once the polaroid lands its neon edge switches on and the logo's arcs crackle around it.
  const landed = 12
  const edge = electricEdge(colors, frame, `photo-edge-${item.id}`, landed)
  const flash = interpolate(frame, [landed, landed + 2, landed + 10], [0, 0.35, 0], clamp)
  const [, , boltW, boltH] = BRAND_LOGOS.emblem.layers.bolt
  return h(
    AbsoluteFill,
    { style: { alignItems: 'center', justifyContent: 'center' } },
    h(AbsoluteFill, { style: { background: `radial-gradient(circle at 50% 45%, ${colors.glow}44, transparent 60%)`, opacity: reveal(frame, 0, 20) } }),
    h(
      'div',
      {
        style: {
          position: 'relative',
          width: cardWidth,
          height: cardHeight,
          transform: `translateY(${(1 - drop) * -height}px) rotate(${interpolate(drop, [0, 1], [-18, -4])}deg)`,
        },
      },
      h(EdgeArcs, { colors, frame, seed: `photo-arcs-${item.id}`, from: landed + 2 }),
      h(
        'div',
        {
          style: {
            position: 'absolute',
            inset: 0,
            padding: '28px 28px 0',
            background: '#f4f1ea',
            ...edge,
            boxShadow: `${edge.boxShadow}, 0 40px 90px rgba(0,0,0,.6)`,
          },
        },
        h(
          'div',
          { style: { position: 'relative', width: '100%', aspectRatio: '1 / 1', overflow: 'hidden', background: '#111' } },
          h(MediaFill, { asset: assetId ? assets[assetId] : undefined, muted: true }),
          h(AbsoluteFill, { style: { boxShadow: `inset 0 0 40px ${colors.glow}66` } }),
        ),
        caption
          ? h(SoftWipe, { progress: reveal(frame, landed + 4, 12) }, h(
              'div',
              {
                style: {
                  ...display,
                  height: 110,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  whiteSpace: 'nowrap',
                  fontSize: fitSize(caption, cardWidth - 80, 48, { extra: LEAN }),
                  color: 'transparent',
                  backgroundImage: `linear-gradient(180deg, #15101c 30%, ${colors.glow})`,
                  WebkitBackgroundClip: 'text',
                  backgroundClip: 'text',
                  transform: 'rotate(-2deg)',
                },
              },
              caption,
            ))
          : null,
      ),
      theme ? h(Hat, { theme, size: 230, x: 90, y: 22 }) : null,
      // The logo's bolt pins the polaroid like a strip of tape.
      h(Img, {
        src: staticFile('brand/logo/emblem-bolt-solo.webp'),
        style: slam(reveal(frame, landed + 2, 6), 1.8, {
          position: 'absolute',
          top: -70,
          right: -60,
          width: 170,
          height: (170 * boltH) / boltW,
          maxWidth: 'none',
          filter: artTint(colors),
        }),
      }),
    ),
    h(AbsoluteFill, { style: { background: colors.soft, opacity: flash } }),
  )
}

const ClipRecap: React.FC<TemplateRenderProps> = ({ item, frame, width, height, assets }) => {
  const { fps } = useVideoConfig()
  const colors = colorsFor(item)
  const theme = themeOf(colors)
  const media = listProp(item.templateProps, 'media').filter(Boolean).slice(0, 5)
  const count = Math.max(1, media.length)
  const slot = clipRecapSlot(item.duration, count)
  // Each cut hits with a violet flash and the logo's arcs.
  const onCut = media.length > 1 && frame >= slot && frame < slot * count
  const sinceCut = frame % slot
  const title = textProp(item.templateProps, 'title')
  const frameWidth = Math.min(width - 100, 900)
  return h(
    AbsoluteFill,
    null,
    media.length
      ? media.map((id, index) =>
          h(
            Sequence,
            {
              key: `${id}-${index}`,
              // Sequences run on the project's frames.
              from: toProjectFrames(index * slot, fps),
              durationInFrames: Math.max(1, toProjectFrames(index === media.length - 1 ? item.duration : (index + 1) * slot, fps) - toProjectFrames(index * slot, fps)) + (index === media.length - 1 ? 1 : 0),
              layout: 'none',
            },
            h(
              AbsoluteFill,
              { style: { transform: `scale(${1.04 + ((frame - index * slot) / slot) * 0.06})` } },
              h(MediaFill, { asset: assets[id], muted: true }),
            ),
          ),
        )
      : h(MediaFill, { asset: undefined }),
    onCut && sinceCut < 6 ? h(ArcBurst, { colors, width: Math.max(width, height) * 1.1, opacity: flicker(frame, `recap-cut-${item.id}`, 0) }) : null,
    h(AbsoluteFill, {
      style: {
        background: `radial-gradient(circle, #ffffff, ${colors.soft})`,
        opacity: onCut ? interpolate(sinceCut, [0, 4], [0.7, 0], clamp) : 0,
      },
    }),
    h(AbsoluteFill, { style: { background: 'linear-gradient(180deg, transparent 50%, rgba(5,3,8,.88))' } }),
    theme ? h(FestiveScenery, { theme, layer: 'back', seconds: frame / TEMPLATE_FPS, width, height }) : null,
    h(
      'div',
      { style: { position: 'absolute', left: 30, bottom: safeInsets(width, height).bottom + 20, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' } },
      title ? h(RuleFrame, { colors, width: frameWidth, frame, start: 4, seed: `clips-${item.id}`, content: band => bandText(colors, band, title, reveal(frame, 8, 12)) }) : null,
      h(
        Kicker,
        { colors, style: { marginTop: -6, marginLeft: frameWidth * 0.14, transform: TILT, opacity: reveal(frame, 14, 10) } },
        String(Math.min(count, Math.floor(frame / slot) + 1)).padStart(2, '0'),
        ' / ',
        String(count).padStart(2, '0'),
      ),
    ),
  )
}

const NeonLogoReveal: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const size = Math.min(width, height) * 0.86
  const ring = reveal(frame, 0, 20)
  const strike = reveal(frame, 26, 6)
  const flash = interpolate(frame, [27, 29, 38], [0, 0.4, 0], clamp)
  const breathe = frame > 40 ? 1 + Math.sin((frame - 40) / 14) * 0.008 : 1
  const artHeight = (size * BRAND_LOGOS.emblem.height) / BRAND_LOGOS.emblem.width
  const tagline = textProp(item.templateProps, 'tagline')
  return h(
    AbsoluteFill,
    null,
    h(AbsoluteFill, { style: { background: `radial-gradient(circle at 50% 50%, ${colors.glow}55, transparent 58%)`, opacity: ring } }),
    h(
      AbsoluteFill,
      { style: { alignItems: 'center', justifyContent: 'center' } },
      h(
        'div',
        { style: { position: 'relative', transform: `scale(${breathe})` } },
        h(LogoArt, {
          logo: 'emblem',
          width: size,
          colors,
          ornaments: { kind: 'emblem', frame, from: 22 },
          layer: (name) => {
            if (name === 'frame') return ringMask(ring)
            if (name === 'bolt') return slam(strike, 2)
            if (name === 'arcs') return { opacity: steadyArcs(frame, `reveal-arcs-${item.id}`, 28) }
            const index = EMBLEM_LETTERS.indexOf(name as typeof EMBLEM_LETTERS[number])
            return slam(reveal(frame, 6 + index * 2 + (index >= 5 ? 2 : 0), 8))
          },
        }),
        tagline
          ? h(
              Kicker,
              {
                colors,
                size: kickerSize(tagline, 820),
                style: {
                  position: 'absolute',
                  top: artHeight + 30,
                  left: -200,
                  right: -200,
                  textAlign: 'center',
                  opacity: reveal(frame, 34, 12),
                },
              },
              tagline,
            )
          : null,
      ),
    ),
    h(AbsoluteFill, { style: { background: colors.soft, opacity: flash } }),
  )
}

const LightningBanner: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const title = textProp(item.templateProps, 'title')
  const subtitle = textProp(item.templateProps, 'subtitle')
  const frameWidth = Math.min(width - 60, 1560)
  return h(
    AbsoluteFill,
    { style: { alignItems: 'center', justifyContent: 'center', gap: 34 } },
    h(RuleFrame, { colors, width: frameWidth, frame, seed: `banner-${item.id}`, content: band => bandText(colors, band, title, reveal(frame, 6, 12)) }),
    subtitle
      ? h(Kicker, { colors, size: kickerSize(subtitle, centredWidth(width, height)), style: { transform: TILT, opacity: reveal(frame, 16, 12) } }, subtitle)
      : null,
  )
}

const ElectricGigPoster: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const props = item.templateProps
  const landscape = width > height
  const safe = safeInsets(width, height)
  const padding = landscape ? { top: 70, bottom: 70 } : isTall(width, height) ? { top: safe.top, bottom: safe.bottom + 20 } : { top: 30, bottom: 50 }
  // Shrink the stack on short canvases (square) so nothing collides.
  const k = landscape ? 1 : Math.min(1, (height - padding.top - padding.bottom) / 1180)
  const room = landscape ? 860 : centredWidth(width, height)
  const headline = textProp(props, 'headline')
  const facts: InfoRowData[] = [
    { key: 'venue', icon: iconOf(item, 'venueIcon'), text: textProp(props, 'venue') },
    { key: 'time', icon: iconOf(item, 'timeIcon'), text: textProp(props, 'time') },
  ].filter(row => row.text)
  const cta = textProp(props, 'cta')
  const badgeWidth = (landscape ? 640 : 520) * k
  const ringSize = (2 * EMBLEM_RING.radius * badgeWidth) / BRAND_LOGOS.emblem.width
  const day = reveal(frame, 16, 8)

  const header = h(LogoHeader, { colors, width: (landscape ? 440 : 480) * k, frame, seed: `poster-mark-${item.id}` })
  // The date is the hero: the ring badge carries it, so the bolt already struck in the header stays the only one.
  const badge = h(
    RingBadge,
    { colors, width: badgeWidth, frame, start: 6, seed: `poster-ring-${item.id}`, bolt: false },
    h('div', { style: { ...gradientText(colors, 26), fontSize: ringSize * 0.5, lineHeight: 0.9, letterSpacing: -8, transform: 'skewX(-8deg)', ...slam(day) } }, textProp(props, 'day')),
    h('div', { style: { ...display, fontSize: ringSize * 0.13, letterSpacing: 14, color: colors.soft, textShadow: `0 0 18px ${colors.glow}`, opacity: reveal(frame, 20, 10) } }, textProp(props, 'month')),
  )
  const leadIn = headline ? h(LeadIn, { key: 'lead', colors, frame, start: 10, size: TYPE.lead * k, room, text: headline }) : null
  const bottom = [
    facts.length ? h('div', { key: 'facts', style: { transform: k < 1 ? `scale(${k})` : undefined } }, h(InfoPanel, { colors, frame, start: 28, rows: facts, room: Math.min(room, 860) })) : null,
    cta ? h('div', { key: 'cta', style: { transform: k < 1 ? `scale(${k})` : undefined } }, h(CtaButton, { colors, frame, start: 36, icon: iconOf(item, 'ctaIcon'), label: cta })) : null,
  ]
  return h(
    AbsoluteFill,
    {
      style: {
        padding: landscape ? '70px 110px' : `${padding.top}px 60px ${padding.bottom}px`,
        flexDirection: landscape ? 'row' : 'column',
        alignItems: 'center',
        justifyContent: landscape ? 'center' : 'space-between',
        gap: landscape ? 70 : 10,
      },
    },
    ...(landscape
      ? [badge, h('div', { key: 'details', style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 30 } }, header, leadIn, ...bottom)]
      : [header, leadIn, badge, ...bottom]),
  )
}

const NowPlaying: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const props = item.templateProps
  const safe = safeInsets(width, height)
  const frameWidth = Math.min(width - 100, 960)
  const track = textProp(props, 'track')
  const trackRoom = Math.min(width - safe.right - 30 - frameWidth * 0.14, 820)
  return h(
    AbsoluteFill,
    null,
    h(
      'div',
      { style: { position: 'absolute', left: 30, bottom: safe.bottom + 30, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' } },
      h(TextShade, { opacity: reveal(frame, 0, 10) }),
      h(
        'div',
        { style: { position: 'relative', display: 'flex', alignItems: 'center', gap: 18, marginLeft: frameWidth * 0.2, marginBottom: -6, transform: TILT, opacity: reveal(frame, 4, 10) } },
        h(EqBars, { colors, frame }),
        h(Kicker, { colors }, textProp(props, 'label')),
      ),
      h(RuleFrame, { colors, width: frameWidth, frame, seed: `np-${item.id}`, content: band => bandText(colors, band, textProp(props, 'artist'), reveal(frame, 6, 12)) }),
      track
        ? h(
            'div',
            {
              style: {
                ...body,
                position: 'relative',
                maxWidth: trackRoom,
                fontSize: Math.max(TYPE.support, fitSize(track, trackRoom, TYPE.fact, { font: 'body' })),
                fontWeight: 800,
                marginTop: -8,
                marginLeft: frameWidth * 0.14,
                transform: TILT,
                opacity: reveal(frame, 12, 10),
                textShadow: '0 4px 18px rgba(0,0,0,.8)',
              },
            },
            track,
          )
        : null,
    ),
  )
}

const BoltTransition: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const theme = themeOf(colors)
  const word = textProp(item.templateProps, 'word')
  const duration = Math.max(6, item.duration)
  // The white flash peaks at the midpoint, so a cut placed there is hidden.
  const mid = boltTransitionMid(item.duration)
  const tail = Math.max(3, Math.round(duration * 0.35))
  const wash = interpolate(frame, [0, mid - 2, mid, duration - 1], [0, 0.9, 1, 0], clamp)
  const drop = interpolate(frame, [0, Math.max(1, mid - 1)], [-1, 0], { ...clamp, easing: t => t * t })
  const flash = interpolate(frame, [mid - 2, mid, mid + tail], [0, 1, 0], clamp)
  const boltOpacity = interpolate(frame, [0, 1, mid + tail - 1, mid + tail + 2], [0, 1, 1, 0], clamp)
  const arcsOn = frame >= mid - 4 && frame <= mid + tail + 2
  const wordIn = interpolate(frame, [mid, mid + 3], [0, 1], clamp) * interpolate(frame, [duration - 4, duration - 1], [1, 0], clamp)
  const [, , boltW, boltH] = BRAND_LOGOS.wordmark.layers.bolt
  const boltHeight = height * 0.8
  const arcSize = Math.max(width, height) * 1.15
  return h(
    AbsoluteFill,
    null,
    h(AbsoluteFill, { style: { background: `radial-gradient(circle at 50% 45%, ${colors.glow}aa, #05030a 70%)`, opacity: wash } }),
    theme ? h(FestiveScenery, { theme, layer: 'back', seconds: frame / TEMPLATE_FPS, width, height, opacity: Math.min(1, wash * 1.5) }) : null,
    arcsOn
      ? h(
          AbsoluteFill,
          { style: { alignItems: 'center', justifyContent: 'center', opacity: flicker(frame, `transition-arcs-${item.id}`, 0) } },
          h(LogoArt, { logo: 'emblem', width: arcSize, colors, solo: true, layer: only('arcs'), style: { position: 'absolute' } }),
          h(LogoArt, { logo: 'wordmark', width: arcSize, colors, solo: true, layer: only('arcs'), style: { position: 'absolute', transform: 'rotate(90deg) scaleX(-1)' } }),
        )
      : null,
    h(
      AbsoluteFill,
      { style: { alignItems: 'center', justifyContent: 'center' } },
      h(Img, {
        src: staticFile('brand/logo/wordmark-bolt-solo.webp'),
        style: {
          height: boltHeight,
          width: (boltHeight * boltW) / boltH,
          maxWidth: 'none',
          opacity: boltOpacity,
          filter: artTint(colors),
          transform: `translateY(${drop * height}px)`,
        },
      }),
    ),
    word
      ? h(
          AbsoluteFill,
          { style: { alignItems: 'center', justifyContent: 'center' } },
          h(
            'div',
            {
              style: {
                ...gradientText(colors, 30),
                fontSize: fitSize(word, Math.min(centredWidth(width, height), 1500), 260, { extra: LEAN }),
                letterSpacing: -6,
                opacity: wordIn,
                transform: `${TILT} skewX(-8deg) scale(${interpolate(wordIn, [0, 1], [1.5, 1])})`,
              },
            },
            word,
          ),
        )
      : null,
    h(AbsoluteFill, { style: { background: `radial-gradient(circle, #ffffff, ${colors.soft})`, opacity: flash } }),
  )
}

const NeonOutro: React.FC<TemplateRenderProps> = ({ item, frame, width }) => {
  const colors = colorsFor(item)
  const props = item.templateProps
  const headline = textProp(props, 'headline')
  const handleIcon = iconOf(item, 'handleIcon')
  const websiteIcon = iconOf(item, 'websiteIcon')
  return h(
    AbsoluteFill,
    { style: { alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: 36, padding: 60 } },
    h(AbsoluteFill, { style: { background: `radial-gradient(circle at 50% 40%, ${colors.glow}40, transparent 60%)` } }),
    h(EmblemBuild, { colors, width: 560, frame, seed: `outro-${item.id}` }),
    headline
      ? h(RuleFrame, { colors, width: Math.min(width - 80, 900), frame, start: 14, seed: `outro-rules-${item.id}`, bolt: false, arcs: false, content: band => bandText(colors, band, headline, reveal(frame, 18, 12)) })
      : null,
    textProp(props, 'handle')
      ? h(
          'div',
          { style: { ...display, fontStyle: 'normal', textTransform: 'none', fontSize: TYPE.fact + 12, color: '#fff', textShadow: glow(colors, 24), opacity: reveal(frame, 26, 10), display: 'flex', alignItems: 'center', gap: 20 } },
          handleIcon ? h(LucideIcon, { name: handleIcon, size: '0.85em', style: { filter: `drop-shadow(0 0 14px ${colors.glow})` } }) : null,
          textProp(props, 'handle'),
        )
      : null,
    textProp(props, 'website')
      ? h(
          Kicker,
          { colors, style: { opacity: reveal(frame, 30, 10), display: 'flex', alignItems: 'center', gap: 14, textShadow: undefined } },
          websiteIcon ? h(LucideIcon, { name: websiteIcon }) : null,
          textProp(props, 'website'),
        )
      : null,
  )
}

/** Clock face drawn inside the ring badge, `size` px across. */
const ClockFace: React.FC<{
  colors: Colors
  size: number
  kind: string
  /** Ticks so far and in total; the last tick leads into the drop. */
  tick: number
  total: number
  /** Continuous progress to the drop, for the stopwatch dial. */
  progress: number
  /** 0→1 settle of the current tick. */
  settle: number
  dropped: boolean
}> = ({ colors, size, kind, tick, total, progress, settle, dropped }) => {
  if (kind === 'countdown') {
    return h(
      'div',
      { style: { ...gradientText(colors, 30), fontSize: size * (total - tick > 9 ? 0.5 : 0.68), lineHeight: 1, letterSpacing: -8, ...slam(settle, 1.7, { transform: 'skewX(-8deg)' }), visibility: dropped ? 'hidden' : undefined } },
      String(total - tick),
    )
  }
  const stopwatch = kind === 'stopwatch'
  // Each tick jumps the hand one step and overshoots a little; the drop is exactly 12 o'clock.
  const step = stopwatch ? 360 / total : 30
  const overshoot = Math.sin(settle * Math.PI) * 5
  const angle = dropped ? 0 : -(total - tick) * step + (tick ? (settle - 1) * step : 0) + overshoot
  const marks = Array.from({ length: 12 }, (_, index) =>
    h('line', {
      key: index,
      x1: 0,
      y1: index % 3 ? -84 : -78,
      x2: 0,
      y2: -92,
      stroke: index % 3 ? colors.soft : '#ffffff',
      strokeWidth: index % 3 ? 3 : 6,
      strokeLinecap: 'round',
      transform: `rotate(${index * 30})`,
    }),
  )
  const arc = 2 * Math.PI * 66
  const hand = (key: string, turn: number, length: number, width: number, stroke: string) =>
    h('line', { key, x1: 0, y1: 14, x2: 0, y2: -length, stroke, strokeWidth: width, strokeLinecap: 'round', transform: `rotate(${turn})` })
  return h(
    'svg',
    { width: size, height: size, viewBox: '-100 -100 200 200', style: { overflow: 'visible', filter: `drop-shadow(0 0 ${size * 0.03}px ${colors.glow})` } },
    marks,
    stopwatch
      ? h('circle', { r: 66, fill: 'none', stroke: colors.accent, strokeWidth: 9, strokeLinecap: 'butt', strokeDasharray: `${arc * progress} ${arc}`, transform: 'rotate(-90)' })
      // The hour hand creeps up to twelve with the minute hand.
      : hand('hour', angle / 12, 46, 9, colors.soft),
    hand('minute', angle, stopwatch ? 76 : 72, stopwatch ? 5 : 7, '#ffffff'),
    h('circle', { r: 8, fill: colors.accent, stroke: '#ffffff', strokeWidth: 3 }),
  )
}

/** Where a Wait For It item is in its count; shared by the full-screen and lower-third layouts. */
function waitForItState(item: GraphicItem, frame: number) {
  const props = item.templateProps
  const { flash, drop, ticks } = waitForItTiming(item.templateKey as WaitForItKey, item.duration, props)
  const tick = ticks.filter(at => at <= frame).length - 1
  return {
    flash,
    drop,
    ticks,
    tick,
    title: textProp(props, 'title').trim(),
    kind: selectProp(item.templateKey, props, 'clock'),
    dropped: frame >= drop,
    settle: interpolate(frame - ticks[tick]!, [0, 5], [0, 1], clamp),
    progress: interpolate(frame, [0, drop], [0, 1], clamp),
    tail: Math.max(1, item.duration - 1 - drop),
  }
}

type WaitPartProps = { item: GraphicItem, colors: Colors, frame: number }

/** The ticking clock in the logo's ring: it pulses on every tick and trembles harder as the drop comes closer. */
const WaitClock: React.FC<WaitPartProps & { width: number }> = ({ item, colors, frame, width }) => {
  const { kind, tick, ticks, progress, settle, dropped } = waitForItState(item, frame)
  const pulse = 1 + (1 - settle) * 0.06 + progress * 0.08
  const tremble = (progress ** 3 * 9 * width) / 700
  const shake = (axis: string) => (random(`wait-${axis}-${item.id}-${frame}`) - 0.5) * 2 * tremble
  const ringSize = (2 * EMBLEM_RING.radius * width) / BRAND_LOGOS.emblem.width
  return h(
    'div',
    { style: { transform: `translate(${shake('x')}px, ${shake('y')}px) scale(${pulse})` } },
    h(
      RingBadge,
      { colors, width, frame, start: 0, seed: `wait-ring-${item.id}`, bolt: false },
      h(ClockFace, { colors, size: ringSize * 0.86, kind, tick, total: ticks.length, progress, settle, dropped }),
    ),
  )
}

/** The text for a rule-frame band: it slams in whole, right after the neon rules. */
function waitText(item: GraphicItem, colors: Colors, band: { width: number, height: number }, frame: number) {
  const { title } = waitForItState(item, frame)
  return h(
    'div',
    {
      style: slam(reveal(frame, 5, 10), 1.6, {
        ...gradientText(colors, Math.max(10, band.height * 0.14)),
        fontSize: bandSize(band, title),
        lineHeight: 1,
        letterSpacing: -2,
        whiteSpace: 'nowrap',
        transform: 'skewX(-8deg)',
      }),
    },
    title,
  )
}

/** The full-frame flash that peaks on the drop and hides the cut. */
const DropFlash: React.FC<WaitPartProps> = ({ item, colors, frame }) => {
  const { flash, drop, tail } = waitForItState(item, frame)
  const opacity = flash ? interpolate(frame, [drop - 2, drop, drop + tail], [0, 1, 0], clamp) : 0
  return h(AbsoluteFill, { style: { background: `radial-gradient(circle, #ffffff, ${colors.soft})`, opacity } })
}

const WaitForIt: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const { drop, title, dropped, tail, progress } = waitForItState(item, frame)
  const dropWord = textProp(item.templateProps, 'dropWord')
  const landscape = width > height
  const badgeWidth = landscape ? 620 : 700
  const frameWidth = Math.min(width - 60, 1000)
  const wordIn = interpolate(frame, [drop, drop + 3], [0, 1], clamp)
  const wordOut = interpolate(frame, [drop + tail * 0.75, drop + tail], [1, 0], clamp)
  return h(
    AbsoluteFill,
    null,
    dropped
      ? h(ArcBurst, { colors, logo: 'emblem', width: Math.max(width, height) * 1.1, opacity: flicker(frame, `wait-burst-${item.id}`, drop) * wordOut })
      : h(
          AbsoluteFill,
          { style: { alignItems: 'center', justifyContent: 'center', gap: 10 } },
          h(AbsoluteFill, { style: { background: `radial-gradient(circle at 50% 45%, ${colors.glow}, transparent 60%)`, opacity: 0.2 + progress * 0.4 } }),
          h(WaitClock, { item, colors, frame, width: badgeWidth }),
          title
            ? h(RuleFrame, {
                colors,
                width: frameWidth,
                frame,
                seed: `wait-rules-${item.id}`,
                bolt: false,
                arcs: false,
                content: band => waitText(item, colors, band, frame),
              })
            : null,
        ),
    h(DropFlash, { item, colors, frame }),
    dropped && dropWord
      ? h(
          AbsoluteFill,
          { style: { alignItems: 'center', justifyContent: 'center', opacity: wordOut } },
          h(
            'div',
            {
              style: slam(wordIn, 1.6, {
                ...gradientText(colors, 30, true),
                fontSize: fitSize(dropWord, Math.min(centredWidth(width, height), 1500), 300, { extra: LEAN }),
                letterSpacing: -6,
                transform: `${TILT} skewX(-8deg)`,
              }),
            },
            dropWord,
          ),
        )
      : null,
  )
}

const WaitForItLowerThird: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const { title, dropped } = waitForItState(item, frame)
  const safe = safeInsets(width, height)
  const clockWidth = 320
  // The ring art has some empty space around it, so it may start a little outside the inset.
  const left = safe.left - 15
  const frameWidth = ruleFrameWidth(left + clockWidth - 85, width - safe.right, 860)
  return h(
    AbsoluteFill,
    null,
    dropped
      ? null
      : h(
          'div',
          { style: { position: 'absolute', left, bottom: safe.bottom + 25, display: 'flex', alignItems: 'center' } },
          h(TextShade, { opacity: reveal(frame, 0, 8) }),
          h(WaitClock, { item, colors, frame, width: clockWidth }),
          title
            ? h(
                'div',
                { style: { marginLeft: -85 } },
                h(RuleFrame, { colors, width: frameWidth, frame, start: 4, seed: `wait-rules-${item.id}`, bolt: false, arcs: false, content: band => waitText(item, colors, band, frame) }),
              )
            : null,
        ),
    h(DropFlash, { item, colors, frame }),
  )
}

// ── Year recap ──────────────────────────────────────────────────────────────

/**
 * A year as an odometer. `offset` is how many digits each reel still has to
 * roll before it shows its own digit; 0 is locked in. Other characters stand still.
 */
const YearReels: React.FC<{
  colors: Colors
  year: string
  size: number
  offset: (index: number) => number
}> = ({ colors, year, size, offset }) => {
  const glyph = (value: string, y: number) =>
    h('div', { key: value, style: { ...gradientText(colors), filter: undefined, paddingBlock: 0, marginBlock: 0, marginInline: '-0.26em', position: 'absolute', inset: 0, textAlign: 'center', transform: `translateY(${y * 100}%)` } }, value)
  return h(
    'div',
    { style: { display: 'flex', fontSize: size, lineHeight: 1.1, transform: 'skewX(-8deg)', filter: `drop-shadow(0 0 ${size * 0.09}px ${colors.glow}) drop-shadow(0 12px 30px rgba(0,0,0,.7))` } },
    [...year].map((character, index) => {
      const digit = /\d/.test(character) ? Number(character) : null
      const position = digit === null ? 0 : digit - offset(index)
      const current = Math.floor(position)
      const part = position - current
      const wrap = (value: number) => String(((value % 10) + 10) % 10)
      return h(
        'div',
        // Clipped above and below only: italic digits lean out of their column.
        { key: index, style: { position: 'relative', width: '0.72em', height: '1.1em', clipPath: 'inset(0 -40%)' } },
        digit === null ? glyph(character, 0) : [glyph(wrap(current), -part), part ? glyph(wrap(current + 1), 1 - part) : null],
      )
    }),
  )
}

/** Font size at which a year fills `width`. */
const yearSize = (width: number, year: string) => Math.min(460, width / (0.72 * Math.max(4, year.length) + 0.2))

const YearIntro: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const room = centredWidth(width, height)
  const colors = colorsFor(item)
  const props = item.templateProps
  const year = textProp(props, 'year').trim()
  const title = textProp(props, 'title')
  // Shared with the sound cues so every lock clicks on its frame.
  const locks = yearIntroLocks(year.length)
  const landed = locks.at(-1) ?? 0
  const flash = interpolate(frame, [landed - 1, landed, landed + 9], [0, 0.6, 0], clamp)
  const kick = interpolate(frame, [landed - 1, landed, landed + 8], [1, 1.1, 1], clamp)
  // Each reel spins further than the one before it and slows into its digit.
  const offset = (index: number) => (6 + index * 4) * (1 - interpolate(frame, [0, locks[index]!], [0, 1], clamp)) ** 2
  return h(
    AbsoluteFill,
    { style: { alignItems: 'center', justifyContent: 'center', gap: 26 } },
    h(ArcBurst, { colors, width: Math.min(width * 1.15, 1700), opacity: flicker(frame, `year-arcs-${item.id}`, landed) }),
    textProp(props, 'kicker') ? h(LeadIn, { colors, frame, start: 2, room, text: textProp(props, 'kicker') }) : null,
    h('div', { style: { transform: `${TILT} scale(${kick})` } }, h(YearReels, { colors, year, size: yearSize(Math.min(room, 1300), year), offset })),
    title
      ? h(RuleFrame, { colors, width: Math.min(width - 80, 900), frame, start: landed, seed: `year-rules-${item.id}`, bolt: false, arcs: false, content: band => bandText(colors, band, title, reveal(frame, landed + 4, 12)) })
      : null,
    h(AbsoluteFill, { style: { background: colors.soft, opacity: flash } }),
  )
}

const YearStats: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const props = item.templateProps
  const landscape = width > height
  const safe = safeInsets(width, height)
  const rows = listProp(props, 'stats').filter(Boolean).slice(0, 4)
  const starts = yearStatFrames(item.duration, rows.length)
  const headline = textProp(props, 'headline')
  // Stacked rows share the height below the headline; in landscape they share the width.
  const top = isTall(width, height) ? safe.top : safe.top - 60
  const space = height - (landscape ? 0 : top + safe.bottom + 330)
  const rowHeight = Math.min(300, space / Math.max(1, rows.length))
  const columnWidth = landscape ? (width - 200) / Math.max(1, rows.length) : centredWidth(width, height)
  const stats = rows.map((row, index) => {
    const { value, label } = parseStatRow(row)
    const start = starts[index]!
    const count = interpolate(frame, [start, start + 18], [0, 1], { ...clamp, easing: t => 1 - (1 - t) ** 3 })
    const size = Math.min(landscape ? 230 : rowHeight * 0.68, fitSize(value, columnWidth, 300, { extra: LEAN }))
    return h(
      'div',
      { key: index, style: { width: columnWidth, display: 'flex', flexDirection: 'column', alignItems: 'center' } },
      h('div', { style: slam(reveal(frame, start, 8), 1.5, { ...gradientText(colors, 26, index % 2 === 1), fontSize: size, lineHeight: 1, letterSpacing: -4, whiteSpace: 'nowrap', transform: 'skewX(-8deg)' }) }, countUp(value, count)),
      label ? h('div', { style: { ...display, fontSize: fitSize(label, columnWidth, Math.min(TYPE.fact, rowHeight * 0.2), { spacing: 0.1, extra: LEAN }), lineHeight: 1.1, letterSpacing: 4, whiteSpace: 'nowrap', textShadow: glow(colors, 20), opacity: reveal(frame, start + 4, 10) } }, label) : null,
    )
  })
  return h(
    AbsoluteFill,
    { style: { padding: landscape ? '70px 100px' : `${top}px 70px ${safe.bottom}px`, alignItems: 'center', justifyContent: landscape ? 'center' : undefined, gap: landscape ? 60 : 20 } },
    headline
      ? h(RuleFrame, { colors, width: Math.min(width - 60, 900), frame, seed: `stats-rules-${item.id}`, content: band => bandText(colors, band, headline, reveal(frame, 4, 12)) })
      : null,
    h('div', { style: { flex: landscape ? undefined : 1, display: 'flex', flexDirection: landscape ? 'row' : 'column', alignItems: 'center', justifyContent: 'space-evenly', transform: TILT } }, stats),
  )
}

/** Size of a tour stop's place next to its name. */
const PLACE_SCALE = 0.8

const YearTour: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const props = item.templateProps
  const landscape = width > height
  const safe = safeInsets(width, height)
  const gigs = listProp(props, 'gigs').filter(Boolean).slice(0, 16).map(parseTourRow)
  const starts = yearTourFrames(item.duration, gigs.length)
  const headline = textProp(props, 'headline')
  const closing = textProp(props, 'closing')
  const columns = landscape && gigs.length > 6 ? 2 : 1
  const perColumn = Math.ceil(gigs.length / columns)
  const padding = isTall(width, height) ? safe : { top: landscape ? 50 : safe.top - 60, bottom: landscape ? 50 : safe.bottom - 20, left: 60, right: 60 }
  const headWidth = Math.min(width - 60, landscape ? 700 : 900)
  // The list takes what the headline (rule frame) and the closing line leave over.
  const space = height - padding.top - padding.bottom - headWidth * 0.36 - 90
  const rowHeight = Math.min(100, space / Math.max(1, perColumn))
  const columnWidth = Math.min(920, (width - padding.left - padding.right - (columns - 1) * 70) / columns)
  const size = Math.min(TYPE.fact, rowHeight * 0.56)
  const list = gigs.map((gig, index) => {
    const t = reveal(frame, starts[index]!, 7)
    // Long names shrink to stay on their line.
    const room = columnWidth - size * 5.2
    const ems = textEms(gig.title) + (gig.place ? PLACE_SCALE * textEms(gig.place, { font: 'body' }) + 0.5 : 0)
    const fit = Math.min(1, room / (size * ems))
    return h(
      'div',
      {
        key: index,
        style: {
          width: columnWidth,
          height: rowHeight,
          display: 'flex',
          alignItems: 'center',
          borderBottom: (index + 1) % perColumn && index < gigs.length - 1 ? `1px solid ${colors.accent}40` : '1px solid transparent',
          opacity: t,
          transform: `translateX(${(1 - t) * -70}px)`,
          filter: t < 1 ? `brightness(${1 + (1 - t) * 1.5})` : undefined,
        },
      },
      h('div', { style: { ...gradientText(colors, 10), width: size * 5, flexShrink: 0, fontSize: size, lineHeight: 1.1, whiteSpace: 'nowrap' } }, gig.date),
      h('div', { style: { ...display, fontStyle: 'normal', flex: 1, fontSize: size * fit, lineHeight: 1.1, whiteSpace: 'nowrap', textShadow: '0 4px 18px rgba(0,0,0,.8)' } }, gig.title),
      gig.place ? h('div', { style: { ...body, fontSize: size * PLACE_SCALE * fit, fontWeight: 700, color: colors.soft, whiteSpace: 'nowrap', textShadow: '0 4px 18px rgba(0,0,0,.8)' } }, gig.place) : null,
    )
  })
  return h(
    AbsoluteFill,
    { style: { padding: `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`, alignItems: 'center', gap: 24 } },
    headline
      ? h(RuleFrame, { colors, width: headWidth, frame, seed: `tour-rules-${item.id}`, content: band => bandText(colors, band, headline, reveal(frame, 4, 12)) })
      : null,
    h(
      'div',
      { style: { flex: 1, display: 'flex', alignItems: 'center', gap: 70 } },
      Array.from({ length: columns }, (_, column) =>
        h('div', { key: column, style: { alignSelf: columns > 1 ? 'flex-start' : undefined } }, list.slice(column * perColumn, (column + 1) * perColumn))),
    ),
    closing ? h(Kicker, { colors, style: { textAlign: 'center', opacity: reveal(frame, (starts.at(-1) ?? 14) + 8, 12) } }, closing) : null,
  )
}

const YearMoment: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const colors = colorsFor(item)
  const props = item.templateProps
  const month = textProp(props, 'month')
  const year = textProp(props, 'year')
  const title = textProp(props, 'title')
  const place = textProp(props, 'place')
  const safe = safeInsets(width, height)
  const badgeWidth = 330
  const left = safe.left - 20
  const ringSize = (2 * EMBLEM_RING.radius * badgeWidth) / BRAND_LOGOS.emblem.width
  const frameWidth = ruleFrameWidth(left + badgeWidth - 80, width - safe.right, 860)
  return h(
    AbsoluteFill,
    null,
    h(
      'div',
      { style: { position: 'absolute', left, bottom: safe.bottom + 25, display: 'flex', alignItems: 'center' } },
      h(TextShade, { opacity: reveal(frame, 0, 10) }),
      h(
        RingBadge,
        { colors, width: badgeWidth, frame, start: 0, seed: `moment-ring-${item.id}`, bolt: false },
        h('div', { style: slam(reveal(frame, 8, 8), 1.5, { ...gradientText(colors, 18), fontSize: ringSize * Math.min(0.34, 1.1 / Math.max(3, month.length)), lineHeight: 1, letterSpacing: -2, transform: 'skewX(-8deg)' }) }, month),
        year ? h('div', { style: { ...display, fontSize: ringSize * 0.13, letterSpacing: 6, color: colors.soft, textShadow: `0 0 14px ${colors.glow}`, opacity: reveal(frame, 12, 10) } }, year) : null,
      ),
      h(
        'div',
        { style: { position: 'relative', marginLeft: -80 } },
        title ? h(RuleFrame, { colors, width: frameWidth, frame, start: 2, seed: `moment-rules-${item.id}`, arcs: false, content: band => bandText(colors, band, title, reveal(frame, 6, 12)) }) : null,
        place ? h(Kicker, { colors, size: kickerSize(place, frameWidth * 0.68), style: { maxWidth: frameWidth * 0.7, marginLeft: frameWidth * 0.2, transform: TILT, opacity: reveal(frame, 14, 10), textShadow: '0 4px 18px rgba(0,0,0,.8)' } }, place) : null,
      ),
    ),
  )
}

const YearChange: React.FC<TemplateRenderProps> = ({ item, frame, width, height }) => {
  const room = centredWidth(width, height)
  const colors = colorsFor(item)
  const props = item.templateProps
  const from = textProp(props, 'fromYear').trim()
  const to = textProp(props, 'toYear').trim()
  const cta = textProp(props, 'cta')
  const change = yearChangeAt(item.duration)
  const changed = frame >= change
  const flash = interpolate(frame, [change - 1, change, change + 12], [0, 0.85, 0], clamp)
  const kick = interpolate(frame, [change - 1, change, change + 9], [1, 1.12, 1], clamp)
  // The reels strain towards the new year first, then roll and lock on the flash.
  const roll = interpolate(frame, [change - 12, change], [0, 1], { ...clamp, easing: t => t ** 3 })
  const offset = (index: number) => {
    const steps = (Number(to[index]) - Number(from[index]) + 10) % 10
    return Number.isNaN(steps) ? 0 : steps * (1 - roll)
  }
  const line = textProp(props, changed ? 'after' : 'before')
  const landscape = width > height
  return h(
    AbsoluteFill,
    { style: { alignItems: 'center', justifyContent: 'center', gap: landscape ? 26 : 44 } },
    h(AbsoluteFill, { style: { background: `radial-gradient(circle at 50% 48%, ${colors.glow}, transparent 60%)`, opacity: changed ? 0.5 : 0.15 + roll * 0.35 } }),
    changed ? h(ArcBurst, { colors, width: Math.min(width * 1.15, 1700), opacity: flicker(frame, `change-arcs-${item.id}`, change) }) : null,
    h('div', { style: { minHeight: TYPE.lead } }, line ? h(LeadIn, { colors, frame, start: changed ? change + 2 : 4, room, text: line }) : null),
    h(
      'div',
      { style: slam(reveal(frame, 4, 8), 1.4, { transform: `${TILT} scale(${kick})` }) },
      // Before the roll starts the old year stands as typed, also when the years differ in length.
      h(YearReels, { colors, year: frame < change - 12 ? from : to, size: yearSize(Math.min(room, 1300), to), offset: frame < change - 12 ? () => 0 : offset }),
    ),
    h(NeonRule, { colors, width: 620, progress: reveal(frame, change + 4, 14) }),
    cta ? h(CtaButton, { colors, frame, start: change + 14, icon: iconOf(item, 'ctaIcon'), label: cta }) : h('div', { style: { height: 84 } }),
    h(AbsoluteFill, { style: { background: `radial-gradient(circle, #ffffff, ${colors.soft})`, opacity: flash } }),
  )
}

/**
 * Templates that fill the canvas themselves and therefore draw the festive
 * scenery between their own background and content.
 */
export const OWN_SCENERY: readonly MotionTemplateKey[] = ['clip-recap', 'bolt-transition']

export const MOTION_TEMPLATE_COMPONENTS: Record<MotionTemplateKey, React.FC<TemplateRenderProps>> = {
  'gig-announcement': GigAnnouncement,
  'recap-intro': RecapIntro,
  'review': ReviewQuote,
  'upcoming-gigs': UpcomingGigs,
  'logo-sting': LogoSting,
  'lower-third': LowerThird,
  'hype-title': HypeTitle,
  'photo-drop': PhotoDrop,
  'clip-recap': ClipRecap,
  'neon-logo-reveal': NeonLogoReveal,
  'lightning-banner': LightningBanner,
  'electric-gig-poster': ElectricGigPoster,
  'now-playing': NowPlaying,
  'bolt-transition': BoltTransition,
  'neon-outro': NeonOutro,
  'wait-for-it': WaitForIt,
  'wait-for-it-lower-third': WaitForItLowerThird,
  'year-intro': YearIntro,
  'year-stats': YearStats,
  'year-tour': YearTour,
  'year-moment': YearMoment,
  'year-change': YearChange,
}
