/**
 * What Instagram draws over a 9:16 Reel or Story (at 1080×1920): the account
 * bar on top, caption and audio at the bottom, the action buttons on the right.
 * The editor's safe-zone guide and the templates both use these insets.
 */
export const REEL_SAFE_ZONE = { top: 250, bottom: 420, left: 60, right: 130 } as const

export type Insets = { top: number, bottom: number, left: number, right: number }

/** Canvases tall enough to be shown as a Reel or Story. */
export function isTall(width: number, height: number) {
  return height / width > 1.5
}

/**
 * Keep-clear insets of a template canvas (virtual units, short side 1080).
 * Text stays inside them; neon rules, bolts and arcs may run past. Canvases
 * that are not shown as a Reel only keep a small margin.
 */
export function safeInsets(width: number, height: number): Insets {
  return isTall(width, height) ? { ...REEL_SAFE_ZONE } : { top: 90, bottom: 90, left: 40, right: 40 }
}

/** Widest text that is centred on the canvas and still clears both side insets. */
export function centredWidth(width: number, height: number) {
  const { left, right } = safeInsets(width, height)
  return width - 2 * Math.max(left, right, 55)
}
