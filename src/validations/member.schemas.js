import { z } from 'zod'
import { optionalPhone } from './auth.schemas'

/**
 * A person added by hand or from contacts (spec §5.4 "Manual Entry"). The
 * rules mirror add_event_members on the server.
 */
export const memberSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, { error: 'Enter their name.' })
    .max(80, { error: 'Use 80 characters or fewer.' }),
  phone: optionalPhone,
  email: z
    .string()
    .trim()
    .max(254, { error: 'That email address is too long.' })
    .refine((value) => value === '' || z.email().safeParse(value).success, { error: 'Enter a valid email address.' }),
  role: z.enum(['participant', 'admin'], { error: 'Choose a role.' }),
  notes: z.string().trim().max(500, { error: 'Use 500 characters or fewer.' }).optional(),
})

/** Editing someone already in the event (update_event_member): the same fields, no role. */
export const memberDetailsSchema = memberSchema.omit({ role: true })

export const MEMBER_FORM_DEFAULTS = { displayName: '', phone: '', email: '', role: 'participant', notes: '' }

/**
 * Lower-cased name, email and the phone's last 10 digits (the same number with
 * or without +91), for spotting duplicates before saving. Like private.phone_key.
 */
export function memberKeys({ displayName, display_name, email, phone }) {
  const name = (displayName ?? display_name ?? '').trim().toLowerCase()
  const digits = (phone ?? '').replace(/\D/g, '').slice(-10)
  return { name, email: (email ?? '').trim().toLowerCase(), phone: digits }
}
