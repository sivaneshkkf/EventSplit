import { Navigate, Outlet, useSearchParams } from 'react-router'
import { FullPageLoader } from '@/components/feedback/FullPageLoader'
import { useAuth } from '@/hooks/useAuth'
import { safeRedirectPath } from '@/utils/redirect'

/**
 * Login/register/forgot-password: a signed-in user is sent on to the
 * `redirect` target (or the dashboard). This is also what moves the user
 * along right after a successful sign-in.
 */
export function GuestOnly() {
  const { status } = useAuth()
  const [searchParams] = useSearchParams()

  if (status === 'loading') return <FullPageLoader label="Checking your session…" onPhoto />
  if (status === 'authenticated') {
    return <Navigate to={safeRedirectPath(searchParams.get('redirect'))} replace />
  }
  return <Outlet />
}
