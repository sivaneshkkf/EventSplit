import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { TextField } from '@/components/forms/TextField'
import { useUpdateProfile } from '@/hooks/useProfile'
import { getErrorMessage } from '@/utils/errors'
import { profileSchema } from '@/validations/auth.schemas'

/** Edits the profile fields the database lets a user change (name, phone). */
export function ProfileForm({ profile }) {
  const updateProfile = useUpdateProfile()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: profile.full_name ?? '', phone: profile.phone ?? '' },
  })

  useEffect(() => {
    reset({ fullName: profile.full_name ?? '', phone: profile.phone ?? '' })
  }, [profile.full_name, profile.phone, reset])

  function onSubmit(values) {
    updateProfile.mutate(values, {
      onSuccess: () => toast.success('Profile saved.'),
      onError: (error) => toast.error(getErrorMessage(error)),
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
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
        value={profile.email ?? ''}
        readOnly
        disabled
        hint="Your sign-in email. It can't be changed here."
      />
      <TextField
        label="Mobile number"
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        placeholder="+91 98765 43210"
        hint="Optional."
        error={errors.phone?.message}
        {...register('phone')}
      />
      <Button type="submit" loading={updateProfile.isPending} disabled={!isDirty} fullWidth className="sm:w-auto">
        {updateProfile.isPending ? 'Saving…' : 'Save changes'}
      </Button>
    </form>
  )
}
