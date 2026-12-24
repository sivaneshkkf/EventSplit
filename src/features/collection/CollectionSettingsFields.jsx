import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { TextField } from '@/components/forms/TextField'
import { formatMoney } from '@/utils/money'
import { expectedPreview } from './collectionRules'

/**
 * Initial collection settings (INITIAL_COLLECTION_SPEC §4), controlled:
 * value = { enabled, collectionType, defaultAmount, deadline }. `people` is how
 * many participants there are now (1 when creating: just you), for the
 * expected-total preview, and `childRates` the percentages of the children
 * among them. Nobody is ever marked as paid automatically.
 */
export function CollectionSettingsFields({
  value,
  onChange,
  errors = {},
  currency = 'INR',
  people = 1,
  childRates = [],
  disabled = false,
}) {
  const set = (patch) => onChange({ ...value, ...patch })
  const preview = expectedPreview(value.defaultAmount, people, childRates)

  return (
    <fieldset className="space-y-4" disabled={disabled}>
      <legend className="sr-only">Initial collection</legend>
      <label className="flex cursor-pointer items-start justify-between gap-4">
        <span className="min-w-0">
          <span className="block text-sm font-medium text-ink">Collect money up front</span>
          <span className="mt-0.5 block text-sm text-ink-muted">
            Ask everyone for an advance contribution. It forms the event fund, which can pay for expenses.
          </span>
        </span>
        <input
          type="checkbox"
          className="mt-1 size-5 shrink-0 accent-brand-strong"
          checked={value.enabled}
          onChange={(e) => set({ enabled: e.target.checked })}
          aria-label="Enable initial collection"
        />
      </label>

      {value.enabled && (
        <div className="space-y-4 rounded-lg border border-line p-4">
          <SegmentedControl
            label="Amount per participant"
            value={value.collectionType}
            onChange={(collectionType) => set({ collectionType })}
            options={[
              { value: 'fixed', label: 'Same for everyone' },
              { value: 'custom', label: 'Custom per person' },
            ]}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={`${value.collectionType === 'custom' ? 'Default contribution' : 'Contribution per participant'} (${currency})`}
              required
              inputMode="decimal"
              autoComplete="off"
              placeholder="2000"
              value={value.defaultAmount}
              onChange={(e) => set({ defaultAmount: e.target.value })}
              error={errors.defaultAmount}
              hint={
                value.collectionType === 'custom'
                  ? 'Everyone starts here; change individual amounts on the Collection tab.'
                  : undefined
              }
            />
            <TextField
              label="Collection deadline"
              type="date"
              value={value.deadline ?? ''}
              onChange={(e) => set({ deadline: e.target.value })}
              error={errors.deadline}
            />
          </div>
          <p className="text-sm text-ink" aria-live="polite">
            Expected collection:{' '}
            <strong className="tabular-nums">{preview === null ? '—' : formatMoney(preview, currency)}</strong>
            <span className="text-ink-muted">
              {' '}
              ({people} {people === 1 ? 'participant' : 'participants'}
              {childRates.length > 0
                ? `, ${childRates.length === 1 ? '1 child' : `${childRates.length} children`} at a lower rate`
                : preview !== null && people > 0
                  ? ` × ${formatMoney(preview / people, currency)}`
                  : ''}
              ). It grows as people join.
            </span>
          </p>
        </div>
      )}
    </fieldset>
  )
}
