import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { lockZoom } from '@/utils/lockZoom'

function pinchOn({ touch }) {
  vi.stubGlobal('matchMedia', (query) => ({ matches: touch && query === '(pointer: coarse)' }))
  const page = new EventTarget()
  lockZoom(page)
  const pinch = new Event('gesturestart', { cancelable: true })
  page.dispatchEvent(pinch)
  return pinch.defaultPrevented
}

afterEach(() => vi.unstubAllGlobals())

describe('zoom on phones', () => {
  it('cancels the pinch gesture on a touch screen, and leaves a computer alone', () => {
    expect(pinchOn({ touch: true })).toBe(true)
    expect(pinchOn({ touch: false })).toBe(false)
  })

  it('locks the scale in the page itself', () => {
    const viewport = readFileSync('index.html', 'utf8').match(/<meta\s+name="viewport"\s+content="([^"]+)"/)[1]
    expect(viewport).toContain('maximum-scale=1')
    expect(viewport).toContain('user-scalable=no')
    // Cards still reach under the notch and the home bar.
    expect(viewport).toContain('viewport-fit=cover')
  })
})
