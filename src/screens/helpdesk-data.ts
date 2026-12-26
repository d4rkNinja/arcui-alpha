/** Types and Kitewing sample data for the helpdesk conversation screen. All people and messages are made up. */

export type SupportChannel = 'chat' | 'email'
export type SupportStatus = 'open' | 'snoozed' | 'closed'

/** One entry in a conversation thread. */
export type SupportThreadItem =
  | { kind: 'message'; id: string; from: 'customer' | 'agent'; author: string; text: string; time: string; file?: { name: string; size: string }; article?: string; seen?: string }
  | { kind: 'note'; id: string; author: string; text: string; time: string }
  | { kind: 'event'; id: string; text: string }

/** A conversation with its thread and optional scripted customer replies. */
export type SupportConversationRecord = {
  id: string
  customerId: string
  subject: string
  channel: SupportChannel
  team: string
  status: SupportStatus
  /** Agent id, or null when unassigned. */
  assignee: string | null
  priority?: boolean
  unread?: boolean
  mention?: boolean
  /** Minutes the customer has been waiting for a reply, or null when nobody is waiting. */
  waitingMins: number | null
  thread: SupportThreadItem[]
  /** Customer replies played back after each agent reply. */
  replies?: string[]
}

/** A customer shown in the side panel. */
export type SupportCustomer = {
  id: string
  name: string
  company: string
  email: string
  plan: string
  seats: number
  localTime: string
  browser: string
  issue?: string
  note?: string
  past: Array<{ id: string; subject: string; when: string }>
  activity: Array<{ id: string; text: string; when: string }>
}

/** A teammate in the assign menu and note author. */
export type SupportAgent = { id: string; name: string; role: string }

/** Reply targets in minutes per channel. */
export const replyTarget: Record<SupportChannel, number> = { chat: 15, email: 240 }

export const sampleAgents: SupportAgent[] = [
  { id: 'jordan', name: 'Jordan Reyes', role: 'Available' },
  { id: 'mateo', name: 'Mateo Alvarez', role: 'Support engineer' },
  { id: 'hannah', name: 'Hannah Walsh', role: 'Support lead' },
]

export const sampleCustomers: SupportCustomer[] = [
  { id: 'sofia', name: 'Sofia Ramirez', company: 'Fern & Field Physio', email: 'sofia@fernfield.example', plan: 'Team plan', seats: 4, localTime: '16:42 local time', browser: 'Chrome on macOS', issue: 'CAL-218 Duplicate events after daylight saving', note: 'Prefers short answers. Front desk calendar is shared by four therapists.', past: [{ id: 'p1', subject: 'Invite a new therapist', when: 'Last month' }, { id: 'p2', subject: 'Change the booking hours', when: 'In March' }], activity: [{ id: 'a1', text: 'Connected Google Calendar', when: '9 days ago' }, { id: 'a2', text: 'Opened this conversation', when: '16:03' }] },
  { id: 'daniel', name: 'Daniel Kim', company: 'Kim & Partners', email: 'daniel@kimpartners.example', plan: 'Business plan', seats: 12, localTime: '21:42 local time', browser: 'Edge on Windows', issue: 'BIL-77 Seat count mismatch', past: [{ id: 'p1', subject: 'Receipt for March', when: 'Last month' }], activity: [{ id: 'a1', text: 'Added 2 seats', when: 'Yesterday' }] },
  { id: 'chloe', name: 'Chloe Nguyen', company: 'Lantern Studio', email: 'chloe@lantern.example', plan: 'Team plan', seats: 6, localTime: '13:42 local time', browser: 'Safari on iOS', past: [], activity: [{ id: 'a1', text: 'Requested a password reset', when: '26 minutes ago' }] },
  { id: 'olivia', name: 'Olivia Bennett', company: 'Bennett Dental', email: 'olivia@bennett.example', plan: 'Team plan', seats: 3, localTime: '16:42 local time', browser: 'Chrome on Windows', issue: 'CAL-231 Sync paused after token refresh', past: [{ id: 'p1', subject: 'Reminder text wording', when: 'In February' }], activity: [{ id: 'a1', text: 'Calendar sync paused', when: '12 minutes ago' }] },
  { id: 'ryan', name: 'Ryan Sullivan', company: 'Sullivan Build', email: 'ryan@sullivan.example', plan: 'Starter plan', seats: 2, localTime: '11:42 local time', browser: 'Firefox on Linux', past: [], activity: [{ id: 'a1', text: 'Viewed the pricing page', when: '1 hour ago' }] },
  { id: 'tyler', name: 'Tyler Hayes', company: 'Hayes Fitness', email: 'tyler@hayesfit.example', plan: 'Team plan', seats: 5, localTime: '16:42 local time', browser: 'Chrome on macOS', past: [], activity: [{ id: 'a1', text: 'Sent a feature request', when: 'Today' }] },
  { id: 'andre', name: 'Andre Williams', company: 'Williams Clinic', email: 'andre@williams.example', plan: 'Business plan', seats: 9, localTime: '16:42 local time', browser: 'Chrome on Windows', past: [], activity: [] },
  { id: 'nathan', name: 'Nathan Cole', company: 'Cole & Daughters', email: 'nathan@coledaughters.example', plan: 'Starter plan', seats: 1, localTime: '16:42 local time', browser: 'Safari on macOS', past: [], activity: [] },
]

export const sampleConversations: SupportConversationRecord[] = [
  {
    id: 'sofia', customerId: 'sofia', subject: 'Duplicate appointments', channel: 'chat', team: 'Scheduling', status: 'open', assignee: 'jordan', priority: true, unread: true, mention: true, waitingMins: 4,
    thread: [
      { kind: 'message', id: 's1', from: 'customer', author: 'Sofia Ramirez', time: '16:03', text: 'Hi! Since the clocks changed, each booking appears twice in Google Calendar.', file: { name: 'front-desk-week-46.png', size: '312 KB' } },
      { kind: 'message', id: 's2', from: 'agent', author: 'You', time: '16:06', text: 'Is that the shared calendar or a personal one?' },
      { kind: 'message', id: 's3', from: 'customer', author: 'Sofia Ramirez', time: '16:09', text: 'The front desk calendar. All four therapists use it.' },
      { kind: 'note', id: 's4', author: 'Mateo Alvarez', time: '16:14', text: '@Jordan A resync fixes future bookings. The history fix ships Monday.' },
      { kind: 'message', id: 's5', from: 'agent', author: 'You', time: '16:18', text: 'Sofia, try a resync with “Replace existing events” selected.', article: 'Resync a Google Calendar connection', seen: 'Seen by Sofia' },
      { kind: 'message', id: 's6', from: 'customer', author: 'Sofia Ramirez', time: '16:38', text: 'Next week looks right now. Should I remove last week’s duplicates?' },
    ],
    replies: ['Thanks, that cleared it up.', 'Great, I will do that now.'],
  },
  { id: 'daniel', customerId: 'daniel', subject: 'Invoice shows the wrong seat count', channel: 'email', team: 'Billing', status: 'open', assignee: 'jordan', unread: true, waitingMins: 420, thread: [{ kind: 'message', id: 'd1', from: 'customer', author: 'Daniel Kim', time: '09:40', text: 'Our March invoice lists 14 seats but we only pay for 12. Can you check?' }] },
  { id: 'chloe', customerId: 'chloe', subject: 'I cannot reset my password', channel: 'chat', team: 'Accounts', status: 'open', assignee: 'jordan', mention: true, unread: true, waitingMins: 26, thread: [{ kind: 'message', id: 'c1', from: 'customer', author: 'Chloe Nguyen', time: '16:16', text: 'The reset link says it expired as soon as I open it.' }] },
  { id: 'olivia', customerId: 'olivia', subject: 'Calendar sync stopped', channel: 'chat', team: 'Scheduling', status: 'open', assignee: 'jordan', waitingMins: 12, thread: [{ kind: 'message', id: 'o1', from: 'customer', author: 'Olivia Bennett', time: '16:30', text: 'New bookings are not reaching our calendar since this morning.' }] },
  { id: 'ryan', customerId: 'ryan', subject: 'Question about annual billing', channel: 'email', team: 'Billing', status: 'open', assignee: 'mateo', waitingMins: 60, thread: [{ kind: 'message', id: 'r1', from: 'customer', author: 'Ryan Sullivan', time: '15:40', text: 'Is there a discount if we pay for the year up front?' }] },
  { id: 'tyler', customerId: 'tyler', subject: 'Feature request: shared views', channel: 'email', team: 'Product', status: 'open', assignee: null, waitingMins: null, thread: [{ kind: 'message', id: 't1', from: 'customer', author: 'Tyler Hayes', time: '14:05', text: 'It would help to share a filtered view with my front desk team.' }] },
  { id: 'andre', customerId: 'andre', subject: 'Move our data to a new location', channel: 'email', team: 'Accounts', status: 'snoozed', assignee: 'jordan', waitingMins: null, thread: [{ kind: 'message', id: 'a1', from: 'customer', author: 'Andre Williams', time: 'Yesterday', text: 'We open a second clinic next month and need to split the data.' }] },
  { id: 'nathan', customerId: 'nathan', subject: 'Thanks for the quick fix', channel: 'chat', team: 'Scheduling', status: 'closed', assignee: 'jordan', waitingMins: null, thread: [{ kind: 'message', id: 'n1', from: 'customer', author: 'Nathan Cole', time: 'Monday', text: 'All sorted now. Thank you!' }] },
]

export const savedReplies = [
  { id: 'looking', title: 'Looking into it', text: 'Thanks for the report. I am looking into it now and will update you here.' },
  { id: 'screenshot', title: 'Ask for a screenshot', text: 'Could you share a screenshot of what you see? It helps me narrow this down.' },
  { id: 'resync', title: 'Resync steps', text: 'Open Settings, then Calendars, choose Resync and select “Replace existing events”.' },
]

export const articles = [
  { id: 'resync', title: 'Resync a Google Calendar connection' },
  { id: 'password', title: 'Reset your password' },
  { id: 'seats', title: 'Change the number of seats' },
]
