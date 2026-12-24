import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { Checkbox } from '@/components/forms/Checkbox'
import { Modal } from '@/components/modals/Modal'
import { useAddPeopleToExpenses } from '@/hooks/useExpenses'
import { formatDate } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { formatMoney, toPaise } from '@/utils/money'
import { includableExpenses, includePreview, valuesWithPeople } from './leftOutRules'

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

function Row({ checked, onChange, disabled, label, title, children }) {
  return (
    <li>
      <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-canvas">
        <Checkbox label={label} checked={checked} onChange={onChange} disabled={disabled} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium break-words text-ink">{title}</span>
          {children}
        </span>
      </label>
    </li>
  )
}

/**
 * Adds people to expenses that were saved before they joined the event: who,
 * which expenses, and what each share becomes. The expenses everybody else
 * shares start ticked. Each expense is saved on its own with the version shown
 * here, so a newer edit is never overwritten; one that fails stays listed.
 */
export function IncludePeopleModal({ membership, people, roster, expenses, onClose }) {
  const { event } = membership
  const money = (paise) => formatMoney(paise, event.currency)
  const save = useAddPeopleToExpenses()
  const { options, others } = includableExpenses(membership, roster, expenses, people)
  const [who, setWho] = useState(() => new Set(people.map((m) => m.id)))
  const [which, setWhich] = useState(() => new Set(options.filter((o) => o.everyone).map((o) => o.expense.id)))

  const toggle = (set, id) => (on) =>
    set((current) => {
      const next = new Set(current)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  const addIds = people.filter((m) => who.has(m.id)).map((m) => m.id)
  const rows = options
    .map((o) => ({ ...o, preview: includePreview(o.expense, addIds) }))
    .filter((o) => !addIds.length || o.preview.added.length > 0)
  const chosen = rows.filter((o) => which.has(o.expense.id))
  // What each person gains; shown only when it is the same for everyone being added.
  const gains = addIds.map((id) =>
    chosen.reduce((sum, o) => sum + (o.preview.added.includes(id) ? o.preview.after.paise : 0), 0),
  )
  const sameGain = gains.every((g) => g === gains[0])
  const exact = chosen.every((o) => o.preview.after.exact)
  const ready = addIds.length > 0 && chosen.length > 0
  const each = (share) => `${share.exact ? '' : 'about '}${money(share.paise)}`

  async function submit() {
    const { saved, failed } = await save.mutateAsync(
      chosen.map(({ expense }) => ({ expense, values: valuesWithPeople(expense, roster, addIds) })),
    )
    if (saved) {
      toast.success(
        `${plural(addIds.length, 'person', 'people')} added to ${plural(saved, 'expense', 'expenses')}. Shares are updated.`,
      )
    }
    if (failed.length) toast.error(`“${failed[0].expense.title}” wasn't changed: ${getErrorMessage(failed[0].error)}`)
    else onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      dismissible={!save.isPending}
      title="Add people to expenses"
      description="Each expense is split again, equally, with them in it. The totals stay the same."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending} disabled={!ready}>
            {chosen.length ? `Add to ${plural(chosen.length, 'expense', 'expenses')}` : 'Add to expenses'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <section aria-labelledby="include-who">
          <h3 id="include-who" className="mb-2 text-sm font-semibold text-ink">
            Who
          </h3>
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
            {people.map((m) => (
              <Row
                key={m.id}
                label={m.display_name}
                title={m.display_name}
                checked={who.has(m.id)}
                onChange={toggle(setWho, m.id)}
                disabled={save.isPending}
              />
            ))}
          </ul>
        </section>

        <section aria-labelledby="include-which">
          <h3 id="include-which" className="mb-2 text-sm font-semibold text-ink">
            Which expenses
          </h3>
          {rows.length ? (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
              {rows.map(({ expense, everyone, preview }) => (
                <Row
                  key={expense.id}
                  label={expense.title}
                  title={`${expense.title} · ${money(toPaise(expense.amount))}`}
                  checked={which.has(expense.id)}
                  onChange={toggle(setWhich, expense.id)}
                  disabled={save.isPending}
                >
                  <span className="block text-xs text-ink-muted">
                    {formatDate(expense.expense_date)} · shared by{' '}
                    {everyone ? 'everyone else' : plural(preview.before.count, 'person', 'people')}
                    {expense.status === 'pending' && ' · waiting for approval'}
                  </span>
                  {which.has(expense.id) && preview.added.length > 0 && (
                    <span className="mt-0.5 block text-xs text-ink tabular-nums">
                      {preview.before.count} → {preview.after.count} people · {each(preview.before)} →{' '}
                      <strong className="font-semibold">{each(preview.after)}</strong> each
                    </span>
                  )}
                </Row>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">There are no equally split expenses to add them to.</p>
          )}
          {others > 0 && (
            <p className="mt-2 text-xs text-ink-muted">
              {plural(others, 'expense has', 'expenses have')} custom amounts, percentages or weights. Change{' '}
              {others === 1 ? 'it' : 'those'} on Split → Expense splits.
            </p>
          )}
        </section>

        {ready && sameGain && (
          <p className="rounded-xl bg-canvas p-3 text-sm text-ink" aria-live="polite">
            {addIds.length === 1 ? 'Adds to their share' : 'Adds to the share of each person ticked'}:{' '}
            <strong className="font-semibold tabular-nums">
              {exact ? '' : 'about '}
              {money(gains[0])}
            </strong>
            . Everyone already sharing pays a little less.
          </p>
        )}
      </div>
    </Modal>
  )
}
