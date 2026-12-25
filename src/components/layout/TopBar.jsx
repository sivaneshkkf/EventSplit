import { AccountMenu, NotificationsLink } from './HeaderActions'

/**
 * The top bar of every page except All Events, which has its own header:
 * `start` (the way back and where you are), `actions` (the event menu), then
 * notifications and the profile menu. In the installed app on an iPhone it
 * also fills the area behind the status bar.
 */
export function TopBar({ start, actions }) {
  return (
    <header
      data-print="hide"
      className="below-status-bar sticky top-0 z-20 flex h-[calc(4rem+var(--safe-top))] shrink-0 items-center gap-3 border-b border-line bg-card/85 px-4 backdrop-blur-md md:px-6"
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
