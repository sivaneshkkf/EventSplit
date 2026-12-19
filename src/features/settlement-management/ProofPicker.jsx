import { FileText, Paperclip, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Button } from '@/components/common/Button'
import { validateProofFile } from '@/services/settlement.service'
import { formatFileSize } from '@/utils/files'

/** One optional proof file (screenshot or PDF), checked before upload. */
export function ProofPicker({ file, onChange, disabled = false, label = 'Proof of payment' }) {
  const id = useId()
  const input = useRef(null)
  const [error, setError] = useState(null)

  function pick(event) {
    const picked = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!picked) return
    const message = validateProofFile(picked)
    setError(message)
    if (!message) onChange(picked)
  }

  return (
    <div className="space-y-1.5">
      <p id={`${id}-label`} className="text-sm font-medium text-ink">
        {label} <span className="font-normal text-ink-muted">(optional)</span>
      </p>
      {file ? (
        <div className="flex items-center gap-3 rounded-lg border border-line p-2">
          <FileText className="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-ink">{file.name}</p>
            <p className="text-xs text-ink-muted">{formatFileSize(file.size)}</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            icon={X}
            onClick={() => onChange(null)}
            disabled={disabled}
            aria-label={`Remove ${file.name}`}
          />
        </div>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          icon={Paperclip}
          onClick={() => input.current?.click()}
          disabled={disabled}
        >
          Attach a screenshot or PDF
        </Button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-labelledby={`${id}-label`}
        onChange={pick}
      />
      <p className={error ? 'text-sm text-pay' : 'text-xs text-ink-muted'} role={error ? 'alert' : undefined}>
        {error ?? 'JPG, PNG or PDF, up to 5 MB. Members of the event can see it.'}
      </p>
    </div>
  )
}
