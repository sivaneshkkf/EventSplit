import { MailCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { TextField } from '@/components/forms/TextField'
import { AuthCard } from '@/components/layout/AuthLayout'
import { ResendVerificationButton } from '@/features/authentication/ResendVerificationButton'
import { usePageTitle } from '@/hooks/usePageTitle'
import { afterSignInPath } from '@/utils/pendingInvite'
import { loginPathFor } from '@/utils/redirect'

/**
 * "Check your email" screen after registration. The email address arrives in
 * router state (not the URL), so it never lands in browser history.
 */
export default function VerifyEmailPage() {
  usePageTitle('Verify your email')
  const location = useLocation()
  const knownEmail = location.state?.email ?? ''
  const redirectPath = afterSignInPath(location.state?.redirectPath)
  const invited = redirectPath.startsWith('/invite/')
  const shared = redirectPath.startsWith('/join/')
  const [email, setEmail] = useState(knownEmail)

  return (
    <AuthCard
      title="Check your email"
      footer={
        <Link
          to={loginPathFor({ pathname: redirectPath })}
          className="font-medium text-brand-strong hover:text-brand-hover"
        >
          Back to sign in
        </Link>
      }
    >
      <div className="flex gap-3 rounded-xl bg-brand/5 p-4 text-sm text-ink">
        <MailCheck className="mt-0.5 size-5 shrink-0 text-brand-strong" aria-hidden="true" />
        <p>
          {knownEmail ? (
            <>
              We sent a verification link to <strong className="break-all">{knownEmail}</strong>.
            </>
          ) : (
            'We sent you a verification link.'
          )}{' '}
          Open it on this device to finish creating your account.
          {invited && ' Your invitation opens next, where you tap Join event.'}
          {shared && ' The event opens next, where you choose your name.'}
        </p>
      </div>

      <div className="mt-6 space-y-3">
        <p className="text-sm text-ink-muted">Didn&apos;t get it? Check spam, or send it again.</p>
        {!knownEmail && (
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value.trim())}
          />
        )}
        <ResendVerificationButton email={email} redirectPath={redirectPath} className="w-full" />
      </div>
    </AuthCard>
  )
}
