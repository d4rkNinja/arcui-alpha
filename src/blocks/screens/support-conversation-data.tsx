// Sample helpdesk records shared by SupportConversation and InboxTriage.

export type SupportAttachment = {
  name: string
  size: string
  /** A drawn sample screenshot, or the address of a picture the person attached. */
  shot?: 'deliveries' | 'invoice'
  url?: string
}

export type SupportMessage = {
  id: string
  /** `note` is only visible to the team; `event` records an assignment or status change. */
  kind: 'customer' | 'reply' | 'note' | 'event'
  author?: string
  text: string
  time: string
  file?: SupportAttachment
  /** Title of a help article linked with the reply. */
  article?: string
  state?: 'sending' | 'sent' | 'seen'
}

export type SupportCustomer = {
  name: string
  title: string
  company: string
  email: string
  phone: string
  plan: string
  price: string
  seats: string
  since: string
  place: string
  /** Where they are in the product right now, when online. */
  online?: string
}

export type SupportChannel = 'Chat' | 'Email' | 'Slack'
export type SupportPriority = 'urgent' | 'high' | 'normal'

export type SupportConversationRecord = {
  id: string
  customer: SupportCustomer
  subject: string
  channel: SupportChannel
  priority: SupportPriority
  status: 'open' | 'snoozed' | 'closed'
  /** A teammate's name, or null while nobody has it. */
  assignee: string | null
  /** Minutes left to answer; negative once late. Null when the customer is not waiting. */
  due: number | null
  unread: boolean
  /** A note mentions the signed in agent. */
  mention?: boolean
  snoozedUntil?: string
  tags: string[]
  messages: SupportMessage[]
  issue?: { key: string; title: string; detail: string }
  history: { title: string; date: string; summary: string }[]
  note: string
  /** What the customer says after the next reply, in this simulation. */
  answer?: string
}

export const sampleAgent = 'Maya Lindqvist'
export const sampleTeam = [sampleAgent, 'Tomás Ferreira', 'Aiko Tanaka', 'Ben Okafor']

export const sampleReplies = [
  { id: 'request', label: 'Ask for a request ID', text: 'Hi {name}, could you send me the request ID from the response headers? It lets me find the exact call in our logs.' },
  { id: 'shipped', label: 'Fix has shipped', text: 'Hi {name}, the fix is live. Could you try again and tell me whether it behaves now?' },
  { id: 'looking', label: 'Looking into it', text: 'Thanks {name}. I can reproduce this and I’m looking into it. I’ll update you here by the end of the day.' },
  { id: 'closing', label: 'Closing the conversation', text: 'Glad that’s sorted, {name}. I’ll close this for now. Reply here any time and it reopens.' },
]

export const sampleArticles = [
  'Verify webhook signatures and ignore retries',
  'Add your VAT number to invoices',
  'Set up SAML single sign-on',
  'API rate limits and backoff',
  'Roll back a deploy safely',
  'Point a custom domain at your project',
]

const person = (name: string, title: string, company: string, domain: string, extra: Partial<SupportCustomer> = {}): SupportCustomer => ({
  name, title, company, email: `${name.split(' ')[0].toLowerCase()}@${domain}`, phone: '+44 20 7946 0142', plan: 'Team, monthly', price: '$240 a month', seats: '12 of 15 used', since: 'March 2025', place: 'London', ...extra,
})

export const sampleConversations: SupportConversationRecord[] = [
  {
    id: 'webhooks', subject: 'Webhooks arrive twice since Tuesday', channel: 'Chat', priority: 'high', status: 'open', assignee: sampleAgent, due: 4, unread: true, tags: ['API', 'Bug'],
    customer: person('Priya Raman', 'Staff engineer', 'Copperleaf', 'copperleaf.io', { plan: 'Business, yearly', price: '$6,900 a year', seats: '38 of 40 used', place: 'Bengaluru', online: 'Viewing webhook settings' }),
    messages: [
      { id: 'w1', kind: 'customer', author: 'Priya Raman', text: 'Since Tuesday’s deploy every deploy.succeeded webhook reaches us twice, about a second apart. Our release bot posts everything twice.', time: '09:12', file: { name: 'delivery-log.png', size: '214 KB', shot: 'deliveries' } },
      { id: 'w2', kind: 'reply', author: sampleAgent, text: 'Thanks Priya. Are both deliveries returning 200, or is the first one timing out?', time: '09:16', state: 'seen' },
      { id: 'w3', kind: 'customer', author: 'Priya Raman', text: 'Both 200. Each takes under 300 ms.', time: '09:21' },
      { id: 'w4', kind: 'note', author: 'Tomás Ferreira', text: '@Maya the new dispatcher double-enqueues when a project has two regions. Fix is in review, ships this afternoon.', time: '09:34' },
      { id: 'w5', kind: 'reply', author: sampleAgent, text: 'This is on our side. Until the fix ships, you can drop the second delivery by checking the event ID.', time: '09:40', article: 'Verify webhook signatures and ignore retries', state: 'seen' },
      { id: 'w6', kind: 'customer', author: 'Priya Raman', text: 'That works as a stopgap. Is the event ID identical on both deliveries?', time: '09:58' },
    ],
    issue: { key: 'NL-482', title: 'Duplicate webhook deliveries for multi-region projects', detail: 'In review, Tomás Ferreira' },
    history: [
      { title: 'Signature check failing in staging', date: '14 Oct', summary: 'The staging secret was rotated. Resolved by copying the new secret.' },
      { title: 'Move billing to yearly', date: '2 Sep', summary: 'Switched to yearly billing with a prorated credit.' },
    ],
    note: 'Release automation depends on webhooks. Prefers chat, usually online mornings IST.',
    answer: 'Great, I’ve added the check. No more double posts on our side.',
  },
  {
    id: 'invoice', subject: 'VAT number missing from October invoice', channel: 'Email', priority: 'normal', status: 'open', assignee: sampleAgent, due: -35, unread: true, tags: ['Billing'],
    customer: person('Daniel Mokoena', 'Finance lead', 'Harbour Analytics', 'harbouranalytics.com', { place: 'Cape Town', price: '$320 a month', seats: '16 of 20 used' }),
    messages: [
      { id: 'i1', kind: 'customer', author: 'Daniel Mokoena', text: 'Our October invoice has no VAT number on it and accounts won’t pay it. Can you reissue it?', time: '08:05', file: { name: 'invoice-october.png', size: '96 KB', shot: 'invoice' } },
      { id: 'i2', kind: 'event', text: 'Assigned to Maya Lindqvist', time: '08:20' },
    ],
    history: [{ title: 'Add a second billing contact', date: '8 Aug', summary: 'Added accounts@ as a billing contact.' }],
    note: '',
    answer: 'Got the new invoice, thank you. Accounts will pay it on Friday.',
  },
  {
    id: 'sso', subject: 'SAML sign-in loops back to the login page', channel: 'Email', priority: 'urgent', status: 'open', assignee: sampleAgent, due: 52, unread: false, tags: ['Auth'],
    customer: person('Elena Fischer', 'IT administrator', 'Quarry Health', 'quarryhealth.de', { plan: 'Enterprise, yearly', price: '$18,000 a year', seats: '140 of 150 used', place: 'Berlin', since: 'June 2024' }),
    messages: [
      { id: 's1', kind: 'customer', author: 'Elena Fischer', text: 'Nobody can sign in through Okta this morning. After approving, we land on the login page again.', time: '08:47' },
      { id: 's2', kind: 'reply', author: sampleAgent, text: 'I’m on it. Has the Okta signing certificate been rotated in the last day?', time: '08:55', state: 'seen' },
      { id: 's3', kind: 'customer', author: 'Elena Fischer', text: 'Yes, last night. I uploaded the new one to Okta only.', time: '09:30' },
    ],
    history: [{ title: 'SCIM provisioning setup', date: '21 Jun', summary: 'Provisioning enabled for the engineering group.' }],
    note: 'Regulated customer. Loop in security for anything touching sign-in.',
    answer: 'Uploaded the certificate in Northline and everyone is back in.',
  },
  {
    id: 'ratelimit', subject: 'Hitting 429s on the deploys endpoint', channel: 'Slack', priority: 'normal', status: 'open', assignee: null, due: 80, unread: true, tags: ['API'],
    customer: person('Marcus Webb', 'Platform engineer', 'Tidewell', 'tidewell.dev', { place: 'Austin', online: 'Viewing API keys' }),
    messages: [{ id: 'r1', kind: 'customer', author: 'Marcus Webb', text: 'Our CI started getting 429s on POST /deploys around 30 requests a minute. Did the limit change?', time: '09:05' }],
    history: [],
    note: '',
    answer: 'Backoff is in and the errors stopped. Thanks.',
  },
  {
    id: 'seats', subject: 'Add two seats in the middle of the cycle', channel: 'Chat', priority: 'normal', status: 'open', assignee: sampleAgent, due: 190, unread: false, tags: ['Billing'],
    customer: person('Hannah Schulz', 'Founder', 'Bramble Studio', 'bramble.studio', { plan: 'Team, monthly', price: '$100 a month', seats: '5 of 5 used', place: 'Hamburg' }),
    messages: [{ id: 'h1', kind: 'customer', author: 'Hannah Schulz', text: 'Two contractors start Monday. If I add seats now, do we pay for the whole month?', time: '09:48' }],
    history: [{ title: 'Upgrade from Hobby', date: '3 Jul', summary: 'Moved to Team with five seats.' }],
    note: '',
    answer: 'Prorated is perfect. I’ve added them.',
  },
  {
    id: 'rollback', subject: 'Rollback kept the new environment variables', channel: 'Chat', priority: 'high', status: 'open', assignee: 'Tomás Ferreira', due: 25, unread: false, mention: true, tags: ['Deploys', 'Bug'],
    customer: person('Kenji Watanabe', 'Engineering manager', 'Lumen Freight', 'lumenfreight.jp', { place: 'Osaka', price: '$480 a month' }),
    messages: [
      { id: 'k1', kind: 'customer', author: 'Kenji Watanabe', text: 'We rolled back to build 311 but it still used the new DATABASE_URL.', time: '07:30' },
      { id: 'k2', kind: 'note', author: 'Tomás Ferreira', text: '@Maya is this documented anywhere? Variables are not versioned with builds today.', time: '07:52' },
    ],
    history: [],
    note: '',
  },
  {
    id: 'audit', subject: 'Export the audit log for a security review', channel: 'Email', priority: 'normal', status: 'snoozed', snoozedUntil: 'tomorrow 09:00', assignee: sampleAgent, due: null, unread: false, tags: ['Security'],
    customer: person('Sara Haddad', 'Security lead', 'Northwind Labs', 'northwindlabs.com', { place: 'Amman' }),
    messages: [
      { id: 'a1', kind: 'customer', author: 'Sara Haddad', text: 'Can we export the last twelve months of the audit log as CSV?', time: 'Yesterday' },
      { id: 'a2', kind: 'reply', author: sampleAgent, text: 'Yes. I’m preparing the full year, since the dashboard only exports 90 days.', time: 'Yesterday', state: 'seen' },
    ],
    history: [],
    note: 'Review is due 20 November.',
  },
  {
    id: 'domain', subject: 'Custom domain stuck on verifying', channel: 'Chat', priority: 'normal', status: 'closed', assignee: 'Aiko Tanaka', due: null, unread: false, tags: ['Domains'],
    customer: person('Owen Brooks', 'Developer', 'Fieldstone', 'fieldstone.co', { plan: 'Hobby', price: 'Free', seats: '1 of 1 used', place: 'Leeds' }),
    messages: [
      { id: 'd1', kind: 'customer', author: 'Owen Brooks', text: 'My domain has said “verifying” for an hour.', time: 'Monday' },
      { id: 'd2', kind: 'reply', author: 'Aiko Tanaka', text: 'The CNAME points at the old target. Change it to edge.northline.app.', time: 'Monday', state: 'seen' },
      { id: 'd3', kind: 'event', text: 'Aiko Tanaka closed the conversation', time: 'Monday' },
    ],
    history: [],
    note: '',
  },
]

export const firstName = (name: string) => name.split(' ')[0]

export function dueLabel(due: number | null) {
  if (due === null) return ''
  const m = Math.abs(due)
  const span = m >= 60 ? `${Math.floor(m / 60)}h` : `${m}m`
  return due < 0 ? `${span} late` : `${span} left`
}
export const dueTone = (due: number | null) => (due === null ? undefined : due < 0 ? 'late' : due <= 30 ? 'soon' : 'ok')
