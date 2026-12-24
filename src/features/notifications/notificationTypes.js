import {
  BadgeCheck,
  CalendarCheck,
  CircleX,
  HandCoins,
  Pencil,
  Receipt,
  UserCheck,
  UserPlus,
  UserSearch,
  Users,
} from 'lucide-react'

/**
 * The in-app notification types (spec §17), grouped for Settings, with the
 * event tab each one opens. `event_invitation` is not listed: invitations are
 * links shared by the organizer, so there is no account to notify yet.
 */
export const NOTIFICATION_TYPES = {
  invitation_accepted: {
    label: 'Someone accepts your invitation',
    group: 'people',
    icon: UserPlus,
    tab: 'participants',
  },
  participant_joined: { label: 'Someone joins your event', group: 'people', icon: Users, tab: 'participants' },
  join_requested: {
    label: 'Someone asks to join with the shared link',
    group: 'people',
    icon: UserSearch,
    tab: 'participants',
  },
  join_answered: { label: 'Your request to join is answered', group: 'people', icon: UserCheck, tab: 'overview' },
  expense_submitted: { label: 'An expense waits for approval', group: 'expenses', icon: Receipt, tab: 'expenses' },
  expense_approved: { label: 'Your expense is approved', group: 'expenses', icon: BadgeCheck, tab: 'expenses' },
  expense_rejected: { label: 'Your expense is rejected', group: 'expenses', icon: CircleX, tab: 'expenses' },
  expense_updated: { label: 'An expense you share changes', group: 'expenses', icon: Pencil, tab: 'expenses' },
  settlement_requested: {
    label: 'Someone says they paid you',
    group: 'settlements',
    icon: HandCoins,
    tab: 'split?view=payments',
  },
  settlement_confirmed: {
    label: 'Your payment is confirmed',
    group: 'settlements',
    icon: BadgeCheck,
    tab: 'split?view=payments',
  },
  settlement_rejected: {
    label: 'Your payment is rejected',
    group: 'settlements',
    icon: CircleX,
    tab: 'split?view=payments',
  },
  event_completed: { label: 'An event is completed', group: 'events', icon: CalendarCheck, tab: 'overview' },
}

export const NOTIFICATION_GROUPS = [
  { key: 'expenses', label: 'Expenses' },
  { key: 'settlements', label: 'Payments' },
  { key: 'people', label: 'People' },
  { key: 'events', label: 'Events' },
]

export const typesInGroup = (group) =>
  Object.entries(NOTIFICATION_TYPES)
    .filter(([, meta]) => meta.group === group)
    .map(([type]) => type)

/** Where a notification leads: the event tab for its type, or nowhere. */
export function notificationLink(notification) {
  if (!notification.event_id) return null
  const tab = NOTIFICATION_TYPES[notification.type]?.tab ?? 'overview'
  return `/events/${notification.event_id}/${tab}`
}

/** A type is on unless the user turned it off. */
export const isTypeOn = (preferences, type) => preferences?.[type] !== false
