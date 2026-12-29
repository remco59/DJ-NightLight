// Template animations are written in frames of a 30 fps clock. A project may run
// at another rate, so its frames are converted to that clock before a template
// sees them; the build then takes the same number of seconds everywhere.

export const TEMPLATE_FPS = 30

/** Project frames → template frames; fractional when the rates do not divide. */
export function toTemplateFrames(frames: number, fps: number) {
  return (frames * TEMPLATE_FPS) / fps
}

/** Template frames → the nearest project frame. */
export function toProjectFrames(frames: number, fps: number) {
  return Math.round((frames * fps) / TEMPLATE_FPS)
}

/** An item's length on the template clock, in whole frames. */
export function templateDuration(duration: number, fps: number) {
  return Math.max(1, Math.round(toTemplateFrames(duration, fps)))
}
