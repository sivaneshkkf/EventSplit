import { AuthLayout } from '@/components/layout/AuthLayout'
import { EventWorkspaceLayout } from '@/components/layout/EventWorkspaceLayout'
import { MainLayout } from '@/components/layout/MainLayout'
import { LEGACY_EVENT_PATHS } from '@/config/navigation'
import ForgotPasswordPage from '@/pages/auth/ForgotPasswordPage'
import LoginPage from '@/pages/auth/LoginPage'
import RegisterPage from '@/pages/auth/RegisterPage'
import ResetPasswordPage from '@/pages/auth/ResetPasswordPage'
import VerifyEmailPage from '@/pages/auth/VerifyEmailPage'
import AllEventsPage from '@/pages/events/AllEventsPage'
import CreateEventPage from '@/pages/events/CreateEventPage'
import EventActivityPage from '@/pages/events/EventActivityPage'
import EventOverviewPage from '@/pages/events/EventOverviewPage'
import EventSettingsPage from '@/pages/events/EventSettingsPage'
import CreateExpensePage from '@/pages/expenses/CreateExpensePage'
import EditExpensePage from '@/pages/expenses/EditExpensePage'
import ExpenseDetailsPage from '@/pages/expenses/ExpenseDetailsPage'
import ExpensesPage from '@/pages/expenses/ExpensesPage'
import AcceptInvitationPage from '@/pages/participants/AcceptInvitationPage'
import JoinEventPage from '@/pages/participants/JoinEventPage'
import ParticipantsPage from '@/pages/participants/ParticipantsPage'
import CollectionPage from '@/pages/collection/CollectionPage'
import ReportsPage from '@/pages/reports/ReportsPage'
import NotificationsPage from '@/pages/notifications/NotificationsPage'
import ProfilePage from '@/pages/settings/ProfilePage'
import SplitPage from '@/pages/splitting/SplitPage'
import NotFoundPage from '@/pages/system/NotFoundPage'
import RouteErrorPage from '@/pages/system/RouteErrorPage'
import UnauthorizedPage from '@/pages/system/UnauthorizedPage'
import { GuestOnly } from './GuestOnly'
import { EventSectionRedirect, RedirectKeepingQuery } from './Redirects'
import { RequireAuth } from './RequireAuth'
import { RequireEventMember } from './RequireEventMember'
import { RequireEventRole } from './RequireEventRole'
import { ScrollPosition } from './ScrollPosition'

/**
 * The route table (spec §15, references/roles-and-routes.md).
 *  - AllEventsPage (`/`): the landing page, with its own header and the
 *    Events, Summary and Settings tabs (?tab=). /settings opens the last one.
 *  - MainLayout: the account pages (create event, notifications, profile).
 *  - EventWorkspaceLayout: one event's workspace, /events/:eventId/<section>:
 *    overview, participants, collections, expenses, split (the five
 *    destinations), plus settings, reports and activity from the event menu.
 *    Older paths (/dashboard, /events, /settings, …/dashboard, …/members,
 *    …/collection, …/splits, …/fund, …/settlements) redirect to their new places.
 * Guards are layout routes:
 *  - GuestOnly: signed-in users skip the login/register screens.
 *  - RequireAuth: no session -> /login?redirect=<path>.
 *  - RequireEventMember: no active membership for :eventId -> /unauthorized.
 *  - RequireEventRole: e.g. event settings is organizer-only.
 */
export const routes = [
  {
    element: <ScrollPosition />,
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
          { path: 'join/:token', element: <JoinEventPage /> },
        ],
      },

      { path: 'unauthorized', element: <UnauthorizedPage /> },

      {
        element: <RequireAuth />,
        children: [
          { index: true, element: <AllEventsPage /> },
          { path: 'dashboard', element: <RedirectKeepingQuery to="/" /> },
          { path: 'events', element: <RedirectKeepingQuery to="/" /> },
          { path: 'settings', element: <RedirectKeepingQuery to="/" params={{ tab: 'settings' }} /> },
          {
            element: <MainLayout />,
            children: [
              { path: 'events/create', element: <CreateEventPage /> },
              { path: 'profile', element: <ProfilePage /> },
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
                  { path: 'overview', element: <EventOverviewPage /> },
                  { path: 'participants', element: <ParticipantsPage /> },
                  { path: 'collections', element: <CollectionPage /> },
                  { path: 'expenses', element: <ExpensesPage /> },
                  { path: 'expenses/create', element: <CreateExpensePage /> },
                  { path: 'expenses/:expenseId', element: <ExpenseDetailsPage /> },
                  { path: 'expenses/:expenseId/edit', element: <EditExpensePage /> },
                  { path: 'split', element: <SplitPage /> },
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
