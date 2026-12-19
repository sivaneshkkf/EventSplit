import { Navigate, Outlet, useLocation } from 'react-router'
import { FullPageLoader } from '@/components/feedback/FullPageLoader'
import { useAuth } from '@/hooks/useAuth'
import { loginPathFor } from '@/utils/redirect'

/** No session -> /login?redirect=<current path>; sign-in brings the user back. */
export function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <FullPageLoader label="Checking your session…" />
  if (status !== 'authenticated') return <Navigate to={loginPathFor(location)} replace />
  return <Outlet />
}
