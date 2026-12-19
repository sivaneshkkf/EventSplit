import { Ellipsis, LogOut, UserRound } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'react-router'
import { Button } from '@/components/common/Button'
import { Modal } from '@/components/modals/Modal'
import { BOTTOM_NAV_KEYS, isNavItemActive, MAIN_NAV } from '@/config/navigation'
import { useSignOut } from '@/hooks/useSignOut'
import { cn } from '@/utils/cn'
import { NavItemLink } from './NavItemLink'

const PRIMARY = MAIN_NAV.filter((item) => BOTTOM_NAV_KEYS.includes(item.key))
const SECONDARY = MAIN_NAV.filter((item) => !BOTTOM_NAV_KEYS.includes(item.key))
const PROFILE_ITEM = { key: 'profile', label: 'Profile', icon: UserRound, to: '/profile' }

/** Phone navigation (main layout): the primary destinations plus a "More" sheet. */
export function MobileBottomNav() {
  const [moreOpen, setMoreOpen] = useState(false)
  const { pathname } = useLocation()
  const { signOut, pending } = useSignOut()
  const moreActive = [...SECONDARY, PROFILE_ITEM].some((item) => isNavItemActive(item, pathname))

  return (
    <>
      <nav
        data-print="hide"
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 pb-safe backdrop-blur md:hidden"
      >
        <ul className="flex">
          {PRIMARY.map((item) => (
            <li key={item.key} className="flex flex-1">
              <NavItemLink item={item} variant="bottom" />
            </li>
          ))}
          <li className="flex flex-1">
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              className={cn(
                'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium',
                moreActive ? 'text-brand-strong' : 'text-ink-muted hover:text-ink',
              )}
            >
              <Ellipsis className="size-5" aria-hidden="true" />
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <nav aria-label="More">
          <ul className="space-y-1">
            {[...SECONDARY, PROFILE_ITEM].map((item) => (
              <li key={item.key}>
                <NavItemLink item={item} variant="sheet" onNavigate={() => setMoreOpen(false)} />
              </li>
            ))}
          </ul>
        </nav>
        <Button
          variant="secondary"
          fullWidth
          icon={LogOut}
          loading={pending}
          className="mt-4 text-pay"
          onClick={async () => {
            await signOut()
            setMoreOpen(false)
          }}
        >
          Sign out
        </Button>
      </Modal>
    </>
  )
}
