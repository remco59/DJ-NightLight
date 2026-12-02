/** Widths the media endpoint renders as WebP via `?w=`. Keep this list short: every entry is a cached file per image. */
export const RESPONSIVE_IMAGE_WIDTHS = [640, 1280, 1920] as const

const MEDIA_PATH = /^\/api\/media\/[0-9a-f-]{36}$/i

/**
 * `src`/`srcset` for an image URL. Uploaded media gets resized WebP candidates;
 * anything else (external URLs, static files) is passed through untouched.
 */
export function responsiveImage(url: string | null | undefined, fallbackWidth: (typeof RESPONSIVE_IMAGE_WIDTHS)[number] = 1280) {
  if (!url) return { src: undefined, srcset: undefined }
  const [path, query] = url.split('?')
  if (!path || query || !MEDIA_PATH.test(path)) return { src: url, srcset: undefined }
  return {
    src: `${path}?w=${fallbackWidth}`,
    srcset: RESPONSIVE_IMAGE_WIDTHS.map(width => `${path}?w=${width} ${width}w`).join(', '),
  }
}

/** Widths of the self-hosted fallback photos (see scripts/generate-home-images.mjs). */
export const STATIC_PHOTO_WIDTHS = [640, 960, 1280, 1600] as const

/** Self-hosted stock photos shown while the CMS has no uploads. Dimensions are the largest rendition. */
export const STATIC_PHOTOS = {
  hero: { width: 1600, height: 1067 },
  crowd: { width: 1600, height: 900 },
  wedding: { width: 1600, height: 2844 },
  club: { width: 1600, height: 1066 },
} as const

export type StaticPhotoName = keyof typeof STATIC_PHOTOS

const STATIC_PHOTO_URL = /^\/images\/home\/([a-z]+)$/

/**
 * Fallback URLs are written as `/images/home/<name>`; this turns one into AVIF and
 * WebP srcsets plus intrinsic size. Returns null for any other URL (CMS uploads).
 */
export function staticPhoto(url: string | null | undefined) {
  const name = url?.match(STATIC_PHOTO_URL)?.[1] as StaticPhotoName | undefined
  if (!name || !(name in STATIC_PHOTOS)) return null
  const srcset = (ext: 'avif' | 'webp') => STATIC_PHOTO_WIDTHS.map(width => `/images/home/${name}-${width}.${ext} ${width}w`).join(', ')
  return {
    avifSrcset: srcset('avif'),
    src: `/images/home/${name}-1280.webp`,
    srcset: srcset('webp'),
    ...STATIC_PHOTOS[name],
  }
}
