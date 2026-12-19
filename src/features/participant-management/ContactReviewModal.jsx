import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { TextField } from '@/components/forms/TextField'
import { Modal } from '@/components/modals/Modal'
import { useAddMembers } from '@/hooks/useMembers'
import { getErrorMessage } from '@/utils/errors'
import { reviewContactRows } from './memberRules'

/**
 * Contact Picker review (spec §5.4, Method 1): only the contacts the user
 * picked are shown, editable, and nothing is saved until they confirm.
 * Mount it once per pick (the rows start from `contacts`).
 */
export function ContactReviewModal({ open, onClose, eventId, contacts, roster }) {
  const addMembers = useAddMembers(eventId)
  const [rows, setRows] = useState(contacts ?? [])
  const [showErrors, setShowErrors] = useState(false)

  const errors = reviewContactRows(rows, roster)
  const hasErrors = Object.keys(errors).length > 0

  function update(index, field, value) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, [field]: value } : row)))
  }

  function close() {
    if (!addMembers.isPending) onClose()
  }

  function save() {
    if (hasErrors) {
      setShowErrors(true)
      return
    }
    addMembers.mutate(
      { people: rows },
      {
        onSuccess: ({ members }) => {
          toast.success(
            members.length === 1 ? `${members[0].display_name} was added.` : `${members.length} people were added.`,
          )
          onClose()
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )
  }

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Review contacts"
      description="Check the details before adding them. Nothing is saved until you add them."
      dismissible={!addMembers.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={addMembers.isPending} fullWidth className="sm:w-auto">
            Cancel
          </Button>
          <Button
            onClick={save}
            loading={addMembers.isPending}
            disabled={rows.length === 0}
            fullWidth
            className="sm:w-auto"
          >
            {rows.length === 1 ? 'Add 1 person' : `Add ${rows.length} people`}
          </Button>
        </>
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">No contacts left to add.</p>
      ) : (
        <ul className="space-y-4">
          {rows.map((row, index) => {
            const rowErrors = showErrors ? (errors[index] ?? {}) : {}
            return (
              <li key={index} className="rounded-lg border border-line p-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <TextField
                    label="Name"
                    required
                    value={row.displayName}
                    maxLength={80}
                    onChange={(e) => update(index, 'displayName', e.target.value)}
                    error={rowErrors.displayName}
                  />
                  <TextField
                    label="Mobile"
                    type="tel"
                    value={row.phone}
                    onChange={(e) => update(index, 'phone', e.target.value)}
                    error={rowErrors.phone}
                  />
                  <TextField
                    label="Email"
                    type="email"
                    value={row.email}
                    onChange={(e) => update(index, 'email', e.target.value)}
                    error={rowErrors.email}
                  />
                </div>
                <div className="mt-2 flex justify-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Trash2}
                    disabled={addMembers.isPending}
                    onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
                  >
                    Don&apos;t add
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {showErrors && hasErrors && (
        <p role="alert" className="mt-4 text-sm text-pay">
          Fix the highlighted details, or choose “Don&apos;t add” for that person.
        </p>
      )}
    </Modal>
  )
}
