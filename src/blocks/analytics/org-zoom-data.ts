import { seeded } from '../../utilities/cx'

/** Sample organisation for the zoomable map. Replace it with your own teams, projects, tasks and people. */
export type ZoomStatus = 'done' | 'todo' | 'review' | 'doing' | 'blocked'
export interface ZoomTask { id: string; title: string; status: ZoomStatus; /** Days after `ZoomCompany.since`. */ due: number; /** Index into `ZoomCompany.people`. */ person: number }
export interface ZoomProject { id: string; name: string; progress: number; tasks: ZoomTask[]; /** Indexes into `ZoomCompany.people`. */ people: number[] }
export interface ZoomTeam { id: string; name: string; progress: number; projects: ZoomProject[] }
export interface ZoomCompany { name: string; progress: number; teams: ZoomTeam[]; people: string[]; /** Day that task due offsets count from, as `YYYY-MM-DD`. */ since?: string }
export interface Rect { x: number; y: number; w: number; h: number }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Day offset from `since` as a short date, in UTC so it never shifts. */
export const dueLabel = (offset: number, since = '2026-09-07') => {
  const [y, m, d] = since.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + offset))
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`
}

const PEOPLE = ['Priya Raman', 'Daniel Okoye', 'Sofia Lindqvist', 'Marco Bellini', 'Aisha Karim', 'Jonas Weber', 'Mei Tanaka', 'Lucas Moreau', 'Nadia Petrova', 'Sam Whitfield', 'Elena Duarte', 'Omar Haddad', 'Grace Mbeki', 'Felix Andersen', 'Ines Carvalho', 'Arjun Mehta']

const TEAMS: Array<{ name: string; projects: Array<[string, string[]]> }> = [
  {
    name: 'Platform',
    projects: [
      ['Billing API v2', ['Draft the invoice schema', 'Add idempotency keys', 'Migrate legacy plans', 'Write proration tests', 'Review webhook retries', 'Publish changelog']],
      ['Audit logs', ['Record role changes', 'Add export to CSV', 'Set retention window', 'Index by workspace', 'Security review']],
      ['Edge caching', ['Map cacheable routes', 'Purge on publish', 'Measure cold starts', 'Roll out to Europe']],
      ['SSO rollout', ['SAML metadata upload', 'Domain verification', 'Group to role mapping', 'Admin setup guide', 'Pilot with two accounts', 'Fix session expiry']],
    ],
  },
  {
    name: 'Product design',
    projects: [
      ['Settings redesign', ['Audit current pages', 'Sketch new navigation', 'Prototype billing tab', 'Test with five admins', 'Hand off specs']],
      ['Component library', ['Finalise data table', 'Document dialog states', 'Dark theme contrast pass', 'Retire old buttons']],
      ['Onboarding refresh', ['Rewrite first-run copy', 'Invite step redesign', 'Empty state artwork', 'Review activation funnel', 'Ship behind a flag']],
    ],
  },
  {
    name: 'Growth',
    projects: [
      ['Pricing page', ['Compare plan layouts', 'Annual toggle test', 'Add currency switch', 'Update the questions list']],
      ['Trial emails', ['Day one welcome', 'Usage summary template', 'Expiry reminder', 'Unsubscribe audit', 'Measure reply rate']],
      ['Self-serve checkout', ['Card form validation', 'Tax ID collection', 'Receipt email', 'Handle failed payments', 'Load test checkout']],
    ],
  },
  {
    name: 'Mobile',
    projects: [
      ['Offline mode', ['Queue local edits', 'Resolve sync conflicts', 'Cache attachments', 'Show sync status', 'Beta feedback round']],
      ['Push notifications', ['Permission prompt timing', 'Quiet hours setting', 'Deep link routing', 'Delivery dashboard']],
      ['Android parity', ['Port comment threads', 'File picker fixes', 'Back gesture support', 'Store listing update', 'Crash triage']],
    ],
  },
  {
    name: 'Data',
    projects: [
      ['Usage metering', ['Define billable events', 'Deduplicate ingestion', 'Daily rollup job', 'Alert on gaps', 'Backfill August']],
      ['Warehouse migration', ['Move nightly jobs', 'Validate row counts', 'Repoint dashboards', 'Archive old cluster']],
      ['Churn model', ['Label closed accounts', 'Feature review', 'Backtest on Q2', 'Score active accounts']],
    ],
  },
]

function build(): ZoomCompany {
  const rand = seeded(17)
  const blocked = new Set(['0:2', '3:5', '8:3', '11:1', '13:1'])
  let index = 0
  const teams = TEAMS.map((team, t): ZoomTeam => {
    const projects = team.projects.map(([name, titles]): ZoomProject => {
      const p = index++
      const reached = 0.2 + rand() * 0.7
      const people = [...new Set([p * 3, p * 3 + 1, p * 3 + 5].map((n) => n % PEOPLE.length))]
      const tasks = titles.map((title, j): ZoomTask => {
        const at = (j + 0.5) / titles.length
        const status: ZoomStatus = blocked.has(`${p}:${j}`) ? 'blocked' : at < reached ? 'done' : at < reached + 0.18 ? 'review' : at < reached + 0.42 ? 'doing' : 'todo'
        const due = status === 'done' ? -1 - Math.floor(rand() * 18) : 2 + j * 3 + Math.floor(rand() * 6)
        return { id: `task-${p}-${j}`, title, status, due, person: people[j % people.length] }
      })
      return { id: `project-${p}`, name, progress: Math.round((tasks.filter((x) => x.status === 'done').length + tasks.filter((x) => x.status === 'review').length * 0.7) / tasks.length * 100), tasks, people }
    })
    return { id: `team-${t}`, name: team.name, progress: Math.round(projects.reduce((n, p) => n + p.progress, 0) / projects.length), projects }
  })
  const all = teams.flatMap((t) => t.projects)
  return { name: 'Northwind', progress: Math.round(all.reduce((n, p) => n + p.progress, 0) / all.length), teams, people: PEOPLE, since: '2026-09-07' }
}

export const STUDIO: ZoomCompany = build()

export interface TeamLayout { rect: Rect; projects: Rect[] }

/** Height of a team's name band in the unzoomed map. */
export const TEAM_HEAD = 28
const GAP = 8
const PAD = 8

/** The columns that give `count` tiles the largest useful size inside a box. */
function columns(count: number, w: number, h: number) {
  let best = 1
  let score = 0
  for (let c = 1; c <= count; c++) {
    const s = Math.min(w / c, (h / Math.ceil(count / c)) * 2.2)
    if (s > score) { score = s; best = c }
  }
  return best
}

/** Packs teams into the stage at zoom 1: rows sized by how many projects they hold, two columns when the stage is narrow. */
export function layoutCompany(company: ZoomCompany, width: number, height: number): TeamLayout[] {
  const n = company.teams.length
  const per = width >= 540 ? Math.max(1, Math.ceil(n / 2)) : Math.min(2, n)
  const rows: number[][] = []
  for (let i = 0; i < n; i += per) rows.push(company.teams.slice(i, i + per).map((_, j) => i + j))
  const rowH = (height - GAP * (rows.length - 1)) / rows.length
  const out: TeamLayout[] = []
  rows.forEach((row, r) => {
    const weights = row.map((i) => company.teams[i].projects.length + 1)
    const total = weights.reduce((a, b) => a + b, 0)
    let x = 0
    row.forEach((i, j) => {
      const w = ((width - GAP * (row.length - 1)) * weights[j]) / total
      const rect = { x, y: r * (rowH + GAP), w, h: rowH }
      x += w + GAP
      const count = company.teams[i].projects.length
      const iw = w - PAD * 2
      const ih = rowH - TEAM_HEAD - PAD
      const cols = columns(count, iw, ih)
      const lines = Math.ceil(count / cols)
      const gap = Math.min(PAD, iw / cols / 8)
      const tw = (iw - gap * (cols - 1)) / cols
      const th = (ih - gap * (lines - 1)) / lines
      out[i] = { rect, projects: company.teams[i].projects.map((_, k) => ({ x: rect.x + PAD + (k % cols) * (tw + gap), y: rect.y + TEAM_HEAD + Math.floor(k / cols) * (th + gap), w: tw, h: th })) }
    })
  })
  return out
}

export const taskCount = (c: ZoomCompany) => c.teams.reduce((n, t) => n + t.projects.reduce((m, p) => m + p.tasks.length, 0), 0)
export const projectCount = (c: ZoomCompany) => c.teams.reduce((n, t) => n + t.projects.length, 0)
