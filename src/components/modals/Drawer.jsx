import { X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { cn } from '@/utils/cn'

/**
 * A panel that slides in from the left (the event workspace's menu on
 * phones). Built on the native <dialog>, like Modal: focus is trapped while
 * open, and Escape, the close button and a backdrop tap all call `onClose`.
 */
export function Drawer({ open, onClose, label, children, className }) {
  const dialogRef = useRef(null)
  const titleId = useId()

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

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose()
      }}
      className={cn(
        'fixed inset-y-0 right-auto left-0 m-0 h-dvh max-h-dvh w-80 max-w-[85vw] overflow-hidden border-r border-line bg-card p-0 text-ink shadow-lg',
        'animate-[drawer-in_240ms_var(--ease-out-soft)]',
        className,
      )}
    >
      {open && (
        <div className="relative flex h-full flex-col">
          <h2 id={titleId} className="sr-only">
            {label}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="absolute top-3 right-2 z-10 flex size-10 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
          {children}
        </div>
      )}
    </dialog>
  )
}
