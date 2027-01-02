import { stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { findPressFile, PRESS_FILES, PRESS_KIT_DIRECTORY } from '../../shared/press-kit'

/** A press file that is present on disk, or null. Only names from the fixed list reach the filesystem. */
export async function statPressFile(root: string, name: string | undefined) {
  const file = findPressFile(name)
  if (!file) return null
  const path = join(resolve(root), PRESS_KIT_DIRECTORY, file.name)
  const info = await stat(path).catch(() => null)
  if (!info?.isFile() || !info.size) return null
  return { ...file, path, size: info.size, version: Math.floor(info.mtimeMs / 1000) }
}

export async function listPressFiles(root: string) {
  const files = await Promise.all(PRESS_FILES.map(file => statPressFile(root, file.name)))
  return files
    .filter(file => file !== null)
    .map(({ name, size, version }) => ({ name, size, version }))
}
