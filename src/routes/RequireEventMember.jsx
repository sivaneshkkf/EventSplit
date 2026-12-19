import { CloudOff } from 'lucide-react'
import { ButtonLink } from '@/components/common/Button'
import { EmptyState } from '@/components/feedback/EmptyState'
import { Navigate, Outlet, useLocation, useParams } from 'react-router'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { EventMembershipContext } from '@/context/eventMembershipContext'
import { useMyMembership } from '@/hooks/useMyMembership'
import NotFoundPage from '@/pages/system/NotFoundPage'
import { isUuid } from '@/utils/ids'

/**
 * Loads the caller's active membership for :eventId. RLS returns nothing to
 * non-members, so "no row" means no access -> /unauthorized. A load failure
 * (network, missing tables) is shown as an error with a retry, not treated
 * as "unauthorized".
 */
/** The event workspace's layout needs the membership, so these states stand on their own page. */
function Standalone({ children }) {
  return <div className="mx-auto w-full max-w-2xl px-4 py-10">{children}</div>
}

export function RequireEventMember() {
  const { eventId } = useParams()
  const location = useLocation()
  const valid = isUuid(eventId)
  const membership = useMyMembership(valid ? eventId : null)

  if (!valid) return <NotFoundPage />
  if (membership.isPending && membership.fetchStatus === 'paused')
    return (
      <Standalone>
        <EmptyState
          icon={CloudOff}
          title="You’re offline"
          description="This event hasn’t been opened on this device yet, so there’s nothing saved to show. It opens when you’re back online."
          action={
            <ButtonLink to="/" variant="secondary">
              All events
            </ButtonLink>
          }
        />
      </Standalone>
    )
  if (membership.isPending)
    return (
      <Standalone>
        <SkeletonBlock lines={4} label="Loading event" />
      </Standalone>
    )
  if (membership.isError) {
    return (
      <Standalone>
        <ErrorMessage
          title="Couldn't open this event"
          error={membership.error}
          onRetry={() => membership.refetch()}
          retrying={membership.isFetching}
        />
      </Standalone>
    )
  }
  if (!membership.data) return <Navigate to="/unauthorized" replace state={{ from: location.pathname }} />

  return (
    <EventMembershipContext.Provider value={membership.data}>
      <Outlet />
    </EventMembershipContext.Provider>
  )
}
