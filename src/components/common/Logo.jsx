import { Link } from 'react-router'
import { APP_NAME } from '@/config/constants'
import { cn } from '@/utils/cn'

export function LogoMark({ className }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-8 shrink-0', className)} aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#4F46E5" />
      <path d="M20 22h24M20 32h16M20 42h24" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <circle cx="44" cy="32" r="4" fill="#A855F7" />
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
