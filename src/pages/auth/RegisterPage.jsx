import { Link, useSearchParams } from 'react-router'
import { SetupNotice } from '@/components/feedback/SetupNotice'
import { AuthCard } from '@/components/layout/AuthLayout'
import { RegisterForm } from '@/features/authentication/RegisterForm'
import { useAuth } from '@/hooks/useAuth'
import { usePageTitle } from '@/hooks/usePageTitle'

export default function RegisterPage() {
  usePageTitle('Create account')
  const { isConfigured } = useAuth()
  const [searchParams] = useSearchParams()
  const redirect = searchParams.get('redirect')
  const loginHref = redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login'

  return (
    <AuthCard
      title="Create your account"
      description="Plan together, spend together, split fairly."
      footer={
        <>
          Already have an account?{' '}
          <Link to={loginHref} className="font-medium text-brand-strong hover:text-brand-hover">
            Sign in
          </Link>
        </>
      }
    >
      {!isConfigured && <SetupNotice className="mb-5" />}
      <RegisterForm />
    </AuthCard>
  )
}
