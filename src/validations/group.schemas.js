import { z } from 'zod'
import { memberDetailsSchema } from './member.schemas'

/** A group's name and description. The rules mirror create_member_group on the server. */
export const groupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: 'Enter a name for the group.' })
    .max(60, { error: 'Use 60 characters or fewer.' }),
  description: z.string().trim().max(300, { error: 'Use 300 characters or fewer.' }),
})

/** A saved member: name, mobile, email and notes. `save` is only used when adding someone to an event. */
export const personSchema = memberDetailsSchema.extend({ save: z.boolean().optional() })

export const PERSON_DEFAULTS = { displayName: '', phone: '', email: '', notes: '', save: true }
