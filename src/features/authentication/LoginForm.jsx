import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { PasswordField } from '@/components/forms/PasswordField'
import { TextField } from '@/components/forms/TextField'
import { useAuth } from '@/hooks/useAuth'
import { signIn } from '@/services/auth.service'
import { afterSignInPath } from '@/utils/pendingInvite'
import { loginSchema } from '@/validations/auth.schemas'
import { ResendVerificationButton } from './ResendVerificationButton'

/**
 * Email + password sign-in. On success the GuestOnly route guard sees the new
 * session and forwards the user to `?redirect=` (or the dashboard).
 */
export function LoginForm() {
  const { isConfigured } = useAuth()
  const [searchParams] = useSearchParams()
  const redirectPath = afterSignInPath(searchParams.get('redirect'))
  const [authError, setAuthError] = useState(null)
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })

  async function onSubmit(values) {
    setAuthError(null)
    try {
      await signIn(values)
      toast.success('Welcome back!')
    } catch (error) {
      setAuthError(error)
    }
  }

  const unconfirmed = authError?.code === 'email_not_confirmed' || /email not confirmed/i.test(authError?.message ?? '')

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      {authError && (
        <div className="space-y-3">
          <ErrorMessage title="Couldn't sign you in" error={authError} />
          {unconfirmed && <ResendVerificationButton email={getValues('email')} redirectPath={redirectPath} />}
        </div>
      )}
      <fieldset disabled={!isConfigured} className="space-y-5">
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          error={errors.password?.message}
          labelAction={
            <Link to="/forgot-password" className="text-sm font-medium text-brand-strong hover:text-brand-hover">
              Forgot password?
            </Link>
          }
          {...register('password')}
        />
        <Button type="submit" fullWidth loading={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </fieldset>
    </form>
  )
}
