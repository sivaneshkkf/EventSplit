import { CheckCircle2 } from 'lucide-react'
import { Outlet } from 'react-router'
import { Logo, LogoMark } from '@/components/common/Logo'
import { APP_TAGLINE } from '@/config/constants'

const HIGHLIGHTS = [
  'Track shared spending for trips and events',
  'Split equally, by amount, percentage or weight',
  'See who owes whom and settle up',
]

/** Poombarai village near Kodaikanal, by Abhishek Prasad (Unsplash License): public/images. */
const HERO = {
  src: '/images/login-poombarai.webp',
  credit: 'Abhishek Prasad',
  creditUrl: 'https://unsplash.com/@whatsabhidoing?utm_source=eventsplit&utm_medium=referral',
  place: 'Poombarai, Kodaikanal',
}

/**
 * Public layout for the auth screens: a photo panel on desktop, single column
 * on phones. The photo is a CSS background on the panel, which is hidden
 * below lg, so phones never download it.
 */
export function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-storm-gray text-white lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${HERO.src})` }}
          role="img"
          aria-label={`Terraced fields and houses of ${HERO.place}`}
        />
        {/* Storm gray gradient over the photo, darker at the top and bottom where the text sits. */}
        <div
          className="absolute inset-0 bg-linear-135 from-storm-gray-deep/90 via-storm-gray/55 to-storm-gray-soft/30"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-linear-to-t from-storm-gray-deep/70 via-transparent to-storm-gray-deep/25"
          aria-hidden="true"
        />

        <div className="relative flex w-full flex-col justify-between p-10">
          <div className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
            <LogoMark className="size-9 rounded-[10px] ring-1 ring-white/25" />
            EventSplit
          </div>
          <div className="[text-shadow:0_1px_12px_rgb(0_0_0/0.35)]">
            <p className="max-w-md text-3xl leading-tight font-semibold xl:text-4xl">{APP_TAGLINE}</p>
            <ul className="mt-8 space-y-3 text-white/90">
              {HIGHLIGHTS.map((text) => (
                <li key={text} className="flex items-center gap-3">
                  <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex items-end justify-between gap-4 text-sm">
            <p className="text-white/75">For friends, family, colleagues and groups.</p>
            <p className="shrink-0 text-right text-xs text-white/65">
              {HERO.place} · Photo by{' '}
              <a
                href={HERO.creditUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-white/40 underline-offset-2 hover:text-white"
              >
                {HERO.credit}
              </a>
              {' / '}
              <a
                href="https://unsplash.com/?utm_source=eventsplit&utm_medium=referral"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-white/40 underline-offset-2 hover:text-white"
              >
                Unsplash
              </a>
            </p>
          </div>
        </div>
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
    <div className="animate-page-in rounded-2xl border border-line bg-card p-6 shadow-md sm:p-8">
      <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">{title}</h1>
      {description && <p className="mt-1.5 text-sm text-ink-muted">{description}</p>}
      <div className="mt-6">{children}</div>
      {footer && <div className="mt-6 border-t border-line pt-5 text-center text-sm text-ink-muted">{footer}</div>}
    </div>
  )
}
