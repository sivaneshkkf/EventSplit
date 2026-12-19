import { CheckCircle2 } from 'lucide-react'
import { Outlet } from 'react-router'
import { Logo } from '@/components/common/Logo'
import { APP_TAGLINE } from '@/config/constants'

const HIGHLIGHTS = [
  'Track shared spending for trips and events',
  'Split equally, by amount, percentage or weight',
  'See who owes whom and settle up',
]

/** Public layout for the auth screens: brand panel on desktop, single column on phones. */
export function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-brand-strong p-10 text-white lg:flex">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-white/15">ES</span>
          EventSplit
        </div>
        <div>
          <p className="max-w-md text-3xl leading-tight font-semibold">{APP_TAGLINE}</p>
          <ul className="mt-8 space-y-3 text-white/85">
            {HIGHLIGHTS.map((text) => (
              <li key={text} className="flex items-center gap-3">
                <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/60">For friends, family, colleagues and groups.</p>
      </aside>

      <main className="flex flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="mb-8 lg:hidden">
          <Logo to="/login" />
        </div>
        <div className="w-full max-w-md">
          <Outlet />
        </div>
      </main>
    </div>
  )
}

/** Card wrapper + heading used by each auth screen. */
export function AuthCard({ title, description, children, footer }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-6 sm:p-8">
      <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">{title}</h1>
      {description && <p className="mt-1.5 text-sm text-ink-muted">{description}</p>}
      <div className="mt-6">{children}</div>
      {footer && <div className="mt-6 border-t border-line pt-5 text-center text-sm text-ink-muted">{footer}</div>}
    </div>
  )
}
