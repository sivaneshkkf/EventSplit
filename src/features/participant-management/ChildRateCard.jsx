import { Baby } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { RateField } from '@/components/forms/RateField'
import { ChildShares } from '@/features/expense-management/ChildShares'
import { useExpenses } from '@/hooks/useExpenses'
import { useRoster, useSetEventChildRate } from '@/hooks/useMembers'
import { DEFAULT_CHILD_RATE, rateError } from '@/utils/childRates'
import { getErrorMessage } from '@/utils/errors'

function RateForm({ saved, locked, status, pending, onSave }) {
  const [rate, setRate] = useState(saved)
  const [error, setError] = useState(null)

  function submit(e) {
    e.preventDefault()
    const problem = rateError(rate)
    setError(problem)
    if (!problem) onSave(Number(rate))
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <RateField
        label="Children pay"
        value={rate}
        error={error}
        disabled={locked || pending}
        hint={
          locked
            ? `This event is ${status}, so the rate can’t be changed.`
            : 'Expenses already saved keep their shares. You’re asked before any of them changes.'
        }
        onChange={(next) => {
          setRate(next)
          setError(null)
        }}
      />
      <div className="flex justify-end">
        <Button type="submit" loading={pending} disabled={locked || String(rate) === String(saved)}>
          Save children’s rate
        </Button>
      </div>
    </form>
  )
}

/**
 * Event settings → what a child pays, for every child without a rate of their
 * own. Organizer only. Saved expenses are asked about afterwards.
 */
export function ChildRateCard({ membership }) {
  const { event } = membership
  const saved = event.child_rate ?? DEFAULT_CHILD_RATE
  const save = useSetEventChildRate(event.id)
  const roster = useRoster(event.id)
  const expenses = useExpenses(event.id)
  const [changed, setChanged] = useState(null)

  function onSave(rate) {
    save.mutate(rate, {
      onSuccess: () => {
        toast.success('Children’s rate saved.')
        const following = (roster.data ?? []).filter((m) => m.is_child && m.child_rate === null)
        if (following.length) setChanged(following.map((m) => ({ id: m.id, before: saved })))
      },
      onError: (error) => toast.error(getErrorMessage(error)),
    })
  }

  return (
    <Card>
      <CardHeader
        icon={Baby}
        title="Children"
        description="What a child pays compared with an adult, in the collection and in new expenses. Mark who is a child on the Participants page, where one child can also have a different rate."
      />
      <RateForm
        key={saved}
        saved={saved}
        locked={['completed', 'cancelled', 'archived'].includes(event.status)}
        status={event.status}
        pending={save.isPending}
        onSave={onSave}
      />
      <ChildShares
        card={false}
        membership={membership}
        roster={roster.data}
        expenses={expenses.data}
        changed={changed}
        onReviewed={() => setChanged(null)}
      />
    </Card>
  )
}
