import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ButtonLink } from '@/components/common/Button'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { FullPageLoader } from '@/components/feedback/FullPageLoader'
import { SetupNotice } from '@/components/feedback/SetupNotice'
import { AuthCard } from '@/components/layout/AuthLayout'
import { NewPasswordForm } from '@/features/authentication/NewPasswordForm'
import { useAuth } from '@/hooks/useAuth'
import { usePageTitle } from '@/hooks/usePageTitle'
import { afterSignInPath } from '@/utils/pendingInvite'

/** Reads an auth error Supabase may put in the URL (expired or used link). */
function readLinkError() {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const query = new URLSearchParams(window.location.search)
  const description = params.get('error_description') ?? query.get('error_description')
  if (!description) return null
  return { code: params.get('error_code') ?? query.get('error_code'), message: description.replaceAll('+', ' ') }
}

/**
 * Opened from the password-reset email. supabase-js turns the link into a
 * recovery session; with a session the user can choose a new password.
 */
export default function ResetPasswordPage() {
  usePageTitle('Choose a new password')
  const { status, endRecovery } = useAuth()
  const navigate = useNavigate()
  const [linkError] = useState(readLinkError)

  if (status === 'loading') return <FullPageLoader label="Checking your reset link…" onPhoto />

  if (status === 'unconfigured') {
    return (
      <AuthCard title="Choose a new password">
        <SetupNotice />
      </AuthCard>
    )
  }

  if (status !== 'authenticated') {
    return (
      <AuthCard
        title="This reset link can't be used"
        description="Reset links expire and work only once. Request a new one and use the latest email."
      >
        {linkError && <ErrorMessage title="Link problem" error={linkError} className="mb-5" />}
        <ButtonLink to="/forgot-password" fullWidth>
          Request a new link
        </ButtonLink>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Choose a new password" description="Pick a password you don't use anywhere else.">
      <NewPasswordForm
        submitLabel="Save new password"
        onSuccess={() => {
          endRecovery()
          navigate(afterSignInPath(), { replace: true })
        }}
      />
    </AuthCard>
  )
}
