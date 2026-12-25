import { CheckCircle2 } from 'lucide-react'
import { Link, Outlet } from 'react-router'
import { LogoMark } from '@/components/common/Logo'
import { APP_NAME, APP_TAGLINE } from '@/config/constants'
import { cn } from '@/utils/cn'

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
 * The photo behind the auth screens: the whole screen on phones and tablets,
 * the left half from lg. It stays put while a long form scrolls over it, and
 * is `lvh` tall so it doesn't jump when a phone's address bar hides.
 */
function PhotoBackdrop() {
  return (
    <div className="fixed inset-x-0 top-0 -z-10 h-lvh overflow-hidden bg-storm-gray lg:right-1/2">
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
    </div>
  )
}

function PhotoCredit({ className }) {
  const link = 'underline decoration-white/40 underline-offset-2 hover:text-white'
  return (
    <p className={cn('text-xs', className)} data-surface="dark">
      {HERO.place} · Photo by{' '}
      <a href={HERO.creditUrl} target="_blank" rel="noopener noreferrer" className={link}>
        {HERO.credit}
      </a>
      {' / '}
      <a
        href="https://unsplash.com/?utm_source=eventsplit&utm_medium=referral"
        target="_blank"
        rel="noopener noreferrer"
        className={link}
      >
        Unsplash
      </a>
    </p>
  )
}

/**
 * Public layout for the auth screens. Phones and tablets: the logo and the
 * card over the full-screen photo. From lg: the photo with the highlights on
 * the left, the card on the right.
 */
export function AuthLayout() {
  return (
    <div data-top="photo" className="relative isolate grid min-h-dvh lg:grid-cols-2">
      <PhotoBackdrop />

      <aside className="hidden text-white lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <div className="flex w-full flex-col justify-between p-10">
          <div className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
            <LogoMark className="size-9 rounded-[10px] ring-1 ring-white/25" />
            {APP_NAME}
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
            <PhotoCredit className="shrink-0 text-right text-white/65" />
          </div>
        </div>
      </aside>

      <main className="flex min-w-0 flex-col items-center px-4 pt-[max(2rem,calc(var(--safe-top)+1rem))] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 lg:py-10">
        <div className="lg:hidden" data-surface="dark">
          <Link
            to="/login"
            aria-label={`${APP_NAME} home`}
            className="inline-flex items-center gap-2.5 rounded-lg text-xl font-semibold tracking-tight text-white [text-shadow:0_1px_12px_rgb(0_0_0/0.35)]"
          >
            <LogoMark className="size-10 rounded-[10px] ring-1 ring-white/25" />
            {APP_NAME}
          </Link>
        </div>
        <div className="my-auto w-full max-w-md py-8 lg:py-0">
          <Outlet />
        </div>
        <PhotoCredit className="text-center text-white/80 lg:hidden" />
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
