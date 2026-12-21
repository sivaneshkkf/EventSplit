import { ArrowLeft, Ellipsis } from 'lucide-react'
import { Menu } from '@/components/common/Menu'
import { eventMenuFor, eventPath } from '@/config/navigation'
import { useEventMembership } from '@/context/eventMembershipContext'

/**
 * The event's secondary menu ("⋯" in the header): edit details and event
 * settings (organizer), reports and export, activity history, and back to
 * My Events. Kept out of the main navigation (mobile-first spec §3.2).
 */
export function EventMenu() {
  const membership = useEventMembership()
  const { event } = membership
  const items = [
    ...eventMenuFor(membership.role).map((item) => ({
      key: item.key,
      label: item.label,
      icon: item.icon,
      to: eventPath(event.id, item.path),
    })),
    { key: 'events', label: 'Return to My Events', icon: ArrowLeft, to: '/' },
  ]
  return (
    <Menu
      triggerLabel={`More options for ${event.name}`}
      triggerClassName="size-11 justify-center px-0 text-ink-muted hover:text-ink"
      trigger={<Ellipsis className="size-5" aria-hidden="true" />}
      items={items}
    />
  )
}
