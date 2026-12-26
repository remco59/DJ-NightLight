import type React from 'react'
import { createElement as h } from 'react'
import { AbsoluteFill, interpolate, useVideoConfig } from 'remotion'
import { SNOW_DRIFT, festiveHat, festiveScenery, type FestiveArt, type FestiveShape, type FestiveTheme } from '../shared/festive-art'

// React side of the holiday decorations; the art itself lives in
// shared/festive-art.ts and is shared with the photo editor.

function shapeNodes(shapes: FestiveShape[]) {
  return shapes.map((shape, index) =>
    h('path', {
      key: index,
      d: shape.d,
      fill: shape.fill ?? 'none',
      stroke: shape.stroke,
      strokeWidth: shape.strokeWidth,
      strokeLinecap: 'round',
      opacity: shape.opacity,
    }),
  )
}

/** Ornaments in the coordinates of a (positioned) parent, whose size does not matter. */
export const FestiveOrnaments: React.FC<{
  art: FestiveArt[]
  /** Units of the art per parent pixel, e.g. a logo canvas drawn smaller. */
  scale?: number
  style?: React.CSSProperties
}> = ({ art, scale = 1, style }) =>
  h(
    'svg',
    { width: 1, height: 1, style: { position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none', ...style } },
    h(
      'g',
      { transform: `scale(${scale})` },
      art.map((entry, index) => {
        const size = entry.scale ?? 1
        return h(
          'g',
          { key: index, transform: `translate(${entry.x ?? 0} ${entry.y ?? 0}) rotate(${entry.rotate ?? 0}) scale(${entry.flip ? -size : size} ${size})` },
          shapeNodes(entry.shapes),
        )
      }),
    ),
  )

/** Snow, or fireworks and confetti, over the whole canvas. */
export const FestiveScenery: React.FC<{
  theme: FestiveTheme
  layer: 'back' | 'front'
  frame: number
  /** Design units: the short side is 1080. */
  width: number
  height: number
  opacity?: number
}> = ({ theme, layer, frame, width, height, opacity = 1 }) => {
  const { fps } = useVideoConfig()
  // Templates without an entrance animation still ease into the weather.
  const fadeIn = interpolate(frame, [0, 8], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  return h(
    AbsoluteFill,
    { style: { opacity: opacity * fadeIn, pointerEvents: 'none' } },
    h('svg', { width: '100%', height: '100%', viewBox: `0 0 ${width} ${height}` }, shapeNodes(festiveScenery(theme, layer, width, height, frame / fps))),
  )
}

/** Snow heaped on the top corners of the (positioned) parent box. */
export const SnowDrifts: React.FC<{ scale?: number }> = ({ scale = 1 }) => [
  h(FestiveOrnaments, { key: 'left', art: [{ shapes: SNOW_DRIFT, scale }] }),
  h(FestiveOrnaments, { key: 'right', art: [{ shapes: SNOW_DRIFT, scale: scale * 0.7, flip: true }], style: { left: '100%' } }),
]

/** A hat with its brim at (x, y) of the (positioned) parent box. */
export const Hat: React.FC<{ theme: FestiveTheme, size: number, x?: number, y?: number }> = ({ theme, size, x = 0, y = 0 }) =>
  h(FestiveOrnaments, { art: [{ ...festiveHat(theme), x, y, scale: size / 200, rotate: -20, flip: theme === 'christmas' }] })

/** Put in front of a text: a hat on its first letter, however the text wraps. */
export const TextHat: React.FC<{ theme: FestiveTheme, fontSize: number }> = ({ theme, fontSize }) =>
  h(
    'span',
    { style: { position: 'relative', display: 'inline-block', width: 0, height: 0 } },
    h(Hat, { theme, size: fontSize * 0.85, x: fontSize * 0.2, y: fontSize * -0.62 }),
  )
