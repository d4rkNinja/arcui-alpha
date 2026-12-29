import { seeded } from '../../utilities/cx'

export type Agg = 'sum' | 'average' | 'count' | 'distinct' | 'percent'
export type PivotFormat = 'currency' | 'number' | 'percent' | 'text'
export type PivotField = {
  id: string
  label: string
  kind: 'dimension' | 'measure'
  /** Display order of a dimension. */
  values?: string[]
  /** How a measure prints. Percent measures hold whole percentages. */
  format?: PivotFormat
  /** Aggregations a measure offers. The first is the default. */
  aggs?: Agg[]
}
export type PivotRecord = Record<string, string | number>
export type PivotChip = { id: string; field: string; agg?: Agg; heat?: boolean }
export type PivotLayout = { filters: PivotChip[]; columns: PivotChip[]; rows: PivotChip[]; values: PivotChip[] }
export type PivotExclusions = Record<string, string[]>
export type PivotWell = keyof PivotLayout

export const aggLabels: Record<Agg, string> = { sum: 'Sum', average: 'Average', count: 'Count', distinct: 'Distinct', percent: '% of total' }

const markets: [string, [string, number][]][] = [
  ['Americas', [['United States', 0.3], ['Canada', 0.09], ['Brazil', 0.07], ['Mexico', 0.05]]],
  ['Europe', [['United Kingdom', 0.12], ['Germany', 0.11], ['France', 0.08]]],
  ['Asia Pacific', [['Japan', 0.08], ['Australia', 0.06], ['Singapore', 0.04]]],
]
const quarters = ['Q1 2025', 'Q2 2025', 'Q3 2025', 'Q4 2025']
const channels = ['Self-serve', 'Sales', 'Partner']
const products = ['Core', 'Analytics', 'Automation', 'Support plan']
const segments = ['Startup', 'Mid-market', 'Enterprise']
const pick = (r: number, weights: number[]) => {
  let acc = 0
  for (let i = 0; i < weights.length; i++) { acc += weights[i]; if (r < acc) return i }
  return weights.length - 1
}

/** Fixed field list of the sample data. */
export const pivotFields: PivotField[] = [
  { id: 'region', label: 'Region', kind: 'dimension', values: markets.map((r) => r[0]) },
  { id: 'country', label: 'Country', kind: 'dimension', values: markets.flatMap((r) => r[1].map((c) => c[0])) },
  { id: 'channel', label: 'Channel', kind: 'dimension', values: channels },
  { id: 'product', label: 'Product', kind: 'dimension', values: products },
  { id: 'segment', label: 'Segment', kind: 'dimension', values: segments },
  { id: 'quarter', label: 'Quarter', kind: 'dimension', values: quarters },
  { id: 'revenue', label: 'Revenue', kind: 'measure', format: 'currency', aggs: ['sum', 'average', 'percent'] },
  { id: 'seats', label: 'Seats', kind: 'measure', format: 'number', aggs: ['sum', 'average', 'percent'] },
  { id: 'discount', label: 'Discount', kind: 'measure', format: 'percent', aggs: ['average'] },
  { id: 'customers', label: 'Customers', kind: 'measure', format: 'text', aggs: ['distinct', 'count'] },
]

/** 1,184 sample orders generated from a fixed seed. */
export const pivotOrders: PivotRecord[] = (() => {
  const r = seeded(2025)
  const total = 1184
  const plan = markets.flatMap(([region, list]) => list.map(([country, w]) => ({ region, country, n: Math.round(total * w) })))
  plan[0].n += total - plan.reduce((a, p) => a + p.n, 0)
  const out: PivotRecord[] = []
  for (const p of plan) {
    for (let i = 0; i < p.n; i++) {
      const segment = pick(r(), [0.5, 0.32, 0.18])
      const seats = Math.max(3, Math.round([12, 45, 160][segment] * (0.4 + 1.2 * r())))
      const discount = Math.round(([0, 6, 12][segment] + r() * 8) * 10) / 10
      out.push({
        region: p.region,
        country: p.country,
        quarter: quarters[pick(r(), [0.19, 0.24, 0.26, 0.31])],
        channel: channels[pick(r(), [0.48, 0.34, 0.18])],
        product: products[pick(r(), [0.45, 0.25, 0.18, 0.12])],
        segment: segments[segment],
        seats,
        revenue: Math.round(seats * 24 * (1 - discount / 100)),
        discount,
        customers: `C-${Math.floor(r() * 600) + 1}`,
      })
    }
  }
  return out
})()

export const starterLayout: PivotLayout = {
  filters: [{ id: 'f-channel', field: 'channel' }],
  columns: [{ id: 'c-quarter', field: 'quarter' }],
  rows: [{ id: 'r-region', field: 'region' }, { id: 'r-country', field: 'country' }],
  values: [{ id: 'v-revenue', field: 'revenue', agg: 'sum', heat: true }],
}

export function defaultAgg(field: PivotField): Agg {
  return field.aggs?.[0] ?? (field.format === 'text' ? 'distinct' : 'sum')
}

export function aggregate(recs: PivotRecord[], field: PivotField, agg: Agg, all: PivotRecord[]): number {
  const sum = (list: PivotRecord[]) => list.reduce((a, rec) => a + Number(rec[field.id] ?? 0), 0)
  switch (agg) {
    case 'sum': return sum(recs)
    case 'average': return recs.length ? sum(recs) / recs.length : 0
    case 'count': return recs.length
    case 'distinct': return new Set(recs.map((rec) => rec[field.id])).size
    case 'percent': {
      if (field.format === 'text') return all.length ? (recs.length / all.length) * 100 : 0
      const denominator = sum(all)
      return denominator ? (sum(recs) / denominator) * 100 : 0
    }
  }
}

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

export function formatValue(value: number, field: PivotField, agg: Agg): string {
  if (agg === 'percent') return `${value.toFixed(1)}%`
  if (agg === 'count' || agg === 'distinct') return number.format(value)
  if (field.format === 'currency') return money.format(value)
  if (field.format === 'percent') return `${value.toFixed(1)}%`
  return number.format(value)
}

export type PivotNode = { key: string; label: string; depth: number; recs: PivotRecord[]; kids: PivotNode[] }

function order(field: PivotField | undefined, recs: PivotRecord[]): string[] {
  if (!field) return []
  const seen = [...new Set(recs.map((rec) => String(rec[field.id])))]
  const known = field.values ?? []
  return [...seen.filter((v) => known.includes(v)).sort((a, b) => known.indexOf(a) - known.indexOf(b)), ...seen.filter((v) => !known.includes(v)).sort((a, b) => a.localeCompare(b))]
}

export function group(recs: PivotRecord[], fields: PivotField[], depth = 0, parent = ''): PivotNode[] {
  const [field, ...rest] = fields
  if (!field) return []
  return order(field, recs).map((label) => {
    const sub = recs.filter((rec) => String(rec[field.id]) === label)
    const key = `${parent}/${label}`
    return { key, label, depth, recs: sub, kids: group(sub, rest, depth + 1, key) }
  })
}

function leaves(nodes: PivotNode[]): PivotNode[] {
  return nodes.flatMap((n) => (n.kids.length ? leaves(n.kids) : [n]))
}

export type PivotCell = number[]
export type PivotRow = { key: string; label: string; depth: number; group: boolean; cells: PivotCell[]; total: PivotCell }
export type PivotResult = {
  columns: { key: string; label: string }[]
  rows: PivotRow[]
  grand: { cells: PivotCell[]; total: PivotCell }
  count: number
  ranges: { min: number; max: number }[]
}

/** Computes the pivot in one pass. Dimensions and measures come from `fields`, lanes from `layout`. */
export function computePivot(records: PivotRecord[], fields: PivotField[], layout: PivotLayout, exclusions: PivotExclusions = {}): PivotResult {
  const byId = new Map(fields.map((f) => [f.id, f]))
  const dims = (chips: PivotChip[]) => chips.map((c) => byId.get(c.field)).filter((f): f is PivotField => !!f)
  const kept = records.filter((rec) => layout.filters.every((c) => !(exclusions[c.field] ?? []).includes(String(rec[c.field]))))
  const measures = layout.values.map((c) => ({ chip: c, field: byId.get(c.field) })).filter((m): m is { chip: PivotChip; field: PivotField } => !!m.field)
  const rowNodes = group(kept, dims(layout.rows))
  const colLeaves = dims(layout.columns).length ? leaves(group(kept, dims(layout.columns))) : []
  const columns = colLeaves.length ? colLeaves.map((n) => ({ key: n.key, label: n.key.split('/').slice(1).join(' · ') })) : []
  const colSets = colLeaves.map((l) => new Set(l.recs))
  const cellsFor = (recs: PivotRecord[]): PivotCell[] =>
    colSets.map((set) => { const sub = recs.filter((rec) => set.has(rec)); return measures.map((m) => (sub.length ? aggregate(sub, m.field, m.chip.agg ?? defaultAgg(m.field), kept) : Number.NaN)) })
  const totalFor = (recs: PivotRecord[]): PivotCell => measures.map((m) => (recs.length ? aggregate(recs, m.field, m.chip.agg ?? defaultAgg(m.field), kept) : Number.NaN))
  const rows: PivotRow[] = []
  const walk = (nodes: PivotNode[]) => {
    for (const n of nodes) {
      rows.push({ key: n.key, label: n.label, depth: n.depth, group: n.kids.length > 0, cells: cellsFor(n.recs), total: totalFor(n.recs) })
      walk(n.kids)
    }
  }
  if (rowNodes.length) walk(rowNodes)
  else rows.push({ key: '/all', label: 'All orders', depth: 0, group: false, cells: cellsFor(kept), total: totalFor(kept) })
  const ranges = measures.map((_, mi) => {
    const nums = rows.filter((r) => !r.group).flatMap((r) => r.cells.map((c) => c[mi])).filter((v) => !Number.isNaN(v))
    return { min: nums.length ? Math.min(...nums) : 0, max: nums.length ? Math.max(...nums) : 0 }
  })
  return { columns, rows, grand: { cells: cellsFor(kept), total: totalFor(kept) }, count: kept.length, ranges }
}

/** Layout after dropping a chip. `from` is the chip's current well (or null for a new field). */
export function moveChip(layout: PivotLayout, chip: PivotChip, to: PivotWell | null, index: number): PivotLayout {
  const wells: PivotWell[] = ['filters', 'columns', 'rows', 'values']
  const next = Object.fromEntries(wells.map((w) => [w, layout[w].filter((c) => c.id !== chip.id)])) as PivotLayout
  if (!to) return next
  // A dimension lives in one lane only.
  if (to !== 'values') for (const w of wells) next[w] = next[w].filter((c) => c.field !== chip.field)
  const list = [...next[to]]
  list.splice(Math.max(0, Math.min(list.length, index)), 0, chip)
  next[to] = list
  return next
}

export function toCsv(result: PivotResult, layout: PivotLayout, fields: PivotField[], rowHeader: string): string {
  const byId = new Map(fields.map((f) => [f.id, f]))
  const labels = layout.values.map((c) => `${byId.get(c.field)?.label ?? c.field} ${aggLabels[c.agg ?? 'sum'].toLowerCase()}`)
  const cols = result.columns.length ? result.columns.map((c) => c.label) : []
  const cell = (v: number, i: number) => {
    const chip = layout.values[i]
    const f = chip && byId.get(chip.field)
    return Number.isNaN(v) || !f ? '' : String(Math.round(v * 100) / 100)
  }
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  const head = [rowHeader, ...cols.flatMap((c) => labels.map((l) => `${c} ${l}`)), ...labels.map((l) => `Total ${l}`)]
  const body = result.rows.map((r) => [`${'  '.repeat(r.depth)}${r.label}`, ...r.cells.flatMap((c) => c.map(cell)), ...r.total.map(cell)])
  const grand = ['Grand total', ...result.grand.cells.flatMap((c) => c.map(cell)), ...result.grand.total.map(cell)]
  return [head, ...body, grand].map((line) => line.map(esc).join(',')).join('\n')
}
