import { useState } from 'react'
import { cn } from '@/utils/cn'
import { getInitials } from '@/utils/initials'

const SIZES = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-14 text-lg',
}

/** Participant avatar: the photo when there is one, otherwise initials. */
export function Avatar({ name, src, size = 'md', className }) {
  const [failed, setFailed] = useState(false)
  const showImage = src && !failed

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand/10 font-semibold text-brand-strong',
        SIZES[size],
        className,
      )}
      role="img"
      aria-label={name || 'User'}
    >
      {showImage ? (
        <img src={src} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <span aria-hidden="true">{getInitials(name)}</span>
      )}
    </span>
  )
}
