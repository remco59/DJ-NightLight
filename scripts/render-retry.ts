/**
 * Whether Remotion gave up waiting for a page. The browser tab occasionally
 * hangs (e.g. on a busy server) on a frame that otherwise renders in well under
 * a second, so a fresh browser gets past it.
 */
export function isRenderTimeout(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return /timeout.*exceeded/i.test(message)
}

/** Runs a render, and once more when it timed out; other errors, like a cancel, pass through. */
export async function retryOnRenderTimeout<T>(render: () => Promise<T>, onRetry: (error: unknown) => void): Promise<T> {
  try {
    return await render()
  } catch (error) {
    if (!isRenderTimeout(error)) throw error
    onRetry(error)
    return render()
  }
}
