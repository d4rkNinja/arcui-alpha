/** Types and Fieldnote sample data for the inbox triage screen. All people, messages and numbers are made up. */

export type TriageStatus = 'open' | 'snoozed' | 'resolved'
export type TriageChannel = 'email' | 'chat'

/** One message in a conversation. Notes are internal. */
export type TriageMessage = { id: string; from: 'customer' | 'agent' | 'note' | 'event'; author: string; text: string; time: string }

/** A conversation in the inbox. */
export type TriageConversation = {
  id: string
  customerId: string
  subject: string
  channel: TriageChannel
  status: TriageStatus
  urgent?: boolean
  tags: string[]
  /** Agent id, or null when unassigned. */
  assignee: string | null
  unread?: boolean
  /** Minutes since the last customer message. */
  ageMins: number
  /** Minutes left to reply, or null when answered. */
  dueMins: number | null
  messages: TriageMessage[]
}

/** A customer shown in the side panel. */
export type TriageCustomer = {
  id: string
  name: string
  email: string
  company: string
  plan: string
  seats: number
  mrr: number
  invoices: number
  localTime: string
  issue?: string
  /** Set when the customer was charged twice; shows a refund action. */
  duplicateCharge?: string
  past: string[]
}

/** A teammate in the assign menu and sidebar. */
export type TriageAgent = { id: string; name: string; role: string; capacity: number; away?: string }

/** A tag and the tone it is drawn in. */
export type TriageTag = { name: string; tone: 'danger' | 'warning' | 'accent' | 'success' | 'neutral' }

export const sampleTags: TriageTag[] = [
  { name: 'Bug', tone: 'danger' },
  { name: 'Billing', tone: 'warning' },
  { name: 'Feature request', tone: 'accent' },
  { name: 'Onboarding', tone: 'success' },
  { name: 'Account', tone: 'neutral' },
]

export const sampleAgents: TriageAgent[] = [
  { id: 'hannah', name: 'Hannah Walsh', role: 'Support lead', capacity: 8 },
  { id: 'jordan', name: 'Jordan Reyes', role: 'Support', capacity: 8 },
  { id: 'mateo', name: 'Mateo Alvarez', role: 'Support engineer', capacity: 6, away: 'Back at 2 PM' },
]

const names: Array<[string, string, string]> = [
  ['emma', 'Emma Collins', 'brightwave.studio'], ['marcus', 'Marcus Johnson', 'harborworks.example'], ['olivia', 'Olivia Bennett', 'bennett.example'],
  ['ryan', 'Ryan Sullivan', 'sullivan.example'], ['chloe', 'Chloe Nguyen', 'lantern.example'], ['ava', 'Ava Mitchell', 'mitchell.example'],
  ['daniel', 'Daniel Kim', 'kimpartners.example'], ['jasmine', 'Jasmine Brooks', 'brooks.example'], ['sofia', 'Sofia Ramirez', 'fernfield.example'],
  ['tyler', 'Tyler Hayes', 'hayesfit.example'], ['andre', 'Andre Williams', 'williams.example'], ['diane', 'Diane Foster', 'foster.example'],
  ['nathan', 'Nathan Cole', 'coledaughters.example'], ['hannah2', 'Maya Chen', 'chen.example'], ['leo', 'Leo Park', 'park.example'], ['noah', 'Noah Price', 'price.example'],
]
const companies = ['Brightwave Studio', 'Harbor Works', 'Bennett Dental', 'Sullivan Build', 'Lantern Studio', 'Mitchell Labs', 'Kim & Partners', 'Brooks Design', 'Fern & Field', 'Hayes Fitness', 'Williams Clinic', 'Foster Legal', 'Cole & Daughters', 'Chen Foods', 'Park Audio', 'Price Freight']

export const sampleCustomers: TriageCustomer[] = names.map(([id, name, domain], i) => ({
  id, name, email: `${id.replace(/\d/, '')}@${domain}`, company: companies[i], plan: i % 3 === 0 ? 'Business plan' : 'Team plan', seats: 4 + ((i * 7) % 18), mrr: 120 + i * 45, invoices: 3 + (i % 9), localTime: `${9 + (i % 8)}:${i % 2 ? '12' : '40'} local time`,
  issue: id === 'emma' ? 'EXP-142 Export times out above 50k rows' : id === 'daniel' ? 'WEB-61 Signature uses the old key' : undefined,
  duplicateCharge: id === 'marcus' ? 'Two charges of $149 on 3 November' : undefined,
  past: i % 2 ? ['Invoice question'] : ['Seat change', 'Login help'],
}))

const msg = (id: string, from: TriageMessage['from'], author: string, text: string, time: string): TriageMessage => ({ id, from, author, text, time })

type Row = [id: string, subject: string, channel: TriageChannel, status: TriageStatus, tags: string[], assignee: string | null, age: number, due: number | null, flags: string, body: string]
const rows: Row[] = [
  ['emma', 'CSV export times out on large projects', 'email', 'open', ['Bug'], 'hannah', 4, 14, 'uu', 'Our CSV export stops at 80% with “Something went wrong”. The project has 62,000 highlights.'],
  ['marcus', 'Charged twice for November', 'email', 'open', ['Billing'], 'hannah', 12, 22, 'u', 'I see two identical charges on my card for November. Can you refund one?'],
  ['olivia', 'SAML login loops back to the sign in page', 'email', 'open', ['Bug'], 'hannah', 26, 90, '', 'After the identity provider confirms, we land on the sign in page again.'],
  ['ryan', 'Adding 12 seats mid-cycle', 'email', 'open', ['Billing', 'Onboarding'], 'hannah', 48, 120, '', 'How is the prorated amount calculated when we add 12 seats on the 18th?'],
  ['chloe', 'iOS app keeps signing me out', 'chat', 'open', ['Bug'], null, 60, 75, 'u', 'The app logs me out every time I switch to another app.'],
  ['ava', 'Shared tag libraries across projects', 'email', 'open', ['Feature request'], null, 120, 150, '', 'We would like one tag library shared by all our projects.'],
  ['daniel', 'Webhook signature mismatch after key rotation', 'email', 'open', ['Bug'], null, 125, 28, 'u', 'Since we rotated keys the signature check fails on every event.'],
  ['jasmine', 'Import from spreadsheet fails', 'email', 'open', ['Bug', 'Onboarding'], null, 180, 200, '', 'The import stops on row 3 with no message.'],
  ['sofia', 'Receipt for last quarter', 'email', 'open', ['Billing'], 'mateo', 240, 300, '', 'Could you send a single receipt for the last quarter?'],
  ['tyler', 'Invoice needs a PO number', 'email', 'open', ['Billing', 'Feature request'], 'mateo', 300, 360, '', 'Our finance team needs a PO number on every invoice.'],
  ['andre', 'Update billing contact', 'email', 'open', ['Billing'], 'mateo', 360, 400, '', 'Please change the billing contact to our new finance lead.'],
  ['diane', 'Change account owner', 'email', 'open', ['Account'], 'mateo', 1440, 500, '', 'Our admin left the company. How do we transfer ownership?'],
  ['noah', 'Pause the plan for summer', 'email', 'snoozed', ['Account'], 'hannah', 2000, null, '', 'Can we pause billing between June and August?'],
  ['leo', 'Dark mode on the export page', 'email', 'snoozed', ['Feature request'], 'jordan', 3000, null, '', 'The export page is bright white in dark mode.'],
  ['hannah2', 'Thanks for the quick fix', 'chat', 'resolved', [], 'hannah', 5000, null, '', 'Everything works again. Thank you!'],
  ['nathan', 'How do I add a teammate?', 'chat', 'resolved', [], 'jordan', 6000, null, '', 'Found it in settings. Thanks.'],
]

const clock = (i: number) => `${9 + (i % 4)}:${i % 2 ? '14' : '40'} ${i % 5 === 0 ? 'PM' : 'AM'}`

export const sampleConversations: TriageConversation[] = rows.map(([id, subject, channel, status, tags, assignee, ageMins, dueMins, flags, body], i) => {
  const customer = names.find((n) => n[0] === id)?.[1] ?? 'Customer'
  const messages: TriageMessage[] = [msg(`${id}-1`, 'customer', customer, body, clock(i))]
  if (id === 'emma') {
    messages[0] = msg('emma-1', 'customer', customer, 'Our CSV export stops at 80% with “Something went wrong”. The project has 62,000 highlights.\n\nCan we get the file before our 3 PM presentation?', '9:14 AM')
    messages.push(
      msg('emma-e', 'event', '', 'Assigned to Hannah Walsh', '9:16 AM'),
      msg('emma-n', 'note', 'Jordan Reyes', 'Confirmed a 30-second timeout. Try exporting one quarter at a time.', '9:31 AM'),
      msg('emma-2', 'customer', customer, 'Quick follow up: is there a way to split the export by tag in the meantime? Even two smaller files would work.', '11:38 AM'),
    )
  }
  return { id, customerId: id, subject, channel, status, urgent: flags.includes('uu'), tags, assignee, unread: flags.includes('u'), ageMins, dueMins, messages }
})

export const savedReplies = [
  { id: 'looking', title: 'Looking into it', text: 'Thanks for flagging this. I am looking into it now and will update you here shortly.' },
  { id: 'split', title: 'Split the export', text: 'In the meantime, filter by tag and export each tag on its own. I will confirm when the fix ships.' },
  { id: 'refund', title: 'Refund issued', text: 'I have refunded the duplicate charge. It should reach your card in three to five days.' },
]
