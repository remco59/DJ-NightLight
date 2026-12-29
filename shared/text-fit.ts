// Sizes template text from the real letter widths of the bundled fonts. Guessing
// from the number of characters cut off words with wide letters ("ZATERDAG").

import { BODY_WIDTHS, DISPLAY_WIDTHS } from './font-widths'

export type TextStyle = {
  /** `display` text is drawn in capitals. */
  font?: 'display' | 'body'
  /** Letter spacing in em. */
  spacing?: number
  /** Room in em for padding and for slanted letters leaning out of their box. */
  extra?: number
}

/** Characters outside the table (emoji, other scripts) count as a wide letter. */
const UNKNOWN_WIDTH = 1000

/** Width of one line of text in em. */
export function textEms(text: string, { font = 'display', spacing = 0, extra = 0 }: TextStyle = {}) {
  const table = font === 'display' ? DISPLAY_WIDTHS : BODY_WIDTHS
  const characters = [...(font === 'display' ? text.toUpperCase() : text)]
  return characters.reduce((sum, character) => sum + (table[character] ?? UNKNOWN_WIDTH), 0) / 1000 + characters.length * spacing + extra
}

/** Largest font size, up to `max`, at which the text fits on one line of `room` px. */
export function fitSize(text: string, room: number, max: number, style: TextStyle = {}) {
  const ems = textEms(text, style)
  return ems > 0 ? Math.min(max, room / ems) : max
}

/** Breaks text between words into lines of at most `room` px, as the browser does. */
export function wrapText(text: string, room: number, size: number, style: TextStyle = {}) {
  const lines: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = lines.length ? `${lines.at(-1)} ${word}` : word
    if (lines.length && textEms(joined, style) * size <= room) lines[lines.length - 1] = joined
    else lines.push(word)
  }
  return lines
}

/** Splits words over exactly `count` lines so that the widest line is as narrow as possible. */
function balance(words: string[], count: number, style: TextStyle): string[] {
  if (count <= 1) return [words.join(' ')]
  let best: string[] = []
  let bestWidth = Infinity
  for (let at = 1; at <= words.length - count + 1; at++) {
    const lines = [words.slice(0, at).join(' '), ...balance(words.slice(at), count - 1, style)]
    const widest = Math.max(...lines.map(line => textEms(line, style)))
    if (widest < bestWidth) [best, bestWidth] = [lines, widest]
  }
  return best
}

/**
 * Lays a title out over up to `maxLines` lines at the largest size that fits.
 * Another line is only added when it makes the text clearly bigger.
 */
export function fitLines(text: string, room: number, max: number, maxLines: number, style: TextStyle = {}) {
  const words = text.split(/\s+/).filter(Boolean)
  let best = { lines: [words.join(' ')], size: fitSize(words.join(' '), room, max, style) }
  for (let count = 2; count <= Math.min(maxLines, words.length); count++) {
    const lines = balance(words, count, style)
    const size = Math.min(...lines.map(line => fitSize(line, room, max, style)))
    if (size > best.size * 1.25) best = { lines, size }
  }
  return best
}
