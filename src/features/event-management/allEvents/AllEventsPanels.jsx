import {
  Activity,
  ArrowDownUp,
  ArrowRight,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CircleCheck,
  FilterX,
  Link2,
  Plus,
  Sparkles,
} from 'lucide-react'
import { useState } from 'react'
import { Button, ButtonLink } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { SectionHeading } from '@/components/common/SectionHeading'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { Skeleton } from '@/components/feedback/Skeleton'
import { SearchField } from '@/components/forms/SearchField'
import { SwitchField } from '@/components/forms/SwitchField'
import { SORT_OPTIONS } from '@/features/event-management/eventFilters'
import { InviteLinkModal } from '@/features/invitations/InviteLinkModal'
import { eventCounts } from '@/features/reports/reportRules'
import { AccountCard } from '@/features/settings/AccountCard'
import { AppSettings } from '@/features/settings/AppSettings'
import { cn } from '@/utils/cn'
import { GALLERY_FILTERS } from './allEventsRules'
import { EventPhotoCard } from './EventPhotoCard'

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function CardSkeleton() {
  return <Skeleton className="aspect-[4/3] min-h-64 w-full min-w-0 rounded-3xl" />
}

function GallerySkeleton() {
  return (
    <div role="status" aria-live="polite" className="grid grid-cols-1 gap-4 @[34rem]:grid-cols-2 @[56rem]:grid-cols-3">
      <span className="sr-only">Loading events</span>
      {Array.from({ length: 3 }, (_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  )
}

/** Nobody's first screen should be a dead end: start an event, or join one you were invited to. */
function NoEvents() {
  const [joining, setJoining] = useState(false)
  return (
    <>
      <EmptyState
        icon={CalendarPlus}
        title="No events yet"
        description="Were you invited? Open the invite link the organizer sent you and tap Join event. Or create an event of your own."
        action={
          <>
            <ButtonLink to="/events/create" icon={Plus}>
              Create Event
            </ButtonLink>
            <Button variant="secondary" icon={Link2} onClick={() => setJoining(true)}>
              Join with a link
            </Button>
          </>
        }
      />
      <InviteLinkModal open={joining} onClose={() => setJoining(false)} />
    </>
  )
}

/**
 * Events tab: a compact search and the status filters, then the photo
 * gallery (one column on phones, two from 34rem, three from 56rem). An event
 * just created holds its place at the front until the list has it.
 */
export function EventsPanel({ events, covers, visible, filters, counts, createdId, onFilter, onClear }) {
  const total = events.data?.length ?? 0
  const filtered = Boolean(filters.q.trim() || filters.status)
  const awaitingCreated = Boolean(
    createdId && events.isFetching && !events.data?.some((event) => event.id === createdId),
  )

  return (
    <div className="space-y-4">
      {(events.isPending || total > 0) && (
        <div className="flex flex-col gap-3 @[44rem]:flex-row @[44rem]:items-center">
          <SearchField
            value={filters.q}
            onChange={(value) => onFilter({ q: value })}
            label="Search your events"
            placeholder="Search your events..."
            className="min-w-0 flex-1 [&_input]:rounded-xl [&_input]:border-line [&_input]:shadow-xs"
          />
          <div
            role="group"
            aria-label="Filter by status"
            className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 pr-10 [mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] @[24rem]:gap-2 @[44rem]:mx-0 @[44rem]:px-0 @[44rem]:[mask-image:none]"
          >
            {GALLERY_FILTERS.map((option) => {
              const selected = filters.status === option.value
              const count = option.value ? counts[option.value] : counts.total
              return (
                <button
                  key={option.value || 'all'}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onFilter({ status: option.value })}
                  className={cn(
                    'flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-[background-color,color,box-shadow] duration-200',
                    selected
                      ? 'bg-storm-gray text-white shadow-md'
                      : 'bg-card text-ink-muted shadow-xs ring-1 ring-line hover:text-ink hover:ring-line-strong',
                  )}
                >
                  {option.label}
                  <span
                    className={cn(
                      'min-w-6 rounded-full px-1.5 text-xs leading-5 tabular-nums',
                      selected ? 'bg-sun-yellow text-storm-gray' : 'bg-canvas text-ink-muted',
                    )}
                  >
                    {count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {!events.isPending && total > 0 && filtered && (
        <div className="flex min-h-9 items-center justify-between gap-3 text-sm text-ink-muted">
          <p aria-live="polite">{`${visible.length} of ${plural(total, 'event')}`}</p>
          <Button variant="ghost" size="sm" icon={FilterX} onClick={onClear}>
            Clear
          </Button>
        </div>
      )}

      {events.isPending ? (
        <GallerySkeleton />
      ) : events.isError ? (
        <ErrorMessage
          title="Couldn't load your events"
          error={events.error}
          onRetry={() => events.refetch()}
          retrying={events.isFetching}
        />
      ) : total === 0 && awaitingCreated ? (
        <GallerySkeleton />
      ) : total === 0 ? (
        <NoEvents />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={FilterX}
          title="No events match"
          description="Try a different search or another status."
          action={
            <Button variant="secondary" icon={FilterX} onClick={onClear}>
              Clear search and filters
            </Button>
          }
        />
      ) : (
        <ul className="grid grid-cols-1 gap-4 @[34rem]:grid-cols-2 @[56rem]:grid-cols-3" aria-label="Events">
          {awaitingCreated && (
            <li className="min-w-0" aria-hidden="true">
              <CardSkeleton />
            </li>
          )}
          {visible.map((event, index) => (
            <li key={event.id} className="min-w-0">
              <EventPhotoCard
                event={event}
                index={index}
                isNew={event.id === createdId}
                coverUrl={event.cover_image ? covers.data?.[event.cover_image] : null}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const SUMMARY_TILES = [
  {
    status: '',
    label: 'Total Events',
    icon: CalendarDays,
    look: 'border-pale-sky-deep/60 from-pale-sky/80 to-[#f7fafc]',
    iconLook: 'bg-pale-sky-deep/80 text-storm-gray',
  },
  {
    status: 'active',
    label: 'Active Events',
    icon: Activity,
    look: 'border-receive/15 from-[#e3f3ec] to-[#f6fbf9]',
    iconLook: 'bg-receive/12 text-receive',
  },
  {
    status: 'upcoming',
    label: 'Upcoming Events',
    icon: CalendarClock,
    look: 'border-sun-yellow/40 from-sun-yellow/20 to-[#fffdf4]',
    iconLook: 'bg-sun-yellow text-storm-gray',
  },
  {
    status: 'completed',
    label: 'Completed Events',
    icon: CircleCheck,
    look: 'border-line from-[#eef1f4] to-white',
    iconLook: 'bg-storm-gray text-white',
  },
]

/** Summary tab: how many events in each status. Each tile opens the gallery filtered to it. */
export function SummaryPanel({ events, onPickStatus }) {
  if (events.isError) {
    return (
      <ErrorMessage
        title="Couldn't load your events"
        error={events.error}
        onRetry={() => events.refetch()}
        retrying={events.isFetching}
      />
    )
  }
  const counts = eventCounts(events.data)

  return (
    <section aria-labelledby="all-events-counts" className="space-y-3">
      <SectionHeading id="all-events-counts" icon={Sparkles} title="At a glance" />
      {events.isPending ? (
        <div role="status" aria-live="polite" className="grid grid-cols-2 gap-3 @[40rem]:grid-cols-4">
          <span className="sr-only">Loading the counts</span>
          {SUMMARY_TILES.map((tile) => (
            <Skeleton key={tile.label} className="h-44 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 @[40rem]:grid-cols-4">
          {SUMMARY_TILES.map((tile, index) => {
            const value = tile.status ? counts[tile.status] : counts.total
            return (
              <button
                key={tile.label}
                type="button"
                onClick={() => onPickStatus(tile.status)}
                style={{ animationDelay: `${index * 60}ms` }}
                className={cn(
                  'group flex animate-card-in flex-col items-start gap-3 rounded-2xl border bg-linear-to-br p-4 text-left shadow-xs',
                  'transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]',
                  tile.look,
                )}
              >
                <span className={cn('flex size-10 items-center justify-center rounded-full', tile.iconLook)}>
                  <tile.icon className="size-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-3xl leading-none font-extrabold tracking-tight text-ink tabular-nums">
                    {value}
                  </span>
                  <span className="mt-1 block text-sm font-semibold text-ink">{tile.label}</span>
                </span>
                <span className="flex items-center gap-1 text-xs font-medium text-ink-muted group-hover:text-ink">
                  Show in gallery
                  <ArrowRight
                    className="size-3.5 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}

/**
 * Settings tab: the account (profile, password, sign out), the gallery's sort
 * order and whether "All" includes completed events (saved on this device),
 * then the app's settings: currency, notifications, install and offline data.
 */
export function SettingsPanel({ prefs, onChange }) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <AccountCard />
      <Card>
        <CardHeader
          icon={ArrowDownUp}
          title="Sort events"
          description="The order of the photo gallery on this device."
        />
        <fieldset>
          <legend className="sr-only">Sort events</legend>
          <div className="divide-y divide-line">
            {SORT_OPTIONS.map((option) => (
              <label
                key={option.value}
                className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-lg px-2 text-sm text-ink transition-colors hover:bg-canvas has-checked:font-semibold"
              >
                {option.label}
                <input
                  type="radio"
                  name="all-events-sort"
                  value={option.value}
                  checked={prefs.sort === option.value}
                  onChange={() => onChange({ sort: option.value })}
                  className="size-5 shrink-0 cursor-pointer accent-storm-gray"
                />
              </label>
            ))}
          </div>
        </fieldset>
        <SwitchField
          label="Show completed events under All"
          description="Turn off to keep finished events out of the way. The Completed filter still shows them."
          checked={prefs.includeCompleted}
          onChange={(event) => onChange({ includeCompleted: event.target.checked })}
          className="mt-3 border-t border-line px-2 pt-5"
        />
      </Card>
      <AppSettings />
    </div>
  )
}
