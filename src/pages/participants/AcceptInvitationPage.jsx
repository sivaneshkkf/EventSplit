import { UserRound } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Button, ButtonLink } from '@/components/common/Button'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { FullPageLoader } from '@/components/feedback/FullPageLoader'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { AuthCard } from '@/components/layout/AuthLayout'
import { DeadEnd, EventFacts, SignInFirst } from '@/features/invitations/InvitationParts'
import { useAuth } from '@/hooks/useAuth'
import { useAcceptInvitation, useInvitation } from '@/hooks/useMembers'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatDateTime } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { forgetInvite, isInviteToken, rememberInvite } from '@/utils/pendingInvite'

/**
 * /invite/:token (spec §5.4, Method 3). Signed out: sign in or register, then
 * come back here. Signed in: see what the invitation is for, then join. The
 * server checks the token (hashed, single-use, unexpired) and links your
 * account to the person the organizer added. Until that happens the invitation
 * is remembered on this device, so signing in from anywhere leads back here.
 */
export default function AcceptInvitationPage() {
  usePageTitle('Invitation')
  const { token } = useParams()
  const { status } = useAuth()
  const navigate = useNavigate()
  const validToken = isInviteToken(token)
  const invitation = useInvitation(token, { enabled: validToken && status === 'authenticated' })
  const accept = useAcceptInvitation()
  const answered = invitation.isSuccess && (invitation.data?.status !== 'pending' || invitation.data.already_member)

  useEffect(() => {
    if (!validToken) return
    if (answered) forgetInvite(token)
    else rememberInvite(token)
  }, [validToken, answered, token])

  if (status === 'loading') return <FullPageLoader label="Checking your session…" onPhoto />

  if (!validToken) {
    return (
      <DeadEnd
        title="This invitation link isn't valid"
        description="Check that you copied the whole link, or ask the organizer to send a new one."
      />
    )
  }

  if (status !== 'authenticated') {
    return (
      <SignInFirst path={`/invite/${token}`} next="After you sign in you'll come straight back to this invitation." />
    )
  }

  if (invitation.isPending) {
    return (
      <AuthCard title="Opening your invitation…">
        <SkeletonBlock lines={3} label="Loading invitation" />
      </AuthCard>
    )
  }

  if (invitation.isError) {
    return (
      <AuthCard title="Couldn't open the invitation">
        <ErrorMessage error={invitation.error} onRetry={() => invitation.refetch()} retrying={invitation.isFetching} />
      </AuthCard>
    )
  }

  const inv = invitation.data
  if (!inv) {
    return (
      <DeadEnd
        title="This invitation link isn't valid"
        description="It may have been mistyped or replaced by a newer link. Ask the organizer to send a new one."
      />
    )
  }
  if (inv.accepted_by_me) {
    return (
      <DeadEnd
        title={`You're in ${inv.event_name}`}
        description="You've already joined this event."
        eventId={inv.event_id}
      />
    )
  }
  if (inv.already_member) {
    return (
      <DeadEnd
        title={`You're already in ${inv.event_name}`}
        description={`This link is meant for ${inv.member_name}. If that's someone else, send it on to them.`}
        eventId={inv.event_id}
      />
    )
  }
  if (inv.status === 'accepted') {
    return (
      <DeadEnd
        title="This invitation has already been used"
        description="Each link works once. Ask the organizer for a new one."
      />
    )
  }
  if (inv.status === 'revoked') {
    return <DeadEnd title="This invitation was cancelled" description="Ask the organizer to send you a new link." />
  }
  if (inv.status === 'expired') {
    return (
      <DeadEnd
        title="This invitation has expired"
        description="Invite links last 7 days. Ask the organizer for a new one."
      />
    )
  }

  function join() {
    accept.mutate(token, {
      onSuccess: (eventId) => {
        forgetInvite(token)
        toast.success(`Welcome to ${inv.event_name}!`)
        navigate(`/events/${eventId}/overview`, { replace: true })
      },
      onError: (error) => {
        toast.error(getErrorMessage(error))
        invitation.refetch()
      },
    })
  }

  return (
    <AuthCard
      title={`Join ${inv.event_name}`}
      description={
        inv.invited_by_name ? `${inv.invited_by_name} invited you to this event.` : 'You were invited to this event.'
      }
    >
      <EventFacts event={inv} role={inv.role}>
        <p className="flex items-center gap-2">
          <UserRound className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
          You&apos;ll join as <strong className="font-semibold">{inv.member_name}</strong>
        </p>
      </EventFacts>
      <p className="mt-3 text-xs text-ink-muted">
        Expenses already recorded for {inv.member_name} become yours. Link expires {formatDateTime(inv.expires_at)}.
      </p>
      <div className="mt-6 flex flex-col gap-3">
        <Button onClick={join} loading={accept.isPending} fullWidth>
          {accept.isPending ? 'Joining…' : 'Join event'}
        </Button>
        <ButtonLink to="/" variant="secondary" fullWidth>
          Not now
        </ButtonLink>
      </div>
    </AuthCard>
  )
}
