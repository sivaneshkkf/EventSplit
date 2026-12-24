import { EllipsisVertical, Eye, PenLine, Trash2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Menu } from '@/components/common/Menu'
import { ScenicArt } from '@/components/common/ScenicArt'
import { AvatarStack } from './AvatarStack'
import { GroupIcon } from './GroupIcon'
import { countLabel, groupPath } from './peopleRules'

/** A group's cover photo, or its own scenic drawing when there is none. Decorative. */
export function GroupCover({ group, className }) {
  const [failed, setFailed] = useState(null)
  return (
    <div className={className} aria-hidden="true">
      {group.coverUrl && failed !== group.coverUrl ? (
        <img
          src={group.coverUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed(group.coverUrl)}
          className="size-full object-cover"
        />
      ) : (
        // Covers are wide and short, so a wider scene keeps the sun and the peaks in view.
        <ScenicArt seed={group.id} align="center" width={640} className="size-full" />
      )}
    </div>
  )
}

/**
 * A group on the Groups tab: cover, icon, name, description, a few members
 * and how many there are. The whole card opens the group; the ⋯ menu has the
 * other actions. `index` staggers the entrance.
 */
export function GroupCard({ group, index = 0, onAction }) {
  return (
    <li
      style={{ animationDelay: `${Math.min(index, 11) * 60}ms` }}
      // Raised while its menu is open, so the menu opens over the next cards.
      className="group relative flex min-w-0 animate-card-in flex-col rounded-3xl bg-card shadow-md ring-1 ring-line transition-shadow duration-300 ease-out-soft hover:shadow-lg has-[[role=menu]]:z-10"
    >
      <div className="relative h-28 overflow-hidden rounded-t-3xl bg-storm-gray">
        <GroupCover
          group={group}
          className="size-full transition-transform duration-[1400ms] ease-out-soft group-hover:scale-105"
        />
        <div
          className="absolute inset-0 bg-linear-to-t from-storm-gray-deep/50 to-storm-gray-deep/10"
          aria-hidden="true"
        />
      </div>
      <span className="absolute top-20 left-4 flex size-14 items-center justify-center rounded-2xl bg-sun-yellow text-storm-gray shadow-md ring-4 ring-card">
        <GroupIcon name={group.icon} className="size-6" />
      </span>

      <div className="flex flex-1 flex-col px-4 pt-9 pb-4">
        <h3 className="text-lg leading-tight font-extrabold tracking-tight break-words text-ink">
          <Link
            to={groupPath(group.id)}
            className="after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-offset-3 focus-visible:after:outline-storm-gray"
          >
            {group.name}
          </Link>
        </h3>
        {group.description && <p className="mt-1 line-clamp-2 text-sm text-ink-muted">{group.description}</p>}
        <div className="mt-auto flex min-h-8 items-center justify-between gap-3 pt-4">
          <AvatarStack people={group.members} />
          <p className="ml-auto text-sm font-semibold text-ink-muted tabular-nums">
            {countLabel(group.members.length)}
          </p>
        </div>
      </div>

      <Menu
        className="absolute! top-3 right-3"
        triggerLabel={`More options for ${group.name}`}
        triggerClassName="size-11 justify-center rounded-full! bg-storm-gray-deep/55 px-0! text-white shadow-sm ring-1 ring-white/20 backdrop-blur-md hover:bg-storm-gray-deep/80! focus-visible:outline-sun-yellow!"
        trigger={<EllipsisVertical className="size-5" aria-hidden="true" />}
        items={[
          { key: 'view', label: 'View members', icon: Eye, to: groupPath(group.id) },
          { key: 'add', label: 'Add members', icon: UserPlus, onSelect: () => onAction('add', group) },
          { key: 'edit', label: 'Rename or edit', icon: PenLine, onSelect: () => onAction('edit', group) },
          {
            key: 'delete',
            label: 'Delete group',
            icon: Trash2,
            tone: 'danger',
            onSelect: () => onAction('delete', group),
          },
        ]}
      />
    </li>
  )
}
