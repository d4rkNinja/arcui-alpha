// Sample accounts and the two layout passes behind account-clusters. Everything is seeded, so the first render is stable.
import { seeded } from '../../utilities/cx'

export type Health = 'expanding' | 'healthy' | 'watch' | 'risk'
export type GroupKey = 'all' | 'plan' | 'region' | 'health' | 'industry'

export const HEALTH: { id: Health; label: string; token: string }[] = [
  { id: 'expanding', label: 'Expanding', token: '--series-2' },
  { id: 'healthy', label: 'Healthy', token: '--series-1' },
  { id: 'watch', label: 'Watch', token: '--warning' },
  { id: 'risk', label: 'At risk', token: '--danger' },
]

export const GROUPS: { value: GroupKey; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'plan', label: 'Plan' },
  { value: 'region', label: 'Region' },
  { value: 'health', label: 'Health' },
  { value: 'industry', label: 'Industry' },
]

const PLANS = ['Enterprise', 'Scale', 'Team', 'Starter']
const REGIONS = ['North America', 'Europe', 'Asia Pacific', 'Latin America']
const INDUSTRIES = ['Software', 'Finance', 'Retail', 'Health', 'Logistics']
const FIRST = ['Alder', 'Bright', 'Cedar', 'Delta', 'Ember', 'Field', 'Granite', 'Harbor', 'Iris', 'Juniper', 'Kestrel', 'Lumen', 'Meridian', 'Nova', 'Orbit', 'Pioneer', 'Quartz', 'Ridge', 'Summit', 'Vertex', 'Willow', 'Atlas', 'Beacon', 'Copper']
const SECOND = ['Systems', 'Labs', 'Logistics', 'Health', 'Capital', 'Studio', 'Retail', 'Energy', 'Cloud', 'Partners', 'Works', 'Digital', 'Group', 'Analytics', 'Foods', 'Media']

export interface Account {
  id: number
  name: string
  plan: number
  region: number
  industry: number
  health: number
  /** Monthly recurring revenue in US dollars. */
  mrr: number
  seats: number
}

export function makeAccounts(count: number): Account[] {
  const rand = seeded(83)
  const list: Account[] = []
  for (let id = 0; id < count; id += 1) {
    const p = rand()
    const plan = p < 0.04 ? 0 : p < 0.16 ? 1 : p < 0.44 ? 2 : 3
    const base = [21000, 5200, 1100, 190][plan]
    const mrr = Math.max(40, Math.round((base * Math.exp((rand() + rand() + rand() - 1.5) * 0.9)) / 10) * 10)
    const h = rand()
    const q = rand()
    const i = rand()
    list.push({
      id,
      // 24 x 16 names, then a number, so every account can be told apart.
      name: `${FIRST[id % FIRST.length]} ${SECOND[Math.floor(id / FIRST.length) % SECOND.length]}${id >= FIRST.length * SECOND.length ? ` ${Math.floor(id / (FIRST.length * SECOND.length)) + 1}` : ''}`,
      plan,
      region: q < 0.46 ? 0 : q < 0.77 ? 1 : q < 0.92 ? 2 : 3,
      industry: Math.min(4, Math.floor(i * i * 3 + i * 2)),
      health: h < 0.11 ? 0 : h < 0.76 ? 1 : h < 0.89 ? 2 : 3,
      mrr,
      seats: Math.max(2, Math.round((mrr / 38) * (0.6 + rand()))),
    })
  }
  return list
}

export interface Cluster {
  key: string
  name: string
  /** Account ids, largest revenue first. */
  ids: number[]
}

export function groupAccounts(accounts: Account[], group: GroupKey): Cluster[] {
  const names = group === 'plan' ? PLANS : group === 'region' ? REGIONS : group === 'industry' ? INDUSTRIES : group === 'health' ? HEALTH.map((h) => h.label) : ['All accounts']
  const at = (a: Account) => (group === 'all' ? 0 : a[group])
  const clusters = names.map((name, i) => ({ key: `${group}-${i}`, name, ids: [] as number[] }))
  for (const a of accounts) clusters[at(a)].ids.push(a.id)
  for (const c of clusters) c.ids.sort((a, b) => accounts[b].mrr - accounts[a].mrr || a - b)
  return clusters.filter((c) => c.ids.length > 0)
}

export const planName = (a: Account) => PLANS[a.plan]
export const regionName = (a: Account) => REGIONS[a.region]
export const industryName = (a: Account) => INDUSTRIES[a.industry]

export function money(value: number) {
  if (value >= 1e6) return { value: value / 1e6, decimals: 2, suffix: 'M' }
  if (value >= 1e4) return { value: value / 1e3, decimals: 0, suffix: 'K' }
  if (value >= 1e3) return { value: value / 1e3, decimals: 1, suffix: 'K' }
  return { value, decimals: 0, suffix: '' }
}
export const moneyText = (value: number) => {
  const m = money(value)
  return `$${m.value.toFixed(m.decimals)}${m.suffix}`
}

export interface Dot { x: number; y: number; r: number }
export interface Disc { x: number; y: number; r: number }

/** Greedy spiral packing of circles given largest first. Returns centres around 0,0 and the radius of the disc they fill. */
export function packCircles(radii: number[], gap: number): { dots: Dot[]; r: number } {
  const cell = Math.max(1, (radii[0] ?? 1) * 2 + gap)
  const hash = new Map<number, Dot[]>()
  const key = (cx: number, cy: number) => cx * 100003 + cy
  const free = (x: number, y: number, r: number) => {
    const cx = Math.floor(x / cell)
    const cy = Math.floor(y / cell)
    for (let i = cx - 1; i <= cx + 1; i += 1) {
      for (let j = cy - 1; j <= cy + 1; j += 1) {
        for (const d of hash.get(key(i, j)) ?? []) {
          const min = d.r + r + gap
          if ((d.x - x) ** 2 + (d.y - y) ** 2 < min * min) return false
        }
      }
    }
    return true
  }
  let angle = 0
  let dist = 0
  let outer = 0
  const dots = radii.map((r) => {
    // Restart a little inside the last hit so smaller circles can settle into the gaps left behind.
    dist = Math.max(0, dist - r * 2)
    let x = 0
    let y = 0
    for (;;) {
      x = Math.cos(angle) * dist
      y = Math.sin(angle) * dist
      if (free(x, y, r)) break
      const step = Math.max(r * 0.9, 0.8)
      angle += step / Math.max(dist, step)
      dist += (step * r) / Math.max(2 * Math.PI * Math.max(dist, r), 1)
    }
    const dot = { x, y, r }
    const k = key(Math.floor(x / cell), Math.floor(y / cell))
    const bucket = hash.get(k)
    if (bucket) bucket.push(dot)
    else hash.set(k, [dot])
    outer = Math.max(outer, Math.hypot(x, y) + r)
    return dot
  })
  return { dots, r: outer }
}

/** Places cluster discs on a grid that fills the frame at the largest possible scale. `label` is the pixel height each name needs. */
export function arrange(radii: number[], width: number, height: number, label: number, pad: number): { discs: Disc[]; scale: number } {
  const n = radii.length
  let best = { fit: 0, cols: 1 }
  for (let cols = 1; cols <= n; cols += 1) {
    const rows = Math.ceil(n / cols)
    let wide = 0
    let tall = 0
    for (let c = 0; c < cols; c += 1) wide += 2 * Math.max(0, ...radii.filter((_, i) => i % cols === c))
    for (let row = 0; row < rows; row += 1) tall += 2 * Math.max(...radii.slice(row * cols, row * cols + cols))
    const fit = Math.min((width - pad * (cols + 1)) / wide, (height - label * rows - pad * (rows + 1)) / tall)
    if (fit > best.fit) best = { fit, cols }
  }
  const { cols, fit: scale } = best
  const rows = Math.ceil(n / cols)
  const colW = Array.from({ length: cols }, (_, c) => 2 * scale * Math.max(0, ...radii.filter((_, i) => i % cols === c)))
  const rowH = Array.from({ length: rows }, (_, row) => 2 * scale * Math.max(...radii.slice(row * cols, row * cols + cols)) + label)
  const spareX = Math.max(0, width - colW.reduce((a, b) => a + b, 0)) / cols
  const spareY = Math.max(0, height - rowH.reduce((a, b) => a + b, 0)) / rows
  const discs = radii.map((r, i) => {
    const c = i % cols
    const row = Math.floor(i / cols)
    const x = colW.slice(0, c).reduce((a, b) => a + b + spareX, spareX / 2) + colW[c] / 2
    const y = rowH.slice(0, row).reduce((a, b) => a + b + spareY, spareY / 2) + label + (rowH[row] - label) / 2
    return { x, y, r: r * scale }
  })
  return { discs, scale }
}
