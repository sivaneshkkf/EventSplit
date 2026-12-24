import { Link2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { Modal } from '@/components/modals/Modal'
import { useCreateEventJoinLink, useDisableEventJoinLink, useEventJoinLink } from '@/hooks/useJoinLink'
import { formatDateTime } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { joinMessage, joinUrl } from '@/utils/share'
import { ShareLink } from './ShareLink'

const STEPS = [
  'Send the link to your WhatsApp group.',
  'Each person signs in and chooses their name.',
  'You approve them here, on the Participants page.',
]

const CONFIRMS = {
  replace: {
    title: 'Make a new link?',
    message: 'The link you already sent stops working. People who haven’t asked to join yet need the new one.',
    confirmLabel: 'Make a new link',
    variant: 'primary',
  },
  off: {
    title: 'Turn off the link?',
    message: 'Nobody new can ask to join with it. People who already asked stay on your list.',
    confirmLabel: 'Turn off the link',
    variant: 'danger',
  },
}

/**
 * Participants → "One link for all": the event's shared link, to make, pass
 * on, replace or turn off. `free` is how many names are left to choose.
 */
export function JoinLinkModal({ event, free, onClose }) {
  const link = useEventJoinLink(event.id)
  const create = useCreateEventJoinLink(event.id)
  const disable = useDisableEventJoinLink(event.id)
  const [asking, setAsking] = useState(null) // 'replace' | 'off'
  const pending = create.isPending || disable.isPending
  const current = link.data
  const confirm = asking ? CONFIRMS[asking] : null
  const onError = (error) => {
    setAsking(null)
    toast.error(getErrorMessage(error))
  }

  function make() {
    create.mutate(undefined, {
      onSuccess: () => {
        setAsking(null)
        toast.success(asking ? 'New link ready. The old one no longer works.' : 'Link ready to share.')
      },
      onError,
    })
  }

  function turnOff() {
    disable.mutate(undefined, {
      onSuccess: () => {
        setAsking(null)
        toast.success('The link is off.')
      },
      onError,
    })
  }

  let body
  let footer = (
    <Button variant="secondary" onClick={onClose} fullWidth className="sm:w-auto">
      Done
    </Button>
  )
  if (confirm) {
    body = <p className="text-sm text-ink-muted">{confirm.message}</p>
    footer = (
      <>
        <Button variant="secondary" onClick={() => setAsking(null)} disabled={pending} fullWidth className="sm:w-auto">
          Cancel
        </Button>
        <Button
          variant={confirm.variant}
          onClick={asking === 'off' ? turnOff : make}
          loading={pending}
          fullWidth
          className="sm:w-auto"
        >
          {confirm.confirmLabel}
        </Button>
      </>
    )
  } else if (link.isPending) {
    body =
      link.fetchStatus === 'paused' ? (
        <p className="text-sm text-ink-muted">You&apos;re offline. Connect to see the link.</p>
      ) : (
        <SkeletonBlock lines={3} label="Loading the link" />
      )
  } else if (link.isError && !current) {
    body = (
      <ErrorMessage
        title="Couldn't load the link"
        error={link.error}
        onRetry={() => link.refetch()}
        retrying={link.isFetching}
      />
    )
  } else if (!current) {
    body = (
      <ol className="space-y-3">
        {STEPS.map((step, i) => (
          <li key={step} className="flex items-start gap-3 text-sm text-ink">
            <span
              className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand/10 text-xs font-bold text-brand-strong"
              aria-hidden="true"
            >
              {i + 1}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
    )
    footer = (
      <>
        <Button variant="secondary" onClick={onClose} disabled={pending} fullWidth className="sm:w-auto">
          Cancel
        </Button>
        <Button icon={Link2} onClick={make} loading={pending} fullWidth className="sm:w-auto">
          Create the link
        </Button>
      </>
    )
  } else {
    const url = joinUrl(current.token)
    body = (
      <>
        <ShareLink
          key={url}
          url={url}
          title={`Join ${event.name}`}
          message={joinMessage(event.name, url)}
          note="Works for everyone until you turn it off. Nobody gets in until you approve them."
        />
        {free === 0 && (
          <p className="mt-4 rounded-xl border border-pending/40 bg-pending/10 p-3 text-sm text-ink">
            Everyone you added has already joined. Add more participants first, so people can find their name.
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
          <p className="text-xs text-ink-muted">
            Made by {current.created_by_name ?? 'someone'}, {formatDateTime(current.created_at)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setAsking('replace')}>
              New link
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAsking('off')}>
              Turn off
            </Button>
          </div>
        </div>
      </>
    )
  }

  return (
    <Modal
      open
      onClose={asking ? () => setAsking(null) : onClose}
      dismissible={!pending}
      title={confirm?.title ?? 'One link for all'}
      description={confirm ? undefined : 'Send the same link to the whole group instead of one link each.'}
      footer={footer}
    >
      {body}
    </Modal>
  )
}
