import { useId } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { OfflineBanner } from '@/components/layout/OfflineBanner'
import { SkipLink } from '@/components/layout/SkipLink'
import { AllEventsHeader } from '@/features/event-management/allEvents/AllEventsHeader'
import { EventsPanel, SettingsPanel, SummaryPanel } from '@/features/event-management/allEvents/AllEventsPanels'
import { AllEventsTabs } from '@/features/event-management/allEvents/AllEventsTabs'
import { useAllEventsPrefs } from '@/features/event-management/allEvents/allEventsPrefs'
import {
  ALL_EVENTS_TABS,
  galleryEvents,
  readAllEventsParams,
} from '@/features/event-management/allEvents/allEventsRules'
import { GroupsPanel } from '@/features/groups/GroupsPanel'
import { PendingInviteCard } from '@/features/invitations/PendingInviteCard'
import { eventCounts } from '@/features/reports/reportRules'
import { useCoverUrls, useMyEvents } from '@/hooks/useEvents'
import { usePageTitle } from '@/hooks/usePageTitle'

/**
 * The landing page (`/`): your events as a photo gallery. A scenic header
 * (Create Event, notifications, profile menu), then four tabs that are the
 * page's navigation: Events (search, status filters, gallery), Groups (your
 * reusable groups of people), Summary (counts) and Settings. The tab, search,
 * filter and open group live in the URL, so back from an event returns to the
 * same view. Opening a card goes to that event's
 * workspace, /events/:eventId/overview.
 *
 * Creating an event comes back here with its id in the location state: that
 * event is shown first and marked as new.
 */
export default function AllEventsPage() {
  usePageTitle('All Events')
  const idPrefix = useId().replace(/[^\w-]/g, '')
  const createdId = useLocation().state?.createdEventId
  const [params, setParams] = useSearchParams()
  const { tab, q, status, group } = readAllEventsParams(params)
  const [prefs, setPrefs] = useAllEventsPrefs()
  const events = useMyEvents()
  const covers = useCoverUrls(events.data?.map((event) => event.cover_image))
  const total = events.data?.length

  /** Changes part of the URL's state; an empty value (or the first tab) leaves the URL clean. */
  function update(patch, { replace = true } = {}) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [key, value] of Object.entries(patch)) {
          if (!value || (key === 'tab' && value === ALL_EVENTS_TABS[0].key)) next.delete(key)
          else next.set(key, value)
        }
        return next
      },
      { replace },
    )
  }

  return (
    <div className="min-h-dvh">
      <SkipLink />
      <div className="mx-auto w-full max-w-6xl min-w-0 sm:px-4 sm:pt-[max(1rem,calc(var(--safe-top)+0.5rem))] lg:px-6 lg:pt-[max(1.5rem,calc(var(--safe-top)+0.5rem))]">
        <AllEventsHeader total={total} floatingCreate={tab === 'events' && total !== 0} />
        <AllEventsTabs value={tab} onChange={(next) => update({ tab: next, group: '' })} idPrefix={idPrefix} />
        <main id="main" className="@container px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-7 sm:pb-12">
          <OfflineBanner className="mb-4 rounded-xl border" />
          <div
            key={tab}
            role="tabpanel"
            id={`${idPrefix}-panel`}
            aria-labelledby={`${idPrefix}-tab-${tab}`}
            className="animate-fade-in"
          >
            {tab === 'events' && <PendingInviteCard />}
            {tab === 'events' && (
              <EventsPanel
                events={events}
                covers={covers}
                visible={galleryEvents(events.data, { q, status, createdId, ...prefs })}
                filters={{ q, status }}
                counts={eventCounts(events.data)}
                createdId={createdId}
                onFilter={update}
                onClear={() => update({ q: '', status: '' })}
              />
            )}
            {tab === 'groups' && (
              <GroupsPanel
                groupId={group}
                onOpen={(id) => update({ group: id }, { replace: false })}
                onBack={() => update({ group: '' })}
              />
            )}
            {tab === 'summary' && (
              <SummaryPanel events={events} onPickStatus={(next) => update({ tab: 'events', q: '', status: next })} />
            )}
            {tab === 'settings' && <SettingsPanel prefs={prefs} onChange={setPrefs} />}
          </div>
        </main>
      </div>
    </div>
  )
}
