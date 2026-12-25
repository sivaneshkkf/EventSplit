import { ShieldX } from 'lucide-react'
import { ButtonLink } from '@/components/common/Button'
import { EmptyState } from '@/components/feedback/EmptyState'
import { usePageTitle } from '@/hooks/usePageTitle'

export default function UnauthorizedPage() {
  usePageTitle('No access')
  return (
    <div className="mx-auto max-w-xl px-4 pt-[calc(var(--safe-top)+2.5rem)] pb-10">
      <EmptyState
        icon={ShieldX}
        title="You don't have access to this page"
        description="You're not a member of this event, or your role doesn't allow this action. Ask the event organizer if you think this is a mistake."
        action={<ButtonLink to="/">Go to all events</ButtonLink>}
      />
    </div>
  )
}
