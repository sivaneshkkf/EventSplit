/**
 * Keeps the app at its normal size on phones and tablets, in the browser and
 * installed (asked for by the owner, 2026-12-25). The viewport tag in
 * index.html and `touch-action` in index.css do most of it. iPhones and iPads
 * can ignore the viewport tag, so their pinch gesture is cancelled here too.
 * Computers keep their own zoom.
 */
export function lockZoom(target = document) {
  if (!window.matchMedia?.('(pointer: coarse)').matches) return
  for (const type of ['gesturestart', 'gesturechange']) {
    target.addEventListener(type, (event) => event.preventDefault(), { passive: false })
  }
}
