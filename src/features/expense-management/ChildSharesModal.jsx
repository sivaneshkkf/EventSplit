import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { Modal } from '@/components/modals/Modal'
import { useResplitExpenses } from '@/hooks/useExpenses'
import { formatDate } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { formatMoney, toPaise } from '@/utils/money'
import { ExpensePickRow } from './ExpensePickRow'
import { valuesWithWeights } from './shareWeights'

const NAMED = 3 // people shown by name on one expense

/**
 * The question before saved expenses follow the children's rates: which ones,
 * and what each share becomes. Expenses with weights chosen by hand start
 * unticked. Each is saved with the version shown here, so a newer edit is
 * never overwritten; one that fails stays listed.
 *
 * `options` and `others` come from childShareOptions. `onKeep` follows "Keep
 * as they are", and saving (what was left unticked is kept).
 */
export function ChildSharesModal({ membership, roster, options, others, onKeep, onClose }) {
  const { currency } = membership.event
  const save = useResplitExpenses()
  const [which, setWhich] = useState(() => new Set(options.filter((o) => o.usual).map((o) => o.expense.id)))
  const chosen = options.filter((o) => which.has(o.expense.id))
  const money = (paise) => formatMoney(paise, currency)
  const part = ({ paise, exact }) => `${exact ? '' : 'about '}${money(paise)}`
  const count = (n) => `${n} ${n === 1 ? 'expense' : 'expenses'}`

  function toggle(id, on) {
    setWhich((now) => {
      const next = new Set(now)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }

  async function submit() {
    const { saved, failed } = await save.mutateAsync(
      chosen.map(({ expense, weights }) => ({ expense, values: valuesWithWeights(expense, roster, weights) })),
    )
    if (saved) toast.success(`Shares updated in ${count(saved)}.`)
    if (failed.length) toast.error(`“${failed[0].expense.title}” wasn't changed: ${getErrorMessage(failed[0].error)}`)
    else {
      onKeep()
      onClose()
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      dismissible={!save.isPending}
      title="Update saved expenses?"
      description="These were split before. Tick the ones to split again at the new rates; the totals stay the same."
      footer={
        <>
          <Button
            variant="secondary"
            disabled={save.isPending}
            onClick={() => {
              onKeep()
              onClose()
            }}
          >
            Keep as they are
          </Button>
          <Button onClick={submit} loading={save.isPending} disabled={!chosen.length}>
            {chosen.length ? `Update ${count(chosen.length)}` : 'Update expenses'}
          </Button>
        </>
      }
    >
      <ul
        aria-label="Expenses to split again"
        className="divide-y divide-line overflow-hidden rounded-xl border border-line"
      >
        {options.map(({ expense, usual, people, adult }) => (
          <ExpensePickRow
            key={expense.id}
            label={expense.title}
            title={`${expense.title} · ${money(toPaise(expense.amount))}`}
            checked={which.has(expense.id)}
            onChange={(on) => toggle(expense.id, on)}
            disabled={save.isPending}
          >
            <span className="block text-xs text-ink-muted">
              {formatDate(expense.expense_date)}
              {expense.status === 'pending' && ' · waiting for approval'}
              {!usual && ' · has weights chosen by hand'}
            </span>
            <span className="mt-1 block space-y-0.5 text-xs text-ink tabular-nums">
              {people.slice(0, NAMED).map(({ member, before, after }) => (
                <span key={member.id} className="block break-words">
                  {member.display_name}: {money(before)} →{' '}
                  <strong className="font-semibold">{after ? money(after) : 'free'}</strong>
                </span>
              ))}
              {people.length > NAMED && <span className="block">and {people.length - NAMED} more</span>}
              {adult && (
                <span className="block text-ink-muted">
                  Each adult: {part(adult.before)} → {part(adult.after)}
                </span>
              )}
            </span>
          </ExpensePickRow>
        ))}
      </ul>
      {others > 0 && (
        <p className="mt-2 text-xs text-ink-muted">
          {count(others)} with custom amounts or percentages {others === 1 ? 'isn’t' : 'aren’t'} listed. Change{' '}
          {others === 1 ? 'it' : 'those'} on Split → Expense splits.
        </p>
      )}
    </Modal>
  )
}
