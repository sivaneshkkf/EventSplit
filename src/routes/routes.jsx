import { AuthLayout } from '@/components/layout/AuthLayout'
import { EventWorkspaceLayout } from '@/components/layout/EventWorkspaceLayout'
import { MainLayout } from '@/components/layout/MainLayout'
import { LEGACY_EVENT_PATHS } from '@/config/navigation'
import ForgotPasswordPage from '@/pages/auth/ForgotPasswordPage'
import LoginPage from '@/pages/auth/LoginPage'
import RegisterPage from '@/pages/auth/RegisterPage'
import ResetPasswordPage from '@/pages/auth/ResetPasswordPage'
import VerifyEmailPage from '@/pages/auth/VerifyEmailPage'
import CreateEventPage from '@/pages/events/CreateEventPage'
import EventActivityPage from '@/pages/events/EventActivityPage'
import EventDashboardPage from '@/pages/events/EventDashboardPage'
import EventFundPage from '@/pages/collection/EventFundPage'
import EventSettingsPage from '@/pages/events/EventSettingsPage'
import CreateExpensePage from '@/pages/expenses/CreateExpensePage'
import EditExpensePage from '@/pages/expenses/EditExpensePage'
import ExpenseDetailsPage from '@/pages/expenses/ExpenseDetailsPage'
import ExpensesPage from '@/pages/expenses/ExpensesPage'
import AcceptInvitationPage from '@/pages/participants/AcceptInvitationPage'
import ParticipantsPage from '@/pages/participants/ParticipantsPage'
import CollectionPage from '@/pages/collection/CollectionPage'
import ReportsPage from '@/pages/reports/ReportsPage'
import HomePage from '@/pages/home/HomePage'
import NotificationsPage from '@/pages/notifications/NotificationsPage'
import ProfilePage from '@/pages/settings/ProfilePage'
import SettingsPage from '@/pages/settings/SettingsPage'
import SettlementsPage from '@/pages/settlements/SettlementsPage'
import BalancesPage from '@/pages/splitting/BalancesPage'
import NotFoundPage from '@/pages/system/NotFoundPage'
import RouteErrorPage from '@/pages/system/RouteErrorPage'
import UnauthorizedPage from '@/pages/system/UnauthorizedPage'
import { GuestOnly } from './GuestOnly'
import { EventSectionRedirect, RedirectKeepingQuery } from './Redirects'
import { RequireAuth } from './RequireAuth'
import { RequireEventMember } from './RequireEventMember'
import { RequireEventRole } from './RequireEventRole'

/**
 * The route table (spec §15, references/roles-and-routes.md).
 *  - MainLayout: the landing page (`/`: statistics and My Events) and the
 *    account pages.
 *  - EventWorkspaceLayout: one event's workspace, /events/:eventId/<section>.
 *    Pre-redesign paths (/dashboard, /events, …/overview, …/members,
 *    …/collection, …/split) redirect to their new places.
 * Guards are layout routes:
 *  - GuestOnly: signed-in users skip the login/register screens.
 *  - RequireAuth: no session -> /login?redirect=<path>.
 *  - RequireEventMember: no active membership for :eventId -> /unauthorized.
 *  - RequireEventRole: e.g. event settings is organizer-only.
 */
export const routes = [
  {
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          {
            element: <GuestOnly />,
            children: [
              { path: 'login', element: <LoginPage /> },
              { path: 'register', element: <RegisterPage /> },
              { path: 'forgot-password', element: <ForgotPasswordPage /> },
              { path: 'verify-email', element: <VerifyEmailPage /> },
            ],
          },
          { path: 'reset-password', element: <ResetPasswordPage /> },
          { path: 'invite/:token', element: <AcceptInvitationPage /> },
        ],
      },

      { path: 'unauthorized', element: <UnauthorizedPage /> },

      {
        element: <RequireAuth />,
        children: [
          {
            element: <MainLayout />,
            children: [
              { index: true, element: <HomePage /> },
              { path: 'dashboard', element: <RedirectKeepingQuery to="/" /> },
              { path: 'events', element: <RedirectKeepingQuery to="/" /> },
              { path: 'events/create', element: <CreateEventPage /> },
              { path: 'profile', element: <ProfilePage /> },
              { path: 'settings', element: <SettingsPage /> },
              { path: 'notifications', element: <NotificationsPage /> },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
          {
            path: 'events/:eventId',
            element: <RequireEventMember />,
            children: [
              {
                element: <EventWorkspaceLayout />,
                children: [
                  { index: true, element: <EventSectionRedirect /> },
                  { path: 'dashboard', element: <EventDashboardPage /> },
                  { path: 'participants', element: <ParticipantsPage /> },
                  { path: 'collections', element: <CollectionPage /> },
                  { path: 'fund', element: <EventFundPage /> },
                  { path: 'expenses', element: <ExpensesPage /> },
                  { path: 'expenses/create', element: <CreateExpensePage /> },
                  { path: 'expenses/:expenseId', element: <ExpenseDetailsPage /> },
                  { path: 'expenses/:expenseId/edit', element: <EditExpensePage /> },
                  { path: 'splits', element: <BalancesPage /> },
                  { path: 'settlements', element: <SettlementsPage /> },
                  { path: 'reports', element: <ReportsPage /> },
                  { path: 'activity', element: <EventActivityPage /> },
                  {
                    element: <RequireEventRole roles={['organizer']} />,
                    children: [{ path: 'settings', element: <EventSettingsPage /> }],
                  },
                  ...Object.entries(LEGACY_EVENT_PATHS).map(([path, section]) => ({
                    path,
                    element: <EventSectionRedirect section={section} />,
                  })),
                  { path: '*', element: <NotFoundPage /> },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
]
