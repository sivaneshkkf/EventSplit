import { Avatar } from '@/components/common/Avatar'
import { Badge } from '@/components/common/Badge'
import { StatusBadge } from '@/components/common/StatusBadge'
import { CellActions, DataTable } from '@/components/tables/DataTable'
import { ROLE_LABELS } from '@/config/constants'
import { COLLECTION_STATUS, collectionStatus } from '@/features/collection/collectionRules'
import { childLabel } from '@/utils/childRates'
import { formatMoney } from '@/utils/money'
import { MemberActionsMenu } from './MemberActionsMenu'
import { canManageMembers, inviteNote, joinState } from './memberRules'

/** "Admin · Not joined"; a plain participant's role goes without saying. */
function shortState(member) {
  const joined = member.status === 'invited' ? 'Not joined' : joinState(member).label
  return member.role === 'participant' ? joined : `${ROLE_LABELS[member.role] ?? member.role} · ${joined}`
}

/**
 * The Participants page's table view: the same people and actions as the
 * card list, one row each, in ruled columns at every width. On a phone:
 * participant (role and joined under the name), amount collected of what's
 * expected, payment status and the actions; a tap on the row opens the
 * details, with the contact and invite link. The very smallest phones show
 * the payment status under the amount. Wider tables add the avatar and
 * contact, then a column for role, joined and invite link. Without a
 * collection that column is there from the start. Shares and balances are
 * shown on the Split page only. `contributions` is a Map by member id (may be
 * empty).
 */
export function MembersTable({ members, me, onAction, contributions, currency = 'INR', caption }) {
  const manager = canManageMembers(me.role)
  const money = (paise) => formatMoney(paise, currency)
  const hasCollection = contributions.size > 0

  const paymentBadge = (row) => {
    const status = COLLECTION_STATUS[collectionStatus(row)]
    return <Badge tone={status.tone}>{status.label}</Badge>
  }

  const columns = [
    {
      key: 'name',
      header: 'Participant',
      className: 'w-full',
      render: (m) => (
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden shrink-0 @lg:block">
            <Avatar name={m.display_name} size="sm" />
          </span>
          <div className="min-w-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onAction('view', m)
              }}
              className="text-left font-semibold wrap-anywhere text-ink hover:underline focus-visible:underline"
            >
              {m.display_name}
              {m.id === me.id && <span className="font-normal text-ink-muted"> (you)</span>}
            </button>
            {m.is_child && <p className="text-xs font-medium text-ink">{childLabel(m)}</p>}
            {hasCollection && <p className="text-xs text-ink-muted @2xl:hidden">{shortState(m)}</p>}
            {(m.phone || m.email) && (
              <p className="hidden text-xs text-ink-muted @lg:block">
                {m.phone && <span className="block whitespace-nowrap">{m.phone}</span>}
                {m.email && <span className="block break-all">{m.email}</span>}
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Role and status',
      hideBelow: hasCollection ? 'lg' : undefined,
      render: (m) => {
        const state = joinState(m)
        const note = inviteNote(m, manager)
        return (
          <div className="flex min-w-0 flex-col items-start gap-1">
            <StatusBadge kind="role" status={m.role} />
            <Badge tone={state.tone}>{state.label}</Badge>
            {note && <p className="max-w-48 min-w-28 text-xs text-ink-muted">{note}</p>}
          </div>
        )
      },
    },
    hasCollection && {
      key: 'collected',
      header: 'Collected',
      align: 'right',
      render: (m) => {
        const row = contributions.get(m.id)
        if (!row) return '—'
        return (
          <>
            <span className="block text-[13px] font-semibold @sm:text-sm">{money(row.receivedPaise)}</span>{' '}
            <span className="block text-[11px] text-ink-muted @sm:text-xs">of {money(row.expectedPaise)}</span>
            <span className="mt-1 block @xs:hidden">{paymentBadge(row)}</span>
          </>
        )
      },
    },
    hasCollection && {
      key: 'payment',
      header: 'Payment',
      hideBelow: 'xs',
      render: (m) => {
        const row = contributions.get(m.id)
        return row ? paymentBadge(row) : '—'
      },
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      className: 'w-px px-0! @2xl:px-2!',
      render: (m) => (
        <CellActions>
          <MemberActionsMenu member={m} me={me} onAction={onAction} />
        </CellActions>
      ),
    },
  ].filter(Boolean)

  return (
    <DataTable
      grid
      caption={caption}
      columns={columns}
      rows={members}
      empty={null}
      onRowClick={(m) => onAction('view', m)}
      rowClassName={(m) => (m.id === me.id ? 'bg-brand/5' : undefined)}
    />
  )
}
