/** Folder inside the uploads storage that holds the press kit files (see docs/MEDIA_STORAGE.md). */
export const PRESS_KIT_DIRECTORY = 'perskit'

type PressFile = { name: string, type: string }
export type PressDocument = PressFile & { title: string, detail: string }
export type PressPhoto = PressFile & { alt: string }

const PDF = 'application/pdf'
const JPEG = 'image/jpeg'

export const PRESS_KIT_ZIP: PressFile = { name: 'DJ-NightLight_Perskit.zip', type: 'application/zip' }

export type PressVideo = { title: string, detail: string, poster: PressFile, web: PressFile, original: PressFile }

/** `web` plays on the page, `original` is the full-quality download. */
function pressVideo(title: string, detail: string, base: string, original = base): PressVideo {
  return {
    title,
    detail,
    poster: { name: `${base}-poster.jpg`, type: JPEG },
    web: { name: `${base}-web.mp4`, type: 'video/mp4' },
    original: { name: `${original}.mp4`, type: 'video/mp4' },
  }
}

export const PRESS_VIDEOS: PressVideo[] = [
  pressVideo('Showreel', '30 seconden', 'DJ-NightLight_showreel', 'DJ-NightLight_showreel-30s'),
  pressVideo('Recap 2026', '2 minuten', 'DJ-NightLight_recap-2026'),
  pressVideo('Recap 2025', 'Ruim 1 minuut', 'DJ-NightLight_recap-2025'),
]

export const PRESS_DOCUMENTS: PressDocument[] = [
  { name: 'DJ-NightLight_EPK_NL.pdf', type: PDF, title: 'EPK', detail: 'Nederlands' },
  { name: 'DJ-NightLight_EPK_EN.pdf', type: PDF, title: 'EPK', detail: 'Engels' },
  { name: 'DJ-NightLight_rider_NL.pdf', type: PDF, title: 'Technische rider', detail: 'Nederlands' },
  { name: 'DJ-NightLight_rider_EN.pdf', type: PDF, title: 'Technische rider', detail: 'Engels' },
]

export const PRESS_PHOTOS: PressPhoto[] = [
  { name: 'DJ-NightLight_foto-1.jpg', type: JPEG, alt: 'DJ NightLight achter de decks' },
  { name: 'DJ-NightLight_foto-2.jpg', type: JPEG, alt: 'DJ NightLight lachend met koptelefoon' },
  { name: 'DJ-NightLight_foto-3.jpg', type: JPEG, alt: 'DJ NightLight wijst naar de camera' },
  { name: 'DJ-NightLight_foto-4.jpg', type: JPEG, alt: 'DJ NightLight met zijn handen omhoog' },
  { name: 'DJ-NightLight_foto-5.jpg', type: JPEG, alt: 'DJ NightLight aan het mixen in blauw licht' },
  { name: 'DJ-NightLight_foto-6.jpg', type: JPEG, alt: 'DJ NightLight met microfoon' },
]

/** Everything the public press route may serve. A name outside this list is never read from disk. */
export const PRESS_FILES: PressFile[] = [
  PRESS_KIT_ZIP,
  ...PRESS_VIDEOS.flatMap(video => [video.poster, video.web, video.original]),
  ...PRESS_DOCUMENTS,
  ...PRESS_PHOTOS,
]

export function findPressFile(name: string | undefined) {
  return PRESS_FILES.find(file => file.name === name)
}

export function pressFileUrl(name: string, version?: number, download = false) {
  const query = new URLSearchParams()
  if (version) query.set('v', String(version))
  if (download) query.set('download', '1')
  const suffix = query.toString()
  return `/api/public/press/${encodeURIComponent(name)}${suffix ? `?${suffix}` : ''}`
}

/** File size the way a visitor reads it: `149 MB`, `4,3 MB`, `800 kB`. */
export function formatFileSize(bytes: number) {
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1000))} kB`
  const megabytes = bytes / 1_000_000
  return `${megabytes.toLocaleString('nl-NL', { maximumFractionDigits: megabytes < 10 ? 1 : 0 })} MB`
}
