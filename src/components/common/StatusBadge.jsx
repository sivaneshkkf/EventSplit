import { ROLE_LABELS } from '@/config/constants'
import { Badge } from './Badge'

/**
 * Status colours follow the design-system suggestion (references/design-system.md).
 * The label always carries the meaning, so colour is never the only signal.
 */
const STATUS_TONES = {
  expense: { pending: 'pending', approved: 'receive', rejected: 'pay', voided: 'muted' },
  settlement: { pending: 'pending', confirmed: 'receive', rejected: 'pay', cancelled: 'muted' },
  event: {
    draft: 'muted',
    upcoming: 'brand',
    active: 'receive',
    completed: 'ink',
    cancelled: 'pay',
    archived: 'muted',
  },
  member: { invited: 'pending', active: 'receive', left: 'muted', removed: 'muted' },
  invitation: { pending: 'pending', accepted: 'receive', expired: 'muted', revoked: 'pay' },
  role: { organizer: 'accent', admin: 'brand', participant: 'muted' },
}

function toLabel(kind, status) {
  if (kind === 'role') return ROLE_LABELS[status] ?? status
  const text = String(status ?? '').replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function StatusBadge({ kind, status, className }) {
  const tone = STATUS_TONES[kind]?.[status] ?? 'muted'
  const struck = kind === 'expense' && status === 'voided'
  return (
    <Badge tone={tone} className={className}>
      <span className={struck ? 'line-through' : undefined}>{toLabel(kind, status)}</span>
    </Badge>
  )
}
