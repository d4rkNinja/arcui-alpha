/** Sample workspace for the fictional company Tidewater. Replace with your own records. */
export type Stage = 'Planned' | 'In progress' | 'Review' | 'Done'
export type Health = 'On track' | 'At risk' | 'Off track'

export interface ProjectTask {
  /** Stable id. */
  id: string
  /** Task title. */
  title: string
  /** Id of the milestone the task belongs to. */
  milestone: string
  /** Current stage. */
  stage: Stage
  /** Due date as shown, such as Nov 12. */
  due: string
  /** Due date as month * 100 + day, used for the overdue check. */
  dueKey: number
  /** Person it is assigned to. */
  assignee: string
}

export interface ProjectMilestone {
  /** Stable id. */
  id: string
  /** Display name. */
  name: string
}

export interface ProjectRecord {
  /** Stable id: checkout, mobile, api or brand. */
  id: string
  /** Display name. */
  name: string
  /** One line summary. */
  summary: string
  /** Starting health. */
  health: Health
  /** Launch date as shown. */
  launch: string
  /** Everyone on the project. */
  members: string[]
  /** Milestones in order. */
  milestones: ProjectMilestone[]
  /** Milestone that opens first. */
  focus: string
}

export interface ActivityEntry {
  /** Stable id. */
  id: string
  /** Who did it. */
  who: string
  /** What happened. */
  text: string
  /** When, as shown. */
  when: string
  /** Kind of event, used by the filter. */
  kind: 'task' | 'comment' | 'status'
}

/** The date the sample data is set on: Thursday 12 November 2026, as month * 100 + day. */
export const today = 1112

const t = (id: string, title: string, milestone: string, stage: Stage, due: string, assignee: string): ProjectTask => {
  const [month, day] = due.split(' ')
  const key = ({ Oct: 1000, Nov: 1100, Dec: 1200, Jan: 1300 } as Record<string, number>)[month] ?? 1400
  return { id, title, milestone, stage, due, dueKey: key + Number(day), assignee }
}

export const projectRecords: ProjectRecord[] = [
  {
    id: 'checkout', name: 'Checkout redesign', summary: 'Saved cards, wallets and faster address entry.', health: 'On track', launch: 'Dec 12',
    members: ['Emma Collins', 'Marcus Johnson', 'Jasmine Brooks', 'Nathan Cole', 'Olivia Bennett', 'Daniel Kim'],
    milestones: [{ id: 'cards', name: 'Saved cards' }, { id: 'wallets', name: 'Wallets' }, { id: 'address', name: 'Address autocomplete' }], focus: 'address',
  },
  {
    id: 'mobile', name: 'Mobile app 3.0', summary: 'Offline mode and a faster launch on older phones.', health: 'At risk', launch: 'Jan 20',
    members: ['Mateo Alvarez', 'Sofia Ramirez', 'Emma Collins'], milestones: [{ id: 'offline', name: 'Offline mode' }], focus: 'offline',
  },
  {
    id: 'api', name: 'Partner API', summary: 'Webhooks and scoped keys for integration partners.', health: 'On track', launch: 'Dec 4',
    members: ['Daniel Kim', 'Ryan Sullivan', 'Emma Collins'], milestones: [{ id: 'hooks', name: 'Webhooks' }], focus: 'hooks',
  },
  {
    id: 'brand', name: 'Brand refresh', summary: 'A calmer identity across product and marketing.', health: 'Off track', launch: 'Feb 3',
    members: ['Jasmine Brooks', 'Chloe Nguyen', 'Sofia Ramirez'], milestones: [{ id: 'identity', name: 'Identity' }], focus: 'identity',
  },
]

export const projectTasks: ProjectTask[] = [
  t('a1', 'Design states for unmatched addresses', 'address', 'In progress', 'Nov 12', 'Emma Collins'),
  t('a2', 'Autocomplete field with keyboard support', 'address', 'In progress', 'Nov 14', 'Marcus Johnson'),
  t('a3', 'Address lookup service behind a feature flag', 'address', 'Review', 'Nov 13', 'Daniel Kim'),
  t('a4', 'Copy for address errors and hints', 'address', 'Review', 'Nov 10', 'Jasmine Brooks'),
  t('a5', 'Validate postcodes for the UK, Germany and Switzerland', 'address', 'Planned', 'Nov 18', 'Nathan Cole'),
  t('a6', 'Track the autocomplete accept rate', 'address', 'Planned', 'Nov 19', 'Olivia Bennett'),
  t('a7', 'Pick an address data provider', 'address', 'Done', 'Nov 3', 'Daniel Kim'),
  t('a8', 'Write the address entry brief', 'address', 'Done', 'Nov 2', 'Emma Collins'),
  t('c1', 'Card vault migration plan', 'cards', 'Done', 'Oct 20', 'Nathan Cole'),
  t('c2', 'Saved card list design', 'cards', 'Done', 'Oct 24', 'Jasmine Brooks'),
  t('c3', 'Remove card confirmation', 'cards', 'Done', 'Oct 29', 'Marcus Johnson'),
  t('c4', 'Default card selection', 'cards', 'Done', 'Nov 1', 'Marcus Johnson'),
  t('c5', 'Expired card reminders', 'cards', 'Done', 'Nov 4', 'Daniel Kim'),
  t('c6', 'Card nickname field', 'cards', 'In progress', 'Nov 16', 'Emma Collins'),
  t('w1', 'Wallet button placement test', 'wallets', 'Done', 'Nov 5', 'Jasmine Brooks'),
  t('w2', 'Wallet payment sheet integration', 'wallets', 'In progress', 'Nov 20', 'Marcus Johnson'),
  t('w3', 'Fallback when a wallet is unavailable', 'wallets', 'Planned', 'Nov 23', 'Daniel Kim'),
  t('w4', 'Wallet receipts', 'wallets', 'Planned', 'Nov 25', 'Olivia Bennett'),
  t('w5', 'Wallet analytics events', 'wallets', 'Planned', 'Nov 26', 'Nathan Cole'),
  t('w6', 'Wallet accessibility review', 'wallets', 'Planned', 'Dec 1', 'Emma Collins'),
  t('m1', 'Cache the last sync on device', 'offline', 'Done', 'Nov 6', 'Mateo Alvarez'),
  t('m2', 'Queue edits while offline', 'offline', 'In progress', 'Nov 17', 'Mateo Alvarez'),
  t('m3', 'Conflict messages', 'offline', 'Planned', 'Nov 24', 'Sofia Ramirez'),
  t('m4', 'Offline banner', 'offline', 'Planned', 'Nov 27', 'Emma Collins'),
  t('p1', 'Signing key rotation', 'hooks', 'Done', 'Nov 3', 'Daniel Kim'),
  t('p2', 'Delivery retries', 'hooks', 'Done', 'Nov 9', 'Daniel Kim'),
  t('p3', 'Webhook log screen', 'hooks', 'Review', 'Nov 13', 'Ryan Sullivan'),
  t('p4', 'Partner onboarding guide', 'hooks', 'Planned', 'Nov 21', 'Emma Collins'),
  t('b1', 'Logo exploration', 'identity', 'Planned', 'Nov 30', 'Jasmine Brooks'),
  t('b2', 'Colour and type direction', 'identity', 'Planned', 'Dec 7', 'Sofia Ramirez'),
  t('b3', 'Brand voice notes', 'identity', 'Planned', 'Dec 10', 'Chloe Nguyen'),
]

export const projectActivity: ActivityEntry[] = [
  { id: 'e1', who: 'Marcus Johnson', text: 'moved Autocomplete field with keyboard support to In progress', when: 'Today', kind: 'task' },
  { id: 'e2', who: 'Jasmine Brooks', text: 'commented on Copy for address errors and hints', when: 'Today', kind: 'comment' },
  { id: 'e3', who: 'Daniel Kim', text: 'sent Address lookup service behind a feature flag to Review', when: 'Yesterday', kind: 'task' },
  { id: 'e4', who: 'Emma Collins', text: 'set the project to On track', when: 'Nov 9', kind: 'status' },
  { id: 'e5', who: 'Nathan Cole', text: 'commented on Wallet payment sheet integration', when: 'Nov 8', kind: 'comment' },
  { id: 'e6', who: 'Daniel Kim', text: 'completed Pick an address data provider', when: 'Nov 3', kind: 'task' },
]

export const inboxItems = [
  { id: 'i1', text: 'Jasmine Brooks mentioned you in Copy for address errors and hints', when: '2h' },
  { id: 'i2', text: 'Daniel Kim sent Address lookup service behind a feature flag to Review', when: '5h' },
  { id: 'i3', text: 'Launch date for Checkout redesign is Dec 12', when: 'Yesterday' },
]

export const stages: Stage[] = ['Planned', 'In progress', 'Review', 'Done']
