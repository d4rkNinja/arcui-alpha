import { Activity, Globe, Layers } from 'lucide-react'
import { useMemo, useState } from 'react'
import { AiCommand, type AiCommandItem } from '../components/navigation/ask-palette/ask-palette'
import { FilterToolbar, type FilterChip, type FilterField } from '../components/data-display/filter-toolbar/filter-toolbar'
import { LineChart, type LineChartDatum } from '../components/charts/line-chart/line-chart'
import { iconSize } from '../design-system/tokens/tokens'
import s from './landing.module.css'

type Metric = 'requests' | 'signups'
const metrics: Record<Metric, { label: string; base: number; slope: number; wave: number }> = {
  requests: { label: 'Requests', base: 4200, slope: 90, wave: 700 },
  signups: { label: 'Signups', base: 180, slope: 6, wave: 40 },
}
const regions: Record<string, number> = { Europe: 0.38, Americas: 0.46, Asia: 0.16 }
const plans: Record<string, number> = { Free: 0.62, Team: 0.3, Enterprise: 0.08 }
const day = 86_400_000
const start = Date.UTC(2025, 9, 6)
const fmtLong = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const fmtShort = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

const fields: FilterField[] = [
  { id: 'region', label: 'Region', icon: <Globe size={iconSize.sm} aria-hidden />, options: Object.keys(regions) },
  { id: 'plan', label: 'Plan', icon: <Layers size={iconSize.sm} aria-hidden />, options: Object.keys(plans) },
]

const icon = (node: typeof Activity) => { const Glyph = node; return <Glyph size={iconSize.md} aria-hidden /> }
const commandItems: AiCommandItem[] = [
  { id: 'metric:requests', label: 'Show requests', group: 'Metric', icon: icon(Activity), suggested: true, keywords: 'traffic' },
  { id: 'metric:signups', label: 'Show signups', group: 'Metric', icon: icon(Activity), suggested: true, keywords: 'growth' },
  { id: 'range:7', label: 'Last 7 days', group: 'Range', suggested: true },
  { id: 'range:14', label: 'Last 14 days', group: 'Range', suggested: true },
  { id: 'range:28', label: 'Last 28 days', group: 'Range' },
  { id: 'region:Europe', label: 'Only Europe', group: 'Filter', keywords: 'region' },
  { id: 'plan:Enterprise', label: 'Only Enterprise', group: 'Filter', keywords: 'plan' },
  { id: 'clear', label: 'Clear filters', group: 'Filter' },
]

/**
 * The hero composition: a filter toolbar, a command menu and a line chart that share one piece of state.
 * Every number is generated from a fixed formula, so the first render is the same everywhere. It is sample data.
 */
export default function HeroLive() {
  const [metric, setMetric] = useState<Metric>('requests')
  const [range, setRange] = useState(14)
  const [chips, setChips] = useState<FilterChip[]>([])

  const share = (id: string, table: Record<string, number>) => {
    const chip = chips.find((c) => c.id === id)
    const key = chip?.values?.[0] ?? chip?.value
    return key && table[key] != null ? table[key] : 1
  }
  const factor = share('region', regions) * share('plan', plans)

  const data = useMemo<LineChartDatum[]>(() => {
    const m = metrics[metric]
    return Array.from({ length: range }, (_, i) => {
      const n = 28 - range + i
      const t = start + n * day
      const raw = m.base + m.slope * n + m.wave * Math.sin(n / 2.6) + (m.wave / 3) * Math.cos(n * 1.7)
      return { key: String(t), label: fmtLong.format(t), axisLabel: fmtShort.format(t), values: { v: Math.round(raw * factor) } }
    })
  }, [metric, range, factor])

  const put = (id: string, value: string) => setChips((prev) => [...prev.filter((c) => c.id !== id), { id, label: id === 'region' ? 'Region' : 'Plan', value, values: [value] }])
  const select = (item: AiCommandItem) => {
    const [kind, arg = ''] = item.id.split(':')
    if (kind === 'metric') setMetric(arg as Metric)
    else if (kind === 'range') setRange(Number(arg))
    else if (kind === 'region' || kind === 'plan') put(kind, arg)
    else if (kind === 'clear') setChips([])
  }

  return (
    <div className={s.live} aria-label="Live example: filters, command menu and chart share one state">
      <FilterToolbar
        variant="plain"
        label="Active filters"
        filters={chips}
        onRemove={(id) => setChips((prev) => prev.filter((c) => c.id !== id))}
        onClearAll={() => setChips([])}
        addFilter={{ fields, onAdd: (filter, field) => put(field.id, filter.values?.[0] ?? filter.value ?? '') , align: 'start' }}
        resultCount={range}
      />
      <div className={s.liveChart}>
        <LineChart
          label={metrics[metric].label}
          height={176}
          headline
          headlineValue="sum"
          legend={false}
          data={data}
          series={[{ key: 'v', label: metrics[metric].label, area: true }]}
        />
      </div>
      <div className={s.livePalette}>
        <AiCommand items={commandItems} onSelect={select} autoPlay={false} height={232} aria-label="Command menu for the example" suggestedQuestions={[]} />
      </div>
      <p className={s.sample}>Sample data. Pick a command or add a filter and the chart follows.</p>
    </div>
  )
}
