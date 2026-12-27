/** Sample season plan, types and date helpers for the roadmap screen. Replace the sample data with your own. */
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

export const TODAY = '2026-11-19'
export const GROUPS: GanttGroup[] = [
  { id: 'sourcing', name: 'Sourcing' },
  { id: 'freight', name: 'Sea freight' },
  { id: 'landing', name: 'Landing and duty' },
  { id: 'market', name: 'Blend and sale' },
]
export const TEAMS: GanttTeam[] = [{ id: 'buying', name: 'Sourcing desk' }, { id: 'logistics', name: 'Freight desk' }, { id: 'blending', name: 'Blend house' }, { id: 'room', name: 'Tasting bar' }, { id: 'online', name: 'Web shop' }]
export const PEOPLE = ['Odette Maramba', 'Kofi Brandvold', 'Leilani Szabo', 'Teodor Ashgrove', 'Nadira Voss', 'Pim Calloway']

export const TASKS: GanttTask[] = [
  { id: 'a1', name: 'Walk the high gardens', group: 'sourcing', team: 'buying', assignee: 'Nadira Voss', start: '2026-09-28', end: '2026-10-02', progress: 1 },
  { id: 'a2', name: 'Taste and grade the lots', group: 'sourcing', team: 'buying', assignee: 'Teodor Ashgrove', start: '2026-10-05', end: '2026-10-09', progress: 1, dependsOn: ['a1'] },
  { id: 'a3', name: 'Buying list signed', group: 'sourcing', team: 'buying', assignee: 'Nadira Voss', start: '2026-10-12', end: '2026-10-12', milestone: true, progress: 1, dependsOn: ['a2'] },
  { id: 'a4', name: 'Garden contracts', group: 'sourcing', team: 'buying', assignee: 'Odette Maramba', start: '2026-10-13', end: '2026-10-23', progress: 1, dependsOn: ['a3'] },
  { id: 'f1', name: 'Reserve reefer slots', group: 'freight', team: 'logistics', assignee: 'Pim Calloway', start: '2026-10-13', end: '2026-10-21', progress: 1, dependsOn: ['a3'] },
  { id: 'f5', name: 'Cargo cover letter', group: 'freight', team: 'logistics', assignee: 'Kofi Brandvold', start: '2026-10-26', end: '2026-11-06', progress: 1 },
  { id: 'f2', name: 'Pack out at the gardens', group: 'freight', team: 'logistics', assignee: 'Pim Calloway', start: '2026-10-26', end: '2026-11-20', progress: 0.8, dependsOn: ['f1'] },
  { id: 'f3', name: 'Ocean leg', group: 'freight', team: 'logistics', assignee: 'Pim Calloway', start: '2026-11-09', end: '2026-11-27', progress: 0.6 },
  { id: 'f4', name: 'Ship leaves port', group: 'freight', team: 'logistics', assignee: 'Odette Maramba', start: '2026-11-23', end: '2026-11-23', milestone: true, progress: 0, dependsOn: ['f2'] },
  { id: 'l1', name: 'Import licence renewal', group: 'landing', team: 'logistics', assignee: 'Kofi Brandvold', start: '2026-11-02', end: '2026-11-13', progress: 1 },
  { id: 'l2', name: 'Tariff and levy filing', group: 'landing', team: 'logistics', assignee: 'Kofi Brandvold', start: '2026-11-16', end: '2026-12-04', progress: 0.15, dependsOn: ['l1'] },
  { id: 'l3', name: 'Plant health check', group: 'landing', team: 'logistics', assignee: 'Leilani Szabo', start: '2026-11-16', end: '2026-12-04', progress: 0.4, dependsOn: ['l1'] },
  { id: 'l4', name: 'Cold store booking', group: 'landing', team: 'logistics', assignee: 'Odette Maramba', start: '2026-11-19', end: '2026-12-02', progress: 0, dependsOn: ['l1'], atRisk: true },
  { id: 'l5', name: 'Berth and unloading', group: 'landing', team: 'logistics', assignee: 'Teodor Ashgrove', start: '2026-11-16', end: '2026-12-11', progress: 0.05, dependsOn: ['l1'] },
  { id: 'l6', name: 'Haul to the blend house', group: 'landing', team: 'logistics', assignee: 'Odette Maramba', start: '2026-11-23', end: '2026-12-14', progress: 0, dependsOn: ['l1'] },
  { id: 'm1', name: 'Blend and tin', group: 'market', team: 'blending', assignee: 'Leilani Szabo', start: '2026-11-23', end: '2026-12-16', progress: 0 },
  { id: 'm2', name: 'Blend approved', group: 'market', team: 'blending', assignee: 'Teodor Ashgrove', start: '2026-12-16', end: '2026-12-16', milestone: true, progress: 0 },
  { id: 'm3', name: 'Labels and tasting cards', group: 'market', team: 'room', assignee: 'Pim Calloway', start: '2026-12-07', end: '2026-12-18', progress: 0 },
  { id: 'm4', name: 'Gift tin pre-sale', group: 'market', team: 'online', assignee: 'Nadira Voss', start: '2026-12-08', end: '2026-12-23', progress: 0 },
  { id: 'm5', name: 'First pour at the tasting bar', group: 'market', team: 'room', assignee: 'Odette Maramba', start: '2026-12-23', end: '2026-12-23', milestone: true, progress: 0 },
]
export const UPDATES: GanttUpdate[] = [
  { id: 'u1', person: 'Kofi Brandvold', text: 'Closed out the import licence renewal', at: '6 days ago' },
  { id: 'u2', person: 'Pim Calloway', text: 'Set Pack out at the gardens to 80% done', at: 'Yesterday' },
  { id: 'u3', person: 'Odette Maramba', text: 'Flagged Cold store booking as at risk', at: 'Today' },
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
