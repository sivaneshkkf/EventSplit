/**
 * Soft, decorative wave lines for the dark slate surfaces (highlight cards,
 * the event header without a cover photo). Sits behind the content.
 */
export function SurfaceWaves({ className = '' }) {
  return (
    <svg
      className={`pointer-events-none absolute inset-0 -z-10 size-full ${className}`}
      viewBox="0 0 400 160"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d="M0 120 C 90 80, 170 150, 260 110 S 380 70, 400 90 L 400 160 L 0 160 Z" fill="white" opacity="0.06" />
      <path d="M0 140 C 110 105, 200 165, 300 128 S 390 110, 400 118 L 400 160 L 0 160 Z" fill="white" opacity="0.05" />
      <path d="M180 0 C 240 40, 320 10, 400 46 L 400 0 Z" fill="white" opacity="0.04" />
    </svg>
  )
}
