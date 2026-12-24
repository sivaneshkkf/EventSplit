import { useState } from 'react'
import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { SwitchField } from '@/components/forms/SwitchField'
import { TextareaField } from '@/components/forms/TextareaField'
import { parsePeopleLines } from '../peopleRules'
import { PersonForm } from '../PersonForm'

const MODES = [
  { value: 'one', label: 'One person' },
  { value: 'several', label: 'Several people' },
]

/** Several people in one go: one per line, "Name" or "Name, mobile". */
function SeveralForm({ id, offerSave, onSubmit }) {
  const [text, setText] = useState('')
  const [save, setSave] = useState(true)
  const [problems, setProblems] = useState([])

  function submit(event) {
    event.preventDefault()
    const { people, problems: found } = parsePeopleLines(text)
    if (!people.length) found.unshift('Enter at least one name.')
    setProblems(found)
    if (!found.length)
      onSubmit(people.map((person) => ({ ...person, id: crypto.randomUUID(), save: offerSave && save })))
  }

  return (
    <form id={id} onSubmit={submit} noValidate className="space-y-4">
      <TextareaField
        label="People"
        required
        rows={6}
        placeholder={'Priya Sharma\nArun, +91 98765 43210\nKumar'}
        hint="One person per line. Add a mobile number after a comma if you like."
        value={text}
        onChange={(event) => setText(event.target.value)}
        error={problems.length ? problems.join(' ') : undefined}
      />
      {offerSave && (
        <div className="rounded-lg border border-line p-4">
          <SwitchField
            label="Save for next time"
            description="Keeps them in your saved members, so you can add them to groups and other events."
            checked={save}
            onChange={(event) => setSave(event.target.checked)}
          />
        </div>
      )}
    </form>
  )
}

/**
 * "Add manually": one person's details, or a list of names. For a group the
 * form also takes a photo and notes; for an event it offers to save them.
 * The dialog's buttons submit it by `formId`. onSubmit(people, { again }).
 */
export function ManualSource({ formId, target, check, disabled, onSubmit }) {
  const [mode, setMode] = useState('one')
  const offerSave = target === 'event'
  return (
    <div className="space-y-4">
      <SegmentedControl label="How many" options={MODES} value={mode} onChange={setMode} />
      {mode === 'several' ? (
        <SeveralForm id={formId} offerSave={offerSave} onSubmit={(people) => onSubmit(people, {})} />
      ) : (
        <PersonForm
          id={formId}
          profile={!offerSave}
          offerSave={offerSave}
          check={check}
          disabled={disabled}
          onSubmit={(values, { photoFile, submitter }) =>
            onSubmit([{ ...values, id: crypto.randomUUID(), save: offerSave && values.save, photoFile }], {
              again: submitter === 'again',
            })
          }
        />
      )}
    </div>
  )
}
