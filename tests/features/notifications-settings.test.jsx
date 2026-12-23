import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TopBar } from '@/components/layout/TopBar'
import { db } from '@/db/indexedDB'
import NotificationsPage from '@/pages/notifications/NotificationsPage'
import { AccountCard } from '@/features/settings/AccountCard'
import { AppSettings } from '@/features/settings/AppSettings'
import {
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/services/notification.service'
import { getMyPreferences, getMyProfile, updateMyPreferences } from '@/services/profile.service'
import { LocationProbe, renderRoutes, TEST_USER } from '../test-utils'

vi.mock('@/db/indexedDB', async () => {
  const { memoryTable } = await import('../memoryDb')
  return { db: { expenseDrafts: memoryTable(), collectionDrafts: memoryTable(), queryCache: memoryTable() } }
})
vi.mock('@/services/notification.service', () => ({
  listNotifications: vi.fn(),
  countUnreadNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}))
vi.mock('@/services/profile.service', () => ({
  getMyProfile: vi.fn(),
  getMyPreferences: vi.fn(),
  updateMyPreferences: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))

const EVENT_ID = '99999999-9999-4999-8999-999999999999'
const NOTES = [
  {
    id: 'n1',
    event_id: EVENT_ID,
    type: 'settlement_requested',
    title: 'Bob says he paid you ₹500.00',
    message: 'Confirm it once you have the money.',
    is_read: false,
    created_at: new Date(Date.now() - 5 * 60_000).toISOString(),
  },
  {
    id: 'n2',
    event_id: EVENT_ID,
    type: 'expense_approved',
    title: 'Your expense “Taxi” is approved',
    message: null,
    is_read: true,
    created_at: '2027-01-10T10:00:00Z',
  },
  {
    id: 'n3',
    event_id: EVENT_ID,
    type: 'event_completed',
    title: 'Munnar is completed',
    message: 'The event is closed.',
    is_read: false,
    created_at: '2027-01-09T10:00:00Z',
  },
]

const routes = (element) => [
  {
    path: '/',
    element: (
      <>
        {element}
        <LocationProbe />
      </>
    ),
  },
  { path: '/events/:eventId/*', element: <LocationProbe /> },
  { path: '/profile', element: <LocationProbe /> },
  { path: '/settings', element: <LocationProbe /> },
]
const open = (element) => renderRoutes(routes(element), { initialEntries: ['/'] })

let server
beforeEach(() => {
  vi.clearAllMocks()
  // A stand-in for the table: marking changes what the next read returns.
  server = structuredClone(NOTES)
  vi.mocked(listNotifications).mockImplementation(async () => structuredClone(server))
  vi.mocked(countUnreadNotifications).mockImplementation(async () => server.filter((n) => !n.is_read).length)
  vi.mocked(markNotificationRead).mockImplementation(async (id) => {
    server.find((n) => n.id === id).is_read = true
  })
  vi.mocked(markAllNotificationsRead).mockImplementation(async () => {
    for (const n of server) n.is_read = true
  })
  vi.mocked(getMyProfile).mockResolvedValue({ id: TEST_USER.id, full_name: 'Test User', email: TEST_USER.email })
  vi.mocked(getMyPreferences).mockResolvedValue({ defaultCurrency: 'INR', notificationPreferences: {} })
  vi.mocked(updateMyPreferences).mockImplementation(async (_id, values) => ({
    defaultCurrency: values.defaultCurrency ?? 'INR',
    notificationPreferences: values.notificationPreferences ?? {},
  }))
})

describe('Notifications (spec §17)', () => {
  it('lists them newest first with the unread count, and filters to unread', async () => {
    open(<NotificationsPage />)
    const list = await screen.findByRole('list', { name: 'Notifications' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText('2 unread')).toBeInTheDocument()
    expect(within(list).getByText('5 minutes ago')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'Unread' }))
    expect(within(screen.getByRole('list', { name: 'Notifications' })).getAllByRole('listitem')).toHaveLength(2)
  })

  it('marks one as read', async () => {
    open(<NotificationsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Mark “Munnar is completed” as read' }))
    expect(markNotificationRead).toHaveBeenCalledWith('n3')
    expect(await screen.findByText('1 unread')).toBeInTheDocument()
  })

  it('opening one marks it read and goes to the right event tab', async () => {
    open(<NotificationsPage />)
    await userEvent.click(await screen.findByRole('link', { name: 'Bob says he paid you ₹500.00' }))
    expect(markNotificationRead).toHaveBeenCalledWith('n1')
    expect(screen.getByTestId('location')).toHaveTextContent(`/events/${EVENT_ID}/split?view=payments`)
  })

  it('marks all as read', async () => {
    open(<NotificationsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Mark all as read' }))
    expect(markAllNotificationsRead).toHaveBeenCalledWith(TEST_USER.id)
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('All notifications are marked as read.'))
    expect(screen.getByText('You’re all caught up.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeDisabled()
  })

  it('puts a refused mark-as-read back', async () => {
    vi.mocked(markNotificationRead).mockRejectedValue({ message: 'permission denied', code: '42501' })
    open(<NotificationsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Mark “Munnar is completed” as read' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(await screen.findByText('2 unread')).toBeInTheDocument()
  })

  it('shows an empty state, and an error with retry', async () => {
    vi.mocked(listNotifications).mockResolvedValueOnce([])
    const { unmount } = open(<NotificationsPage />)
    expect(await screen.findByText('No notifications yet')).toBeInTheDocument()
    unmount()

    vi.mocked(listNotifications).mockRejectedValueOnce(new Error('boom'))
    open(<NotificationsPage />)
    expect(await screen.findByText("Couldn't load your notifications")).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('list', { name: 'Notifications' })).toBeInTheDocument()
  })

  it('shows the unread count on the bell', async () => {
    open(<TopBar />)
    expect(await screen.findByRole('link', { name: 'Notifications, 2 unread' })).toHaveAttribute(
      'href',
      '/notifications',
    )
  })
})

describe('Settings (spec §18 #43–45)', () => {
  it('saves the default currency for new events', async () => {
    open(<AppSettings />)
    const select = await screen.findByLabelText('Default currency')
    expect(select).toHaveValue('INR')
    expect(screen.getByRole('button', { name: 'Save currency' })).toBeDisabled()
    await userEvent.selectOptions(select, 'USD')
    await userEvent.click(screen.getByRole('button', { name: 'Save currency' }))
    expect(updateMyPreferences).toHaveBeenCalledWith(TEST_USER.id, { defaultCurrency: 'USD' })
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('New events will start in USD.'))
  })

  it('turns notification types off and on again', async () => {
    vi.mocked(getMyPreferences).mockResolvedValue({
      defaultCurrency: 'INR',
      notificationPreferences: { event_completed: false },
    })
    open(<AppSettings />)
    const updated = await screen.findByRole('switch', { name: 'An expense you share changes' })
    const completed = screen.getByRole('switch', { name: 'An event is completed' })
    expect(updated).toBeChecked()
    expect(completed).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Save notifications' })).toBeDisabled()

    await userEvent.click(updated)
    await userEvent.click(completed)
    await userEvent.click(screen.getByRole('button', { name: 'Save notifications' }))
    expect(updateMyPreferences).toHaveBeenCalledWith(TEST_USER.id, {
      notificationPreferences: { expense_updated: false },
    })
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Notification preferences saved.'))
  })

  it('undoes unsaved changes', async () => {
    open(<AppSettings />)
    const toggle = await screen.findByRole('switch', { name: 'Your payment is confirmed' })
    await userEvent.click(toggle)
    expect(toggle).not.toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Undo changes' }))
    expect(screen.getByRole('switch', { name: 'Your payment is confirmed' })).toBeChecked()
  })

  it('reports a failed save and keeps the choice', async () => {
    vi.mocked(updateMyPreferences).mockRejectedValue({ message: 'violates check constraint', code: '23514' })
    open(<AppSettings />)
    await userEvent.selectOptions(await screen.findByLabelText('Default currency'), 'EUR')
    await userEvent.click(screen.getByRole('button', { name: 'Save currency' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(screen.getByLabelText('Default currency')).toHaveValue('EUR')
  })

  it('shows an error with retry when settings can’t load, and still offers the app section', async () => {
    vi.mocked(getMyPreferences).mockRejectedValueOnce(new Error('boom'))
    open(<AppSettings />)
    expect(await screen.findByText("Couldn't load your settings")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear offline copy' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByLabelText('Default currency')).toBeInTheDocument()
  })

  it('clears the offline copy after confirming, keeping drafts', async () => {
    await db.queryCache.put({ key: 'k', queryKey: ['categories'], userId: TEST_USER.id, data: [], updatedAt: 1 })
    await db.expenseDrafts.put({ id: 'd1', userId: TEST_USER.id, eventId: EVENT_ID, status: 'pending_sync' })
    open(<AppSettings />)
    await userEvent.click(await screen.findByRole('button', { name: 'Clear offline copy' }))
    const dialog = await screen.findByRole('dialog', { name: 'Clear the offline copy?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Clear' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(await db.queryCache.toArray()).toEqual([])
    expect(await db.expenseDrafts.toArray()).toHaveLength(1)
  })

  it('shows who is signed in, with the profile link and sign out', async () => {
    open(<AccountCard />)
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Profile and password' })).toHaveAttribute('href', '/profile')
  })
})

describe('database behind the app', () => {
  it('says the migration is missing instead of showing a raw column error', async () => {
    const { getErrorMessage } = await import('@/utils/errors')
    expect(getErrorMessage({ code: '42703', message: 'column profiles.default_currency does not exist' })).toMatch(
      /database update that isn't applied yet/,
    )
  })
})
