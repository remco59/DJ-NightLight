import type React from 'react'
import { createElement as h } from 'react'
import { CameraMotionBlur } from '@remotion/motion-blur'
import { AbsoluteFill, Html5Audio, interpolate, Sequence, staticFile, useCurrentFrame, useRemotionEnvironment, useVideoConfig } from 'remotion'
import type {
  AudioClipItem,
  GraphicItem,
  ImageClipItem,
  ItemTransform,
  ProjectAssetMap,
  TrackKind,
  VideoClipItem,
  VideoProject,
} from '../shared/video-project'
import { graphicBackdrop, itemEnd, mediaFit } from '../shared/video-project'
import { mediaBoxSize } from '../shared/video-canvas'
import { isAnimated, itemOpacityAt, itemTransformAt, itemVolumeAt } from '../shared/video-keyframes'
import { animationState, animationStyle, backdropFade } from './animation'
import { MediaFill, cropClipPath } from './media'
import { MOTION_ACCENTS } from '../shared/video-templates'
import { graphicSoundCues, isWaitForIt, soundPlacement, TEMPLATE_SOUNDS, waitForItTiming } from '../shared/template-sounds'
import { itemBeats } from '../shared/template-beats'
import { instantLead, templateDuration, toTemplateFrames } from '../shared/template-time'
import { festiveTheme } from '../shared/festive-art'
import { FestiveScenery } from './festive'
import { MOTION_TEMPLATE_COMPONENTS, OWN_SCENERY } from './motion-templates'
import { blurSamples, itemBlurStrength, itemMoves, shutterAngle } from '../shared/video-motion-blur'
import { hasTransitions, supportsTransitions, tailFrames, type TransitionHost } from '../shared/video-transitions'
import { TransitionFrame } from './transitions'

// Single source of truth for what a project looks like. The editor mounts
// this component in @remotion/player and the render worker renders it with
// @remotion/renderer, so the preview is the export.

export type ProjectCompositionProps = {
  project: VideoProject
  assets: ProjectAssetMap
}

export const PROJECT_COMPOSITION_ID = 'NightLightProject'

function transformStyle(transform: ItemTransform, extraScale = 1): React.CSSProperties {
  return {
    transform: `translate(${transform.x}px, ${transform.y}px) rotate(${transform.rotation}deg) scale(${transform.scale * extraScale})`,
  }
}

/** A clip's volume: a fixed level, or a function when it is animated or held past its end. */
function clipVolume(item: VideoClipItem, tail: number): number | ((at: number) => number) {
  if (!isAnimated(item, 'volume') && !tail) return item.volume
  return (at: number) => at >= item.duration ? 0 : itemVolumeAt(item, at)
}

const MediaItemView: React.FC<{
  item: VideoClipItem | ImageClipItem
  assets: ProjectAssetMap
  trackKind: TrackKind
  trackMuted: boolean
  /** The clip is drawn several times for motion blur; its audio then plays once, separately. */
  detachAudio?: boolean
  /** Frames the clip is held past its end for a transition; its sound stops with the clip. */
  tail?: number
}> = ({ item, assets, trackKind, trackMuted, detachAudio, tail = 0 }) => {
  const frame = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const kenBurns = item.type === 'image' ? 1 + item.kenBurns * 0.12 * (frame / Math.max(1, item.duration)) : 1
  const asset = assets[item.assetId]
  const fit = mediaFit(item, trackKind)
  // The box has the source's aspect ratio and is centred on the canvas, so the
  // canvas edge (not object-fit) crops it and moving/zooming reveals the rest.
  // Crop insets are therefore relative to the source.
  const box = mediaBoxSize(asset, { width, height }, fit)
  return h(
    'div',
    {
      style: {
        position: 'absolute',
        left: (width - box.width) / 2,
        top: (height - box.height) / 2,
        width: box.width,
        height: box.height,
        opacity: itemOpacityAt(item, frame),
        clipPath: cropClipPath(item.crop),
        ...transformStyle(itemTransformAt(item, frame), kenBurns),
      },
    },
    h(MediaFill, {
      asset,
      // Only matters when the source size is unknown and the box is the canvas.
      style: { objectFit: fit },
      trimBefore: item.type === 'video' ? item.trimStart : undefined,
      playbackRate: item.type === 'video' ? item.speed : undefined,
      volume: item.type === 'video' ? clipVolume(item, tail) : undefined,
      muted: item.type === 'video' ? item.muted || trackMuted || Boolean(detachAudio) : true,
    }),
  )
}

function backdropStyle(item: GraphicItem, strength: number, fade: number): React.CSSProperties {
  const colors = MOTION_ACCENTS[item.accent] || MOTION_ACCENTS['neon-purple']
  switch (item.backdropStyle) {
    case 'blur':
      return {
        backdropFilter: `blur(${Math.round(4 + strength * 28)}px) brightness(${1 - strength * 0.7})`,
        opacity: fade,
      }
    case 'gradient':
      // Dark at the bottom and top edge with the accent glowing through the middle.
      return {
        background: `linear-gradient(180deg, rgba(5,3,10,.55) 0%, ${colors.glow}66 45%, rgba(5,3,10,.9) 78%, #05030a 100%)`,
        opacity: Math.min(1, strength * 1.6) * fade,
      }
    default:
      return { background: '#05030a', opacity: strength * fade }
  }
}

/**
 * How much of the full-frame dressing (backdrop, scenery) is left. Wait For It
 * reveals the new shot at its drop: the backdrop goes under the flash and the
 * scenery fades out over the tail.
 */
function dressing(item: GraphicItem, frame: number) {
  // Both on the template clock.
  if (!isWaitForIt(item.templateKey)) return { backdrop: 1, scenery: 1 }
  const { drop } = waitForItTiming(item.templateKey, item.duration, item.templateProps)
  if (frame < drop) return { backdrop: 1, scenery: 1 }
  return { backdrop: 0, scenery: Math.max(0, 1 - (frame - drop) / Math.max(1, item.duration - 1 - drop)) }
}

const GraphicItemView: React.FC<{
  item: GraphicItem
  assets: ProjectAssetMap
}> = ({ item, assets }) => {
  const frame = useCurrentFrame()
  const { width, height, fps } = useVideoConfig()
  // Templates are designed on a canvas whose short side is 1080px.
  const unit = Math.min(width, height) / 1080
  const virtualWidth = width / unit
  const virtualHeight = height / unit
  const Template = MOTION_TEMPLATE_COMPONENTS[item.templateKey]
  if (!Template) return null
  // A graphic that is there at once skips its own build-up, its entrance and the fade of its backdrop.
  const lead = instantLead(item)
  const entrance = lead ? 'none' : item.entrance
  const state = animationState({
    frame,
    duration: item.duration,
    entrance,
    exit: item.exit,
    entranceFrames: item.entranceFrames,
    exitFrames: item.exitFrames,
  })
  const animation = animationStyle(state)
  const backdrop = backdropFade({
    frame,
    duration: item.duration,
    entranceFrames: entrance === 'none' ? 0 : item.entranceFrames,
    exit: item.exit,
    exitFrames: item.exitFrames,
    minimum: lead ? 0 : Math.round(fps / 3),
  })
  // Full-frame treatment of the footage underneath; it ignores the item's
  // transform and fades with the entrance/exit so the cut-in stays smooth.
  // The template runs on its own 30 fps clock, so its build lasts as long at every frame rate.
  const templateItem = { ...item, duration: templateDuration(item.duration, fps) + lead }
  const templateFrame = toTemplateFrames(frame, fps) + lead
  const left = dressing(templateItem, templateFrame)
  const strength = graphicBackdrop(item) * left.backdrop
  const opacity = itemOpacityAt(item, frame)
  const fade = opacity * state.opacity
  // Snow and fireworks fill the frame like the backdrop, wherever the graphic is moved.
  const theme = festiveTheme(item.accent)
  const scenery = (layer: 'back' | 'front') =>
    theme && fade > 0 ? h(FestiveScenery, { theme, layer, seconds: frame / fps, width: virtualWidth, height: virtualHeight, opacity: fade * left.scenery }) : null
  return h(
    AbsoluteFill,
    null,
    strength > 0 && backdrop > 0 ? h(AbsoluteFill, { style: backdropStyle(item, strength, opacity * backdrop) }) : null,
    OWN_SCENERY.includes(item.templateKey) ? null : scenery('back'),
    h(
      AbsoluteFill,
      { style: { opacity, ...transformStyle(itemTransformAt(item, frame)) } },
      h(
        'div',
        {
          style: {
            position: 'absolute',
            left: 0,
            top: 0,
            width: virtualWidth,
            height: virtualHeight,
            transform: `scale(${unit})`,
            transformOrigin: 'top left',
          },
        },
        h(
          AbsoluteFill,
          { style: animation },
          h(Template, {
            item: templateItem,
            frame: templateFrame,
            width: virtualWidth,
            height: virtualHeight,
            assets,
            beats: itemBeats(item, fps),
          }),
        ),
      ),
    ),
    item.templateKey === 'bolt-transition' ? null : scenery('front'),
  )
}

const AudioItemView: React.FC<{
  item: AudioClipItem
  assets: ProjectAssetMap
}> = ({ item, assets }) => {
  const asset = assets[item.assetId]
  if (!asset) return null
  const volume = (frame: number) => {
    const fadeIn = item.fadeIn > 0 ? interpolate(frame, [0, item.fadeIn], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1
    const fadeOut =
      item.fadeOut > 0
        ? interpolate(frame, [item.duration - item.fadeOut, item.duration], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
        : 1
    return Math.max(0, Math.min(1, itemVolumeAt(item, frame) * fadeIn * fadeOut))
  }
  return h(Html5Audio, {
    src: asset.src,
    trimBefore: item.trimStart || undefined,
    volume,
    pauseWhenBuffering: true,
  })
}

/**
 * A graphic's sound effects. Each cue gets its own sequence next to the item's,
 * so a sound that starts near the end of a graphic rings out instead of being
 * cut off with it. Sequences span only the sound, which keeps the number of
 * simultaneously mounted audio tags in the Player low.
 */
function graphicSounds(item: GraphicItem, fps: number) {
  return graphicSoundCues(item, fps).map((cue, index) => {
    // A cue's frame is where its sound hits; the sound itself may start earlier.
    const placement = soundPlacement(cue.sound, item.start + cue.frame, fps)
    return h(
      Sequence,
      {
        key: `${item.id}-sfx-${index}`,
        from: placement.from,
        durationInFrames: placement.duration,
        premountFor: fps,
        name: `sfx ${cue.sound}`,
      },
      h(Html5Audio, { src: staticFile(TEMPLATE_SOUNDS[cue.sound].file), volume: cue.volume, trimBefore: placement.trim || undefined, pauseWhenBuffering: true }),
    )
  })
}

/** Sound of a video clip whose picture is rendered through the motion-blur wrapper. */
const DetachedClipAudio: React.FC<{ item: VideoClipItem, assets: ProjectAssetMap, tail: number }> = ({ item, assets, tail }) => {
  const asset = assets[item.assetId]
  if (!asset) return null
  return h(Html5Audio, {
    src: asset.src,
    trimBefore: item.trimStart || undefined,
    playbackRate: item.speed,
    volume: clipVolume(item, tail),
    pauseWhenBuffering: true,
  })
}

export const ProjectComposition: React.FC<ProjectCompositionProps> = ({ project, assets }) => {
  const { fps } = useVideoConfig()
  // Motion blur multiplies the work per frame, so it only runs in the export.
  const { isRendering } = useRemotionEnvironment()
  const blurred = (item: VideoClipItem | ImageClipItem | GraphicItem) =>
    isRendering && itemMoves(item) && itemBlurStrength(project, item) > 0
  const withBlur = (item: VideoClipItem | ImageClipItem | GraphicItem, child: React.ReactElement) =>
    blurred(item)
      ? h(CameraMotionBlur, { shutterAngle: shutterAngle(itemBlurStrength(project, item)), samples: blurSamples(project), children: child })
      : child
  // Clips with transitions get a wrapper that stays mounted for their whole length, so the media is not remounted when a transition starts.
  const withTransition = (item: VideoClipItem | ImageClipItem, next: TransitionHost | null, child: React.ReactElement) =>
    hasTransitions(item) || tailFrames(next) > 0 ? h(TransitionFrame, { item, next, children: child }) : child
  return h(
    AbsoluteFill,
    { style: { backgroundColor: project.background, overflow: 'hidden' } },
    project.tracks.map(track => {
      if (track.hidden) return null
      return h(
        AbsoluteFill,
        { key: track.id },
        track.items.flatMap((item) => {
          // The clip cut directly against this one's end; an overlap transition on it keeps this clip on screen a little longer.
          const next = supportsTransitions(item) ? track.items.find(entry => entry.start === itemEnd(item) && supportsTransitions(entry)) ?? null : null
          const tail = tailFrames(next)
          return [
            h(
              Sequence,
              {
                key: item.id,
                from: item.start,
                durationInFrames: item.duration + tail,
                premountFor: fps,
                name: item.type,
              },
              item.type === 'graphic'
                ? withBlur(item, h(GraphicItemView, { item, assets }))
                : item.type === 'audio'
                  ? track.muted
                    ? null
                    : h(AudioItemView, { item, assets })
                  : blurred(item)
                    ? h(
                        AbsoluteFill,
                        null,
                        withBlur(item, withTransition(item, next, h(MediaItemView, { item, assets, trackKind: track.kind, trackMuted: track.muted, detachAudio: true, tail }))),
                        item.type === 'video' && !item.muted && !track.muted ? h(DetachedClipAudio, { item, assets, tail }) : null,
                      )
                    : withTransition(item, next, h(MediaItemView, { item, assets, trackKind: track.kind, trackMuted: track.muted, tail })),
            ),
            ...(item.type === 'graphic' && !track.muted ? graphicSounds(item, fps) : []),
          ]
        }),
      )
    }),
  )
}
