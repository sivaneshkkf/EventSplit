import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { TextareaField } from '@/components/forms/TextareaField'
import { TextField } from '@/components/forms/TextField'
import { Modal } from '@/components/modals/Modal'
import { useUpdateMember } from '@/hooks/useMembers'
import { getErrorMessage } from '@/utils/errors'
import { memberDetailsSchema } from '@/validations/member.schemas'
import { ChildFields } from './ChildFields'
import { childValueError, childValueOf, sameChildValue } from './childRules'

/**
 * Edit a participant's name, mobile, email and notes (update_event_member).
 * The person keeps their id, so every expense, payment and share stays theirs.
 * The organizer (`canSetChild`) also says whether they're a child and at what
 * rate; `onChildChanged(member)` follows once that is saved.
 */
export function EditParticipantModal({
  eventId,
  member,
  canSetChild = false,
  eventRate,
  defaultPaise,
  contribution,
  currency,
  onChildChanged,
  onClose,
}) {
  const update = useUpdateMember(eventId)
  const [child, setChild] = useState(() => childValueOf(member))
  const [childError, setChildError] = useState(null)
  const childChanged = canSetChild && !sameChildValue(child, childValueOf(member))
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
    const problem = childChanged ? childValueError(child) : null
    setChildError(problem)
    if (problem) return
    update.mutate(
      { memberId: member.id, values: isDirty ? values : undefined, child: childChanged ? child : undefined },
      {
        onSuccess: () => {
          toast.success(`${values.displayName.trim()}’s details are saved.`)
          onClose()
          if (childChanged) onChildChanged?.(member)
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
      description="Their saved expenses, payments and shares stay as they are."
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
        {canSetChild && (
          <ChildFields
            value={child}
            onChange={(next) => {
              setChild(next)
              setChildError(null)
            }}
            eventRate={eventRate}
            error={childError}
            defaultPaise={defaultPaise}
            contribution={contribution}
            currency={currency}
            disabled={update.isPending}
          />
        )}
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={close} disabled={update.isPending} fullWidth className="sm:w-auto">
            Cancel
          </Button>
          <Button
            type="submit"
            loading={update.isPending}
            disabled={!isDirty && !childChanged}
            fullWidth
            className="sm:w-auto"
          >
            {update.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
