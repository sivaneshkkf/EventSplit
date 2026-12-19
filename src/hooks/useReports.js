import { useQuery } from '@tanstack/react-query'
import { getMyDashboard, getMyEventStats } from '@/services/report.service'
import { queryKeys } from './queryKeys'

/** Dashboard statistics. Under ['events', ...], so any expense or payment change refreshes it. */
export function useDashboard() {
  return useQuery({ queryKey: queryKeys.dashboard(), queryFn: getMyDashboard })
}

/** Per-event member, collection, expense and fund totals for all my events. */
export function useEventStats() {
  return useQuery({ queryKey: queryKeys.eventStats(), queryFn: getMyEventStats })
}

/** One event's row from useEventStats (shares the same request and cache). */
export function useEventStatsFor(eventId) {
  return useQuery({
    queryKey: queryKeys.eventStats(),
    queryFn: getMyEventStats,
    select: (stats) => stats.events.find((row) => row.eventId === eventId) ?? null,
  })
}
