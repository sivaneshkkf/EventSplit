import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shouldRetryQuery } from '@/config/queryClient'
import { AuthCard, AuthLayout } from '@/components/layout/AuthLayout'
import { TopBar } from '@/components/layout/TopBar'
import { AuthProvider } from '@/context/AuthContext'
import ResetPasswordPage from '@/pages/auth/ResetPasswordPage'
import { GuestOnly } from '@/routes/GuestOnly'
import { RequireAuth } from '@/routes/RequireAuth'
import { onAuthStateChange, updatePassword } from '@/services/auth.service'
import { getErrorMessage } from '@/utils/errors'
import { LocationProbe, makeAuth, renderRoutes } from '../test-utils'

vi.mock('@/services/supabase', () => ({ isSupabaseConfigured: true }))
vi.mock('@/services/auth.service', () => ({
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  updatePassword: vi.fn(),
}))
vi.mock('@/services/profile.service', () => ({
  getMyProfile: vi.fn().mockResolvedValue({ full_name: 'Test User' }),
  getMyPreferences: vi.fn().mockResolvedValue({ defaultCurrency: 'INR', notificationPreferences: {} }),
}))
vi.mock('@/services/notification.service', () => ({ countUnreadNotifications: vi.fn().mockResolvedValue(0) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const withProbe = (element) => (
  <>
    {element}
    <LocationProbe />
  </>
)

beforeEach(() => vi.clearAllMocks())
afterEach(() => window.history.replaceState(null, '', '/'))

describe('Auth screens: photo background', () => {
  const routes = [
    {
      element: <AuthLayout />,
      children: [
        { element: <GuestOnly />, children: [{ path: '/login', element: <AuthCard title="Sign in to EventSplit" /> }] },
      ],
    },
  ]

  it('shows one photo behind the card on every screen size, with the logo and photo credit', () => {
    renderRoutes(routes, { initialEntries: ['/login'], auth: makeAuth({ status: 'unauthenticated' }) })
    const photo = screen.getByRole('img', { name: 'Terraced fields and houses of Poombarai, Kodaikanal' })
    expect(photo.style.backgroundImage).toContain('/images/login-poombarai.webp')
    // Not inside anything hidden on phones.
    expect(photo.closest('.hidden')).toBeNull()

    const main = screen.getByRole('main')
    expect(main).toContainElement(screen.getByRole('heading', { name: 'Sign in to EventSplit' }))
    expect(screen.getByRole('link', { name: 'EventSplit home' })).toHaveAttribute('href', '/login')
    expect(within(main).getByRole('link', { name: 'Abhishek Prasad' })).toBeInTheDocument()
  })

  it('keeps the loading message readable over the photo', () => {
    renderRoutes(routes, { initialEntries: ['/login'], auth: makeAuth({ status: 'loading' }) })
    expect(screen.getByRole('status')).toHaveClass('text-white', 'lg:text-ink-muted')
    expect(screen.getByText('Checking your session…')).toHaveClass('bg-storm-gray-deep/60')
  })
})

describe('Logout (spec §23)', () => {
  it('signs out from the account menu and goes to the sign-in screen', async () => {
    const auth = makeAuth()
    renderRoutes(
      [
        { path: '/dashboard', element: withProbe(<TopBar />) },
        { path: '/login', element: <LocationProbe /> },
      ],
      { initialEntries: ['/dashboard'], auth },
    )
    await userEvent.click(screen.getByRole('button', { name: /^Account menu for/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    expect(auth.signOut).toHaveBeenCalledOnce()
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'))
    expect(toast.success).toHaveBeenCalledWith('You have been signed out.')
  })

  it('stays put and says why when signing out fails', async () => {
    const auth = makeAuth({ signOut: vi.fn().mockRejectedValue({ message: 'boom', code: 'unexpected_failure' }) })
    renderRoutes([{ path: '/dashboard', element: withProbe(<TopBar />) }], { initialEntries: ['/dashboard'], auth })
    await userEvent.click(screen.getByRole('button', { name: /^Account menu for/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(screen.getByTestId('location')).toHaveTextContent('/dashboard')
  })
})

describe('Password reset (spec §23)', () => {
  const resetRoutes = [
    { path: '/reset-password', element: withProbe(<ResetPasswordPage />) },
    { path: '/', element: <LocationProbe /> },
    { path: '/forgot-password', element: <LocationProbe /> },
  ]

  it('explains an expired or used link and offers a new one', () => {
    window.history.replaceState(
      null,
      '',
      '/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    )
    renderRoutes(resetRoutes, { initialEntries: ['/reset-password'], auth: makeAuth({ status: 'unauthenticated' }) })
    expect(screen.getByRole('heading', { name: "This reset link can't be used" })).toBeInTheDocument()
    expect(screen.getByText('This link has expired or was already used. Request a new one.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/forgot-password')
  })

  it('sets the new password from the recovery session, then opens the landing page', async () => {
    vi.mocked(updatePassword).mockResolvedValue({})
    const auth = makeAuth({ recovery: true })
    renderRoutes(resetRoutes, { initialEntries: ['/reset-password'], auth })
    await userEvent.type(screen.getByLabelText(/^New password/), 'travel2027')
    await userEvent.type(screen.getByLabelText(/^Confirm new password/), 'travel2027')
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(updatePassword).toHaveBeenCalledWith({ password: 'travel2027' })
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/))
    expect(auth.endRecovery).toHaveBeenCalledOnce()
  })

  it('keeps the user on the form when the password is refused', async () => {
    vi.mocked(updatePassword).mockRejectedValue({ code: 'same_password', message: 'New password should differ' })
    renderRoutes(resetRoutes, { initialEntries: ['/reset-password'], auth: makeAuth({ recovery: true }) })
    await userEvent.type(screen.getByLabelText(/^New password/), 'travel2027')
    await userEvent.type(screen.getByLabelText(/^Confirm new password/), 'travel2027')
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(await screen.findByText('Your new password must be different from the old one.')).toBeInTheDocument()
    expect(screen.getByLabelText(/^New password/)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByTestId('location')).toHaveTextContent('/reset-password')
  })

  it('rejects a weak or mismatched password before asking the server', async () => {
    renderRoutes(resetRoutes, { initialEntries: ['/reset-password'], auth: makeAuth({ recovery: true }) })
    await userEvent.type(screen.getByLabelText(/^New password/), 'short')
    await userEvent.type(screen.getByLabelText(/^Confirm new password/), 'other')
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(updatePassword).not.toHaveBeenCalled()
  })
})

describe('Invalid sessions (spec §23)', () => {
  function renderApp(path) {
    let emit
    vi.mocked(onAuthStateChange).mockImplementation((callback) => {
      emit = callback
      return () => {}
    })
    const router = createMemoryRouter(
      [
        {
          element: withProbe(<Outlet />),
          children: [
            { path: '/login', element: <p>login page</p> },
            { element: <RequireAuth />, children: [{ path: '/events/:id/expenses', element: <p>expenses page</p> }] },
          ],
        },
      ],
      { initialEntries: [path] },
    )
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </QueryClientProvider>,
    )
    return (event, session) => act(() => emit(event, session))
  }

  it('sends a visitor with no stored session to sign in, and back afterwards', () => {
    const emit = renderApp('/events/e1/expenses')
    expect(screen.getByText('Checking your session…')).toBeInTheDocument()
    emit('INITIAL_SESSION', null)
    expect(screen.getByText('login page')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/login?redirect=%2Fevents%2Fe1%2Fexpenses')
  })

  it('leaves a private page as soon as the session ends (expired refresh token, sign-out elsewhere)', () => {
    const emit = renderApp('/events/e1/expenses')
    emit('INITIAL_SESSION', { user: { id: 'u1' } })
    expect(screen.getByText('expenses page')).toBeInTheDocument()
    emit('SIGNED_OUT', null)
    expect(screen.getByText('login page')).toBeInTheDocument()
  })

  it('explains an expired session, and does not retry requests the server refused for it', () => {
    expect(getErrorMessage({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token' })).toBe(
      'Your session has expired. Please sign in again.',
    )
    expect(shouldRetryQuery(0, { code: 'PGRST301', message: 'JWT expired' })).toBe(false)
  })
})
