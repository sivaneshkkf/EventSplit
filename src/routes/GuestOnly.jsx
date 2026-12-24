import { Navigate, Outlet, useSearchParams } from 'react-router'
import { FullPageLoader } from '@/components/feedback/FullPageLoader'
import { useAuth } from '@/hooks/useAuth'
import { afterSignInPath } from '@/utils/pendingInvite'

/**
 * Login/register/forgot-password: a signed-in user is sent on to the
 * `redirect` target, else to an invitation they opened but haven't answered,
 * else home. This is also what moves the user along right after a successful
 * sign-in.
 */
export function GuestOnly() {
  const { status } = useAuth()
  const [searchParams] = useSearchParams()

  if (status === 'loading') return <FullPageLoader label="Checking your session…" onPhoto />
  if (status === 'authenticated') {
    return <Navigate to={afterSignInPath(searchParams.get('redirect'))} replace />
  }
  return <Outlet />
}
