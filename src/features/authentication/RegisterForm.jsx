import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { PasswordField } from '@/components/forms/PasswordField'
import { TextField } from '@/components/forms/TextField'
import { useAuth } from '@/hooks/useAuth'
import { signUp } from '@/services/auth.service'
import { afterSignInPath } from '@/utils/pendingInvite'
import { registerSchema } from '@/validations/auth.schemas'

/**
 * Registration. The profile row is created by the database trigger, not
 * here. With email confirmation on, Supabase returns no session and the user
 * is sent to the "check your email" screen.
 */
export function RegisterForm() {
  const { isConfigured } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const redirectPath = afterSignInPath(searchParams.get('redirect'))
  const [authError, setAuthError] = useState(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '', confirmPassword: '' },
  })

  async function onSubmit({ fullName, email, password }) {
    setAuthError(null)
    try {
      const data = await signUp({ fullName, email, password, redirectPath })
      if (data.session) {
        toast.success('Account created. Welcome to EventSplit!')
        return // GuestOnly forwards the now signed-in user.
      }
      navigate('/verify-email', { replace: true, state: { email, redirectPath } })
    } catch (error) {
      setAuthError(error)
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      {authError && <ErrorMessage title="Couldn't create your account" error={authError} />}
      <fieldset disabled={!isConfigured} className="space-y-5">
        <TextField
          label="Full name"
          autoComplete="name"
          required
          error={errors.fullName?.message}
          {...register('fullName')}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          error={errors.email?.message}
          {...register('email')}
        />
        <PasswordField
          label="Password"
          autoComplete="new-password"
          required
          hint="At least 8 characters, with a letter and a number."
          error={errors.password?.message}
          {...register('password')}
        />
        <PasswordField
          label="Confirm password"
          autoComplete="new-password"
          required
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" fullWidth loading={isSubmitting}>
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
      </fieldset>
    </form>
  )
}
