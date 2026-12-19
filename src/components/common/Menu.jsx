import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { cn } from '@/utils/cn'

/**
 * A small dropdown menu (profile menu, row actions). Closes on outside
 * click, Escape and item selection. Items are links (`to`) or actions
 * (`onSelect`). `placement="top"` opens it upwards (e.g. at the foot of a sidebar).
 */
export function Menu({
  trigger,
  triggerLabel,
  items,
  align = 'right',
  placement = 'bottom',
  className,
  triggerClassName,
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const buttonRef = useRef(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return undefined
    function onPointerDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const itemClass =
    'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-ink hover:bg-canvas focus-visible:bg-canvas'

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={triggerLabel}
        onClick={() => setOpen((value) => !value)}
        className={cn('flex min-h-11 items-center gap-2 rounded-lg px-1.5 hover:bg-canvas', triggerClassName)}
      >
        {trigger}
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          className={cn(
            'absolute z-40 w-56 rounded-xl border border-line bg-card p-1.5 shadow-sm',
            placement === 'top' ? 'bottom-full mb-2' : 'mt-2',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {items.map(({ key, label, icon: Icon, to, onSelect, tone }) => {
            const content = (
              <>
                {Icon && <Icon className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />}
                <span className={tone === 'danger' ? 'text-pay' : undefined}>{label}</span>
              </>
            )
            return to ? (
              <Link key={key} to={to} role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
                {content}
              </Link>
            ) : (
              <button
                key={key}
                type="button"
                role="menuitem"
                className={itemClass}
                onClick={() => {
                  setOpen(false)
                  onSelect?.()
                }}
              >
                {content}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
