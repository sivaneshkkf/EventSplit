import { X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { cn } from '@/utils/cn'

/**
 * Modal built on the native <dialog> element, which gives focus trapping,
 * Escape-to-close and a backdrop for free. On phones it renders as a bottom
 * sheet (design system: "sheet-style modals and menus"); from `sm` up it is a
 * centred dialog. It slides up (phones) or rises in (larger screens) as it
 * opens. The parent owns `open`; Escape, the close button and a backdrop
 * click all call `onClose`.
 */
export function Modal({ open, onClose, title, description, children, footer, size = 'md', dismissible = true }) {
  const dialogRef = useRef(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close()
      else dialog.removeAttribute('open')
    }
  }, [open])

  function requestClose() {
    if (dismissible) onClose?.()
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault()
        requestClose()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) requestClose()
      }}
      className={cn(
        'fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-full overflow-hidden bg-card p-0 text-ink shadow-lg',
        'max-h-[90dvh] rounded-t-2xl border border-line',
        'animate-sheet-up sm:inset-0 sm:m-auto sm:h-fit sm:animate-pop-in sm:rounded-2xl',
        size === 'sm' && 'sm:max-w-sm',
        size === 'md' && 'sm:max-w-lg',
        size === 'lg' && 'sm:max-w-2xl',
      )}
    >
      {open && (
        <div className="flex max-h-[calc(90dvh-2px)] flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h2 id={titleId} className="text-base font-semibold text-ink">
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="mt-0.5 text-sm text-ink-muted">
                  {description}
                </p>
              )}
            </div>
            {dismissible && (
              <button
                type="button"
                onClick={requestClose}
                aria-label="Close"
                className="-mt-1 -mr-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && (
            <div className="flex flex-col-reverse gap-2 border-t border-line px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  )
}
