/** Sample records for the CRM contacts screen. All names, companies and amounts are fictional. */
export type CrmTag = 'Customer' | 'Lead' | 'Partner' | 'At risk'
export type CrmDeal = { id: string; name: string; amount: number; stage: number; closeDate?: string }
export type CrmActivity = { id: string; kind: 'call' | 'note' | 'email' | 'meeting' | 'deal'; title: string; body?: string; at: string; author?: string; date: string }
export type CrmContact = {
  id: string
  name: string
  role: string
  company: string
  email: string
  phone: string
  location: string
  owner: string
  tag: CrmTag
  /** Display fallback for the last touch. */
  lastContact: string
  /** ISO day of the last interaction. */
  lastContactAt?: string
  starred?: boolean
  deals: CrmDeal[]
  activity: CrmActivity[]
}
export type CrmOwner = { name: string }
export type CrmTask = { id: string; title: string; contactId: string; due: string; done?: boolean }

const act = (id: string, kind: CrmActivity['kind'], title: string, date: string, at: string, body?: string, author = 'Ryan Sullivan'): CrmActivity => ({ id, kind, title, body, at, author, date })
const deal = (id: string, name: string, amount: number, stage: number, closeDate?: string): CrmDeal => ({ id, name, amount, stage, closeDate })

export const sampleOwners: CrmOwner[] = [{ name: 'Ryan Sullivan' }, { name: 'Emma Collins' }, { name: 'Marcus Johnson' }]

const c = (id: string, name: string, role: string, company: string, tag: CrmTag, owner: string, lastContactAt: string, deals: CrmDeal[], starred = false): CrmContact => {
  const handle = name.toLowerCase().replace(/\s+/g, '.')
  return {
    id, name, role, company, tag, owner, lastContactAt, starred, deals,
    lastContact: lastContactAt,
    email: `${handle}@${company.toLowerCase().replace(/\s+/g, '')}.example`,
    phone: '+1 555 0142',
    location: 'Remote',
    activity: [act(`${id}-a1`, 'email', 'Sent the proposal draft', lastContactAt, '10:20', 'Walked through scope and timeline.'), act(`${id}-a2`, 'meeting', 'Intro call', '2026-10-02', '15:00')],
  }
}

export const sampleContacts: CrmContact[] = [
  c('c1', 'Olivia Bennett', 'Head of Procurement', 'Stripe', 'Customer', 'Ryan Sullivan', '2026-11-12', [deal('d1', 'Platform renewal', 100000, 2, '2026-12-15'), deal('d2', 'Support add-on', 72500, 1, '2027-01-10')], true),
  c('c2', 'Marcus Johnson', 'Operations Lead', 'Lumen Health', 'Lead', 'Emma Collins', '2026-11-11', [deal('d3', 'Pilot rollout', 36000, 0, '2027-01-20')]),
  c('c3', 'Emma Collins', 'Product Director', 'Netflix', 'Lead', 'Marcus Johnson', '2026-11-11', [deal('d4', 'Studio licence', 88000, 1, '2026-12-30')], true),
  c('c4', 'Nathan Cole', 'Engineering Manager', 'GitHub', 'Customer', 'Ryan Sullivan', '2026-11-10', [deal('d5', 'Seats expansion', 72000, 2, '2026-12-05')]),
  c('c5', 'Sofia Ramirez', 'Marketing Director', 'Spotify', 'Partner', 'Emma Collins', '2026-11-09', [], true),
  c('c6', 'Mateo Alvarez', 'Data Lead', 'NVIDIA', 'Lead', 'Ryan Sullivan', '2026-11-08', [deal('d6', 'Analytics suite', 46000, 0, '2027-02-01')]),
  c('c7', 'Hannah Walsh', 'Founder', 'Substack', 'Partner', 'Marcus Johnson', '2026-11-06', [deal('d7', 'Referral programme', 38400, 3, '2026-11-04')]),
  c('c8', 'Jasmine Brooks', 'Design Lead', 'Orbit Labs', 'Lead', 'Ryan Sullivan', '2026-11-04', [deal('d8', 'Design tooling', 62000, 1, '2027-01-15')]),
  c('c9', 'Tyler Hayes', 'IT Manager', 'Harbor Freight Co', 'Customer', 'Emma Collins', '2026-11-03', [deal('d9', 'Security review', 41600, 2, '2026-12-12')]),
  c('c10', 'Chloe Nguyen', 'Chief of Staff', 'Fable Studio', 'Partner', 'Ryan Sullivan', '2026-10-30', []),
  c('c11', 'Daniel Kim', 'Finance Director', 'Kiln Systems', 'At risk', 'Marcus Johnson', '2026-10-24', [deal('d10', 'Annual contract', 58000, 2, '2026-12-01')]),
  c('c12', 'Diane Foster', 'VP Sales', 'Quill Media', 'At risk', 'Emma Collins', '2026-10-20', [deal('d11', 'Regional launch', 64000, 1, '2027-01-05')]),
  c('c13', 'Andre Williams', 'Developer Advocate', 'Vantage Cloud', 'Partner', 'Marcus Johnson', '2026-10-12', []),
]

export const sampleTasks: CrmTask[] = [
  { id: 't1', title: 'Send revised quote', contactId: 'c11', due: '2026-11-10' },
  { id: 't2', title: 'Book renewal call', contactId: 'c1', due: '2026-11-11' },
  { id: 't3', title: 'Share security questionnaire', contactId: 'c9', due: '2026-11-13' },
  { id: 't4', title: 'Prepare pilot scope', contactId: 'c2', due: '2026-11-14' },
  { id: 't5', title: 'Follow up on launch plan', contactId: 'c12', due: '2026-11-17' },
  { id: 't6', title: 'Send case study', contactId: 'c5', due: '2026-11-19' },
]

export const dayDiff = (iso: string, today: string) => Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${iso}T00:00:00Z`)) / 86400000)

export function formatDay(iso: string | undefined, today: string, fallback = ''): string {
  if (!iso) return fallback
  const d = dayDiff(iso, today)
  if (d === 0) return 'Today'
  if (d === 1) return 'Yesterday'
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export const openPipeline = (contact: CrmContact, lastStage: number) => contact.deals.filter((d) => d.stage < lastStage).reduce((sum, d) => sum + d.amount, 0)
