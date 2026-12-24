import {
  Baby,
  Bike,
  Briefcase,
  Camera,
  GraduationCap,
  Heart,
  House,
  Mountain,
  Music,
  PartyPopper,
  Plane,
  Star,
  Trophy,
  Users,
} from 'lucide-react'

/** The icons a group can have, by the key stored in member_groups.icon. The first is the default. */
export const GROUP_ICONS = {
  users: { label: 'People', icon: Users },
  house: { label: 'Home', icon: House },
  heart: { label: 'Heart', icon: Heart },
  briefcase: { label: 'Work', icon: Briefcase },
  'graduation-cap': { label: 'College', icon: GraduationCap },
  plane: { label: 'Travel', icon: Plane },
  mountain: { label: 'Mountains', icon: Mountain },
  bike: { label: 'Riding', icon: Bike },
  trophy: { label: 'Sports', icon: Trophy },
  music: { label: 'Music', icon: Music },
  camera: { label: 'Photography', icon: Camera },
  'party-popper': { label: 'Party', icon: PartyPopper },
  baby: { label: 'Kids', icon: Baby },
  star: { label: 'Star', icon: Star },
}
export const DEFAULT_GROUP_ICON = 'users'
