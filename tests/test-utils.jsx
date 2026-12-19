import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import { vi } from 'vitest'
import { AuthContext } from '@/context/auth-context'

export const TEST_USER = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'tester@example.com',
  user_metadata: { full_name: 'Test User' },
  created_at: '2026-12-01T10:00:00Z',
}

export function makeAuth(overrides = {}) {
  const status = overrides.status ?? 'authenticated'
  const user = status === 'authenticated' ? TEST_USER : null
  return {
    status,
    session: user ? { user } : null,
    user,
    recovery: false,
    isConfigured: status !== 'unconfigured',
    signOut: vi.fn().mockResolvedValue(undefined),
    endRecovery: vi.fn(),
    ...overrides,
  }
}

/** Prints the current location so tests can assert on redirects. */
export function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>
}

/**
 * Renders a route tree in a memory router with fresh Query and Auth
 * providers. `routes` is a React Router route-object array.
 */
export function renderRoutes(routes, { initialEntries = ['/'], auth = makeAuth() } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const router = createMemoryRouter(routes, { initialEntries })
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <RouterProvider router={router} />
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return { ...utils, router, queryClient, auth }
}
