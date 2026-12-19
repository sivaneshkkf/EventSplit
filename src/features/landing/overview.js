/**
 * Small display figures for the event dashboard (no money is computed in
 * components). Amounts are integer paise within one event's currency.
 */

/** Average of a total over n people, rounded to the paisa (display only). */
export const averagePaise = (totalPaise, people) => (people > 0 ? Math.round(totalPaise / people) : 0)

/** What members are still owed between them: the sum of positive net balances (useBalances rows). */
export const outstandingPaise = (balances) => (balances ?? []).reduce((sum, b) => sum + Math.max(0, b.netPaise ?? 0), 0)
