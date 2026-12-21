import { History } from 'lucide-react'
import { useState } from 'react'
import { Card } from '@/components/common/Card'
import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { useEventMembership } from '@/context/eventMembershipContext'
import { ActivityList } from '@/features/event-management/ActivityList'
import { AuditLog } from '@/features/event-management/AuditLog'
import { isManager } from '@/features/expense-management/expenseRules'
import { useEventActivity } from '@/hooks/useEvents'
import { useRoster } from '@/hooks/useMembers'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useAuditLog } from '@/hooks/useSettlements'

/**
 * Activity history (spec §5.3): every recorded change to the event, newest
 * first, readable by all members. The organizer and admins also get the
 * audit log (spec §20): the same changes with the values before and after.
 * Both are written by the database in the same transaction as the change.
 */
export default function EventActivityPage() {
  const membership = useEventMembership()
  const { event } = membership
  usePageTitle(`Activity · ${event?.name ?? 'Event'}`)
  const manager = isManager(membership.role)
  const [view, setView] = useState('activity')
  const activity = useEventActivity(event.id, { limit: 200 })
  const audit = useAuditLog(event.id, { enabled: manager && view === 'audit' })
  const roster = useRoster(event.id)
  const names = new Map((roster.data ?? []).map((m) => [m.id, m.display_name]))
  const showAudit = manager && view === 'audit'

  return (
    <Card>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="mb-1 flex items-center gap-2 text-base font-bold tracking-tight text-ink">
            <History className="size-5 shrink-0 text-storm-gray" aria-hidden="true" />
            {showAudit ? 'Audit log' : 'Activity history'}
          </h2>
          <p className="text-sm text-ink-muted">
            {showAudit
              ? 'Who changed what, with the values before and after. Only the organizer and admins see this.'
              : 'Every change made to this event, newest first.'}
          </p>
        </div>
        {manager && (
          <SegmentedControl
            label="View"
            value={view}
            onChange={setView}
            options={[
              { value: 'activity', label: 'Activity' },
              { value: 'audit', label: 'Audit log' },
            ]}
            className="w-full sm:w-64"
          />
        )}
      </div>
      {showAudit ? (
        <AuditLog query={audit} nameOf={(id) => names.get(id) ?? 'A former member'} />
      ) : (
        <ActivityList query={activity} />
      )}
    </Card>
  )
}
