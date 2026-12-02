// Builds the self-hosted fallback photos used by the public pages when the CMS
// holds no uploads of its own (public/images/home/<name>-<width>.{avif,webp}).
//
//   node scripts/generate-home-images.mjs [sourceDir]
//
// sourceDir holds the original JPEGs as <name>.jpg (downloaded once from the
// Unsplash URLs below, at w=2200). The files are not content-hashed: when a
// photo changes, give it a new name so caches pick it up.
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'

const SOURCES = {
  hero: 'photo-1763630055101-2f6d6305dc38',
  crowd: 'photo-1768054485751-bab2eda850b8',
  wedding: 'photo-1769230383260-69026dbb3abf',
  club: 'photo-1774301810239-99502e33180e',
}
const WIDTHS = [640, 960, 1280, 1600]
const sourceDir = process.argv[2] || '.'
const outDir = join(import.meta.dirname, '..', 'public', 'images', 'home')
await mkdir(outDir, { recursive: true })

const dimensions = {}
for (const [name, photo] of Object.entries(SOURCES)) {
  const input = join(sourceDir, `${photo.replace('photo-', '')}.jpg`)
  const meta = await sharp(input).metadata()
  dimensions[name] = { width: WIDTHS.at(-1), height: Math.round(WIDTHS.at(-1) * meta.height / meta.width) }
  for (const width of WIDTHS) {
    const base = sharp(input).rotate().resize({ width, withoutEnlargement: true })
    await base.clone().avif({ quality: 55, effort: 6 }).toFile(join(outDir, `${name}-${width}.avif`))
    await base.clone().webp({ quality: 78, effort: 6 }).toFile(join(outDir, `${name}-${width}.webp`))
  }
}
console.log(JSON.stringify(dimensions, null, 2))
