import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { TextareaField } from '@/components/forms/TextareaField'
import { TextField } from '@/components/forms/TextField'
import { Modal } from '@/components/modals/Modal'
import { useUpdateMember } from '@/hooks/useMembers'
import { getErrorMessage } from '@/utils/errors'
import { memberDetailsSchema } from '@/validations/member.schemas'

/**
 * Edit a participant's name, mobile, email and notes (update_event_member).
 * The person keeps their id, so every expense, payment and share stays theirs.
 */
export function EditParticipantModal({ eventId, member, onClose }) {
  const update = useUpdateMember(eventId)
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(memberDetailsSchema),
    defaultValues: {
      displayName: member.display_name ?? '',
      phone: member.phone ?? '',
      email: member.email ?? '',
      notes: member.notes ?? '',
    },
  })

  function close() {
    if (!update.isPending) onClose()
  }

  function onSubmit(values) {
    update.mutate(
      { memberId: member.id, values },
      {
        onSuccess: () => {
          toast.success(`${values.displayName.trim()}’s details are saved.`)
          onClose()
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )
  }

  return (
    <Modal
      open
      onClose={close}
      title={`Edit ${member.display_name}`}
      description="Their expenses, payments and shares stay as they are."
      dismissible={!update.isPending}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <TextField
          label="Name"
          required
          autoComplete="off"
          maxLength={80}
          error={errors.displayName?.message}
          {...register('displayName')}
        />
        <TextField
          label="Mobile number"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          hint="Optional. Only the organizer and admins see it."
          error={errors.phone?.message}
          {...register('phone')}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="off"
          hint="Optional."
          error={errors.email?.message}
          {...register('email')}
        />
        <TextareaField
          label="Notes"
          rows={3}
          maxLength={500}
          hint="Optional. Only the organizer, admins and this person see it."
          error={errors.notes?.message}
          {...register('notes')}
        />
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={close} disabled={update.isPending} fullWidth className="sm:w-auto">
            Cancel
          </Button>
          <Button type="submit" loading={update.isPending} disabled={!isDirty} fullWidth className="sm:w-auto">
            {update.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
