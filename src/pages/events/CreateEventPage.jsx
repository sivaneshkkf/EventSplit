import { Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Card } from '@/components/common/Card'
import { ImageField } from '@/components/forms/ImageField'
import { PageHeader } from '@/components/layout/PageHeader'
import { COLLECTION_DEFAULTS } from '@/features/collection/collectionRules'
import { CollectionSettingsFields } from '@/features/collection/CollectionSettingsFields'
import { EventForm } from '@/features/event-management/EventForm'
import { AddMembersSection } from '@/features/groups/AddMembersSection'
import { PeoplePickerModal } from '@/features/groups/picker/PeoplePickerModal'
import { useAuth } from '@/hooks/useAuth'
import { useCreateEvent } from '@/hooks/useEvents'
import { usePageTitle } from '@/hooks/usePageTitle'
import { displayNameFor, usePreferences, useProfile } from '@/hooks/useProfile'
import { EVENT_FORM_DEFAULTS } from '@/validations/event.schemas'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { validateCoverFile } from '@/services/event.service'
import { DEFAULT_CHILD_RATE } from '@/utils/childRates'
import { statusForDates } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { collectionSettingsErrors } from '@/validations/collection.schemas'

/**
 * Create an event (spec §5.3). The creator becomes its organizer and the
 * chosen members its participants in the same database transaction: only
 * names and contact details, so the event starts with its own money. A new event starts as a draft, or with the status
 * its dates suggest (upcoming, active or completed). Creating it returns to
 * All Events, which shows it first.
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
  const [people, setPeople] = useState([])
  const [addingFrom, setAddingFrom] = useState(null) // which way of adding members is open
  const { user } = useAuth()
  const { data: profile } = useProfile()
  // You're in the event already, so nobody can add you a second time.
  const me = {
    displayName: displayNameFor(profile, user),
    email: profile?.email ?? user?.email ?? '',
    phone: profile?.phone ?? '',
    isSelf: true,
  }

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
      { values: { ...values, collection, people }, requestId, status, coverFile },
      {
        onSuccess: ({ event, coverError: uploadError }) => {
          if (uploadError) {
            toast.warning(`Event created, but the cover image didn't upload: ${getErrorMessage(uploadError)}`)
          } else {
            toast.success(asDraft ? 'Draft saved.' : 'Event created.')
          }
          navigate('/', { replace: true, state: { createdEventId: event.id } })
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Create event" description="You'll be the organizer. Add members now, or any time later." />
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
                <AddMembersSection
                  people={people}
                  disabled={createEvent.isPending}
                  onAdd={setAddingFrom}
                  onRemove={(person) => setPeople((now) => now.filter((other) => other.id !== person.id))}
                  onChild={(person, isChild) =>
                    setPeople((now) => now.map((other) => (other.id === person.id ? { ...other, isChild } : other)))
                  }
                  onClear={() => setPeople([])}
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
                    people={1 + people.length}
                    childRates={people.filter((person) => person.isChild).map(() => DEFAULT_CHILD_RATE)}
                    disabled={createEvent.isPending}
                  />
                </div>
              </>
            )}
          </EventForm>
        )}
      </Card>
      {/* Outside the event's form: the picker has forms of its own. */}
      {addingFrom && (
        <PeoplePickerModal
          sources={[addingFrom]}
          taken={[me, ...people]}
          onConfirm={(added) => {
            setPeople((now) => [...now, ...added])
            toast.success(added.length === 1 ? `${added[0].displayName} was added.` : `${added.length} members added.`)
          }}
          onClose={() => setAddingFrom(null)}
        />
      )}
    </div>
  )
}
