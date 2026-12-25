import { Button } from '@/components/common/Button'
import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { controlClasses } from '@/components/forms/fieldStyles'
import { FUND_PAYER_ID } from '@/config/constants'
import { childLabel } from '@/utils/childRates'
import { cn } from '@/utils/cn'
import { formatMoney } from '@/utils/money'
import { previewSplit } from '@/validations/expense.schemas'

const SPLIT_OPTIONS = [
  { value: 'equal', label: 'Equally' },
  { value: 'custom', label: 'Amounts' },
  { value: 'percentage', label: 'Percent' },
  { value: 'weighted', label: 'Weights' },
]

const SPLIT_INPUTS = {
  custom: { key: 'amount', label: 'Amount', placeholder: '0.00', inputMode: 'decimal' },
  percentage: { key: 'percent', label: 'Percent', placeholder: '0', inputMode: 'decimal', suffix: '%' },
  weighted: { key: 'weight', label: 'Weight', placeholder: '1', inputMode: 'decimal' },
}

const rootError = (error) => error?.root?.message ?? error?.message
/** The first per-row message in a field-array error (e.g. shareRows.2.percent). */
const firstRowError = (error) =>
  Array.isArray(error)
    ? error.flatMap((row) => Object.values(row ?? {})).find((field) => field?.message)?.message
    : undefined

/**
 * Who shares an expense and how (spec §7): equally, by amounts, percentages
 * or weights, with each person's share previewed live by the money engine.
 * Lives on the Split Management screen. Works on an expense form (react-hook-
 * form over expenseSchema): `values` are the watched values.
 */
export function SplitFields({ values, register, setValue, errors, candidates, currency, isSubmitted }) {
  const { shares, error: splitError } = previewSplit(values)
  const money = (paise) => formatMoney(paise, currency)
  const nameOf = (memberId) =>
    memberId === FUND_PAYER_ID ? 'Event fund' : (candidates.find((m) => m.id === memberId)?.display_name ?? 'Someone')
  const statusSuffix = (m) => (['left', 'removed'].includes(m.status) ? ` (${m.status})` : '')
  const revalidate = isSubmitted ? { shouldValidate: true } : {}
  const setAllSelected = (selected) =>
    values.shareRows.forEach((_, index) =>
      setValue(`shareRows.${index}.selected`, selected, { shouldDirty: true, ...revalidate }),
    )
  const selectedCount = values.shareRows.filter((row) => row.selected).length
  const input = SPLIT_INPUTS[values.splitType]

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">Only the people selected share this expense.</p>
        <div className="flex shrink-0 gap-1">
          <Button variant="ghost" size="sm" onClick={() => setAllSelected(true)}>
            All
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setAllSelected(false)}>
            None
          </Button>
        </div>
      </div>
      <SegmentedControl
        label="How to split"
        value={values.splitType}
        onChange={(type) => setValue('splitType', type, { shouldDirty: true, ...revalidate })}
        options={SPLIT_OPTIONS}
        className="mb-4"
      />
      {values.splitType !== 'weighted' && candidates.some((m) => m.is_child) && (
        <p className="mb-3 text-sm text-ink-muted">To let children pay their rate, choose Weights.</p>
      )}
      {values.splitType === 'weighted' && (
        <p className="mb-3 text-sm text-ink-muted">1 is a full part, 0.5 is half of one.</p>
      )}
      <ul className="divide-y divide-line rounded-lg border border-line" aria-label="People sharing this expense">
        {values.shareRows.map((row, index) => {
          const rowError = errors.shareRows?.[index]?.[input?.key]
          const member = candidates.find((m) => m.id === row.memberId) ?? {}
          return (
            <li key={row.memberId} className="flex items-center gap-2 px-3 py-2 sm:gap-3">
              <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-brand-strong"
                  {...register(`shareRows.${index}.selected`)}
                />
                <span className={cn('min-w-0 text-sm', row.selected ? 'text-ink' : 'text-ink-muted')}>
                  <span className="block truncate">
                    {nameOf(row.memberId)}
                    {statusSuffix(member)}
                  </span>
                  {member.is_child && <span className="block text-xs text-ink-muted">{childLabel(member)}</span>}
                </span>
              </label>
              {input && row.selected && (
                <div
                  className={cn('flex shrink-0 items-center gap-1', values.splitType === 'custom' ? 'w-28' : 'w-24')}
                >
                  <input
                    inputMode={input.inputMode}
                    placeholder={input.placeholder}
                    autoComplete="off"
                    aria-label={`${input.label} for ${nameOf(row.memberId)}`}
                    aria-invalid={rowError ? true : undefined}
                    title={rowError?.message}
                    className={controlClasses(Boolean(rowError), 'min-w-0 px-2 text-right')}
                    {...register(`shareRows.${index}.${input.key}`)}
                  />
                  {input.suffix && <span className="text-sm text-ink-muted">{input.suffix}</span>}
                </div>
              )}
              {/* With amounts, the share is what was just typed: phones leave it out for the name. */}
              <span
                className={cn(
                  'w-20 shrink-0 text-right text-sm font-medium text-ink tabular-nums sm:w-24',
                  values.splitType === 'custom' && 'max-sm:hidden',
                )}
                aria-label={`Share of ${nameOf(row.memberId)}`}
              >
                {row.selected && shares[row.memberId] !== undefined ? money(shares[row.memberId]) : '—'}
              </span>
            </li>
          )
        })}
      </ul>
      <div className="mt-3 space-y-1" aria-live="polite">
        <p className="text-sm text-ink-muted">
          {selectedCount} of {values.shareRows.length} selected
        </p>
        {firstRowError(errors.shareRows) && (
          <p className="text-sm text-pay">Check the highlighted values. {firstRowError(errors.shareRows)}</p>
        )}
        {rootError(errors.shareRows) ? (
          <p className="text-sm text-pay">{rootError(errors.shareRows)}</p>
        ) : (
          splitError && values.amount && <p className="text-sm text-ink-muted">{splitError}</p>
        )}
      </div>
    </div>
  )
}
