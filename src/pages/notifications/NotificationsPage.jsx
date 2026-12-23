import { Bell, BellOff, CheckCheck, Settings } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Button, ButtonLink } from '@/components/common/Button'
import { Card } from '@/components/common/Card'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { PageHeader } from '@/components/layout/PageHeader'
import { SETTINGS_PATH } from '@/config/navigation'
import { NOTIFICATION_TYPES, notificationLink } from '@/features/notifications/notificationTypes'
import { useMarkNotificationsRead, useNotifications } from '@/hooks/useNotifications'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatDateTime, formatRelative } from '@/utils/dates'
import { cn } from '@/utils/cn'
import { getErrorMessage } from '@/utils/errors'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
]

/** In-app notifications (spec §17): list, unread count, mark as read, mark all as read. */
export default function NotificationsPage() {
  usePageTitle('Notifications')
  const notifications = useNotifications()
  const markRead = useMarkNotificationsRead()
  const [filter, setFilter] = useState('all')

  const list = notifications.data ?? []
  const unread = list.filter((n) => !n.is_read).length
  const shown = filter === 'unread' ? list.filter((n) => !n.is_read) : list

  function markAll() {
    markRead.mutate(undefined, {
      onSuccess: () => toast.success('All notifications are marked as read.'),
      onError: (error) => toast.error(getErrorMessage(error)),
    })
  }

  function markOne(id) {
    markRead.mutate(id, { onError: (error) => toast.error(getErrorMessage(error)) })
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Notifications"
        description={
          notifications.isSuccess
            ? unread
              ? `${unread} unread`
              : 'You’re all caught up.'
            : 'Invitations, expenses and payments that need you.'
        }
        actions={
          <>
            <ButtonLink to={`${SETTINGS_PATH}#notifications`} variant="ghost" icon={Settings}>
              Choose what you get
            </ButtonLink>
            {list.length > 0 && (
              <Button
                icon={CheckCheck}
                onClick={markAll}
                disabled={!unread}
                loading={markRead.isPending && !markRead.variables}
              >
                Mark all as read
              </Button>
            )}
          </>
        }
      />

      {notifications.isPending && notifications.fetchStatus === 'paused' ? (
        <EmptyState
          icon={BellOff}
          title="Not available offline yet"
          description="Notifications load once you're back online."
        />
      ) : notifications.isPending ? (
        <Card>
          <SkeletonBlock lines={5} label="Loading notifications" />
        </Card>
      ) : notifications.isError ? (
        <ErrorMessage
          title="Couldn't load your notifications"
          error={notifications.error}
          onRetry={() => notifications.refetch()}
          retrying={notifications.isFetching}
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="You'll hear here when someone joins your event, adds an expense you share, or pays you."
        />
      ) : (
        <>
          <SegmentedControl label="Show" options={FILTERS} value={filter} onChange={setFilter} className="max-w-xs" />
          {shown.length === 0 ? (
            <EmptyState icon={CheckCheck} title="Nothing unread" description="You've read everything." />
          ) : (
            <section className="overflow-hidden rounded-xl border border-line bg-card">
              <ul aria-label="Notifications" className="divide-y divide-line">
                {shown.map((notification) => (
                  <NotificationRow
                    key={notification.id}
                    notification={notification}
                    onRead={() => markOne(notification.id)}
                  />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}

function NotificationRow({ notification, onRead }) {
  const meta = NOTIFICATION_TYPES[notification.type]
  const Icon = meta?.icon ?? Bell
  const to = notificationLink(notification)
  const unread = !notification.is_read

  return (
    <li className={cn('flex gap-3 px-4 py-4 sm:px-5', unread && 'bg-brand/5')}>
      <span
        className={cn(
          'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full',
          unread ? 'bg-brand/10 text-brand-strong' : 'bg-line text-ink-muted',
        )}
      >
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-start gap-2 text-sm font-medium break-words text-ink">
          {unread && <span className="sr-only">Unread: </span>}
          {to ? (
            <Link to={to} onClick={() => unread && onRead()} className="hover:underline">
              {notification.title}
            </Link>
          ) : (
            notification.title
          )}
        </p>
        {notification.message && <p className="mt-0.5 text-sm break-words text-ink-muted">{notification.message}</p>}
        <p className="mt-1 text-xs text-ink-muted">
          <time dateTime={notification.created_at} title={formatDateTime(notification.created_at)}>
            {formatRelative(notification.created_at)}
          </time>
        </p>
      </div>
      {unread && (
        <div className="flex shrink-0 items-start gap-2">
          <span className="mt-1.5 size-2 rounded-full bg-brand" aria-hidden="true" />
          <Button variant="ghost" size="sm" onClick={onRead} aria-label={`Mark “${notification.title}” as read`}>
            Mark read
          </Button>
        </div>
      )}
    </li>
  )
}
