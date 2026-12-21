import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { SelectField } from '@/components/forms/SelectField'
import { SwitchField } from '@/components/forms/SwitchField'
import { TextareaField } from '@/components/forms/TextareaField'
import { TextField } from '@/components/forms/TextField'
import { Modal } from '@/components/modals/Modal'
import { useAddMembers } from '@/hooks/useMembers'
import { getErrorMessage } from '@/utils/errors'
import { MEMBER_FORM_DEFAULTS, memberSchema } from '@/validations/member.schemas'
import { parsePeopleList } from './memberRules'

const addParticipantSchema = memberSchema.extend({ invite: z.boolean() })

const ROLE_OPTIONS = [
  { value: 'participant', label: 'Participant' },
  { value: 'admin', label: 'Admin: can add people and approve expenses' },
]

const MODES = [
  { value: 'one', label: 'One person' },
  { value: 'several', label: 'Several people' },
]

function Actions({ pending, onCancel, label, pendingLabel }) {
  return (
    <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
      <Button variant="secondary" onClick={onCancel} disabled={pending} fullWidth className="sm:w-auto">
        Cancel
      </Button>
      <Button type="submit" loading={pending} fullWidth className="sm:w-auto">
        {pending ? pendingLabel : label}
      </Button>
    </div>
  )
}

/** Several people in one go: one per line, "Name" or "Name, mobile". */
function SeveralForm({ eventId, roster, onDone, onCancel }) {
  const addMembers = useAddMembers(eventId)
  const [text, setText] = useState('')
  const [problems, setProblems] = useState([])

  function submit(event) {
    event.preventDefault()
    const { people, problems: found } = parsePeopleList(text, roster)
    if (!people.length) found.unshift('Enter at least one name.')
    setProblems(found)
    if (found.length) return
    addMembers.mutate(
      { people },
      {
        onSuccess: ({ members }) => {
          toast.success(`${members.length} ${members.length === 1 ? 'person was' : 'people were'} added.`)
          onDone()
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextareaField
        label="People"
        required
        rows={6}
        placeholder={'Priya Sharma\nArun, +91 98765 43210\nKumar'}
        hint="One person per line. Add a mobile number after a comma if you like."
        value={text}
        onChange={(e) => setText(e.target.value)}
        error={problems.length ? problems.join(' ') : undefined}
      />
      <Actions pending={addMembers.isPending} onCancel={onCancel} label="Add people" pendingLabel="Adding…" />
    </form>
  )
}

/**
 * Add participants (mobile-first spec §6): one person (name, mobile, email,
 * notes and, for the organizer, role) or several at once. They're in the
 * event straight away, so expenses can include them before they have an
 * account. With "Create an invite link" on, a link for them follows.
 * Duplicates (same name, mobile or email) are refused.
 */
export function AddParticipantModal({ open, onClose, eventId, myRole, roster = [], onInvited }) {
  const addMembers = useAddMembers(eventId)
  const [mode, setMode] = useState('one')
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

  // Next time it opens on "One person" again.
  function finish() {
    setMode('one')
    onClose()
  }

  function close() {
    if (!addMembers.isPending) finish()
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
          finish()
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
      title="Add participants"
      description="They don't need an account to be included in expenses."
      dismissible={!addMembers.isPending}
    >
      <SegmentedControl label="How many" options={MODES} value={mode} onChange={setMode} className="mb-4" />
      {mode === 'several' ? (
        <SeveralForm eventId={eventId} roster={roster} onDone={finish} onCancel={close} />
      ) : (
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
          <TextareaField
            label="Notes"
            rows={2}
            maxLength={500}
            hint="Optional, e.g. “joins on day 2”."
            error={errors.notes?.message}
            {...register('notes')}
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
          <Actions pending={addMembers.isPending} onCancel={close} label="Add participant" pendingLabel="Adding…" />
        </form>
      )}
    </Modal>
  )
}
