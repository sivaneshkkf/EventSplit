import { useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/common/Button'
import { TextField } from '@/components/forms/TextField'
import { Modal } from '@/components/modals/Modal'
import { inviteLinkFrom, invitePath } from '@/utils/pendingInvite'

/** Paste an invite link (or the whole message it came in) to open the invitation. */
export function InviteLinkModal({ open, onClose }) {
  const navigate = useNavigate()
  const formId = useId()
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  function close() {
    setText('')
    setError('')
    onClose()
  }

  function submit(event) {
    event.preventDefault()
    const link = inviteLinkFrom(text)
    if (link) navigate(invitePath(link))
    else
      setError(text.trim() ? "That isn't a full invite link. Copy the whole link and try again." : 'Paste your link.')
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Join with an invite link"
      description="Paste the link the organizer sent you."
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form={formId}>
            Open invitation
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate>
        <TextField
          label="Invite link"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          hint="You can paste the whole WhatsApp message."
          value={text}
          error={error}
          onChange={(event) => {
            setText(event.target.value)
            setError('')
          }}
        />
      </form>
    </Modal>
  )
}
