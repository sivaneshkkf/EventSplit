import { UserSearch } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Avatar } from '@/components/common/Avatar'
import { Badge } from '@/components/common/Badge'
import { Button } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { ConfirmDialog } from '@/components/modals/ConfirmDialog'
import { useApproveJoinRequests, useRejectJoinRequest } from '@/hooks/useJoinLink'
import { formatRelative } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { approvableTogether, canApprove, contestedNames } from './joinRules'

/** A longer queue is folded, so the participants stay within reach. */
const SHOWN = 5

function RequestRow({ request, contested, allowed, busy, approving, onApprove, onReject }) {
  const who = request.requester_name || request.requester_email || 'Someone'
  return (
    <li className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 @[34rem]:flex-row @[34rem]:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Avatar name={who} />
        <div className="min-w-0 flex-1">
          <p className="text-sm break-words text-ink">
            <strong className="font-semibold">{who}</strong> as{' '}
            <strong className="font-semibold">{request.member_name}</strong>
          </p>
          <p className="mt-0.5 text-xs break-all text-ink-muted">
            {[request.requester_email, formatRelative(request.created_at)].filter(Boolean).join(' · ')}
          </p>
          {(contested || request.member_role === 'admin') && (
            <p className="mt-1.5 flex flex-wrap gap-1.5">
              {contested && <Badge tone="pending">Someone else chose this name too</Badge>}
              {request.member_role === 'admin' && <Badge tone="brand">Will be an admin</Badge>}
            </p>
          )}
          {!allowed && <p className="mt-1 text-xs text-ink-muted">Only the organizer can approve an admin.</p>}
        </div>
      </div>
      <div className="flex gap-2 pl-13 @[34rem]:pl-0">
        <Button
          size="sm"
          onClick={onApprove}
          loading={approving}
          disabled={busy || !allowed}
          aria-label={`Approve ${who} as ${request.member_name}`}
        >
          Approve
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={onReject}
          disabled={busy}
          aria-label={`Decline ${who} as ${request.member_name}`}
        >
          Decline
        </Button>
      </div>
    </li>
  )
}

/**
 * For the organizer and admins: people who opened the shared link and wait to
 * be let in. `requests` is the query from useJoinRequests; nothing shows while
 * it is empty.
 */
export function JoinRequestsCard({ eventId, myRole, requests }) {
  const approve = useApproveJoinRequests(eventId)
  const reject = useRejectJoinRequest()
  const [declining, setDeclining] = useState(null) // the request
  const [all, setAll] = useState(false)
  const list = requests.data ?? []
  const shown = all || list.length <= SHOWN + 1 ? list : list.slice(0, SHOWN)
  const busy = approve.isPending || reject.isPending
  const together = approvableTogether(list, myRole)
  const contested = contestedNames(list)

  if (requests.isError && !requests.data) {
    return (
      <ErrorMessage
        title="Couldn't check who asked to join"
        error={requests.error}
        onRetry={() => requests.refetch()}
        retrying={requests.isFetching}
      />
    )
  }

  function letIn(chosen) {
    approve.mutate(
      chosen.map((r) => r.id),
      {
        onSuccess: (count) => {
          const skipped = chosen.length - count
          toast.success(
            chosen.length === 1
              ? `${chosen[0].member_name} is in the event.`
              : `${count} ${count === 1 ? 'person is' : 'people are'} in the event.`,
            skipped > 0 ? { description: `${skipped} had already been answered or withdrawn.` } : undefined,
          )
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )
  }

  function decline() {
    reject.mutate(declining.id, {
      onSuccess: () => toast.success('Request declined.'),
      onError: (error) => toast.error(getErrorMessage(error)),
      onSettled: () => setDeclining(null),
    })
  }

  return (
    <>
      {list.length > 0 && (
        <Card aria-label="Requests to join" className="@container border-pending/40">
          <CardHeader
            icon={UserSearch}
            title={list.length === 1 ? '1 person asks to join' : `${list.length} people ask to join`}
            description="They opened your link and chose a name. Approve only people you know: they'll see this event's money."
            action={
              together.length > 1 && (
                <Button
                  size="sm"
                  onClick={() => letIn(together)}
                  loading={approve.isPending && approve.variables?.length > 1}
                  disabled={busy}
                >
                  {together.length === list.length ? 'Approve all' : `Approve ${together.length} of ${list.length}`}
                </Button>
              )
            }
          />
          <ul className="divide-y divide-line">
            {shown.map((request) => (
              <RequestRow
                key={request.id}
                request={request}
                contested={contested.has(request.member_id)}
                allowed={canApprove(request, myRole)}
                busy={busy}
                approving={approve.isPending && approve.variables?.length === 1 && approve.variables[0] === request.id}
                onApprove={() => letIn([request])}
                onReject={() => setDeclining(request)}
              />
            ))}
          </ul>
          {shown.length < list.length && (
            <Button variant="secondary" size="sm" fullWidth className="mt-4" onClick={() => setAll(true)}>
              Show {list.length - shown.length} more
            </Button>
          )}
        </Card>
      )}
      <ConfirmDialog
        open={Boolean(declining)}
        title={`Decline ${declining?.requester_name || 'this person'}?`}
        message={`They won't join as ${declining?.member_name}. They're told, and can open the link again and choose another name.`}
        confirmLabel="Decline"
        tone="danger"
        pending={reject.isPending}
        onConfirm={decline}
        onCancel={() => setDeclining(null)}
      />
    </>
  )
}
