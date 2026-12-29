/** Sample projects for ProjectBoard. Every name, date and number is made up. */

export type Stage = 'progress' | 'review' | 'planned' | 'done'
export type Priority = 'Low' | 'Medium' | 'High'
export type Health = 'on-track' | 'at-risk' | 'off-track'

export type Subtask = { id: string; title: string; done: boolean }
export type Comment = { id: string; author: string; text: string; when: string }

export type BoardTask = {
  id: string
  projectId: string
  milestoneId: string
  title: string
  stage: Stage
  assignee: string
  priority: Priority
  /** Days from the board's today. Negative is in the past. */
  due: number
  subtasks: Subtask[]
  comments: Comment[]
}

export type Milestone = { id: string; name: string; due: number }

export type BoardProject = {
  id: string
  name: string
  summary: string
  health: Health
  /** Launch date in days from today. */
  launch: number
  members: string[]
  milestones: Milestone[]
}

export type BoardActivity = {
  id: string
  projectId: string
  who: string
  text: string
  kind: 'task' | 'comment'
  /** 0 is today, -1 yesterday. */
  day: number
  time: string
}

/** The fixed day the sample data is read on: Tue 10 Nov 2026. */
const today = Date.UTC(2026, 10, 10)
const format = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
export const dateLabel = (day: number) => format.format(today + day * 86_400_000)
export const toDate = (day: number) => new Date(2026, 10, 10 + day)
export const toDay = (date: Date) => Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - today) / 86_400_000)

export const stages: { id: Stage; label: string }[] = [
  { id: 'progress', label: 'In progress' },
  { id: 'review', label: 'In review' },
  { id: 'planned', label: 'Planned' },
  { id: 'done', label: 'Done' },
]
export const stageLabel = (stage: Stage) => stages.find((s) => s.id === stage)!.label

export const healthLabels: Record<Health, string> = { 'on-track': 'On track', 'at-risk': 'At risk', 'off-track': 'Off track' }

export const sampleViewer = 'Maya Okafor'

export const sampleProjects: BoardProject[] = [
  {
    id: 'billing', name: 'Billing migration', summary: 'Move every workspace to usage based invoices without a gap in charging.', health: 'on-track', launch: 34,
    members: ['Maya Okafor', 'Tomas Lindqvist', 'Priya Nair', 'Noah Fischer', 'Omar Farouk'],
    milestones: [
      { id: 'b1', name: 'Data model', due: -12 },
      { id: 'b2', name: 'Invoice engine', due: 8 },
      { id: 'b3', name: 'Customer portal', due: 22 },
      { id: 'b4', name: 'Cutover', due: 34 },
    ],
  },
  {
    id: 'onboarding', name: 'Mobile onboarding', summary: 'Get a new team from install to first shared project in under five minutes.', health: 'at-risk', launch: 19,
    members: ['Elena Petrova', 'Samir Haddad', 'Aisha Bello', 'Maya Okafor'],
    milestones: [
      { id: 'o1', name: 'Research', due: -9 },
      { id: 'o2', name: 'Sign up flow', due: 4 },
      { id: 'o3', name: 'Store release', due: 19 },
    ],
  },
  {
    id: 'api', name: 'Public API v2', summary: 'Stable pagination, scoped keys and webhooks that can be replayed.', health: 'on-track', launch: 48,
    members: ['Daniel Reyes', 'Tomas Lindqvist', 'Grace Kim', 'Kenji Watanabe'],
    milestones: [
      { id: 'a1', name: 'Design review', due: -3 },
      { id: 'a2', name: 'Private beta', due: 17 },
      { id: 'a3', name: 'General release', due: 48 },
    ],
  },
]

type Seed = [milestone: string, title: string, stage: Stage, assignee: string, due: number, priority?: Priority, steps?: [string, boolean][]]

const seed = (projectId: string, rows: Seed[]): BoardTask[] =>
  rows.map(([milestoneId, title, stage, assignee, due, priority = 'Medium', steps = []], i) => ({
    id: `${projectId}-${i + 1}`, projectId, milestoneId, title, stage, assignee, due, priority,
    subtasks: steps.map(([name, done], n) => ({ id: `${projectId}-${i + 1}-${n}`, title: name, done })),
    comments: [],
  }))

const billing = seed('billing', [
  ['b2', 'Rate usage records into invoice lines', 'progress', 'Tomas Lindqvist', 3, 'High', [['Meter seats and storage', true], ['Apply tiered prices', true], ['Round per line, not per invoice', false], ['Backfill October', false]]],
  ['b2', 'Prorate plan changes mid cycle', 'progress', 'Priya Nair', 5, 'High'],
  ['b2', 'Preview invoice before it is finalised', 'review', 'Noah Fischer', -1, 'Medium', [['Empty state', true], ['Tax breakdown', true]]],
  ['b2', 'Retry failed card charges on a schedule', 'planned', 'Priya Nair', 8],
  ['b2', 'Reconcile totals against the old ledger', 'planned', 'Omar Farouk', 9, 'High'],
  ['b2', 'Credit notes for partial refunds', 'planned', 'Maya Okafor', 12, 'Low'],
  ['b2', 'Invoice number sequence per region', 'done', 'Tomas Lindqvist', -4],
  ['b3', 'Download invoices as PDF', 'planned', 'Noah Fischer', 18],
  ['b3', 'Change billing contact and address', 'planned', 'Priya Nair', 20],
  ['b4', 'Write the rollback plan', 'planned', 'Maya Okafor', 24, 'High'],
  ['b4', 'Tell customers two weeks ahead', 'planned', 'Omar Farouk', 26],
  ['b1', 'Schema for meters and prices', 'done', 'Tomas Lindqvist', -15],
  ['b1', 'Migrate plan catalogue', 'done', 'Priya Nair', -13],
  ['b1', 'Audit trail for price edits', 'done', 'Noah Fischer', -12],
])
billing[0].comments = [
  { id: 'c1', author: 'Priya Nair', text: 'Storage is billed on the daily peak. Should the preview say so?', when: 'Yesterday, 16:40' },
  { id: 'c2', author: 'Tomas Lindqvist', text: 'Yes. I will add it to the line description.', when: 'Today, 09:05' },
]

export const sampleTasks: BoardTask[] = [
  ...billing,
  ...seed('onboarding', [
    ['o2', 'Sign up with a work email link', 'progress', 'Samir Haddad', 2, 'High'],
    ['o2', 'Explain permissions before asking', 'review', 'Aisha Bello', -2],
    ['o2', 'Invite teammates from the first screen', 'planned', 'Samir Haddad', 4],
    ['o2', 'Empty project with a starter checklist', 'planned', 'Elena Petrova', 6],
    ['o3', 'Store screenshots and description', 'planned', 'Aisha Bello', 14, 'Low'],
    ['o3', 'Staged rollout to ten percent', 'planned', 'Maya Okafor', 17],
    ['o1', 'Interview eight new workspace owners', 'done', 'Elena Petrova', -11],
    ['o1', 'Map where people drop off today', 'done', 'Maya Okafor', -9],
  ]),
  ...seed('api', [
    ['a2', 'Cursor pagination on list endpoints', 'progress', 'Grace Kim', 7],
    ['a2', 'Scoped keys with expiry', 'progress', 'Tomas Lindqvist', 11, 'High'],
    ['a2', 'Replay a webhook delivery', 'planned', 'Grace Kim', 15],
    ['a2', 'Beta guide with copyable requests', 'planned', 'Kenji Watanabe', 16],
    ['a3', 'Rate limit headers', 'planned', 'Daniel Reyes', 30, 'Low'],
    ['a1', 'Agree the error format', 'done', 'Daniel Reyes', -5],
    ['a1', 'Review breaking changes with support', 'done', 'Kenji Watanabe', -3],
  ]),
]

const act = (id: string, projectId: string, who: string, text: string, day: number, time: string, kind: BoardActivity['kind'] = 'task'): BoardActivity => ({ id, projectId, who, text, day, time, kind })

export const sampleActivity: BoardActivity[] = [
  act('e1', 'billing', 'Tomas Lindqvist', 'replied on Rate usage records into invoice lines', 0, '09:05', 'comment'),
  act('e2', 'billing', 'Noah Fischer', 'moved Preview invoice before it is finalised to In review', 0, '08:40'),
  act('e3', 'billing', 'Priya Nair', 'commented on Rate usage records into invoice lines', -1, '16:40', 'comment'),
  act('e4', 'billing', 'Tomas Lindqvist', 'completed Invoice number sequence per region', -1, '11:12'),
  act('e5', 'billing', 'Maya Okafor', 'added Write the rollback plan', -4, '14:03'),
  act('e6', 'onboarding', 'Aisha Bello', 'moved Explain permissions before asking to In review', 0, '10:20'),
  act('e7', 'onboarding', 'Elena Petrova', 'completed Interview eight new workspace owners', -6, '15:30'),
  act('e8', 'api', 'Grace Kim', 'started Cursor pagination on list endpoints', 0, '09:48'),
  act('e9', 'api', 'Kenji Watanabe', 'completed Review breaking changes with support', -3, '17:05'),
]
