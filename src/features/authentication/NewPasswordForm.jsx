import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { PasswordField } from '@/components/forms/PasswordField'
import { updatePassword } from '@/services/auth.service'
import { getErrorMessage } from '@/utils/errors'
import { resetPasswordSchema } from '@/validations/auth.schemas'

/**
 * Sets a new password for the current session. Used by the reset-password
 * screen (recovery session) and the profile page (signed-in user).
 */
export function NewPasswordForm({ submitLabel = 'Update password', onSuccess }) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: '', confirmPassword: '' } })

  async function onSubmit({ password }) {
    try {
      await updatePassword({ password })
      reset()
      toast.success('Your password has been updated.')
      onSuccess?.()
    } catch (error) {
      const message = getErrorMessage(error)
      if (error?.code === 'weak_password' || error?.code === 'same_password') {
        setError('password', { message })
      } else {
        toast.error(message)
      }
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <PasswordField
        label="New password"
        autoComplete="new-password"
        required
        hint="At least 8 characters, with a letter and a number."
        error={errors.password?.message}
        {...register('password')}
      />
      <PasswordField
        label="Confirm new password"
        autoComplete="new-password"
        required
        error={errors.confirmPassword?.message}
        {...register('confirmPassword')}
      />
      <Button type="submit" loading={isSubmitting} fullWidth className="sm:w-auto">
        {isSubmitting ? 'Saving…' : submitLabel}
      </Button>
    </form>
  )
}
