import { CalendarDays, MailOpen, MapPin } from 'lucide-react'
import { ButtonLink } from '@/components/common/Button'
import { StatusBadge } from '@/components/common/StatusBadge'
import { AuthCard } from '@/components/layout/AuthLayout'
import { eventTypeLabel } from '@/config/constants'
import { formatDateRange } from '@/utils/dates'

/** A link that leads nowhere further, with what to do instead. */
export function DeadEnd({ title, description, eventId }) {
  return (
    <AuthCard title={title} description={description}>
      <div className="flex flex-col gap-3">
        {eventId && (
          <ButtonLink to={`/events/${eventId}/overview`} fullWidth>
            Open the event
          </ButtonLink>
        )}
        <ButtonLink to="/" variant={eventId ? 'secondary' : 'primary'} fullWidth>
          Go to dashboard
        </ButtonLink>
      </div>
    </AuthCard>
  )
}

/** Signed out: sign in or create an account, then come back to `path`. */
export function SignInFirst({ path, next }) {
  const backHere = encodeURIComponent(path)
  return (
    <AuthCard title="You've been invited" description="Sign in or create an account to join the event on EventSplit.">
      <div className="mb-6 flex gap-3 rounded-xl bg-brand/5 p-4 text-sm text-ink">
        <MailOpen className="mt-0.5 size-5 shrink-0 text-brand-strong" aria-hidden="true" />
        <p>{next}</p>
      </div>
      <div className="flex flex-col gap-3">
        <ButtonLink to={`/login?redirect=${backHere}`} fullWidth>
          Sign in to accept
        </ButtonLink>
        <ButtonLink to={`/register?redirect=${backHere}`} variant="secondary" fullWidth>
          Create an account
        </ButtonLink>
      </div>
    </AuthCard>
  )
}

/** What the event is, with an optional role and extra lines. */
export function EventFacts({ event, role, children }) {
  const dates = formatDateRange(event.start_date, event.end_date)
  return (
    <div className="space-y-2 rounded-xl border border-line p-4 text-sm text-ink">
      <p className="flex items-center gap-2">
        <span className="text-ink-muted">{eventTypeLabel(event.event_type)}</span>
        {role && <StatusBadge kind="role" status={role} />}
      </p>
      {dates && (
        <p className="flex items-center gap-2">
          <CalendarDays className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
          {dates}
        </p>
      )}
      {event.location && (
        <p className="flex items-center gap-2">
          <MapPin className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
          <span className="min-w-0 break-words">{event.location}</span>
        </p>
      )}
      {children}
    </div>
  )
}
