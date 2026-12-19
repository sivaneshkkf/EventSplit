import { Link, useSearchParams } from 'react-router'
import { SetupNotice } from '@/components/feedback/SetupNotice'
import { AuthCard } from '@/components/layout/AuthLayout'
import { LoginForm } from '@/features/authentication/LoginForm'
import { useAuth } from '@/hooks/useAuth'
import { usePageTitle } from '@/hooks/usePageTitle'

export default function LoginPage() {
  usePageTitle('Sign in')
  const { isConfigured } = useAuth()
  const [searchParams] = useSearchParams()
  const redirect = searchParams.get('redirect')
  const registerHref = redirect ? `/register?redirect=${encodeURIComponent(redirect)}` : '/register'

  return (
    <AuthCard
      title="Sign in to EventSplit"
      description="Welcome back. Pick up where your group left off."
      footer={
        <>
          New to EventSplit?{' '}
          <Link to={registerHref} className="font-medium text-brand-strong hover:text-brand-hover">
            Create an account
          </Link>
        </>
      }
    >
      {!isConfigured && <SetupNotice className="mb-5" />}
      <LoginForm />
    </AuthCard>
  )
}
