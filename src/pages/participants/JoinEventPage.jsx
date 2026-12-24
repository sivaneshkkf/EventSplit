import { Clock, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { Button, ButtonLink } from '@/components/common/Button'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { FullPageLoader } from '@/components/feedback/FullPageLoader'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { AuthCard } from '@/components/layout/AuthLayout'
import { DeadEnd, EventFacts, SignInFirst } from '@/features/invitations/InvitationParts'
import { joinView, suggestedPerson } from '@/features/invitations/joinRules'
import { NamePicker } from '@/features/invitations/NamePicker'
import { useAuth } from '@/hooks/useAuth'
import { useCancelJoinRequest, useJoinLink, useRequestToJoin } from '@/hooks/useJoinLink'
import { usePageTitle } from '@/hooks/usePageTitle'
import { getErrorMessage } from '@/utils/errors'
import { forgetInvite, isInviteToken, rememberInvite } from '@/utils/pendingInvite'

/** Pick your name and ask to join. `onDone` goes back to the request that is still waiting, if there is one. */
function ChooseName({ page, token, accountName, onDone }) {
  const ask = useRequestToJoin(token)
  // A name that was declined isn't chosen again for you.
  const [choice, setChoice] = useState(() =>
    page.request?.status === 'rejected' ? null : (page.request?.member_id ?? suggestedPerson(page.people, accountName)),
  )
  const organizer = page.organizer_name ?? 'the organizer'
  const chosen = page.people.find((p) => p.id === choice)
  const waitingFor = page.request?.status === 'pending' ? page.request.member_id : null

  function submit(event) {
    event.preventDefault()
    if (!chosen) return
    ask.mutate(chosen.id, {
      onSuccess: () => {
        toast.success('Your request was sent.')
        onDone()
      },
      onError: (error) => toast.error(getErrorMessage(error)),
    })
  }

  return (
    <AuthCard title={`Join ${page.event_name}`} description={`Choose your name. ${organizer} then lets you in.`}>
      <EventFacts event={page} />
      {page.request?.status === 'rejected' && (
        <p className="mt-4 rounded-xl border border-pending/40 bg-pending/10 p-3 text-sm text-ink">
          Your request to join as <strong className="font-semibold">{page.request.member_name}</strong> wasn&apos;t
          approved. Choose your own name, or ask {organizer}.
        </p>
      )}
      {page.people.length === 0 ? (
        <p className="mt-5 text-sm text-ink-muted">
          There&apos;s no name left to choose. Ask {organizer} to add you, then open this link again.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-5">
          <NamePicker people={page.people} value={chosen?.id ?? null} onChange={setChoice} disabled={ask.isPending} />
          <p className="mt-3 text-xs text-ink-muted">
            Not in the list? Ask {organizer} to add you, then open this link again. The organizer and admins see the
            name and email of your account.
          </p>
          <Button
            type="submit"
            fullWidth
            className="mt-5"
            loading={ask.isPending}
            disabled={!chosen || chosen.id === waitingFor}
          >
            {ask.isPending ? 'Sending…' : chosen ? `Ask to join as ${chosen.name}` : 'Choose your name'}
          </Button>
        </form>
      )}
      {waitingFor ? (
        <Button variant="secondary" fullWidth className="mt-3" onClick={onDone} disabled={ask.isPending}>
          Keep my request
        </Button>
      ) : (
        <ButtonLink to="/" variant="secondary" fullWidth className="mt-3">
          Not now
        </ButtonLink>
      )}
    </AuthCard>
  )
}

/** The request was sent and nobody has answered yet. The page looks for the answer by itself. */
function Waiting({ page, token, checking, onCheck, onChange }) {
  const cancel = useCancelJoinRequest(token)
  const organizer = page.organizer_name ?? 'the organizer'

  function withdraw() {
    cancel.mutate(page.request.id, {
      onSuccess: () => toast.success('Your request was withdrawn.'),
      onError: (error) => toast.error(getErrorMessage(error)),
    })
  }

  return (
    <AuthCard
      title="Waiting for approval"
      description={`You asked to join ${page.event_name} as ${page.request.member_name}.`}
    >
      <div className="flex gap-3 rounded-xl bg-brand/5 p-4 text-sm text-ink" role="status">
        <Clock className="mt-0.5 size-5 shrink-0 text-brand-strong" aria-hidden="true" />
        <p>
          {organizer} or an admin has to approve it. This page changes by itself when they do. You can also close it and
          come back later.
        </p>
      </div>
      <div className="mt-6 flex flex-col gap-3">
        <Button icon={RefreshCw} loading={checking} onClick={onCheck} fullWidth>
          Check now
        </Button>
        {page.status === 'open' && (
          <Button variant="secondary" onClick={onChange} disabled={cancel.isPending} fullWidth>
            Choose another name
          </Button>
        )}
        <Button variant="ghost" onClick={withdraw} loading={cancel.isPending} fullWidth>
          Withdraw my request
        </Button>
      </div>
    </AuthCard>
  )
}

/**
 * /join/:token, the event's one link for everybody. Signed out: sign in or
 * register, then come back here. Signed in: choose your own name from the
 * people already added and ask to join. The organizer or an admin approves;
 * nothing in the event can be seen before that. The link is remembered on this
 * device until you're in.
 */
export default function JoinEventPage() {
  usePageTitle('Join an event')
  const { token } = useParams()
  const { status, user } = useAuth()
  const validToken = isInviteToken(token)
  const link = useJoinLink(token, { enabled: validToken && status === 'authenticated' })
  const [changing, setChanging] = useState(false)
  const [checking, setChecking] = useState(false)
  const view = link.isSuccess ? joinView(link.data) : null
  const finished = Boolean(view) && view !== 'choose' && view !== 'waiting'

  useEffect(() => {
    if (!validToken) return
    if (finished) forgetInvite(token)
    else rememberInvite(token, { shared: true })
  }, [validToken, finished, token])

  if (status === 'loading') return <FullPageLoader label="Checking your session…" onPhoto />

  if (!validToken || view === 'unknown') {
    return (
      <DeadEnd
        title="This link isn't valid"
        description="Check that you copied the whole link, or ask the organizer to send it again."
      />
    )
  }

  if (status !== 'authenticated') {
    return <SignInFirst path={`/join/${token}`} next="After you sign in you'll come back here and choose your name." />
  }

  if (link.isPending) {
    return (
      <AuthCard title="Opening the event…">
        <SkeletonBlock lines={3} label="Loading the event" />
      </AuthCard>
    )
  }

  if (!link.data) {
    return (
      <AuthCard title="Couldn't open the link">
        <ErrorMessage error={link.error} onRetry={() => link.refetch()} retrying={link.isFetching} />
      </AuthCard>
    )
  }

  const page = link.data
  if (view === 'member') {
    return (
      <DeadEnd title={`You're in ${page.event_name}`} description="You've joined this event." eventId={page.event_id} />
    )
  }
  if (view === 'closed') {
    return <DeadEnd title={`${page.event_name} is closed`} description="Nobody new can join this event any more." />
  }
  if (view === 'off') {
    return (
      <DeadEnd
        title="This link was turned off"
        description={`Ask ${page.organizer_name ?? 'the organizer'} for the new link to ${page.event_name}.`}
      />
    )
  }
  if (view === 'waiting' && !changing) {
    return (
      <Waiting
        page={page}
        token={token}
        checking={checking}
        onCheck={async () => {
          setChecking(true)
          const { data, isError, error } = await link.refetch()
          setChecking(false)
          if (isError) toast.error(getErrorMessage(error))
          else if (joinView(data) === 'waiting') toast.info('Not approved yet.')
        }}
        onChange={() => setChanging(true)}
      />
    )
  }
  return (
    <ChooseName
      page={page}
      token={token}
      accountName={user?.user_metadata?.full_name}
      onDone={() => setChanging(false)}
    />
  )
}
