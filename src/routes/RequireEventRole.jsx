import { Navigate, Outlet, useLocation } from 'react-router'
import { useEventMembership } from '@/context/eventMembershipContext'

/** Role-based page permission inside an event, e.g. settings is organizer-only. */
export function RequireEventRole({ roles }) {
  const membership = useEventMembership()
  const location = useLocation()
  if (!roles.includes(membership.role)) {
    return <Navigate to="/unauthorized" replace state={{ from: location.pathname }} />
  }
  return <Outlet />
}
