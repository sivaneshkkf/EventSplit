import { Bell, Coins, HardDrive, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useLocation } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { SelectField } from '@/components/forms/SelectField'
import { SwitchField } from '@/components/forms/SwitchField'
import { ConfirmDialog } from '@/components/modals/ConfirmDialog'
import { CURRENCIES } from '@/config/constants'
import { db } from '@/db/indexedDB'
import {
  isTypeOn,
  NOTIFICATION_GROUPS,
  NOTIFICATION_TYPES,
  typesInGroup,
} from '@/features/notifications/notificationTypes'
import { clearPersistedQueries } from '@/features/offline/queryPersistence'
import { InstallSection } from '@/features/offline/InstallSection'
import { useOfflineSync } from '@/hooks/useOfflineExpenses'
import { usePreferences, useUpdatePreferences } from '@/hooks/useProfile'
import { getErrorMessage } from '@/utils/errors'

/**
 * The app's settings (spec §18 #43–45), shown in All Events → Settings:
 * currency preferences, notification preferences, installing and offline
 * data. The profile itself (#42) is on /profile.
 */
export function AppSettings() {
  const preferences = usePreferences()
  const { hash } = useLocation()
  const loaded = preferences.isSuccess

  // Notifications links here with #notifications: bring that card into view once it is there.
  useEffect(() => {
    if (hash && loaded) document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: 'start' })
  }, [hash, loaded])

  return (
    <div className="space-y-4">
      {preferences.isPending && preferences.fetchStatus === 'paused' ? (
        <Card>
          <ErrorMessage title="Not available offline yet" message="Your preferences load once you're back online." />
        </Card>
      ) : preferences.isPending ? (
        <Card>
          <SkeletonBlock lines={6} label="Loading your settings" />
        </Card>
      ) : preferences.isError ? (
        <ErrorMessage
          title="Couldn't load your settings"
          error={preferences.error}
          onRetry={() => preferences.refetch()}
          retrying={preferences.isFetching}
        />
      ) : (
        <>
          {/* Keyed on the saved values, so a save (or a change from another device) resets the form. */}
          <CurrencyCard key={preferences.data.defaultCurrency} preferences={preferences.data} />
          <NotificationPreferencesCard
            key={JSON.stringify(preferences.data.notificationPreferences)}
            preferences={preferences.data}
          />
        </>
      )}

      <ApplicationCard />
    </div>
  )
}

function CurrencyCard({ preferences }) {
  const update = useUpdatePreferences()
  const [currency, setCurrency] = useState(preferences.defaultCurrency)
  const changed = currency !== preferences.defaultCurrency
  const options = CURRENCIES.some((c) => c.value === currency)
    ? CURRENCIES
    : [...CURRENCIES, { value: currency, label: currency }]

  function save(event) {
    event.preventDefault()
    update.mutate(
      { defaultCurrency: currency },
      {
        onSuccess: () => toast.success('New events will start in ' + currency + '.'),
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )
  }

  return (
    <Card>
      <CardHeader
        icon={Coins}
        title="Currency"
        description="The currency new events start with. Each event keeps its own currency, and existing events don't change."
      />
      <form onSubmit={save} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <SelectField
          label="Default currency"
          options={options}
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
          className="min-w-0 flex-1"
        />
        <Button type="submit" disabled={!changed} loading={update.isPending} className="sm:mb-0.5">
          Save currency
        </Button>
      </form>
    </Card>
  )
}

function NotificationPreferencesCard({ preferences }) {
  const update = useUpdatePreferences()
  const saved = preferences.notificationPreferences
  const [draft, setDraft] = useState(saved)
  const changed = Object.keys(NOTIFICATION_TYPES).some((type) => isTypeOn(draft, type) !== isTypeOn(saved, type))

  function toggle(type, on) {
    setDraft((current) => {
      const next = { ...current }
      if (on) delete next[type]
      else next[type] = false
      return next
    })
  }

  function save(event) {
    event.preventDefault()
    update.mutate(
      { notificationPreferences: draft },
      {
        onSuccess: () => toast.success('Notification preferences saved.'),
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )
  }

  return (
    // The margin keeps the title clear of the tabs, which stay at the top.
    <Card id="notifications" className="scroll-mt-24">
      <CardHeader
        icon={Bell}
        title="Notifications"
        description="Choose what appears under Notifications. Turning one off stops new ones of that kind; nothing else changes."
      />
      <form onSubmit={save} className="space-y-6">
        {NOTIFICATION_GROUPS.map((group) => (
          <fieldset key={group.key} className="space-y-4">
            <legend className="mb-3 text-xs font-semibold tracking-wide text-ink-muted uppercase">{group.label}</legend>
            {typesInGroup(group.key).map((type) => (
              <SwitchField
                key={type}
                label={NOTIFICATION_TYPES[type].label}
                checked={isTypeOn(draft, type)}
                onChange={(e) => toggle(type, e.target.checked)}
              />
            ))}
          </fieldset>
        ))}
        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
          <Button variant="secondary" disabled={!changed || update.isPending} onClick={() => setDraft(saved)}>
            Undo changes
          </Button>
          <Button type="submit" disabled={!changed} loading={update.isPending}>
            Save notifications
          </Button>
        </div>
      </form>
    </Card>
  )
}

function ApplicationCard() {
  const { pendingCount } = useOfflineSync()
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const [clearing, setClearing] = useState(false)

  async function clearOfflineCopy() {
    setClearing(true)
    try {
      await clearPersistedQueries(db.queryCache)
      await queryClient.invalidateQueries()
      toast.success('The offline copy is cleared. It fills again as you use the app.')
      setConfirming(false)
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setClearing(false)
    }
  }

  return (
    <Card>
      <CardHeader icon={Smartphone} title="App" description={`EventSplit ${__APP_VERSION__}`} />
      <div className="space-y-5">
        <InstallSection />

        <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 gap-3">
            <HardDrive className="mt-0.5 size-5 shrink-0 text-ink-muted" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">Data saved on this device</p>
              <p className="mt-0.5 text-sm text-ink-muted">
                A copy of your events for offline use, kept 14 days and removed when you sign out.
                {pendingCount > 0 &&
                  ` ${pendingCount} expense${pendingCount === 1 ? '' : 's'} saved offline still wait to sync and are kept.`}
              </p>
            </div>
          </div>
          <Button variant="secondary" onClick={() => setConfirming(true)} className="shrink-0">
            Clear offline copy
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        title="Clear the offline copy?"
        message="Events you open again are saved again. Expenses waiting to sync are not affected."
        confirmLabel="Clear"
        pending={clearing}
        onConfirm={clearOfflineCopy}
        onCancel={() => setConfirming(false)}
      />
    </Card>
  )
}
