import { Avatar } from '@/components/common/Avatar'
import { Badge } from '@/components/common/Badge'
import { StatusBadge } from '@/components/common/StatusBadge'
import { CellActions, DataTable } from '@/components/tables/DataTable'
import { ROLE_LABELS } from '@/config/constants'
import { COLLECTION_STATUS, collectionStatus } from '@/features/collection/collectionRules'
import { BalanceAmount } from '@/features/settlement-management/BalanceAmount'
import { formatMoney } from '@/utils/money'
import { MemberActionsMenu } from './MemberActionsMenu'
import { canManageMembers, inviteNote, joinState } from './memberRules'

/**
 * The Participants page's table view: the same people and actions as the
 * card list, one row each. The name carries the contact details (when the
 * viewer may see them). A narrow table shows the name (with role, joined,
 * collection status and amount collected under it), the net and the actions;
 * wider ones add collection (status and the amount collected of what's
 * expected), role and status, then share columns.
 * `contributions` and `balances` are Maps by member id (either may be empty).
 */
export function MembersTable({ members, me, onAction, contributions, balances, currency = 'INR', caption }) {
  const manager = canManageMembers(me.role)
  const money = (paise) => formatMoney(paise, currency)
  const hasCollection = contributions.size > 0
  const hasBalances = balances.size > 0
  const collectionOf = (m) => {
    const row = contributions.get(m.id)
    return row ? COLLECTION_STATUS[collectionStatus(row)] : null
  }
  /** "₹1,000.00 of ₹4,000.00": what they've paid into the collection so far, of what's expected. */
  const collected = (m) => {
    const row = contributions.get(m.id)
    if (!row) return null
    return (
      <span className="text-xs text-ink-muted">
        <span className="font-semibold whitespace-nowrap text-ink tabular-nums">{money(row.receivedPaise)}</span>{' '}
        <span className="whitespace-nowrap tabular-nums">of {money(row.expectedPaise)}</span>
      </span>
    )
  }

  const columns = [
    {
      key: 'name',
      header: 'Participant',
      render: (m) => {
        const state = joinState(m)
        const note = inviteNote(m, manager)
        const status = collectionOf(m)
        return (
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden shrink-0 @sm:block">
              <Avatar name={m.display_name} size="sm" />
            </span>
            <div className="min-w-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onAction('view', m)
                }}
                className="text-left font-medium break-words text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
              >
                {m.display_name}
                {m.id === me.id && <span className="font-normal text-ink-muted"> (you)</span>}
              </button>
              {(m.phone || m.email) && (
                <p className="text-xs text-ink-muted">
                  {m.phone && <span className="block whitespace-nowrap">{m.phone}</span>}
                  {m.email && <span className="block break-all">{m.email}</span>}
                </p>
              )}
              <p className="text-xs text-ink-muted @lg:hidden">
                {ROLE_LABELS[m.role] ?? m.role} · {state.label}
              </p>
              {note && <p className="text-xs text-ink-muted @lg:hidden">{note}</p>}
              {status && (
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 @sm:hidden">
                  <Badge tone={status.tone}>{status.label}</Badge>
                  {collected(m)}
                </p>
              )}
            </div>
          </div>
        )
      },
    },
    {
      key: 'status',
      header: 'Role and status',
      hideBelow: 'md',
      render: (m) => {
        const state = joinState(m)
        const note = inviteNote(m, manager)
        return (
          <div className="flex min-w-0 flex-col items-start gap-1">
            <StatusBadge kind="role" status={m.role} />
            <Badge tone={state.tone}>{state.label}</Badge>
            {note && <p className="max-w-48 text-xs text-ink-muted">{note}</p>}
          </div>
        )
      },
    },
    hasCollection && {
      key: 'collection',
      header: 'Collection',
      hideBelow: 'sm',
      render: (m) => {
        const status = collectionOf(m)
        return status ? (
          <div className="flex flex-col items-start gap-1">
            <Badge tone={status.tone}>{status.label}</Badge>
            {collected(m)}
          </div>
        ) : (
          '—'
        )
      },
    },
    hasBalances && {
      key: 'share',
      header: 'Share',
      align: 'right',
      hideBelow: 'xl',
      render: (m) => (balances.has(m.id) ? money(balances.get(m.id).sharePaise) : '—'),
    },
    hasBalances && {
      key: 'net',
      header: 'Net',
      align: 'right',
      render: (m) =>
        balances.has(m.id) ? (
          <BalanceAmount paise={balances.get(m.id).netPaise} currency={currency} showLabel stacked />
        ) : (
          '—'
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      className: 'w-px',
      render: (m) => (
        <CellActions>
          <MemberActionsMenu member={m} me={me} onAction={onAction} />
        </CellActions>
      ),
    },
  ].filter(Boolean)

  return (
    <DataTable
      caption={caption}
      columns={columns}
      rows={members}
      empty={null}
      onRowClick={(m) => onAction('view', m)}
      rowClassName={(m) => (m.id === me.id ? 'bg-brand/5' : undefined)}
    />
  )
}
