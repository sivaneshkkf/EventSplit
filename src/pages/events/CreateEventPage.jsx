import { ArrowLeft, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ButtonLink } from '@/components/common/Button'
import { Card } from '@/components/common/Card'
import { ImageField } from '@/components/forms/ImageField'
import { PageHeader } from '@/components/layout/PageHeader'
import { COLLECTION_DEFAULTS } from '@/features/collection/collectionRules'
import { CollectionSettingsFields } from '@/features/collection/CollectionSettingsFields'
import { EventForm } from '@/features/event-management/EventForm'
import { useCreateEvent } from '@/hooks/useEvents'
import { usePageTitle } from '@/hooks/usePageTitle'
import { usePreferences } from '@/hooks/useProfile'
import { EVENT_FORM_DEFAULTS } from '@/validations/event.schemas'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { validateCoverFile } from '@/services/event.service'
import { statusForDates } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { collectionSettingsErrors } from '@/validations/collection.schemas'

/**
 * Create an event (spec §5.3). The creator becomes its organizer in the same
 * database transaction. A new event starts as a draft, or with the status
 * its dates suggest (upcoming, active or completed).
 */
export default function CreateEventPage() {
  usePageTitle('Create event')
  const navigate = useNavigate()
  const createEvent = useCreateEvent()
  const preferences = usePreferences()
  // Start in the user's default currency (Settings). If it can't load, INR as before.
  const waitingForCurrency = preferences.isPending && preferences.fetchStatus === 'fetching'
  const defaultCurrency = preferences.data?.defaultCurrency
  const defaultValues = useMemo(
    () => (defaultCurrency ? { ...EVENT_FORM_DEFAULTS, currency: defaultCurrency } : undefined),
    [defaultCurrency],
  )
  // One id per form: a retried submit returns the same event (spec §22).
  const [requestId] = useState(() => crypto.randomUUID())
  const [coverFile, setCoverFile] = useState(null)
  const [coverError, setCoverError] = useState(null)
  const [collection, setCollection] = useState(COLLECTION_DEFAULTS)
  const [collectionErrors, setCollectionErrors] = useState({})

  function pickCover(file) {
    const message = validateCoverFile(file)
    setCoverError(message)
    setCoverFile(message ? null : file)
  }

  function onSubmit(values, { asDraft }) {
    const problems = collectionSettingsErrors(collection)
    setCollectionErrors(problems)
    if (Object.keys(problems).length) {
      toast.error('Check the initial collection settings.')
      return
    }
    const status = asDraft ? 'draft' : statusForDates(values.startDate, values.endDate)
    createEvent.mutate(
      { values: { ...values, collection }, requestId, status, coverFile },
      {
        onSuccess: ({ event, coverError: uploadError }) => {
          if (uploadError) {
            toast.warning(`Event created, but the cover image didn't upload: ${getErrorMessage(uploadError)}`)
          } else {
            toast.success(asDraft ? 'Draft saved.' : 'Event created.')
          }
          navigate(`/events/${event.id}/overview`, { replace: true })
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )
  }

  return (
    <div className="mx-auto max-w-3xl">
      <ButtonLink to="/" variant="ghost" size="sm" icon={ArrowLeft} className="-ml-3 mb-2">
        My events
      </ButtonLink>
      <PageHeader
        title="Create event"
        description="You'll be the organizer. You can invite people once it's created."
      />
      <Card>
        {waitingForCurrency ? (
          <SkeletonBlock lines={6} label="Loading the form" />
        ) : (
          <EventForm mode="create" defaultValues={defaultValues} onSubmit={onSubmit} submitting={createEvent.isPending}>
            {({ currency }) => (
              <>
                <ImageField
                  label="Cover image"
                  hint="Optional. JPEG, PNG or WebP, up to 5 MB."
                  file={coverFile}
                  error={coverError}
                  disabled={createEvent.isPending}
                  onChange={pickCover}
                  onRemove={() => {
                    setCoverFile(null)
                    setCoverError(null)
                  }}
                />
                <div className="border-t border-line pt-5">
                  <h2 className="mb-3 flex items-center gap-2 text-base font-bold tracking-tight text-ink">
                    <Wallet className="size-5 shrink-0 text-storm-gray" aria-hidden="true" />
                    Initial collection
                  </h2>
                  <CollectionSettingsFields
                    value={collection}
                    onChange={(next) => {
                      setCollection(next)
                      if (Object.keys(collectionErrors).length) setCollectionErrors(collectionSettingsErrors(next))
                    }}
                    errors={collectionErrors}
                    currency={currency}
                    people={1}
                    disabled={createEvent.isPending}
                  />
                </div>
              </>
            )}
          </EventForm>
        )}
      </Card>
    </div>
  )
}
