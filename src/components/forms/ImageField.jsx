import { ImagePlus, Trash2 } from 'lucide-react'
import { useEffect, useId, useMemo, useRef } from 'react'
import { Button } from '@/components/common/Button'
import { Field } from './Field'

/**
 * Optional image picker with a preview. Controlled: `file` is the newly
 * picked File (or null), `currentUrl` shows the saved image when no new file
 * is picked. The parent validates the file and passes `error`.
 */
export function ImageField({
  label,
  hint,
  error,
  file,
  currentUrl,
  accept = 'image/jpeg,image/png,image/webp',
  onChange,
  onRemove,
  disabled = false,
  className,
}) {
  const id = useId()
  const inputRef = useRef(null)
  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const shown = previewUrl ?? currentUrl

  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex aspect-[16/7] w-full items-center justify-center overflow-hidden rounded-lg border border-dashed border-line bg-canvas sm:w-56">
          {shown ? (
            <img src={shown} alt="Selected cover preview" className="size-full object-cover" />
          ) : (
            <ImagePlus className="size-7 text-ink-muted" aria-hidden="true" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            id={id}
            type="file"
            accept={accept}
            className="sr-only"
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
            onChange={(event) => {
              const picked = event.target.files?.[0] ?? null
              // Reset so picking the same file again still fires a change.
              event.target.value = ''
              if (picked) onChange(picked)
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            icon={ImagePlus}
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            {shown ? 'Change image' : 'Choose image'}
          </Button>
          {shown && onRemove && (
            <Button variant="ghost" size="sm" icon={Trash2} disabled={disabled} onClick={onRemove}>
              Remove
            </Button>
          )}
        </div>
      </div>
    </Field>
  )
}
