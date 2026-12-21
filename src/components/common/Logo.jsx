import { useId } from 'react'
import { Link } from 'react-router'
import { APP_NAME } from '@/config/constants'
import { cn } from '@/utils/cn'

/** The app mark: three lines and a sun yellow dot on a storm gray tile. Each copy gets its own gradient id (a hidden copy's would not render). */
export function LogoMark({ className }) {
  const gradientId = `eventsplit-logo-${useId().replace(/[^\w-]/g, '')}`
  return (
    <svg viewBox="0 0 64 64" className={cn('size-8 shrink-0', className)} aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1E252D" />
          <stop offset="1" stopColor="#3E4A58" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill={`url(#${gradientId})`} />
      <path d="M20 22h24M20 32h16M20 42h24" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <circle cx="44" cy="32" r="5" fill="#FFD21F" />
    </svg>
  )
}

export function Logo({ to = '/', compact = false, className }) {
  return (
    <Link
      to={to}
      className={cn('inline-flex items-center gap-2 rounded-lg font-semibold text-ink', className)}
      aria-label={`${APP_NAME} home`}
    >
      <LogoMark />
      {!compact && <span className="text-lg tracking-tight">{APP_NAME}</span>}
    </Link>
  )
}
