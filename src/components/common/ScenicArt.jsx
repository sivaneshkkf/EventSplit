import { useId, useMemo } from 'react'
import { cn } from '@/utils/cn'

/*
 * A mountain landscape drawn in code: sky, sun (or moon) glow with soft
 * rays, drifting clouds, a mist band and four ridges. The same `seed`
 * always draws the same scene, so each event without a cover photo gets its
 * own, and it never changes between visits. Colours stay in the app's
 * storm gray, pale sky and sun yellow family.
 */

const H = 260

/** The mood of a scene: sky gradient, glow colour and the four ridge colours (far to near). */
const MOODS = {
  dusk: {
    sky: ['#161c22', '#3e4a58'],
    glow: '#ffd21f',
    glowOpacity: 0.6,
    horizon: 0.38,
    ridges: ['#56626f', '#3e4a58', '#2c3540', '#1e252d'],
  },
  morning: {
    sky: ['#2c3540', '#7d8fa0'],
    glow: '#ffe27a',
    glowOpacity: 0.45,
    horizon: 0.25,
    ridges: ['#8193a5', '#5d6d7d', '#3e4a58', '#2c3540'],
  },
  night: {
    sky: ['#10151a', '#2c3540'],
    glow: '#dce7f0',
    glowOpacity: 0.3,
    horizon: 0.06,
    ridges: ['#3e4a58', '#2c3540', '#232a33', '#161c22'],
    stars: true,
  },
  storm: {
    sky: ['#1e252d', '#56626f'],
    glow: '#ffd21f',
    glowOpacity: 0.35,
    horizon: 0.18,
    ridges: ['#6b7a89', '#4a5664', '#323c48', '#1e252d'],
  },
}
const MOOD_ORDER = ['dusk', 'morning', 'storm', 'night']

function hashString(text) {
  let hash = 2166136261
  for (const char of String(text)) {
    hash ^= char.charCodeAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/** A small seeded random generator (mulberry32): the same seed gives the same numbers. */
function seededRandom(seed) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A ridge line from left to right: sharp peaks for far mountains, soft curves for near hills. */
function ridgePath(rand, W, { base, amp, step, smooth }) {
  const points = []
  let x = -30
  let i = 0
  while (x < W + 30) {
    const peak = i % 2 === 0
    const lift = peak ? 0.55 + rand() * 0.45 : rand() * 0.35
    points.push([x, base - amp * lift])
    x += step * (0.6 + rand() * 0.8)
    i += 1
  }
  points.push([W + 30, base - amp * rand() * 0.5])

  let d = `M -30 ${H} L ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`
  for (let n = 1; n < points.length; n++) {
    const [x0, y0] = points[n - 1]
    const [x1, y1] = points[n]
    if (smooth) {
      d += ` Q ${x0.toFixed(1)} ${y0.toFixed(1)} ${((x0 + x1) / 2).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)}`
    } else {
      d += ` L ${x1.toFixed(1)} ${y1.toFixed(1)}`
    }
  }
  const last = points[points.length - 1]
  d += ` L ${last[0].toFixed(1)} ${last[1].toFixed(1)} L ${W + 30} ${H} Z`
  return d
}

function buildScene(seed, moodName, W) {
  const rand = seededRandom(hashString(seed))
  const mood = MOODS[moodName] ?? MOODS[MOOD_ORDER[Math.floor(rand() * MOOD_ORDER.length)]]
  const sun = { x: W * (0.58 + rand() * 0.27), y: H * (0.3 + rand() * 0.12), r: 16 + rand() * 10 }
  const ridges = [
    { base: 150 + rand() * 20, amp: 70 + rand() * 30, step: 34, smooth: false, depth: 1 },
    { base: 180 + rand() * 15, amp: 55 + rand() * 25, step: 46, smooth: false, depth: 2 },
    { base: 212 + rand() * 12, amp: 40 + rand() * 20, step: 70, smooth: true, depth: 3 },
    { base: 240 + rand() * 10, amp: 28 + rand() * 18, step: 96, smooth: true, depth: 4 },
  ].map((ridge, index) => ({ ...ridge, d: ridgePath(rand, W, ridge), fill: mood.ridges[index] }))
  const clouds = Array.from({ length: Math.round(W / 130) }, () => ({
    x: rand() * W,
    y: 26 + rand() * 60,
    w: 50 + rand() * 70,
    opacity: 0.05 + rand() * 0.08,
  }))
  const rays = Array.from({ length: 5 }, (_, i) => ({
    angle: -60 + i * 30 + (rand() - 0.5) * 12,
    width: 6 + rand() * 8,
  }))
  const stars = mood.stars
    ? Array.from({ length: Math.round(W / 15) }, () => ({ x: rand() * W, y: rand() * H * 0.45, r: 0.4 + rand() * 0.9 }))
    : []
  return { mood, sun, ridges, clouds, rays, stars, W }
}

/**
 * A decorative scenic background (`aria-hidden`). `animated` adds drifting
 * clouds, a breathing glow and pointer parallax on the ridges (driven by the
 * `--px` / `--py` CSS variables a parent sets); "reduce motion" stops all of
 * it. `mood` picks a fixed look (dusk, morning, storm, night); otherwise the
 * seed picks one. `align="center"` keeps the sun and peaks in view in wide,
 * short boxes (headers); the default keeps the ground at the bottom.
 * `width` is the drawing's width (its height is 260): wider for wide boxes,
 * so the mountains keep their size instead of being zoomed in.
 */
export function ScenicArt({ seed = 'eventsplit', mood, animated = false, align = 'bottom', width = 400, className }) {
  const uid = useId().replace(/[^\w-]/g, '')
  const scene = useMemo(() => buildScene(seed, mood, width), [seed, mood, width])
  const { sun, ridges, clouds, rays, stars, W } = scene
  const { sky, glow, glowOpacity } = scene.mood
  const parallax = (depth) =>
    animated
      ? {
          transform: `translate3d(calc(var(--px, 0) * ${depth * 3}px), calc(var(--py, 0) * ${depth * 1.5}px), 0)`,
          transition: 'transform 600ms cubic-bezier(0.22, 1, 0.36, 1)',
        }
      : undefined

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio={align === 'center' ? 'xMidYMid slice' : 'xMidYMax slice'}
      className={cn('block', className)}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="1" stopColor={sky[1]} />
        </linearGradient>
        <radialGradient id={`glow-${uid}`}>
          <stop offset="0" stopColor={glow} stopOpacity={glowOpacity} />
          <stop offset="0.45" stopColor={glow} stopOpacity={glowOpacity * 0.35} />
          <stop offset="1" stopColor={glow} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`cloud-${uid}`}>
          <stop offset="0" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`horizon-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={glow} stopOpacity="0" />
          <stop offset="1" stopColor={glow} stopOpacity={scene.mood.horizon ?? 0} />
        </linearGradient>
        <linearGradient id={`mist-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dce7f0" stopOpacity="0" />
          <stop offset="0.5" stopColor="#dce7f0" stopOpacity="0.16" />
          <stop offset="1" stopColor="#dce7f0" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width={W} height={H} fill={`url(#sky-${uid})`} />
      {/* A warm glow along the horizon, behind the ridges. */}
      <rect y={H * 0.2} width={W} height={H * 0.45} fill={`url(#horizon-${uid})`} />

      {stars.map((star, i) => (
        <circle key={i} cx={star.x} cy={star.y} r={star.r} fill="#dce7f0" opacity="0.7" />
      ))}

      <g
        className={animated ? 'origin-center animate-glow-pulse' : undefined}
        style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
      >
        <circle cx={sun.x} cy={sun.y} r={sun.r * 6} fill={`url(#glow-${uid})`} />
        {rays.map((ray, i) => (
          <polygon
            key={i}
            points={`${sun.x},${sun.y} ${sun.x + Math.sin(((ray.angle - ray.width / 2) * Math.PI) / 180) * 420},${sun.y + Math.cos(((ray.angle - ray.width / 2) * Math.PI) / 180) * 420} ${sun.x + Math.sin(((ray.angle + ray.width / 2) * Math.PI) / 180) * 420},${sun.y + Math.cos(((ray.angle + ray.width / 2) * Math.PI) / 180) * 420}`}
            fill={glow}
            opacity="0.05"
          />
        ))}
        <circle cx={sun.x} cy={sun.y} r={sun.r} fill={glow} opacity={scene.mood.stars ? 0.85 : 0.95} />
      </g>

      <g className={animated ? 'animate-cloud-drift' : undefined}>
        {clouds.map((cloud, i) => (
          <g key={i} opacity={cloud.opacity * (animated ? 1.6 : 1)}>
            <ellipse cx={cloud.x} cy={cloud.y} rx={cloud.w} ry={cloud.w * 0.22} fill={`url(#cloud-${uid})`} />
            <ellipse
              cx={cloud.x + cloud.w * 0.35}
              cy={cloud.y - cloud.w * 0.1}
              rx={cloud.w * 0.55}
              ry={cloud.w * 0.2}
              fill={`url(#cloud-${uid})`}
            />
          </g>
        ))}
      </g>

      {ridges.map((ridge, index) => (
        <g key={index} style={parallax(ridge.depth)}>
          <path d={ridge.d} fill={ridge.fill} />
          {index === 1 && <rect x="-30" y={ridge.base - 30} width={W + 60} height="60" fill={`url(#mist-${uid})`} />}
        </g>
      ))}
    </svg>
  )
}
