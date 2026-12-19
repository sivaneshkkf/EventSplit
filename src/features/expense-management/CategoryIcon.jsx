import {
  BedDouble,
  Bus,
  CircleParking,
  Fuel,
  Mountain,
  Plane,
  Shapes,
  ShoppingBag,
  Stethoscope,
  Tag,
  Ticket,
  Utensils,
} from 'lucide-react'
import { cn } from '@/utils/cn'

/** The default categories' Lucide icon names (see the core tables migration) → components. */
const ICONS = {
  'bed-double': BedDouble,
  bus: Bus,
  fuel: Fuel,
  utensils: Utensils,
  ticket: Ticket,
  'shopping-bag': ShoppingBag,
  mountain: Mountain,
  'circle-parking': CircleParking,
  plane: Plane,
  stethoscope: Stethoscope,
  shapes: Shapes,
  tag: Tag,
}

export function CategoryIcon({ icon, className }) {
  const Icon = ICONS[icon] ?? Tag
  return (
    <span
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand-strong',
        className,
      )}
    >
      <Icon className="size-5" aria-hidden="true" />
    </span>
  )
}
