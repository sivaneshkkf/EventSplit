import { Link } from 'react-router'
import { SetupNotice } from '@/components/feedback/SetupNotice'
import { AuthCard } from '@/components/layout/AuthLayout'
import { ForgotPasswordForm } from '@/features/authentication/ForgotPasswordForm'
import { useAuth } from '@/hooks/useAuth'
import { usePageTitle } from '@/hooks/usePageTitle'

export default function ForgotPasswordPage() {
  usePageTitle('Forgot password')
  const { isConfigured } = useAuth()

  return (
    <AuthCard
      title="Reset your password"
      description="Enter the email you signed up with and we'll send you a reset link."
      footer={
        <Link to="/login" className="font-medium text-brand-strong hover:text-brand-hover">
          Back to sign in
        </Link>
      }
    >
      {!isConfigured && <SetupNotice className="mb-5" />}
      <ForgotPasswordForm />
    </AuthCard>
  )
}
