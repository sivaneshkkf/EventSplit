import { Avatar } from '@/components/common/Avatar'
import { cn } from '@/utils/cn'

/** The first few people as overlapping avatars, then "+5". Decorative: the count is always written next to it. */
export function AvatarStack({ people, max = 4, className }) {
  const shown = people.slice(0, max)
  const more = people.length - shown.length
  const ring = 'ring-2 ring-card'
  return (
    <span className={cn('flex -space-x-1', className)} aria-hidden="true">
      {shown.map((person) => (
        <Avatar
          key={person.id}
          name={person.displayName}
          src={person.avatarUrl}
          size="sm"
          className={cn('bg-pale-sky!', ring)}
        />
      ))}
      {more > 0 && (
        <span
          className={cn(
            'inline-flex size-8 items-center justify-center rounded-full bg-storm-gray text-xs font-semibold text-white tabular-nums',
            ring,
          )}
        >
          +{more}
        </span>
      )}
    </span>
  )
}
