import { Flag } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { StatusBadge } from '@/components/common/StatusBadge'
import { ConfirmDialog } from '@/components/modals/ConfirmDialog'
import { EVENT_STATUS_OPTIONS } from '@/config/constants'
import { useUpdateEventStatus } from '@/hooks/useEvents'
import { cn } from '@/utils/cn'
import { getErrorMessage } from '@/utils/errors'

/** These change how everyone sees the event, so they ask first. */
const CONFIRM = {
  cancelled: 'Cancel this event? Everyone in it will see it as cancelled. You can change the status back later.',
  archived: 'Archive this event? It moves out of the way but keeps all its data. You can change the status back later.',
  completed: 'Mark this event as completed? Members can still settle up afterwards.',
}

/** Organizer-only status picker: draft, upcoming, active, completed, cancelled, archived. */
export function EventStatusCard({ event }) {
  const [selected, setSelected] = useState(event.status)
  const [confirming, setConfirming] = useState(false)
  const updateStatus = useUpdateEventStatus(event.id)
  const changed = selected !== event.status

  function save() {
    updateStatus.mutate(selected, {
      onSuccess: () => {
        setConfirming(false)
        toast.success('Status updated.')
      },
      onError: (error) => {
        setConfirming(false)
        toast.error(getErrorMessage(error))
      },
    })
  }

  return (
    <Card>
      <CardHeader
        icon={Flag}
        title="Event status"
        description="Close, cancel or archive the event, or move it back."
        action={<StatusBadge kind="event" status={event.status} />}
      />
      <fieldset>
        <legend className="sr-only">Status</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {EVENT_STATUS_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={cn(
                'flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                selected === option.value ? 'border-brand bg-brand/5' : 'border-line hover:bg-canvas',
              )}
            >
              <input
                type="radio"
                name="event-status"
                value={option.value}
                checked={selected === option.value}
                onChange={() => setSelected(option.value)}
                disabled={updateStatus.isPending}
                className="mt-0.5 size-4 accent-brand-strong"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">
                  {option.label}
                  {option.value === event.status && <span className="font-normal text-ink-muted"> (current)</span>}
                </span>
                <span className="block text-xs text-ink-muted">{option.description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-4 flex justify-end">
        <Button
          disabled={!changed}
          loading={updateStatus.isPending && !confirming}
          onClick={() => (CONFIRM[selected] ? setConfirming(true) : save())}
          fullWidth
          className="sm:w-auto"
        >
          Update status
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        title="Change the status?"
        message={CONFIRM[selected]}
        confirmLabel="Change status"
        tone={selected === 'cancelled' ? 'danger' : 'primary'}
        pending={updateStatus.isPending}
        onConfirm={save}
        onCancel={() => setConfirming(false)}
      />
    </Card>
  )
}
