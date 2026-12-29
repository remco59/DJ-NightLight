import { describe, expect, it, vi } from 'vitest'
import { retryOnRenderTimeout } from '../scripts/render-retry'

const hung = new Error('waiting for the page to render the React component at frame 17 failed: timeout 33000ms exceeded')

describe('render retry', () => {
  it('renders again once after the page hung', async () => {
    const render = vi.fn().mockRejectedValueOnce(hung).mockResolvedValue('ok')
    const onRetry = vi.fn()
    await expect(retryOnRenderTimeout(render, onRetry)).resolves.toBe('ok')
    expect(render).toHaveBeenCalledTimes(2)
    expect(onRetry).toHaveBeenCalledWith(hung)
  })

  it('recognises a delayRender timeout and gives up after the second one', async () => {
    const error = new Error('Timeout (60000ms) exceeded rendering the component at frame 17.')
    const render = vi.fn().mockRejectedValue(error)
    await expect(retryOnRenderTimeout(render, () => {})).rejects.toBe(error)
    expect(render).toHaveBeenCalledTimes(2)
  })

  it('does not repeat a cancelled or broken render', async () => {
    for (const message of ['renderMedia() got cancelled', 'Could not create render proxy']) {
      const render = vi.fn().mockRejectedValue(new Error(message))
      await expect(retryOnRenderTimeout(render, () => {})).rejects.toThrow(message)
      expect(render).toHaveBeenCalledTimes(1)
    }
  })
})
