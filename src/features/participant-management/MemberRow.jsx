import {
  Crown,
  Eye,
  Pencil,
  Link2,
  Link2Off,
  LogOut,
  Mail,
  MoreVertical,
  Phone,
  ShieldCheck,
  ShieldMinus,
  UserMinus,
} from 'lucide-react'
import { Avatar } from '@/components/common/Avatar'
import { Badge } from '@/components/common/Badge'
import { Menu } from '@/components/common/Menu'
import { StatusBadge } from '@/components/common/StatusBadge'
import { COLLECTION_STATUS, collectionStatus } from '@/features/collection/collectionRules'
import { BalanceAmount } from '@/features/settlement-management/BalanceAmount'
import { formatDate } from '@/utils/dates'
import { formatMoney } from '@/utils/money'
import { canEditMember, canManageMembers, memberActions } from './memberRules'

function joinState(member) {
  if (member.status === 'active') return { tone: 'receive', label: 'Joined' }
  if (member.status === 'invited') return { tone: 'pending', label: 'Not joined yet' }
  if (member.status === 'left') return { tone: 'muted', label: 'Left' }
  return { tone: 'muted', label: 'Removed' }
}

/** Invitation details are only sent to the organizer and admins. */
function inviteNote(member, isManager) {
  if (!isManager || member.status !== 'invited' || member.user_id) return null
  switch (member.invitation_status) {
    case 'pending':
      return `Invite link sent · expires ${formatDate(member.invitation_expires_at?.slice(0, 10)) ?? 'soon'}`
    case 'expired':
      return 'Invite link expired'
    case 'revoked':
      return 'Invite link cancelled'
    default:
      return 'No invite link yet'
  }
}

/**
 * One person on the Participants page (spec §5.4 "Participant List"): avatar,
 * name, contact details when visible, role and whether they've joined, plus
 * the actions the viewer's role allows. `onAction(kind, member)` runs them
 * ('view' opens their details, 'edit' their edit form).
 * `contribution` (their initial-collection row, optional): collection status
 * and what they've contributed. `balance` (from get_event_balances,
 * optional): their share and net.
 */
export function MemberRow({ member, me, onAction, balance, contribution, currency = 'INR' }) {
  const actions = memberActions(me, member)
  const state = joinState(member)
  const note = inviteNote(member, canManageMembers(me.role))
  const isSelf = member.id === me.id
  const contact = [member.phone, member.email].filter(Boolean)

  const status = contribution ? COLLECTION_STATUS[collectionStatus(contribution)] : null
  const items = [
    { key: 'view', label: 'View details', icon: Eye, onSelect: () => onAction('view', member) },
    canEditMember(me, member) && {
      key: 'edit',
      label: 'Edit details',
      icon: Pencil,
      onSelect: () => onAction('edit', member),
    },
    actions.createInvite && {
      key: 'invite',
      label: member.invitation_status === 'pending' ? 'Get a new invite link' : 'Create invite link',
      icon: Link2,
      onSelect: () => onAction('invite', member),
    },
    actions.revokeInvite && {
      key: 'revoke',
      label: 'Cancel invite link',
      icon: Link2Off,
      onSelect: () => onAction('revoke', member),
    },
    actions.makeAdmin && {
      key: 'admin',
      label: 'Make admin',
      icon: ShieldCheck,
      onSelect: () => onAction('makeAdmin', member),
    },
    actions.makeParticipant && {
      key: 'participant',
      label: 'Make participant',
      icon: ShieldMinus,
      onSelect: () => onAction('makeParticipant', member),
    },
    actions.makeOrganizer && {
      key: 'organizer',
      label: 'Make organizer',
      icon: Crown,
      onSelect: () => onAction('makeOrganizer', member),
    },
    actions.remove && {
      key: 'remove',
      label: 'Remove from event',
      icon: UserMinus,
      tone: 'danger',
      onSelect: () => onAction('remove', member),
    },
    actions.leave && {
      key: 'leave',
      label: 'Leave event',
      icon: LogOut,
      tone: 'danger',
      onSelect: () => onAction('leave', member),
    },
  ].filter(Boolean)

  return (
    <li className="flex min-w-0 items-start gap-3 rounded-xl border border-line bg-card p-3 sm:items-center sm:p-4">
      <Avatar name={member.display_name} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <button
            type="button"
            onClick={() => onAction('view', member)}
            className="min-w-0 text-left font-medium break-words text-ink hover:underline focus-visible:underline"
          >
            {member.display_name}
            {isSelf && <span className="font-normal text-ink-muted"> (you)</span>}
          </button>
          <StatusBadge kind="role" status={member.role} />
          <Badge tone={state.tone}>{state.label}</Badge>
        </div>
        {contact.length > 0 && (
          <p className="mt-1 flex min-w-0 flex-wrap gap-x-4 gap-y-0.5 text-sm text-ink-muted">
            {member.phone && (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="size-3.5 shrink-0" aria-hidden="true" />
                {member.phone}
              </span>
            )}
            {member.email && (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-all">{member.email}</span>
              </span>
            )}
          </p>
        )}
        {note && <p className="mt-1 text-xs text-ink-muted">{note}</p>}
        {(status || balance) && (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
            {status && <Badge tone={status.tone}>Collection: {status.label}</Badge>}
            {contribution && (
              <span>
                Contributed <span className="tabular-nums">{formatMoney(contribution.receivedPaise, currency)}</span>
              </span>
            )}
            {balance && (
              <span>
                Share <span className="tabular-nums">{formatMoney(balance.sharePaise, currency)}</span>
              </span>
            )}
            {balance && <BalanceAmount paise={balance.netPaise} currency={currency} showLabel className="text-xs" />}
          </p>
        )}
      </div>
      {items.length > 0 && (
        <Menu
          triggerLabel={`Actions for ${member.display_name}`}
          trigger={<MoreVertical className="size-5 text-ink-muted" aria-hidden="true" />}
          items={items}
        />
      )}
    </li>
  )
}
