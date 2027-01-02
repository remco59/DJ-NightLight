import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { formatFileSize, PRESS_FILES, PRESS_KIT_DIRECTORY, PRESS_KIT_ZIP, pressFileUrl } from '../shared/press-kit'
import { parseRange } from '../server/utils/file-stream'
import { listPressFiles, statPressFile } from '../server/utils/press-kit'

let root: string

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'press-kit-'))
  await mkdir(join(root, PRESS_KIT_DIRECTORY))
  await writeFile(join(root, PRESS_KIT_DIRECTORY, PRESS_KIT_ZIP.name), 'zip')
  await writeFile(join(root, PRESS_KIT_DIRECTORY, 'private.txt'), 'secret')
  await writeFile(join(root, 'outside.jpg'), 'secret')
})
afterAll(() => rm(root, { recursive: true, force: true }))

describe('press files', () => {
  it('uses unique, plain file names', () => {
    const names = PRESS_FILES.map(file => file.name)
    expect(new Set(names).size).toBe(names.length)
    for (const name of names) expect(name).toMatch(/^[A-Za-z0-9_-]+\.(zip|pdf|mp4|jpg)$/)
  })

  it('lists only known files that exist', async () => {
    expect(await listPressFiles(root)).toEqual([{ name: PRESS_KIT_ZIP.name, size: 3, version: expect.any(Number) }])
    expect(await listPressFiles(join(root, 'missing'))).toEqual([])
  })

  it('never serves a name outside the list', async () => {
    expect(await statPressFile(root, PRESS_KIT_ZIP.name)).toMatchObject({ size: 3, type: 'application/zip' })
    for (const name of ['private.txt', '../outside.jpg', '..\\outside.jpg', '', undefined]) {
      expect(await statPressFile(root, name)).toBeNull()
    }
  })
})

describe('press links', () => {
  it('adds the version and the download flag', () => {
    expect(pressFileUrl('a.pdf')).toBe('/api/public/press/a.pdf')
    expect(pressFileUrl('a.pdf', 12, true)).toBe('/api/public/press/a.pdf?v=12&download=1')
  })

  it('formats sizes in Dutch', () => {
    expect(formatFileSize(149_970_904)).toBe('150 MB')
    expect(formatFileSize(4_323_109)).toBe('4,3 MB')
    expect(formatFileSize(796_483)).toBe('796 kB')
  })
})

describe('byte ranges', () => {
  it('reads open, closed and suffix ranges', () => {
    expect(parseRange('bytes=0-9', 100)).toEqual({ start: 0, end: 9 })
    expect(parseRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 })
    expect(parseRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 })
  })

  it('rejects ranges outside the file', () => {
    expect(parseRange('bytes=100-', 100)).toBeNull()
    expect(parseRange('items=0-1', 100)).toBeNull()
    expect(parseRange(undefined, 100)).toBeNull()
  })
})
