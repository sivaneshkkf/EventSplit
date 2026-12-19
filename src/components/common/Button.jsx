import { Link } from 'react-router'
import { buttonClasses } from './buttonStyles'
import { Spinner } from './Spinner'

/**
 * Buttons are disabled while `loading`, which blocks duplicate submissions
 * (spec §22).
 */
export function Button({
  variant,
  size,
  fullWidth,
  loading = false,
  disabled,
  icon: Icon,
  className,
  children,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...props}
    >
      {loading ? <Spinner className="size-4" /> : Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
      {children}
    </button>
  )
}

/** A router link that looks like a button. */
export function ButtonLink({ variant, size, fullWidth, icon: Icon, className, children, ...props }) {
  return (
    <Link className={buttonClasses({ variant, size, fullWidth, className })} {...props}>
      {Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
      {children}
    </Link>
  )
}
