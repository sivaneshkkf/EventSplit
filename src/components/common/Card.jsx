import { cn } from '@/utils/cn'

export function Card({ as: Tag = 'section', className, children, ...props }) {
  return (
    <Tag className={cn('rounded-2xl border border-line bg-card p-4 shadow-xs sm:p-5', className)} {...props}>
      {children}
    </Tag>
  )
}

/** A card's title (with an optional slate icon before it), description and action. */
export function CardHeader({ title, description, action, icon: Icon, className }) {
  return (
    <div className={cn('mb-4 flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-base font-bold tracking-tight text-ink">
          {Icon && <Icon className="size-5 shrink-0 text-storm-gray" aria-hidden="true" />}
          {title}
        </h2>
        {description && <p className={cn('mt-0.5 text-sm text-ink-muted', Icon && 'pl-7')}>{description}</p>}
      </div>
      {action}
    </div>
  )
}
