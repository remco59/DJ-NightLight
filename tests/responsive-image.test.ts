import { describe, expect, it } from 'vitest'
import { responsiveImage, staticPhoto } from '../shared/responsive-image'

const id = 'cb6697e2-1f72-48ca-9fe9-08103031ae68'

describe('responsiveImage', () => {
  it('offers resized WebP candidates for uploaded media', () => {
    expect(responsiveImage(`/api/media/${id}`, 640)).toEqual({
      src: `/api/media/${id}?w=640`,
      srcset: `/api/media/${id}?w=640 640w, /api/media/${id}?w=1280 1280w, /api/media/${id}?w=1920 1920w`,
    })
  })

  it('passes other URLs through untouched', () => {
    expect(responsiveImage('https://images.example.test/photo.jpg')).toEqual({ src: 'https://images.example.test/photo.jpg', srcset: undefined })
    expect(responsiveImage(`/api/media/${id}?variant=thumb`)).toEqual({ src: `/api/media/${id}?variant=thumb`, srcset: undefined })
    expect(responsiveImage(null)).toEqual({ src: undefined, srcset: undefined })
  })
})

describe('staticPhoto', () => {
  it('describes a self-hosted fallback photo', () => {
    const photo = staticPhoto('/images/home/hero')
    expect(photo).toMatchObject({ src: '/images/home/hero-1280.webp', width: 1600, height: 1067 })
    expect(photo?.avifSrcset).toBe('/images/home/hero-640.avif 640w, /images/home/hero-960.avif 960w, /images/home/hero-1280.avif 1280w, /images/home/hero-1600.avif 1600w')
    expect(photo?.srcset).toContain('/images/home/hero-1600.webp 1600w')
  })

  it('ignores uploads, external URLs and unknown names', () => {
    expect(staticPhoto(`/api/media/${id}`)).toBeNull()
    expect(staticPhoto('https://images.example.test/photo.jpg')).toBeNull()
    expect(staticPhoto('/images/home/nope')).toBeNull()
    expect(staticPhoto(null)).toBeNull()
  })
})
