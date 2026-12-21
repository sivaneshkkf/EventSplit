import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { TextField } from '@/components/forms/TextField'
import { Modal } from '@/components/modals/Modal'
import { useDeleteEvent } from '@/hooks/useEvents'
import { getErrorMessage } from '@/utils/errors'

/**
 * Permanently delete the event (organizer only, spec §4.1). The organizer
 * types the event's name to confirm; the server checks both the role and
 * the name.
 */
export function DeleteEventCard({ event }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const deleteEvent = useDeleteEvent(event.id)
  const matches = typed.trim() === event.name.trim()

  function close() {
    if (deleteEvent.isPending) return
    setOpen(false)
    setTyped('')
  }

  function confirm() {
    deleteEvent.mutate(
      { confirmName: typed, coverPath: event.cover_image },
      {
        onSuccess: () => {
          toast.success(`“${event.name}” was deleted.`)
          // With a data router, navigate() resolves once the event's pages are gone.
          Promise.resolve(navigate('/', { replace: true })).then(deleteEvent.forget)
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )
  }

  return (
    <Card className="border-pay/30">
      <CardHeader
        icon={Trash2}
        title="Delete event"
        description="Permanently deletes the event with all its members, expenses, settlements and history. This can't be undone."
      />
      <Button variant="danger" icon={Trash2} onClick={() => setOpen(true)} fullWidth className="sm:w-auto">
        Delete event
      </Button>

      <Modal
        open={open}
        onClose={close}
        title="Delete this event?"
        description="This permanently deletes everything in it. It can't be undone."
        size="sm"
        dismissible={!deleteEvent.isPending}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={close}
              disabled={deleteEvent.isPending}
              fullWidth
              className="sm:w-auto"
            >
              Keep event
            </Button>
            <Button
              variant="danger"
              onClick={confirm}
              disabled={!matches}
              loading={deleteEvent.isPending}
              fullWidth
              className="sm:w-auto"
            >
              Delete forever
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (matches && !deleteEvent.isPending) confirm()
          }}
        >
          <TextField
            label={`Type “${event.name}” to confirm`}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            disabled={deleteEvent.isPending}
          />
        </form>
      </Modal>
    </Card>
  )
}
