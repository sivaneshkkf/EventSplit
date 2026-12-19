import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { SelectField } from '@/components/forms/SelectField'
import { SwitchField } from '@/components/forms/SwitchField'
import { TextField } from '@/components/forms/TextField'
import { Modal } from '@/components/modals/Modal'
import { useAddMembers } from '@/hooks/useMembers'
import { getErrorMessage } from '@/utils/errors'
import { MEMBER_FORM_DEFAULTS, memberSchema } from '@/validations/member.schemas'

const addParticipantSchema = memberSchema.extend({ invite: z.boolean() })

const ROLE_OPTIONS = [
  { value: 'participant', label: 'Participant' },
  { value: 'admin', label: 'Admin: can add people and approve expenses' },
]

/**
 * Manual entry (spec §5.4, Method 2): name, mobile, email and role. They're
 * in the event straight away, so expenses can include them before they have
 * an account. With "Create an invite link" on, a link for them follows.
 */
export function AddParticipantModal({ open, onClose, eventId, myRole, onInvited }) {
  const addMembers = useAddMembers(eventId)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(addParticipantSchema),
    defaultValues: { ...MEMBER_FORM_DEFAULTS, invite: true },
  })

  useEffect(() => {
    if (open) reset({ ...MEMBER_FORM_DEFAULTS, invite: true })
  }, [open, reset])

  function close() {
    if (!addMembers.isPending) onClose()
  }

  function onSubmit(values) {
    addMembers.mutate(
      { people: [values], inviteFirst: values.invite },
      {
        onSuccess: ({ members, invitation, invitationError }) => {
          const name = members[0]?.display_name ?? values.displayName
          if (invitationError) {
            toast.warning(`${name} was added, but the invite link wasn't created: ${getErrorMessage(invitationError)}`)
          } else {
            toast.success(`${name} was added.`)
          }
          onClose()
          if (invitation) onInvited?.({ invitation, memberName: name })
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Add participant"
      description="They don't need an account to be included in expenses."
      dismissible={!addMembers.isPending}
    >
      <form id="add-participant-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <TextField
          label="Name"
          required
          autoComplete="off"
          maxLength={80}
          placeholder="Priya Sharma"
          error={errors.displayName?.message}
          {...register('displayName')}
        />
        <TextField
          label="Mobile number"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder="+91 98765 43210"
          hint="Optional. Only the organizer and admins see it."
          error={errors.phone?.message}
          {...register('phone')}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="off"
          placeholder="priya@example.com"
          hint="Optional."
          error={errors.email?.message}
          {...register('email')}
        />
        {myRole === 'organizer' ? (
          <SelectField label="Role" options={ROLE_OPTIONS} error={errors.role?.message} {...register('role')} />
        ) : (
          <input type="hidden" value="participant" {...register('role')} />
        )}
        <div className="rounded-lg border border-line p-4">
          <SwitchField
            label="Create an invite link"
            description="So they can join with their own account and see the event."
            {...register('invite')}
          />
        </div>
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={close} disabled={addMembers.isPending} fullWidth className="sm:w-auto">
            Cancel
          </Button>
          <Button type="submit" loading={addMembers.isPending} fullWidth className="sm:w-auto">
            {addMembers.isPending ? 'Adding…' : 'Add participant'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
