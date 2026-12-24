import { Clock, MailOpen, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ButtonLink } from '@/components/common/Button'
import { useJoinLink } from '@/hooks/useJoinLink'
import { useInvitation } from '@/hooks/useMembers'
import { forgetInvite, invitePath, pendingInviteLink } from '@/utils/pendingInvite'
import { joinView } from './joinRules'

function InviteCard({ link, icon: Icon = MailOpen, title, text, action = 'View invitation', onDismiss }) {
  return (
    <section
      aria-label="Invitation"
      className="mb-5 flex flex-col gap-4 rounded-2xl border border-line bg-card p-4 shadow-xs @[34rem]:flex-row @[34rem]:items-center"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand-strong">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold tracking-tight break-words text-ink">{title}</h2>
          <p className="mt-0.5 text-sm text-ink-muted">{text}</p>
        </div>
        <button
          type="button"
          aria-label="Dismiss invitation"
          onClick={onDismiss}
          className="-mt-1 -mr-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink @[34rem]:order-last"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <ButtonLink to={invitePath(link)} className="shrink-0">
        {action}
      </ButtonLink>
    </section>
  )
}

/** Hides the card and forgets the link once there is nothing left to answer. */
function useForgetWhen(finished, token) {
  useEffect(() => {
    if (finished) forgetInvite(token)
  }, [finished, token])
}

const isChecking = (query) => query.isPending && query.fetchStatus !== 'paused'

function PersonalInvite({ link, onDismiss }) {
  const invitation = useInvitation(link.token)
  const inv = invitation.data
  const finished = invitation.isSuccess && (inv?.status !== 'pending' || inv.already_member)
  useForgetWhen(finished, link.token)
  if (finished || isChecking(invitation)) return null
  return (
    <InviteCard
      link={link}
      title={inv ? `You're invited to ${inv.event_name}` : 'You have an invitation'}
      text={inv ? `Join as ${inv.member_name} to see the event here.` : 'Open it and join to see the event here.'}
      onDismiss={onDismiss}
    />
  )
}

function SharedInvite({ link, onDismiss }) {
  const query = useJoinLink(link.token)
  const page = query.data
  const view = query.isSuccess ? joinView(page) : null
  const finished = Boolean(view) && view !== 'choose' && view !== 'waiting'
  useForgetWhen(finished, link.token)
  if (finished || isChecking(query)) return null
  if (view === 'waiting') {
    return (
      <InviteCard
        link={link}
        icon={Clock}
        title={`Waiting to join ${page.event_name}`}
        text={`You asked to join as ${page.request.member_name}. The event shows here once ${page.organizer_name ?? 'the organizer'} approves it.`}
        action="View request"
        onDismiss={onDismiss}
      />
    )
  }
  return (
    <InviteCard
      link={link}
      title={page ? `You're invited to ${page.event_name}` : 'You have an invitation'}
      text={page ? 'Choose your name and ask to join.' : 'Open it and join to see the event here.'}
      onDismiss={onDismiss}
    />
  )
}

/**
 * "You're invited to …" on the landing page, for someone who opened an invite
 * link on this device but isn't in the event yet. Shows nothing once the
 * invitation was used, cancelled or expired. If it can't be checked (offline),
 * the card still leads to the invitation, which explains the problem.
 */
export function PendingInviteCard() {
  const [link, setLink] = useState(pendingInviteLink)
  if (!link) return null
  const Invite = link.shared ? SharedInvite : PersonalInvite
  return (
    <Invite
      link={link}
      onDismiss={() => {
        forgetInvite(link.token)
        setLink(null)
      }}
    />
  )
}
