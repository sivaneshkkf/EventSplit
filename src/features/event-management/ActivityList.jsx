import {
  Activity,
  Baby,
  Ban,
  CalendarPlus,
  CircleCheck,
  CircleDot,
  CircleX,
  HandCoins,
  Clock,
  Crown,
  Link2,
  Link2Off,
  LogOut,
  Paperclip,
  Pencil,
  Receipt,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { formatDateTime, formatRelative } from '@/utils/dates'

const ICONS = {
  event_created: CalendarPlus,
  event_updated: Pencil,
  event_status_changed: RefreshCw,
  members_added: UserPlus,
  member_child_changed: Baby,
  member_removed: UserMinus,
  member_left: LogOut,
  member_joined: UserCheck,
  member_role_changed: ShieldCheck,
  ownership_transferred: Crown,
  invitation_created: Link2,
  invitation_revoked: Link2Off,
  expense_added: Receipt,
  expense_submitted: Clock,
  expense_approved: CircleCheck,
  expense_rejected: CircleX,
  expense_updated: Pencil,
  expense_voided: Ban,
  receipt_added: Paperclip,
  receipt_removed: Paperclip,
  settlement_recorded: HandCoins,
  settlement_confirmed: CircleCheck,
  settlement_rejected: CircleX,
  settlement_cancelled: Ban,
  settlement_proof_added: Paperclip,
}

/**
 * The event's activity timeline (spec §20). `query` is a TanStack Query
 * result of listEventActivity. Descriptions are written by the database, so
 * they already say who did what.
 */
export function ActivityList({ query, emptyDescription = 'Changes to this event will show up here.' }) {
  if (query.isPending) return <SkeletonBlock lines={4} label="Loading activity" />
  if (query.isError) {
    return (
      <ErrorMessage
        title="Couldn't load the activity"
        error={query.error}
        onRetry={() => query.refetch()}
        retrying={query.isFetching}
      />
    )
  }
  if (!query.data?.length) {
    return <EmptyState icon={Activity} title="No activity yet" description={emptyDescription} className="py-8" />
  }

  return (
    <ol className="relative space-y-4 border-l border-line pl-6" aria-label="Activity">
      {query.data.map((item) => {
        const Icon = ICONS[item.activity_type] ?? CircleDot
        return (
          <li key={item.id} className="relative">
            <span className="absolute top-0 -left-[37px] flex size-6 items-center justify-center rounded-full border border-line bg-card text-brand-strong">
              <Icon className="size-3.5" aria-hidden="true" />
            </span>
            <p className="text-sm break-words text-ink">{item.description}</p>
            <time dateTime={item.created_at} title={formatDateTime(item.created_at)} className="text-xs text-ink-muted">
              {formatRelative(item.created_at)}
            </time>
          </li>
        )
      })}
    </ol>
  )
}
