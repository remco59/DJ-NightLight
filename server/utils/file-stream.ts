import { createReadStream } from 'node:fs'
import type { H3Event } from 'h3'

/** Parses a single `bytes=start-end` range; null when absent or unsatisfiable. */
export function parseRange(header: string | undefined, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() || '')
  if (!match || (!match[1] && !match[2])) return null
  let start = match[1] ? Number(match[1]) : size - Number(match[2])
  let end = match[1] && match[2] ? Number(match[2]) : size - 1
  start = Math.max(0, start)
  end = Math.min(size - 1, end)
  if (start > end || start >= size) return null
  return { start, end }
}

/** Streams a file with byte-range support, so players can seek and downloads can resume. */
export function streamFile(event: H3Event, file: { path: string, size: number, type: string, cacheControl: string }) {
  setHeader(event, 'content-type', file.type)
  setHeader(event, 'accept-ranges', 'bytes')
  setHeader(event, 'cache-control', file.cacheControl)
  const rangeHeader = getRequestHeader(event, 'range')
  const range = parseRange(rangeHeader, file.size)
  if (rangeHeader && !range) {
    setHeader(event, 'content-range', `bytes */${file.size}`)
    throw createError({ statusCode: 416, statusMessage: 'Het gevraagde bereik is niet beschikbaar' })
  }
  if (range) {
    event.node.res.statusCode = 206
    setHeader(event, 'content-range', `bytes ${range.start}-${range.end}/${file.size}`)
    setHeader(event, 'content-length', range.end - range.start + 1)
    return sendStream(event, createReadStream(file.path, range))
  }
  setHeader(event, 'content-length', file.size)
  return sendStream(event, createReadStream(file.path))
}
