import { CalendarDays, ImageIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router'
import { toast } from 'sonner'
import { Card, CardHeader } from '@/components/common/Card'
import { ImageField } from '@/components/forms/ImageField'
import { useEventMembership } from '@/context/eventMembershipContext'
import { CollectionSettingsCard } from '@/features/collection/CollectionSettingsCard'
import { ChildRateCard } from '@/features/participant-management/ChildRateCard'
import { DeleteEventCard } from '@/features/event-management/DeleteEventCard'
import { EventForm } from '@/features/event-management/EventForm'
import { EventStatusCard } from '@/features/event-management/EventStatusCard'
import { useCoverUrls, useEventSummary, useRemoveEventCover, useSetEventCover, useUpdateEvent } from '@/hooks/useEvents'
import { usePageTitle } from '@/hooks/usePageTitle'
import { validateCoverFile } from '@/services/event.service'
import { getErrorMessage } from '@/utils/errors'
import { eventToFormValues } from '@/validations/event.schemas'

function CoverCard({ event }) {
  const covers = useCoverUrls(event.cover_image ? [event.cover_image] : [])
  const setCover = useSetEventCover(event.id)
  const removeCover = useRemoveEventCover(event.id)
  const [error, setError] = useState(null)
  const busy = setCover.isPending || removeCover.isPending

  function pick(file) {
    const message = validateCoverFile(file)
    setError(message)
    if (message) return
    setCover.mutate(
      { file, previousPath: event.cover_image },
      {
        onSuccess: () => toast.success('Cover image updated.'),
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    )
  }

  function remove() {
    removeCover.mutate(event.cover_image, {
      onSuccess: () => toast.success('Cover image removed.'),
      onError: (err) => toast.error(getErrorMessage(err)),
    })
  }

  return (
    <Card>
      <CardHeader icon={ImageIcon} title="Cover image" description="Shown on the event page and in the event list." />
      <ImageField
        label="Image"
        hint={busy ? 'Saving…' : 'JPEG, PNG or WebP, up to 5 MB. Saved as soon as you pick it.'}
        currentUrl={event.cover_image ? covers.data?.[event.cover_image] : null}
        error={error}
        disabled={busy}
        onChange={pick}
        onRemove={event.cover_image ? remove : undefined}
      />
    </Card>
  )
}

/**
 * Event settings (organizer only; the route guard hides it from others and
 * RLS refuses their writes): details, cover, status, and deleting the event.
 */
export default function EventSettingsPage() {
  const membership = useEventMembership()
  const { event } = membership
  usePageTitle(`Settings · ${event?.name ?? 'Event'}`)
  const summary = useEventSummary(event.id)
  const updateEvent = useUpdateEvent(event.id)
  const defaultValues = useMemo(() => eventToFormValues(event), [event])
  const { hash } = useLocation()

  // The event menu links here with #details or #collection: bring that part into view.
  useEffect(() => {
    if (!hash) return
    document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: 'start' })
  }, [hash])

  function onSubmit(values) {
    updateEvent.mutate(values, {
      onSuccess: () => toast.success('Event updated.'),
      onError: (error) => toast.error(getErrorMessage(error)),
    })
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Card id="details" className="scroll-mt-20">
        <CardHeader
          icon={CalendarDays}
          title="Event details"
          description="Name, type, dates, currency, budget and expense approval."
        />
        <EventForm
          mode="edit"
          defaultValues={defaultValues}
          onSubmit={onSubmit}
          submitting={updateEvent.isPending}
          currencyLocked={(summary.data?.expense_count ?? 0) > 0}
        />
      </Card>
      <CoverCard event={event} />
      <div id="collection" className="scroll-mt-20">
        <CollectionSettingsCard event={event} />
      </div>
      <div id="children" className="scroll-mt-20">
        <ChildRateCard membership={membership} />
      </div>
      <EventStatusCard key={event.status} event={event} />
      <DeleteEventCard event={event} />
    </div>
  )
}
