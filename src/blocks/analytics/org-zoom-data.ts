import { seeded } from '../../utilities/cx'

/** Sample organisation for the lane map. Replace it with your own crews, sites, jobs and people. */
export type ZoomStatus = 'done' | 'todo' | 'review' | 'doing' | 'blocked'
export interface ZoomTask { id: string; title: string; status: ZoomStatus; /** Days after the base date (Sep 6). */ due: number; person: number }
export interface ZoomProject { id: string; name: string; progress: number; tasks: ZoomTask[]; people: number[] }
/** `cols` is the number of stops on the lane and `row` is the lane's position from the top. */
export interface ZoomTeam { id: string; name: string; progress: number; cols: number; row: number; projects: ZoomProject[] }
export interface ZoomCompany { name: string; progress: number; teams: ZoomTeam[]; people: string[] }
export interface Rect { x: number; y: number; w: number; h: number }

const PEOPLE = ['Linnea Okafor', 'Mateus Brandvold', 'Soraya Delacroix', 'Tobin Achterberg', 'Rumi Castellanos', 'Elodie Varga', 'Bastien Mwangi', 'Kaisa Lindholm', 'Ruairi Szabo', 'Anneke Folorunsho', 'Joaquin Peretz', 'Hana Rousseau', 'Cassius Ngata', 'Ottilie Brandt', 'Yusuf Delvaux', 'Maren Oyelowo', 'Ignatius Pell', 'Zofia Aldous', 'Teodor Mbeki', 'Livia Carrow', 'Dmitri Hallgren']

const LANES: Array<{ name: string; progress: number; projects: Array<[string, number]> }> = [
  { name: 'Orchard crew', progress: 47, projects: [['Graft rows', 7], ['Frost netting', 6], ['Pruning round', 8], ['Bird guards', 5], ['Picking crates', 6], ['Cider shed', 7]] },
  { name: 'Hedgerow', progress: 64, projects: [['Gap planting', 7], ['Long hedge laying', 8], ['Stile repairs', 5], ['Verge mowing', 6]] },
  { name: 'Wetland', progress: 38, projects: [['Scrape digging', 8], ['Reed baskets', 6], ['Sluice gate', 7], ['Bird hide', 6], ['Transect survey', 5]] },
  { name: 'Mill and kiln', progress: 71, projects: [['Kiln roof', 7], ['Sawdust bins', 5], ['Blade sharpening', 6], ['Drying racks', 8], ['Yard drainage', 6], ['Shed rewiring', 5], ['Safety signage', 4]] },
  { name: 'Visitor barn', progress: 55, projects: [['Ticket hatch', 5], ['Tea room fit-out', 7], ['Wayfinding posts', 6]] },
]
const VERBS = ['Splice', 'Tag', 'Stack', 'Measure', 'Patch', 'Walk', 'Order', 'Tar', 'Count', 'Sand', 'Hang']
const NOUNS = ['grafting wax', 'net poles', 'hedge stakes', 'reed bundles', 'sluice board', 'kiln flues', 'saw guards', 'sign posts', 'crate lids', 'bird boxes', 'water troughs']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Day offset from Sep 6 as a short date, in UTC so it never shifts. */
export const dueLabel = (offset: number) => {
  const d = new Date(Date.UTC(2027, 8, 6 + offset))
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
}

function build(): ZoomCompany {
  const rand = seeded(41)
  const blockedAt = new Set(['0:0', '2:1', '5:2', '9:0', '12:1', '17:0', '21:2'])
  const pool: ZoomStatus[] = [...Array<ZoomStatus>(62).fill('done'), ...Array<ZoomStatus>(31).fill('todo'), ...Array<ZoomStatus>(22).fill('review'), ...Array<ZoomStatus>(34).fill('doing')]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  let flat = 0
  let firstOpen = true
  const teams = LANES.map((t, ti): ZoomTeam => ({
    id: `lane-${ti}`,
    name: t.name,
    progress: t.progress,
    cols: t.projects.length,
    row: ti,
    projects: t.projects.map(([name, n]): ZoomProject => {
      const p = flat++
      const tasks = Array.from({ length: n }, (_, j): ZoomTask => {
        const status: ZoomStatus = blockedAt.has(`${p}:${j}`) ? 'blocked' : pool.pop() ?? 'done'
        const open = status !== 'done'
        const due = open ? (firstOpen ? 0 : 1 + Math.floor(rand() * 60)) : -1 - Math.floor(rand() * 24)
        if (open) firstOpen = false
        return { id: `job-${p}-${j}`, title: `${VERBS[(p + j * 3) % VERBS.length]} ${NOUNS[(p * 2 + j) % NOUNS.length]}`, status, due, person: (p * 3 + j) % PEOPLE.length }
      })
      const extra = (p * 5 + 7) % PEOPLE.length
      const people = [...new Set([p * 3, p * 3 + 1, p * 3 + 2, ...(p % 2 ? [extra] : [])].map((x) => x % PEOPLE.length))]
      return { id: `site-${p}`, name, progress: Math.max(8, Math.min(97, t.progress + Math.round((rand() - 0.5) * 50))), tasks, people }
    }),
  }))
  return { name: 'Larkmoor Woodland Cooperative', progress: 53, teams, people: PEOPLE }
}
export const STUDIO: ZoomCompany = build()

/** Size of one stop on a lane, in world units. */
export const CARD = { w: 56, h: 84 }
const GAP = 6
const PAD = 6
/** Width of the label gutter at the left of each lane. */
export const GUTTER = 58
const LANE_GAP = 8
/** Height of the ring that sits on the lane line, so the line can run through its middle. */
export const RING = 32

export interface TeamLayout { rect: Rect; projects: Rect[] }
/** Positions in world units. Each crew is one horizontal lane: a label gutter, then its sites in a row along the lane line. */
export function layoutCompany(company: ZoomCompany): { w: number; h: number; teams: TeamLayout[] } {
  const laneH = CARD.h + PAD * 2
  let width = 0
  const teams = company.teams.map((t, i): TeamLayout => {
    const n = t.projects.length
    const w = GUTTER + PAD + n * CARD.w + (n - 1) * GAP + PAD
    width = Math.max(width, w)
    const y = i * (laneH + LANE_GAP)
    const rect = { x: 0, y, w, h: laneH }
    const projects = t.projects.map((_, j) => ({ x: GUTTER + PAD + j * (CARD.w + GAP), y: y + PAD, w: CARD.w, h: CARD.h }))
    return { rect, projects }
  })
  return { w: width, h: company.teams.length * (laneH + LANE_GAP) - LANE_GAP, teams }
}

export const taskCount = (c: ZoomCompany) => c.teams.reduce((n, t) => n + t.projects.reduce((m, p) => m + p.tasks.length, 0), 0)
export const projectCount = (c: ZoomCompany) => c.teams.reduce((n, t) => n + t.projects.length, 0)
