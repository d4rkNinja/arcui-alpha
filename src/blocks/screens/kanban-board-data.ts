export type BoardStatus = 'backlog' | 'todo' | 'progress' | 'review' | 'done'
export type BoardPriority = 'urgent' | 'high' | 'medium' | 'low'
export type BoardSubtask = { id: string; title: string; done: boolean }
export type BoardEntry = { id: string; who: string; text: string; when: string; /** A written comment rather than a change. */ comment?: boolean }
export type BoardProject = { id: string; name: string; key: string }
export type BoardIssue = {
  id: string
  project: string
  title: string
  status: BoardStatus
  priority: BoardPriority
  assignee?: string
  labels: string[]
  /** Story points. */
  estimate?: number
  /** ISO day, such as 2026-03-12. */
  due?: string
  description?: string
  subtasks: BoardSubtask[]
  activity: BoardEntry[]
}

export const statuses: { id: BoardStatus; name: string; limit?: number }[] = [
  { id: 'backlog', name: 'Backlog' },
  { id: 'todo', name: 'To do' },
  { id: 'progress', name: 'In progress', limit: 4 },
  { id: 'review', name: 'In review' },
  { id: 'done', name: 'Done' },
]
export const statusName = (id: BoardStatus) => statuses.find((s) => s.id === id)!.name
export const priorities: { id: BoardPriority; name: string }[] = [
  { id: 'urgent', name: 'Urgent' },
  { id: 'high', name: 'High' },
  { id: 'medium', name: 'Medium' },
  { id: 'low', name: 'Low' },
]
export const priorityName = (id: BoardPriority) => priorities.find((p) => p.id === id)!.name
export const labelNames = ['API', 'Frontend', 'Billing', 'Auth', 'Mobile', 'Docs']

export const sampleProjects: BoardProject[] = [
  { id: 'billing', name: 'Billing', key: 'BIL' },
  { id: 'platform', name: 'API platform', key: 'API' },
  { id: 'mobile', name: 'Mobile app', key: 'MOB' },
]
export const samplePeople = ['Ava Mitchell', 'Daniel Kim', 'Emma Collins', 'Marcus Johnson', 'Olivia Bennett']

type Extra = Partial<Omit<BoardIssue, 'id' | 'title' | 'status' | 'priority'>>
const issue = (id: string, status: BoardStatus, priority: BoardPriority, title: string, extra: Extra = {}): BoardIssue => ({
  id,
  project: id.startsWith('BIL') ? 'billing' : id.startsWith('API') ? 'platform' : 'mobile',
  title,
  status,
  priority,
  labels: [],
  subtasks: [],
  activity: [{ id: 'created', who: 'Olivia Bennett', text: 'created the issue', when: 'Mar 2' }],
  ...extra,
})
const tasks = (...list: [string, boolean][]): BoardSubtask[] => list.map(([title, done], i) => ({ id: `s${i}`, title, done }))

export const sampleIssues: BoardIssue[] = [
  issue('BIL-118', 'backlog', 'low', 'Let admins download all receipts as one file', { assignee: 'Emma Collins', labels: ['Billing'], estimate: 3 }),
  issue('BIL-121', 'backlog', 'medium', 'Show the next renewal date on the plan page', { labels: ['Frontend'], estimate: 2 }),
  issue('BIL-109', 'todo', 'high', 'Retry failed card payments after three days', { assignee: 'Daniel Kim', labels: ['Billing', 'API'], estimate: 5, due: '2026-03-13', description: 'Retry on day 3 and day 7, then pause the workspace and email the billing contact.', subtasks: tasks(['Store the failure reason', true], ['Schedule the retry job', false], ['Write the email', false]) }),
  issue('BIL-112', 'todo', 'medium', 'Add a tax ID field to the billing form', { assignee: 'Ava Mitchell', labels: ['Frontend'], estimate: 2, due: '2026-03-18' }),
  issue('BIL-115', 'todo', 'low', 'Document the refund steps for support', { assignee: 'Marcus Johnson', labels: ['Docs'], estimate: 1 }),
  issue('BIL-104', 'progress', 'urgent', 'Fix rounding on prorated invoice totals', { assignee: 'Ava Mitchell', labels: ['Billing'], estimate: 3, due: '2026-03-09', description: 'Totals differ by one cent when a seat is added mid cycle.', subtasks: tasks(['Reproduce with yearly plans', true], ['Round once, at the invoice total', false]), activity: [{ id: 'created', who: 'Olivia Bennett', text: 'created the issue', when: 'Mar 2' }, { id: 'c1', who: 'Daniel Kim', text: 'Support has four reports of this from last week.', when: 'Mar 6', comment: true }] }),
  issue('BIL-106', 'progress', 'high', 'Move invoice PDFs to the new renderer', { assignee: 'Emma Collins', labels: ['API'], estimate: 8, due: '2026-03-16' }),
  issue('BIL-101', 'review', 'medium', 'Email a receipt after each successful payment', { assignee: 'Marcus Johnson', labels: ['Billing'], estimate: 3, due: '2026-03-12' }),
  issue('BIL-097', 'done', 'high', 'Support annual plans in checkout', { assignee: 'Daniel Kim', labels: ['Frontend'], estimate: 5 }),
  issue('BIL-095', 'done', 'medium', 'Show card expiry warnings', { assignee: 'Ava Mitchell', labels: ['Frontend'], estimate: 2 }),

  issue('API-204', 'backlog', 'medium', 'Add cursor pagination to the events endpoint', { labels: ['API'], estimate: 3 }),
  issue('API-198', 'todo', 'high', 'Rate limit public API keys per workspace', { assignee: 'Daniel Kim', labels: ['API', 'Auth'], estimate: 5, due: '2026-03-17' }),
  issue('API-201', 'progress', 'high', 'Sign webhook payloads with a rotating secret', { assignee: 'Ava Mitchell', labels: ['API', 'Auth'], estimate: 5, due: '2026-03-11' }),
  issue('API-192', 'review', 'medium', 'Publish the OpenAPI file with each deploy', { assignee: 'Emma Collins', labels: ['Docs'], estimate: 2 }),
  issue('API-187', 'done', 'urgent', 'Stop duplicate deliveries on retry', { assignee: 'Marcus Johnson', labels: ['API'], estimate: 3 }),

  issue('MOB-061', 'todo', 'medium', 'Keep people signed in after an update', { assignee: 'Olivia Bennett', labels: ['Mobile', 'Auth'], estimate: 3 }),
  issue('MOB-058', 'progress', 'high', 'Approve invoices from a push notification', { assignee: 'Ava Mitchell', labels: ['Mobile'], estimate: 5, due: '2026-03-20' }),
  issue('MOB-052', 'done', 'low', 'Add a dark app icon', { assignee: 'Olivia Bennett', labels: ['Mobile'], estimate: 1 }),
]
