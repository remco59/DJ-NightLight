// Synthesises public/sfx/tick.wav: the clock tick of the Wait For It template.
// Unlike the other effects it uses no recording, so it carries no third-party
// rights.
//
//   node scripts/sfx/generate-tick.mjs
//
// Length, format and level follow scripts/sfx/process-sfx.mjs; the length must
// match TEMPLATE_SOUNDS in shared/template-sounds.ts.

import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const RATE = 44100
const SECONDS = 0.2
/** Level of the loudest 20 ms, in dBFS, and the sample ceiling after levelling. */
const TARGET_RMS_PEAK = -12
const CEILING = 0.89

const count = Math.round(RATE * SECONDS)
let seed = 7
const noise = () => {
  seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
  return seed / 0x3fffffff - 1
}
// A click of noise on a few inharmonic, quickly damped modes: a wooden escapement.
const MODES = [[620, 0.5, 38], [1480, 0.7, 60], [2630, 0.9, 85], [4350, 0.5, 130]]
const samples = Array.from({ length: count }, (_, index) => {
  const t = index / RATE
  const body = MODES.reduce((sum, [hz, level, damping]) => sum + Math.sin(2 * Math.PI * hz * t) * level * Math.exp(-damping * t), 0)
  const click = noise() * 1.2 * Math.exp(-700 * t)
  const fade = Math.min(1, (SECONDS - t) / 0.03)
  return (body + click) * fade
})

const window = Math.round(RATE * 0.02)
let loudest = 0
for (let start = 0; start + window <= count; start += window) {
  loudest = Math.max(loudest, Math.sqrt(samples.slice(start, start + window).reduce((sum, value) => sum + value * value, 0) / window))
}
const gain = 10 ** (TARGET_RMS_PEAK / 20) / loudest

const data = Buffer.alloc(count * 4)
samples.forEach((sample, index) => {
  const value = Math.round(Math.max(-CEILING, Math.min(CEILING, sample * gain)) * 32767)
  data.writeInt16LE(value, index * 4)
  data.writeInt16LE(value, index * 4 + 2)
})
const header = Buffer.alloc(44)
header.write('RIFF', 0)
header.writeUInt32LE(36 + data.length, 4)
header.write('WAVEfmt ', 8)
header.writeUInt32LE(16, 16)
header.writeUInt16LE(1, 20)
header.writeUInt16LE(2, 22)
header.writeUInt32LE(RATE, 24)
header.writeUInt32LE(RATE * 4, 28)
header.writeUInt16LE(4, 32)
header.writeUInt16LE(16, 34)
header.write('data', 36)
header.writeUInt32LE(data.length, 40)
writeFileSync(resolve('public/sfx/tick.wav'), Buffer.concat([header, data]))
