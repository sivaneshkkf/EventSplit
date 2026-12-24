/** TanStack Query keys, in one place so invalidation stays consistent. */
export const queryKeys = {
  profile: (userId) => ['profile', userId],
  preferences: (userId) => ['profile', userId, 'preferences'],
  notifications: (userId) => ['notifications', userId, 'list'],
  unreadNotifications: (userId) => ['notifications', userId, 'unread'],
  /** Prefix for both notification queries of one user. */
  allNotifications: (userId) => ['notifications', userId],
  membership: (eventId, userId) => ['membership', eventId, userId],
  /** Prefix for every membership of one event (any user). */
  eventMemberships: (eventId) => ['membership', eventId],
  myEvents: (userId) => ['events', 'mine', userId],
  event: (eventId) => ['events', 'detail', eventId],
  eventSummary: (eventId) => ['events', 'summary', eventId],
  eventMembers: (eventId) => ['events', 'members', eventId],
  eventActivity: (eventId) => ['events', 'activity', eventId],
  coverUrls: (paths) => ['events', 'covers', [...paths].sort()],
  /** The full roster with contact details and invitation state (list_event_members). */
  roster: (eventId) => ['events', 'roster', eventId],
  /** Your saved members and groups. */
  directory: (userId) => ['directory', userId],
  memberImages: (paths) => ['memberImages', [...paths].sort()],
  invitation: (token) => ['invitation', token],
  /** The event's shared link, and who asked to join with it (managers only). */
  joinLink: (eventId) => ['events', 'joinLink', eventId],
  joinRequests: (eventId) => ['events', 'joinRequests', eventId],
  /** What someone who opened the shared link sees. */
  joinPage: (token) => ['joinPage', token],
  categories: () => ['categories'],
  expenses: (eventId) => ['events', 'expenses', eventId],
  expense: (eventId, expenseId) => ['events', 'expenses', eventId, expenseId],
  receiptUrls: (paths) => ['receipts', [...paths].sort()],
  balances: (eventId) => ['events', 'balances', eventId],
  settlements: (eventId) => ['events', 'settlements', eventId],
  auditLog: (eventId) => ['events', 'audit', eventId],
  proofUrls: (paths) => ['proofs', [...paths].sort()],
  dashboard: () => ['events', 'dashboard'],
  /** Per-event totals (landing page, event cards, event dashboard). Under ['events'], so money changes refresh it. */
  eventStats: () => ['events', 'stats'],
  collection: (eventId) => ['events', 'collection', eventId],
  collectionHistory: (eventId, memberId) => ['events', 'collection', eventId, 'history', memberId],
  fundLedger: (eventId) => ['events', 'collection', eventId, 'ledger'],
  collectionPayments: (eventId) => ['events', 'collection', eventId, 'payments'],
}
