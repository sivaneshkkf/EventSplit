import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { RateField } from '@/components/forms/RateField'
import { DEFAULT_CHILD_RATE, paiseAtRate } from '@/utils/childRates'
import { formatMoney } from '@/utils/money'
import { childValueError } from './childRules'

const KINDS = [
  { value: 'adult', label: 'Adult' },
  { value: 'child', label: 'Child' },
]

/**
 * Adult or child, and what the child pays. `value`: { isChild, childRate }
 * (null: the event's rate). Only the organizer sets a rate for one child
 * (`canSetRate`). `contribution` (their collection row, if any) and
 * `defaultPaise` (an adult's contribution) explain what it does to the collection.
 */
export function ChildFields({
  value,
  onChange,
  eventRate = DEFAULT_CHILD_RATE,
  canSetRate = true,
  error,
  defaultPaise,
  contribution,
  currency = 'INR',
  disabled = false,
}) {
  const money = (paise) => formatMoney(paise, currency)
  const rate = childValueError(value) ? null : Number(value.childRate ?? eventRate)
  const duePaise = rate === null || !defaultPaise ? null : paiseAtRate(defaultPaise, rate)
  const extraPaise = duePaise === null ? 0 : (contribution?.receivedPaise ?? 0) - duePaise

  return (
    <div className="space-y-3">
      <div>
        {/* The control says the same to screen readers. */}
        <p className="mb-1.5 text-sm font-medium text-ink" aria-hidden="true">
          Adult or child
        </p>
        <SegmentedControl
          label="Adult or child"
          options={KINDS}
          value={value.isChild ? 'child' : 'adult'}
          disabled={disabled}
          onChange={(kind) => onChange({ ...value, isChild: kind === 'child' })}
        />
      </div>
      {value.isChild && (
        <>
          {canSetRate && (
            <RateField
              label="What this child pays"
              eventRate={eventRate}
              value={value.childRate}
              error={error}
              disabled={disabled}
              onChange={(childRate) => onChange({ ...value, childRate })}
            />
          )}
          {rate !== null && (
            <p className="text-sm text-ink-muted" aria-live="polite">
              {rate === 0 ? 'New expenses leave them out.' : `They count as ${rate}% of an adult in new expenses.`}{' '}
              {contribution?.isCustom
                ? `Their collection stays at the ${money(contribution.expectedPaise)} set for them.`
                : duePaise !== null && (
                    <>
                      Collection: <strong className="font-semibold text-ink tabular-nums">{money(duePaise)}</strong>.
                    </>
                  )}
              {!contribution?.isCustom &&
                extraPaise > 0 &&
                ` They already paid ${money(contribution.receivedPaise)}; the extra ${money(extraPaise)} is settled at the end.`}
            </p>
          )}
        </>
      )}
    </div>
  )
}
