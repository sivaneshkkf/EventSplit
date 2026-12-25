import { AccountMenu, NotificationsLink } from './HeaderActions'

/**
 * The top bar of every page except All Events, which has its own header:
 * `start` (the way back and where you are), `actions` (the event menu), then
 * notifications and the profile menu. The safe area keeps it clear of the
 * clock on an iPhone that still runs the app behind its status bar (installed
 * on 2026-12-25, when that was tried); it is 0 otherwise.
 */
export function TopBar({ start, actions }) {
  return (
    <header
      data-print="hide"
      className="sticky top-0 z-20 flex h-[calc(4rem+env(safe-area-inset-top))] shrink-0 items-center gap-3 border-b border-line bg-card/85 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-md md:px-6"
    >
      {start}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {actions}
        <NotificationsLink />
        <AccountMenu />
      </div>
    </header>
  )
}
