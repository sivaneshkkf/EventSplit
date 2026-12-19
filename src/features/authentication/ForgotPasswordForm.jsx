import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheck } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/common/Button'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { TextField } from '@/components/forms/TextField'
import { useAuth } from '@/hooks/useAuth'
import { sendPasswordResetEmail } from '@/services/auth.service'
import { forgotPasswordSchema } from '@/validations/auth.schemas'

/**
 * Sends a reset link. The confirmation text is the same whether or not an
 * account exists, so the form can't be used to discover accounts.
 */
export function ForgotPasswordForm() {
  const { isConfigured } = useAuth()
  const [sentTo, setSentTo] = useState(null)
  const [requestError, setRequestError] = useState(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: '' } })

  async function onSubmit({ email }) {
    setRequestError(null)
    try {
      await sendPasswordResetEmail({ email })
      setSentTo(email)
    } catch (error) {
      setRequestError(error)
    }
  }

  if (sentTo) {
    return (
      <div role="status" className="flex gap-3 rounded-xl border border-receive/30 bg-receive/5 p-4 text-sm">
        <MailCheck className="mt-0.5 size-5 shrink-0 text-receive" aria-hidden="true" />
        <p className="text-ink">
          If an account exists for <strong className="break-all">{sentTo}</strong>, a password reset link is on its way.
          The link opens this app so you can choose a new password.
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      {requestError && <ErrorMessage title="Couldn't send the reset link" error={requestError} />}
      <fieldset disabled={!isConfigured} className="space-y-5">
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <Button type="submit" fullWidth loading={isSubmitting}>
          {isSubmitting ? 'Sending…' : 'Send reset link'}
        </Button>
      </fieldset>
    </form>
  )
}
