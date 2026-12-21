import {
  Crown,
  Eye,
  Link2,
  Link2Off,
  LogOut,
  MoreVertical,
  Pencil,
  ShieldCheck,
  ShieldMinus,
  UserMinus,
} from 'lucide-react'
import { Menu } from '@/components/common/Menu'
import { canEditMember, memberActions } from './memberRules'

/**
 * The "⋯" menu for one person: view and edit details, invite links, roles,
 * removing them or leaving, as the viewer's role allows.
 * `onAction(kind, member)` runs them ('view', 'edit', 'invite', 'revoke',
 * 'makeAdmin', 'makeParticipant', 'makeOrganizer', 'remove', 'leave').
 */
export function MemberActionsMenu({ member, me, onAction }) {
  const actions = memberActions(me, member)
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
    <Menu
      floating
      triggerLabel={`Actions for ${member.display_name}`}
      trigger={<MoreVertical className="size-5 text-ink-muted" aria-hidden="true" />}
      items={items}
    />
  )
}
