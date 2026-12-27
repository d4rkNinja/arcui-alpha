/** Sample records for the client desk screen of a marine salvage team. All names, organisations and amounts are fictional. */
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

const act = (id: string, kind: CrmActivity['kind'], title: string, date: string, at: string, body?: string, author = 'Ingrid Salo'): CrmActivity => ({ id, kind, title, body, at, author, date })
const deal = (id: string, name: string, amount: number, stage: number, closeDate?: string): CrmDeal => ({ id, name, amount, stage, closeDate })

export const sampleOwners: CrmOwner[] = [{ name: 'Ingrid Salo' }, { name: 'Tomasz Rekke' }, { name: 'Kwame Adjei' }]

const c = (id: string, name: string, role: string, company: string, tag: CrmTag, owner: string, lastContactAt: string, deals: CrmDeal[], location: string, starred = false): CrmContact => {
  const handle = name.toLowerCase().replace(/\s+/g, '.')
  return {
    id, name, role, company, tag, owner, lastContactAt, starred, deals, location,
    lastContact: lastContactAt,
    email: `${handle}@${company.toLowerCase().replace(/[^a-z0-9]+/g, '')}.example`,
    phone: '+354 555 0142',
    activity: [act(`${id}-a1`, 'email', 'Sent the survey quote', lastContactAt, '10:20', 'Covers survey days, vessel hire and the weather standby rate.'), act(`${id}-a2`, 'meeting', 'Site visit on the quay', '2026-10-02', '15:00')],
  }
}

export const sampleContacts: CrmContact[] = [
  c('c1', 'Marit Oyelaran', 'Harbour master', 'Harrow Point Port Authority', 'Customer', 'Ingrid Salo', '2026-11-12', [deal('d1', 'Channel wreck removal', 184500, 2, '2026-12-15'), deal('d2', 'Berth four debris sweep', 47200, 1, '2027-01-10')], 'Harrow Point', true),
  c('c2', 'Callum Ferreira', 'Claims manager', 'Lowen Marine Insurance', 'Lead', 'Tomasz Rekke', '2026-11-11', [deal('d3', 'Trawler hull survey', 23750, 0, '2027-01-20')], 'Lowen'),
  c('c3', 'Daria Voss', 'Fleet superintendent', 'Brightwater Shipping', 'Lead', 'Kwame Adjei', '2026-11-11', [deal('d4', 'Lost container recovery', 112300, 1, '2026-12-30')], 'Brightwater', true),
  c('c4', 'Anselm Okafor', 'Operations manager', 'Calder Island Ferries', 'Customer', 'Ingrid Salo', '2026-11-10', [deal('d5', 'Slipway anchor retrieval', 58900, 2, '2026-12-05')], 'Calder Island'),
  c('c5', 'Ruth Valdis', 'Heritage officer', 'Verdigris Heritage Trust', 'Partner', 'Tomasz Rekke', '2026-11-09', [], 'Skerry Bay', true),
  c('c6', 'Hugo Lindgren', 'Technical lead', 'Gannet Offshore Wind', 'Lead', 'Ingrid Salo', '2026-11-08', [deal('d6', 'Cable retrieval, array two', 69800, 0, '2027-02-01')], 'Aberlour'),
  c('c7', 'Imani Castellan', 'Founder', 'Saltmarsh Fisheries Co-op', 'Partner', 'Kwame Adjei', '2026-11-06', [deal('d7', 'Net and pot clearance', 21650, 3, '2026-11-04')], 'Saltmarsh'),
  c('c8', 'Piet Vandermeer', 'Dredging foreman', 'Piers and Weir Dredging', 'Lead', 'Ingrid Salo', '2026-11-04', [deal('d8', 'Barge wreck survey', 39400, 1, '2027-01-15')], 'Piers Reach'),
  c('c9', 'Saoirse Delacroix', 'Port engineer', 'Skerry Bay Harbour', 'Customer', 'Tomasz Rekke', '2026-11-03', [deal('d9', 'Quay wall inspection', 27300, 2, '2026-12-12')], 'Skerry Bay'),
  c('c10', 'Bram Hollis', 'Commodore', 'Ostrander Yacht Club', 'Partner', 'Ingrid Salo', '2026-10-30', [], 'Ostrander'),
  c('c11', 'Nadia Brenneman', 'Finance director', 'Northline Tankers', 'At risk', 'Kwame Adjei', '2026-10-24', [deal('d10', 'Annual standby contract', 92600, 2, '2026-12-01')], 'Northline'),
  c('c12', 'Felix Aragon', 'Marine superintendent', 'Ashgrove Container Lines', 'At risk', 'Tomasz Rekke', '2026-10-20', [deal('d11', 'Lashing gear recovery', 33850, 1, '2027-01-05')], 'Ashgrove'),
  c('c13', 'Odette Marsh', 'Cable engineer', 'Tidewell Cable Works', 'Partner', 'Kwame Adjei', '2026-10-12', [], 'Tidewell'),
]

export const sampleTasks: CrmTask[] = [
  { id: 't1', title: 'Send revised day rate', contactId: 'c11', due: '2026-11-10' },
  { id: 't2', title: 'Book the survey slot', contactId: 'c1', due: '2026-11-11' },
  { id: 't3', title: 'Share the lifting plan', contactId: 'c9', due: '2026-11-13' },
  { id: 't4', title: 'Prepare the permit application', contactId: 'c2', due: '2026-11-14' },
  { id: 't5', title: 'Follow up on the tender', contactId: 'c12', due: '2026-11-17' },
  { id: 't6', title: 'Send the last recovery report', contactId: 'c5', due: '2026-11-19' },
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
