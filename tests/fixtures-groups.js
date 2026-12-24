import { TEST_USER } from './test-utils'

/** Saved members, groups, events and a roster shared by the groups tests. */

const profile = (id, full_name, more = {}) => ({
  id,
  full_name,
  phone: null,
  email: null,
  avatar_path: null,
  notes: null,
  ...more,
})
export const DIRECTORY = {
  profiles: [
    profile('p-bala', 'Bala', { phone: '+91 98765 43210', email: 'bala@example.com', notes: 'Vegetarian' }),
    profile('p-kumar', 'Kumar', { phone: '9000000002' }),
    profile('p-kumar2', 'Kumar', { email: 'kumar.office@example.com' }),
    profile('p-mani', 'Mani', { avatar_path: 'u/mani.png' }),
    profile('p-solo', 'Solo Sam'),
  ],
  groups: [
    {
      id: 'g-friends',
      name: 'Friends',
      description: 'College',
      icon: 'heart',
      cover_image: null,
      memberIds: ['p-bala', 'p-kumar', 'p-mani'],
    },
    {
      id: 'g-office',
      name: 'Office',
      description: null,
      icon: 'briefcase',
      cover_image: null,
      memberIds: ['p-bala', 'p-kumar2'],
    },
  ],
}

export const EVENT_ID = '66666666-6666-4666-8666-666666666666'
const event = (id, name, more = {}) => ({
  id,
  name,
  event_type: 'travel',
  status: 'completed',
  currency: 'INR',
  start_date: '2026-12-20',
  end_date: '2026-12-22',
  cover_image: null,
  my_role: 'organizer',
  member_count: 4,
  created_at: '2026-12-01T10:00:00Z',
  ...more,
})
export const EVENTS = [event(EVENT_ID, 'Kodaikanal Trip'), event('e-goa', 'Goa Wedding', { my_role: 'participant' })]
export const member = (id, display_name, more = {}) => ({
  id,
  user_id: null,
  display_name,
  role: 'participant',
  status: 'invited',
  phone: null,
  email: null,
  member_profile_id: null,
  ...more,
})
export const ROSTER = [
  member('m-me', 'Test User', { user_id: TEST_USER.id, role: 'organizer', status: 'active', email: TEST_USER.email }),
  member('m-bala', 'Bala K', {
    role: 'admin',
    status: 'active',
    user_id: 'u9',
    phone: '98765 43210',
    notes: 'Paid the hotel',
    member_profile_id: 'p-bala',
  }),
  member('m-ravi', 'Ravi', { phone: '9111111111', email: 'ravi@example.com' }),
  member('m-priya', 'Priya'),
  member('m-left', 'Left Already', { status: 'left' }),
]
