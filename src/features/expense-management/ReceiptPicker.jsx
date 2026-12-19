import { FileText, Paperclip, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Button } from '@/components/common/Button'
import { RECEIPT_MIME_TYPES, RECEIPTS_PER_EXPENSE } from '@/config/constants'
import { validateReceiptFile } from '@/services/expense.service'
import { formatFileSize } from '@/utils/files'

/**
 * Picks receipts to upload (spec §6.7): JPG, PNG or PDF up to 5 MB each, at
 * most 5 per expense including the ones already saved. Controlled: `files`
 * and `onChange(files)`.
 */
export function ReceiptPicker({ files, onChange, existingCount = 0, disabled = false, label = 'Receipts' }) {
  const id = useId()
  const inputRef = useRef(null)
  const [error, setError] = useState(null)
  const room = RECEIPTS_PER_EXPENSE - existingCount - files.length

  function pick(list) {
    const picked = Array.from(list ?? [])
    const problems = picked.map(validateReceiptFile).filter(Boolean)
    const valid = picked.filter((file) => !validateReceiptFile(file))
    const kept = valid.slice(0, Math.max(room, 0))
    if (valid.length > kept.length) problems.push(`An expense can have up to ${RECEIPTS_PER_EXPENSE} receipts.`)
    setError(problems.length ? problems.join(' ') : null)
    if (kept.length) onChange([...files, ...kept])
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-ink">{label}</p>
          <p id={`${id}-hint`} className="text-xs text-ink-muted">
            Optional. JPG, PNG or PDF, up to 5 MB each.
          </p>
        </div>
        <input
          ref={inputRef}
          id={id}
          type="file"
          multiple
          accept={RECEIPT_MIME_TYPES.join(',')}
          className="sr-only"
          disabled={disabled || room <= 0}
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            pick(event.target.files)
            event.target.value = ''
          }}
        />
        <Button
          variant="secondary"
          size="sm"
          icon={Paperclip}
          disabled={disabled || room <= 0}
          onClick={() => inputRef.current?.click()}
        >
          Attach receipt
        </Button>
      </div>
      {files.length > 0 && (
        <ul className="space-y-2" aria-label="Receipts to upload">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center gap-3 rounded-lg border border-line px-3 py-2"
            >
              <FileText className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{file.name}</span>
              <span className="text-xs text-ink-muted">{formatFileSize(file.size)}</span>
              <button
                type="button"
                className="rounded p-1 text-ink-muted hover:bg-canvas hover:text-ink disabled:opacity-50"
                aria-label={`Don't attach ${file.name}`}
                disabled={disabled}
                onClick={() => onChange(files.filter((_, i) => i !== index))}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-sm text-pay">
          {error}
        </p>
      )}
    </div>
  )
}
