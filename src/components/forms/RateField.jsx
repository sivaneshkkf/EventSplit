import { useState } from 'react'
import { rateText } from '@/utils/childRates'
import { SelectField } from './SelectField'
import { TextField } from './TextField'

const PRESETS = [
  { value: '0', label: 'Free (0%)' },
  { value: '25', label: 'A quarter (25%)' },
  { value: '50', label: 'Half (50%)' },
  { value: '75', label: 'Three quarters (75%)' },
  { value: '100', label: 'Full (100%)' },
  { value: 'other', label: 'Another percentage…' },
]

/**
 * What a child pays, as a percentage of an adult's part. `value` is a number
 * or what is being typed; null follows the event's rate, offered only when
 * `eventRate` is given.
 */
export function RateField({ label, value, onChange, eventRate, error, hint, disabled }) {
  const text = value === null || value === undefined ? '' : String(value)
  const [other, setOther] = useState(() => text !== '' && !PRESETS.some((p) => p.value === text))
  const withEvent = eventRate !== undefined
  const options = withEvent ? [{ value: '', label: `This event’s rate (${rateText(eventRate)})` }, ...PRESETS] : PRESETS

  return (
    <div className="space-y-3">
      <SelectField
        label={label}
        options={options}
        value={other ? 'other' : text}
        disabled={disabled}
        hint={other ? undefined : hint}
        error={other ? undefined : error}
        onChange={(e) => {
          const next = e.target.value
          setOther(next === 'other')
          if (next === 'other') onChange(text)
          else onChange(next === '' ? null : Number(next))
        }}
      />
      {other && (
        <TextField
          label="Percentage of an adult’s part"
          inputMode="numeric"
          autoComplete="off"
          maxLength={3}
          placeholder="40"
          value={text}
          disabled={disabled}
          hint={hint}
          error={error}
          onChange={(e) => onChange(e.target.value)}
          endAdornment={<span className="pr-3 text-sm text-ink-muted">%</span>}
        />
      )}
    </div>
  )
}
