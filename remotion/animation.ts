import { Easing, interpolate, random } from 'remotion'
import type { EntranceAnimation, ExitAnimation } from '../shared/video-templates'

export type AnimationState = {
  opacity: number
  translateX: number
  translateY: number
  scale: number
  skew: number
  blur: number
}

const clampOptions = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const ease = Easing.bezier(0.16, 1, 0.3, 1)

function neutral(): AnimationState {
  return { opacity: 1, translateX: 0, translateY: 0, scale: 1, skew: 0, blur: 0 }
}

/** Smoothstep. */
const smooth = (t: number) => t * t * (3 - 2 * t)

/** State for one side of the animation; `t` runs 0 (hidden) → 1 (settled). */
function variantState(variant: EntranceAnimation | ExitAnimation, t: number, frame: number, direction: 1 | -1): AnimationState {
  const state = neutral()
  // An entrance arrives fast and settles. An exit is its own movement, not the entrance
  // backwards: that would stand still for most of its time and then vanish in a few frames.
  const leaving = direction === -1
  const eased = leaving ? 1 - (1 - t) ** 2 : ease(t)
  const opacity = leaving ? smooth(t) : 1 - (1 - t) ** 2
  switch (variant) {
    case 'fade':
      state.opacity = opacity
      break
    case 'fade-slide-up':
    case 'slide-down':
      state.opacity = opacity
      state.translateY = (1 - eased) * 90 * direction
      break
    case 'zoom':
      state.opacity = opacity
      state.scale = interpolate(eased, [0, 1], [1.45, 1])
      state.blur = (1 - eased) * 12
      break
    case 'zoom-out':
      state.opacity = opacity
      state.scale = interpolate(eased, [0, 1], [0.6, 1])
      break
    case 'whip':
      state.opacity = Math.min(1, opacity * 1.6)
      state.translateX = (1 - eased) * -900 * direction
      state.skew = (1 - eased) * -18 * direction
      state.blur = (1 - eased) * 18
      break
    case 'glitch': {
      const jitter = t < 1 ? (random(`glitch-${frame}`) - 0.5) * 60 * (1 - t) : 0
      state.opacity = t < 1 ? (random(`flicker-${frame}`) > 0.35 ? opacity : opacity * 0.2) : 1
      state.translateX = jitter
      state.skew = jitter / 6
      break
    }
    default:
      break
  }
  return state
}

/**
 * Combined entrance/exit state for an item at `frame` (relative to item start).
 * Entrance and exit windows are clamped so short items still animate cleanly.
 */
export function animationState(options: {
  frame: number
  duration: number
  entrance: EntranceAnimation
  exit: ExitAnimation
  entranceFrames: number
  exitFrames: number
}): AnimationState {
  const { frame, duration } = options
  const half = Math.max(1, Math.floor(duration / 2))
  const inFrames = Math.min(options.entranceFrames, half)
  const outFrames = Math.min(options.exitFrames, half)

  if (inFrames > 0 && options.entrance !== 'none' && frame < inFrames) {
    return variantState(options.entrance, interpolate(frame, [0, inFrames], [0, 1], clampOptions), frame, 1)
  }
  const exitStart = duration - outFrames
  if (outFrames > 0 && options.exit !== 'none' && frame >= exitStart) {
    // Fully gone on the last visible frame of the item.
    const exitEnd = Math.max(exitStart + 1, duration - 1)
    return variantState(options.exit, interpolate(frame, [exitStart, exitEnd], [1, 0], clampOptions), frame, -1)
  }
  return neutral()
}

/**
 * Opacity of the full-frame treatment behind a template. It always eases in,
 * also when the template has no entrance of its own, so the footage never jumps
 * from clear to dark, and it does not flicker along with a glitch.
 */
export function backdropFade(options: Omit<Parameters<typeof animationState>[0], 'exit' | 'entrance'> & { exit: ExitAnimation, minimum: number }) {
  const { frame, duration } = options
  const half = Math.max(1, Math.floor(duration / 2))
  const fadeIn = Math.min(half, Math.max(options.entranceFrames, options.minimum))
  const fadeOut = options.exit === 'none' ? 0 : Math.min(half, options.exitFrames)
  const opened = fadeIn > 0 ? smooth(interpolate(frame, [0, fadeIn], [0, 1], clampOptions)) : 1
  if (!fadeOut) return opened
  const end = Math.max(duration - fadeOut + 1, duration - 1)
  return opened * smooth(interpolate(frame, [duration - fadeOut, end], [1, 0], clampOptions))
}

export function animationStyle(state: AnimationState) {
  return {
    opacity: state.opacity,
    transform: `translate(${state.translateX}px, ${state.translateY}px) scale(${state.scale}) skewX(${state.skew}deg)`,
    filter: state.blur > 0.2 ? `blur(${state.blur}px)` : undefined,
  }
}

/** Staggered 0→1 reveal used for per-element build-ins inside templates. */
export function stagger(frame: number, index: number, delay = 4, length = 14) {
  return ease(interpolate(frame - index * delay, [0, length], [0, 1], clampOptions))
}
