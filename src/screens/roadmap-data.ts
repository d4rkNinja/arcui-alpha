/** Sample plan, types and date helpers for the roadmap screen. Replace the sample data with your own. */
export type GanttZoom = 'day' | 'week' | 'month'
export type GanttGrouping = 'phase' | 'team' | 'owner'

export interface GanttGroup {
  /** Stable id used by tasks. */
  id: string
  /** Phase name. */
  name: string
}
export interface GanttTeam {
  /** Stable id used by tasks. */
  id: string
  /** Team name. */
  name: string
}
export interface GanttTask {
  /** Stable id. */
  id: string
  /** Task name. */
  name: string
  /** Id of the phase the task belongs to. */
  group: string
  /** First day, as an ISO date. */
  start: string
  /** Last day, inclusive, as an ISO date. A milestone uses start only. */
  end: string
  /** Done share from 0 to 1. */
  progress?: number
  /** Owner's full name. */
  assignee?: string
  /** Ids of tasks that must end before this one starts. */
  dependsOn?: string[]
  /** Draws a diamond on the start day. */
  milestone?: boolean
  /** Team id. */
  team?: string
  /** Marks the task as at risk even when its dates are fine. */
  atRisk?: boolean
}
export interface GanttChange {
  /** Task that changed. */
  id: string
  start: string
  end: string
  kind: 'move' | 'resize' | 'edit' | 'add' | 'delete' | 'undo' | 'reset'
}
export interface GanttUpdate {
  id: string
  /** Who made the change. */
  person: string
  text: string
  /** When, as plain text. */
  at: string
}
export type GanttStatus = 'done' | 'conflict' | 'behind' | 'active' | 'upcoming'

export const TODAY = '2026-11-12'
export const GROUPS: GanttGroup[] = [
  { id: 'discovery', name: 'Discovery' },
  { id: 'design', name: 'Design' },
  { id: 'build', name: 'Build' },
  { id: 'launch', name: 'Launch' },
]
export const TEAMS: GanttTeam[] = [{ id: 'research', name: 'Research' }, { id: 'design', name: 'Design' }, { id: 'web', name: 'Web' }, { id: 'mobile', name: 'Mobile' }, { id: 'growth', name: 'Growth' }]
export const PEOPLE = ['Emma Collins', 'Daniel Kim', 'Sofia Ramirez', 'Marcus Johnson', 'Jasmine Brooks', 'Ryan Sullivan']

export const TASKS: GanttTask[] = [
  { id: 'd1', name: 'User interviews', group: 'discovery', team: 'research', assignee: 'Jasmine Brooks', start: '2026-10-05', end: '2026-10-09', progress: 1 },
  { id: 'd2', name: 'Competitive audit', group: 'discovery', team: 'research', assignee: 'Marcus Johnson', start: '2026-10-08', end: '2026-10-12', progress: 1 },
  { id: 'd3', name: 'Research readout', group: 'discovery', team: 'research', assignee: 'Jasmine Brooks', start: '2026-10-12', end: '2026-10-12', milestone: true, progress: 1, dependsOn: ['d2'] },
  { id: 'g1', name: 'Design principles', group: 'design', team: 'design', assignee: 'Sofia Ramirez', start: '2026-10-12', end: '2026-10-23', progress: 1 },
  { id: 'g2', name: 'Core screens', group: 'design', team: 'design', assignee: 'Sofia Ramirez', start: '2026-10-26', end: '2026-11-13', progress: 0.7 },
  { id: 'g3', name: 'Motion specs', group: 'design', team: 'design', assignee: 'Marcus Johnson', start: '2026-11-02', end: '2026-11-16', progress: 0.45 },
  { id: 'g4', name: 'Design handoff', group: 'design', team: 'design', assignee: 'Sofia Ramirez', start: '2026-11-16', end: '2026-11-16', milestone: true, progress: 0, dependsOn: ['g2'] },
  { id: 'api', name: 'API contracts', group: 'build', team: 'web', assignee: 'Daniel Kim', start: '2026-10-26', end: '2026-11-06', progress: 1 },
  { id: 'sync', name: 'Offline sync', group: 'build', team: 'mobile', assignee: 'Ryan Sullivan', start: '2026-11-09', end: '2026-11-27', progress: 0.2, dependsOn: ['api'] },
  { id: 'pay', name: 'Payments with Stripe', group: 'build', team: 'web', assignee: 'Daniel Kim', start: '2026-11-09', end: '2026-11-27', progress: 0.35, dependsOn: ['api'] },
  { id: 'onb', name: 'Onboarding flow', group: 'build', team: 'growth', assignee: 'Emma Collins', start: '2026-11-12', end: '2026-11-24', progress: 0.05, dependsOn: ['api'], atRisk: true },
  { id: 'ios', name: 'iOS app', group: 'build', team: 'mobile', assignee: 'Ryan Sullivan', start: '2026-11-09', end: '2026-12-04', progress: 0.25, dependsOn: ['api'] },
  { id: 'and', name: 'Android app', group: 'build', team: 'mobile', assignee: 'Emma Collins', start: '2026-11-18', end: '2026-12-08', progress: 0, dependsOn: ['api'] },
  { id: 'l1', name: 'Beta program', group: 'launch', team: 'growth', assignee: 'Marcus Johnson', start: '2026-11-16', end: '2026-12-09', progress: 0 },
  { id: 'l2', name: 'Beta freeze', group: 'launch', team: 'web', assignee: 'Daniel Kim', start: '2026-12-09', end: '2026-12-09', milestone: true, progress: 0 },
  { id: 'l3', name: 'Docs and changelog', group: 'launch', team: 'growth', assignee: 'Jasmine Brooks', start: '2026-11-30', end: '2026-12-11', progress: 0 },
  { id: 'l4', name: 'Launch campaign', group: 'launch', team: 'growth', assignee: 'Marcus Johnson', start: '2026-12-01', end: '2026-12-17', progress: 0 },
  { id: 'l5', name: 'Public launch', group: 'launch', team: 'growth', assignee: 'Emma Collins', start: '2026-12-18', end: '2026-12-18', milestone: true, progress: 0 },
]
export const UPDATES: GanttUpdate[] = [
  { id: 'u1', person: 'Daniel Kim', text: 'Finished API contracts', at: '2 days ago' },
  { id: 'u2', person: 'Sofia Ramirez', text: 'Moved Core screens to 70% done', at: 'Yesterday' },
  { id: 'u3', person: 'Emma Collins', text: 'Flagged Onboarding flow as at risk', at: 'Today' },
]

const MS = 86400000
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
export const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
export const addDays = (iso: string, n: number) => toIso(toMs(iso) + n * MS)
export const diffDays = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / MS)
export const formatDate = (iso: string) => `${months[new Date(toMs(iso)).getUTCMonth()]} ${new Date(toMs(iso)).getUTCDate()}`

/** The calendar starts on the Monday a week before the first task and ends four weeks after the last. */
export function rangeOf(tasks: GanttTask[], today: string) {
  const starts = [...tasks.map((t) => t.start), today].sort()
  const ends = [...tasks.map((t) => t.end), today].sort()
  const first = addDays(starts[0], -7)
  const weekday = (new Date(toMs(first)).getUTCDay() + 6) % 7
  const start = addDays(first, -weekday)
  const end = addDays(ends[ends.length - 1], 28)
  return { start, days: diffDays(start, end) + 1 }
}

/** Derived status: done, conflict, behind, active or upcoming. */
export function statusOf(task: GanttTask, tasks: GanttTask[], today: string): GanttStatus {
  const progress = task.progress ?? 0
  if (progress >= 1) return 'done'
  const conflict = task.atRisk || (task.dependsOn ?? []).some((id) => {
    const dep = tasks.find((t) => t.id === id)
    return dep ? dep.end >= task.start && dep.id !== task.id : false
  })
  if (conflict) return 'conflict'
  if (today < task.start) return 'upcoming'
  const span = diffDays(task.start, task.end) + 1
  const elapsed = Math.min(1, (diffDays(task.start, today) + 1) / span)
  return progress < elapsed - 0.15 && !task.milestone ? 'behind' : 'active'
}

export const statusLabel: Record<GanttStatus, string> = { done: 'Done', conflict: 'Conflict', behind: 'Behind', active: 'On track', upcoming: 'Not started' }
