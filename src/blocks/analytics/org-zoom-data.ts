import { seeded } from '../../utilities/cx'

/** Sample company for the semantic zoom. Replace it with your own teams, projects, tasks and people. */
export type ZoomStatus = 'done' | 'todo' | 'review' | 'doing' | 'blocked'
export interface ZoomTask { id: string; title: string; status: ZoomStatus; /** Days after the base date (Sep 23). */ due: number; person: number }
export interface ZoomProject { id: string; name: string; progress: number; tasks: ZoomTask[]; people: number[] }
export interface ZoomTeam { id: string; name: string; progress: number; cols: number; row: number; projects: ZoomProject[] }
export interface ZoomCompany { name: string; progress: number; teams: ZoomTeam[]; people: string[] }
export interface Rect { x: number; y: number; w: number; h: number }

const PEOPLE = ['Ana Ruiz', 'Marc Bell', 'Ines Okafor', 'Leo Marsh', 'Priya Nair', 'Tomas Berg', 'Hana Sato', 'Omar Haddad', 'Julia Weiss', 'Kofi Mensah', 'Sara Lindqvist', 'Diego Paz', 'Mina Cho', 'Ravi Patel', 'Elena Rossi', 'Noah Fischer', 'Amara Diallo', 'Luca Conti', 'Yuki Tanaka', 'Freya Holm', 'Ben Carter']

const TEAMS: Array<{ name: string; progress: number; cols: number; row: number; projects: Array<[string, number]> }> = [
  { name: 'Platform', progress: 60, cols: 3, row: 0, projects: [['Auth service', 8], ['Billing core', 7], ['Search index', 9], ['Deploy pipeline', 6], ['Observability', 8], ['API gateway', 7]] },
  { name: 'Product design', progress: 57, cols: 2, row: 0, projects: [['Design system', 7], ['Onboarding flow', 6], ['Brand refresh', 8], ['Prototype kit', 7]] },
  { name: 'Growth', progress: 49, cols: 2, row: 0, projects: [['Referral program', 7], ['Pricing page', 6], ['Lifecycle emails', 8], ['Experiment lab', 6]] },
  { name: 'Mobile', progress: 62, cols: 4, row: 1, projects: [['iOS app', 7], ['Android app', 6], ['Offline sync', 8], ['Push notifications', 7]] },
  { name: 'Data and insights', progress: 54, cols: 3, row: 1, projects: [['Warehouse', 8], ['Metrics layer', 8], ['Forecasting', 7]] },
]
const VERBS = ['Draft', 'Review', 'Ship', 'Audit', 'Refine', 'Test', 'Map', 'Plan', 'Migrate', 'Document']
const NOUNS = ['spec', 'keyboard flow', 'rollout', 'edge cases', 'copy', 'metrics', 'handoff', 'schema', 'tokens', 'release notes', 'access rules']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Day offset from Sep 23 as a short date, in UTC so it never shifts. */
export const dueLabel = (offset: number) => {
  const d = new Date(Date.UTC(2026, 8, 23 + offset))
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
}

function build(): ZoomCompany {
  const rand = seeded(23)
  const blockedAt = new Set(['0:0', '1:0', '4:0', '6:0', '10:0', '13:0', '16:0', '1:1', '4:1'])
  const pool: ZoomStatus[] = [...Array<ZoomStatus>(66).fill('done'), ...Array<ZoomStatus>(29).fill('todo'), ...Array<ZoomStatus>(20).fill('review'), ...Array<ZoomStatus>(27).fill('doing')]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  let flat = 0
  let firstOpen = true
  const teams = TEAMS.map((t, ti): ZoomTeam => ({
    id: `team-${ti}`,
    name: t.name,
    progress: t.progress,
    cols: t.cols,
    row: t.row,
    projects: t.projects.map(([name, n]): ZoomProject => {
      const p = flat++
      const tasks = Array.from({ length: n }, (_, j): ZoomTask => {
        const status: ZoomStatus = blockedAt.has(`${p}:${j}`) ? 'blocked' : pool.pop() ?? 'done'
        const open = status !== 'done'
        const due = open ? (firstOpen ? 0 : 1 + Math.floor(rand() * 70)) : -1 - Math.floor(rand() * 20)
        if (open) firstOpen = false
        return { id: `task-${p}-${j}`, title: `${VERBS[(p + j * 3) % VERBS.length]} ${NOUNS[(p * 2 + j) % NOUNS.length]}`, status, due, person: (p * 3 + j) % PEOPLE.length }
      })
      const extra = (p * 5 + 7) % PEOPLE.length
      const people = [...new Set([p * 3, p * 3 + 1, p * 3 + 2, ...(p % 2 ? [extra] : [])].map((x) => x % PEOPLE.length))]
      return { id: `project-${p}`, name, progress: Math.max(8, Math.min(97, t.progress + Math.round((rand() - 0.5) * 50))), tasks, people }
    }),
  }))
  return { name: 'Northstar Studio', progress: 59, teams, people: PEOPLE }
}
export const STUDIO: ZoomCompany = build()

export const CARD = { w: 60, h: 66 }
const GAP = 6
const PAD = 7
const HEADER = 22
const TEAM_GAP = 9

export interface TeamLayout { rect: Rect; projects: Rect[] }
/** Positions in world units. Teams flow left to right in rows; projects fill each team in a grid. */
export function layoutCompany(company: ZoomCompany): { w: number; h: number; teams: TeamLayout[] } {
  const rowX: number[] = []
  const rowH: number[] = []
  const boxes = company.teams.map((t) => {
    const rows = Math.ceil(t.projects.length / t.cols)
    const w = PAD * 2 + t.cols * CARD.w + (t.cols - 1) * GAP
    const h = HEADER + rows * CARD.h + (rows - 1) * GAP + PAD + 1
    return { w, h }
  })
  company.teams.forEach((t, i) => { rowH[t.row] = Math.max(rowH[t.row] ?? 0, boxes[i].h) })
  const rowY = rowH.reduce<number[]>((acc, _h, i) => (acc.push(i === 0 ? 0 : acc[i - 1] + rowH[i - 1] + TEAM_GAP), acc), [])
  let width = 0
  const teams = company.teams.map((t, i): TeamLayout => {
    const x = rowX[t.row] ?? 0
    rowX[t.row] = x + boxes[i].w + TEAM_GAP
    width = Math.max(width, x + boxes[i].w)
    const rect = { x, y: rowY[t.row], w: boxes[i].w, h: boxes[i].h }
    const projects = t.projects.map((_, j) => ({ x: x + PAD + (j % t.cols) * (CARD.w + GAP), y: rect.y + HEADER + Math.floor(j / t.cols) * (CARD.h + GAP), w: CARD.w, h: CARD.h }))
    return { rect, projects }
  })
  return { w: width, h: rowY[rowY.length - 1] + rowH[rowH.length - 1], teams }
}

export const taskCount = (c: ZoomCompany) => c.teams.reduce((n, t) => n + t.projects.reduce((m, p) => m + p.tasks.length, 0), 0)
export const projectCount = (c: ZoomCompany) => c.teams.reduce((n, t) => n + t.projects.length, 0)
