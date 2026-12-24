import { Wallet } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button, ButtonLink } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { useCollection, useSetupCollection } from '@/hooks/useCollection'
import { useRoster } from '@/hooks/useMembers'
import { memberRate } from '@/utils/childRates'
import { getErrorMessage } from '@/utils/errors'
import { paiseToDecimalString } from '@/utils/money'
import { collectionSettingsErrors } from '@/validations/collection.schemas'
import { COLLECTION_DEFAULTS } from './collectionRules'
import { CollectionSettingsFields } from './CollectionSettingsFields'

const toForm = (settings) =>
  settings
    ? {
        enabled: true,
        collectionType: settings.collectionType,
        defaultAmount: paiseToDecimalString(settings.defaultPaise),
        deadline: settings.deadline ?? '',
      }
    : COLLECTION_DEFAULTS

/** Event settings → initial collection: turn it on or off, the default amount and the deadline. Organizer only. */
function SettingsForm({ event, collection }) {
  const setup = useSetupCollection(event.id)
  const roster = useRoster(event.id)
  const [value, setValue] = useState(() => toForm(collection.settings))
  const [errors, setErrors] = useState({})
  const closed = collection.settings?.status === 'closed'
  const current = (roster.data ?? collection.members).filter((m) => ['invited', 'active'].includes(m.status))
  const childRates = current.map(memberRate).filter((rate) => rate < 100)

  function save(event_) {
    event_.preventDefault()
    const problems = collectionSettingsErrors(value)
    setErrors(problems)
    if (Object.keys(problems).length) return
    setup.mutate(value, {
      onSuccess: () => toast.success(value.enabled ? 'Collection settings saved.' : 'Initial collection turned off.'),
      onError: (error) => toast.error(getErrorMessage(error)),
    })
  }

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      {closed ? (
        <p className="text-sm text-ink-muted">
          The collection is closed. Reopen it on the Collection tab to change these settings.
        </p>
      ) : (
        <CollectionSettingsFields
          value={value}
          onChange={setValue}
          errors={errors}
          currency={event.currency}
          people={Math.max(1, current.length)}
          childRates={childRates}
          disabled={setup.isPending}
        />
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {collection.settings && (
          <ButtonLink to={`/events/${event.id}/collections`} variant="secondary">
            Open collection
          </ButtonLink>
        )}
        {!closed && (
          <Button type="submit" loading={setup.isPending}>
            Save collection settings
          </Button>
        )}
      </div>
    </form>
  )
}

export function CollectionSettingsCard({ event }) {
  const collection = useCollection(event.id)
  return (
    <Card>
      <CardHeader
        icon={Wallet}
        title="Initial collection"
        description="An advance everyone contributes before the trip. It forms the event fund. It can be turned off only while nothing has been collected."
      />
      {collection.isPending ? (
        <SkeletonBlock lines={3} label="Loading collection settings" />
      ) : collection.isError ? (
        <ErrorMessage
          title="Couldn't load the collection settings"
          error={collection.error}
          onRetry={() => collection.refetch()}
          retrying={collection.isFetching}
        />
      ) : (
        <SettingsForm
          key={`${collection.data.settings?.defaultPaise}-${collection.data.settings?.status}`}
          event={event}
          collection={collection.data}
        />
      )}
    </Card>
  )
}
