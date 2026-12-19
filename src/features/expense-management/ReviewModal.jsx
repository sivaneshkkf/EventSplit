import { useState } from 'react'
import { Button } from '@/components/common/Button'
import { TextareaField } from '@/components/forms/TextareaField'
import { Modal } from '@/components/modals/Modal'

const COPY = {
  approve: {
    title: 'Approve this expense?',
    description: 'It will count towards everyone’s balances straight away.',
    label: 'Comment (optional)',
    confirm: 'Approve',
    tone: 'primary',
    required: false,
  },
  reject: {
    title: 'Reject this expense?',
    description: 'It won’t count towards balances. They can fix it and send it again.',
    label: 'Reason',
    confirm: 'Reject',
    tone: 'danger',
    required: true,
  },
  void: {
    title: 'Void this expense?',
    description: 'It stays in the history, crossed out, and never counts towards balances. This can’t be undone.',
    label: 'Reason (optional)',
    confirm: 'Void expense',
    tone: 'danger',
    required: false,
  },
}

/**
 * Approve, reject or void with a comment. `kind` picks the wording; a reason
 * is required to reject. Mount it only while open, so the comment resets.
 */
export function ReviewModal({ kind, expenseTitle, pending = false, onConfirm, onClose }) {
  const copy = COPY[kind]
  const [comment, setComment] = useState('')
  const [error, setError] = useState(null)

  function confirm() {
    const text = comment.trim()
    if (copy.required && !text) return setError('Say why, so they can fix it.')
    if (text.length > 1000) return setError('Use 1,000 characters or fewer.')
    setError(null)
    onConfirm(text || null)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={copy.title}
      description={`“${expenseTitle}”. ${copy.description}`}
      size="sm"
      dismissible={!pending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending} fullWidth className="sm:w-auto">
            Cancel
          </Button>
          <Button variant={copy.tone} onClick={confirm} loading={pending} fullWidth className="sm:w-auto">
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
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        error={error}
      />
    </Modal>
  )
}
