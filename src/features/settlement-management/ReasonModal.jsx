import { useState } from 'react'
import { Button } from '@/components/common/Button'
import { TextareaField } from '@/components/forms/TextareaField'
import { Modal } from '@/components/modals/Modal'

const COPY = {
  reject: {
    title: 'Reject this payment?',
    description: 'Do this if the money hasn’t reached you. Balances stay as they are, and the payer is told why.',
    label: 'Reason',
    placeholder: 'Not received yet',
    confirm: 'Reject payment',
    required: true,
  },
  cancel: {
    title: 'Cancel this payment?',
    description: 'Use this if it was recorded by mistake. It stays in the history as cancelled.',
    label: 'Reason (optional)',
    placeholder: 'Recorded twice',
    confirm: 'Cancel payment',
    required: false,
  },
}

/** Reject (reason required) or cancel a pending payment. Mount only while open. */
export function ReasonModal({ kind, summary, pending = false, onConfirm, onClose }) {
  const copy = COPY[kind]
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)

  function confirm() {
    const text = reason.trim()
    if (copy.required && !text) return setError('Say why, for example “not received yet”.')
    if (text.length > 1000) return setError('Use 1,000 characters or fewer.')
    setError(null)
    onConfirm(text || null)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={copy.title}
      description={`${summary}. ${copy.description}`}
      size="sm"
      dismissible={!pending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending} fullWidth className="sm:w-auto">
            Keep it
          </Button>
          <Button variant="danger" onClick={confirm} loading={pending} fullWidth className="sm:w-auto">
            {copy.confirm}
          </Button>
        </>
      }
    >
      <TextareaField
        label={copy.label}
        required={copy.required}
        rows={3}
        maxLength={1000}
        placeholder={copy.placeholder}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        error={error}
      />
    </Modal>
  )
}
