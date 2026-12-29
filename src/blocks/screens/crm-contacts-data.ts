export type CrmStatus = 'Lead' | 'Trial' | 'Customer' | 'Churned'
export type CrmStage = 'Discovery' | 'Proposal' | 'Negotiation' | 'Won' | 'Lost'
export type CrmKind = 'call' | 'email' | 'meeting' | 'note'
export type CrmEntry = { id: string; kind: CrmKind; who: string; text: string; /** ISO day. */ date: string }
export type CrmDeal = { id: string; name: string; value: number; stage: CrmStage }
export type CrmTask = { id: string; title: string; /** ISO day. */ due: string; done: boolean }
export type CrmContact = {
  id: string
  name: string
  role: string
  company: string
  email: string
  phone: string
  status: CrmStatus
  owner: string
  favorite?: boolean
  deals: CrmDeal[]
  tasks: CrmTask[]
  activity: CrmEntry[]
}

export const statuses: CrmStatus[] = ['Lead', 'Trial', 'Customer', 'Churned']
export const stages: CrmStage[] = ['Discovery', 'Proposal', 'Negotiation', 'Won', 'Lost']
export const statusTone = { Lead: 'info', Trial: 'warning', Customer: 'success', Churned: 'neutral' } as const
export const sampleOwners = ['Ava Mitchell', 'Daniel Kim', 'Emma Collins']

const person = (id: string, name: string, role: string, company: string, status: CrmStatus, owner: string, last: string, extra: Partial<CrmContact> = {}): CrmContact => ({
  id,
  name,
  role,
  company,
  status,
  owner,
  email: `${name.toLowerCase().replace(' ', '.')}@${company.toLowerCase().replace(/[^a-z]/g, '')}.example`,
  phone: `+1 415 555 01${id.padStart(2, '0')}`,
  deals: [],
  tasks: [],
  activity: [{ id: 'a1', kind: 'email', who: owner, text: 'Sent a follow up with the pricing summary.', date: last }],
  ...extra,
})

export const sampleContacts: CrmContact[] = [
  person('1', 'Olivia Bennett', 'Head of operations', 'Fernway', 'Customer', 'Ava Mitchell', '2026-03-09', {
    favorite: true,
    deals: [{ id: 'd1', name: 'Fernway renewal', value: 24000, stage: 'Negotiation' }, { id: 'd2', name: 'Extra seats', value: 4800, stage: 'Won' }],
    tasks: [{ id: 't1', title: 'Send the signed order form', due: '2026-03-10', done: false }],
    activity: [
      { id: 'a2', kind: 'meeting', who: 'Ava Mitchell', text: 'Renewal review. Legal wants the data agreement updated before signing.', date: '2026-03-09' },
      { id: 'a1', kind: 'email', who: 'Ava Mitchell', text: 'Sent the usage report for February.', date: '2026-03-02' },
    ],
  }),
  person('2', 'Marcus Johnson', 'Engineering lead', 'Quill Labs', 'Trial', 'Daniel Kim', '2026-03-06', {
    deals: [{ id: 'd3', name: 'Quill Labs team plan', value: 9600, stage: 'Proposal' }],
    tasks: [{ id: 't2', title: 'Check in before the trial ends', due: '2026-03-12', done: false }],
  }),
  person('3', 'Jasmine Brooks', 'Finance manager', 'Harbor Health', 'Lead', 'Emma Collins', '2026-02-18', {
    deals: [{ id: 'd4', name: 'Harbor Health rollout', value: 36000, stage: 'Discovery' }],
    tasks: [{ id: 't3', title: 'Book a security walkthrough', due: '2026-03-05', done: false }],
  }),
  person('4', 'Ryan Sullivan', 'Founder', 'Tallyroot', 'Customer', 'Ava Mitchell', '2026-03-04', { favorite: true, deals: [{ id: 'd5', name: 'Annual plan', value: 7200, stage: 'Won' }] }),
  person('5', 'Sofia Ramirez', 'Product director', 'Meridian Freight', 'Lead', 'Daniel Kim', '2026-02-12', { deals: [{ id: 'd6', name: 'Meridian pilot', value: 12000, stage: 'Discovery' }] }),
  person('6', 'Hannah Walsh', 'People operations', 'Fernway', 'Customer', 'Emma Collins', '2026-03-08'),
  person('7', 'Jordan Reyes', 'CTO', 'Plainfield', 'Trial', 'Ava Mitchell', '2026-03-07', {
    deals: [{ id: 'd7', name: 'Plainfield platform plan', value: 18000, stage: 'Proposal' }],
    tasks: [{ id: 't4', title: 'Share the API rate limits', due: '2026-03-16', done: false }],
  }),
  person('8', 'Diane Foster', 'Procurement', 'Harbor Health', 'Lead', 'Emma Collins', '2026-02-20'),
  person('9', 'Andre Williams', 'Support manager', 'Quill Labs', 'Churned', 'Daniel Kim', '2026-01-28', { deals: [{ id: 'd8', name: 'Support add-on', value: 3600, stage: 'Lost' }] }),
  person('10', 'Chloe Nguyen', 'Design lead', 'Tallyroot', 'Customer', 'Ava Mitchell', '2026-03-03', { tasks: [{ id: 't5', title: 'Ask for feedback on the new editor', due: '2026-03-04', done: true }] }),
]
