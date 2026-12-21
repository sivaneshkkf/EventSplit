import { Link } from 'react-router'
import { cn } from '@/utils/cn'

/**
 * A large tappable action: an icon in a soft circle and a short label.
 * `layout="row"` puts the icon beside the label once the tile is wide
 * enough (and above it on narrow phones); `layout="stack"` always puts it
 * above. `primary` is the sun yellow tile for the main action. Renders a
 * link with `to`, otherwise a button.
 */
export function ActionTile({ icon: Icon, label, to, onClick, primary = false, layout = 'row', className, ...props }) {
  const classes = cn(
    '@container group flex min-h-16 min-w-0 rounded-2xl border p-2.5 text-sm font-semibold shadow-xs',
    'transition-[transform,box-shadow,border-color,background-color] duration-200 ease-out hover:-translate-y-px hover:shadow-md active:translate-y-0 active:scale-[0.98]',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-strong',
    primary
      ? 'border-transparent bg-sun-yellow text-storm-gray shadow-sm hover:bg-sun-yellow-deep'
      : 'border-line bg-card text-ink hover:border-line-strong/60',
    className,
  )
  const inner = (
    <span
      className={cn(
        'flex w-full min-w-0 flex-col items-center justify-center gap-1.5 text-center leading-tight',
        layout === 'row' && '@[10.5rem]:flex-row @[10.5rem]:justify-start @[10.5rem]:gap-3 @[10.5rem]:text-left',
      )}
    >
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-full transition-colors',
          primary ? 'bg-storm-gray text-sun-yellow' : 'bg-pale-sky text-storm-gray group-hover:bg-pale-sky-deep',
        )}
      >
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 text-xs text-balance @[6.5rem]:text-sm">{label}</span>
    </span>
  )
  return to ? (
    <Link to={to} className={classes} {...props}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={classes} {...props}>
      {inner}
    </button>
  )
}
