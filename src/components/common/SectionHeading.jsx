import { cn } from '@/utils/cn'

/** A section title with a slate icon before it ("Event summary", "Quick actions"), and an optional action at the end. */
export function SectionHeading({ id, icon: Icon, title, description, action, className }) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-x-3 gap-y-1', className)}>
      <div className="min-w-0">
        <h2 id={id} className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-ink">
          {Icon && <Icon className="size-5 shrink-0 text-storm-gray" aria-hidden="true" />}
          {title}
        </h2>
        {description && <p className={cn('mt-0.5 text-sm text-ink-muted', Icon && 'pl-7.5')}>{description}</p>}
      </div>
      {action}
    </div>
  )
}
