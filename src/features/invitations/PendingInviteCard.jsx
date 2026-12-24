import { MailOpen, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ButtonLink } from '@/components/common/Button'
import { useInvitation } from '@/hooks/useMembers'
import { forgetInvite, pendingInvite } from '@/utils/pendingInvite'

/**
 * "You're invited to …" on the landing page, for someone who opened an invite
 * link on this device but hasn't joined yet. Shows nothing once the invitation
 * was used, cancelled or expired. If it can't be checked (offline), the card
 * still leads to the invitation, which explains the problem.
 */
export function PendingInviteCard() {
  const [token, setToken] = useState(pendingInvite)
  const invitation = useInvitation(token, { enabled: Boolean(token) })
  const inv = invitation.data
  const finished = invitation.isSuccess && (inv?.status !== 'pending' || inv.already_member)

  useEffect(() => {
    if (finished) forgetInvite(token)
  }, [finished, token])

  const checking = invitation.isPending && invitation.fetchStatus !== 'paused'
  if (!token || finished || checking) return null

  return (
    <section
      aria-label="Invitation"
      className="mb-5 flex flex-col gap-4 rounded-2xl border border-line bg-card p-4 shadow-xs @[34rem]:flex-row @[34rem]:items-center"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand-strong">
          <MailOpen className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold tracking-tight break-words text-ink">
            {inv ? `You're invited to ${inv.event_name}` : 'You have an invitation'}
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            {inv ? `Join as ${inv.member_name} to see the event here.` : 'Open it and join to see the event here.'}
          </p>
        </div>
        <button
          type="button"
          aria-label="Dismiss invitation"
          onClick={() => {
            forgetInvite(token)
            setToken(null)
          }}
          className="-mt-1 -mr-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink @[34rem]:order-last"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <ButtonLink to={`/invite/${token}`} className="shrink-0">
        View invitation
      </ButtonLink>
    </section>
  )
}
