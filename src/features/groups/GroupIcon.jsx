import { DEFAULT_GROUP_ICON, GROUP_ICONS } from './groupIcons'

/** A group's icon; people for a key this version doesn't know. Decorative. */
export function GroupIcon({ name, className }) {
  const { icon: Icon } = GROUP_ICONS[name] ?? GROUP_ICONS[DEFAULT_GROUP_ICON]
  return <Icon className={className} aria-hidden="true" />
}
