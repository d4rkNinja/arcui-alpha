/** Demos for the charts: one airy card each, with a title, a headline value with its change, and a range switch. All data is sample data. */
import { useMemo, useState, type ComponentType, type ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { iconSize } from '../design-system/tokens/tokens'
import { Button } from '../components/actions/button/button'
import { ActivityHeatmap } from '../components/charts/activity-heatmap/activity-heatmap'
import { BarChart } from '../components/charts/bar-chart/bar-chart'
import { BrushChart } from '../components/charts/brush-chart/brush-chart'
import { ChartFrame, ChartStatus, type ChartStatusValue } from '../components/charts/core/chart'
import { DonutChart } from '../components/charts/donut-chart/donut-chart'
import { Gauge } from '../components/charts/gauge/gauge'
import { LineChart } from '../components/charts/line-chart/line-chart'
import { Ridgeline } from '../components/charts/ridgeline/ridgeline'
import { SlopeChart } from '../components/charts/slope-chart/slope-chart'
import { Sparkline } from '../components/charts/sparkline/sparkline'
import { SparklineDelta, percentChange } from '../components/charts/sparkline/sparkline-delta'
import { Streamgraph } from '../components/charts/streamgraph/streamgraph'
import { Treemap } from '../components/charts/treemap/treemap'
import { WaffleChart } from '../components/charts/waffle-chart/waffle-chart'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { InlineCounter } from '../components/kit/kit'
import { cx } from '../utilities/cx'
import { Column, Surface } from './stage'
import c from './demo-charts.module.css'

/** Deterministic noise in 0..1 so charts look alive but render the same every time. */
const noise = (i: number, seed = 1) => Math.abs(Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453) % 1
const DAY_MS = 86_400_000
const day = (start: number, i: number) => new Date(start + i * DAY_MS)
const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const long = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const dated = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const monthName = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
const grouped = new Intl.NumberFormat('en-US')
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const pick = (...values: string[]) => values.map((v) => ({ value: v, label: v }))
/** The last day of every sample series. */
const END = Date.UTC(2026, 8, 20)

type Choice = { value: string; label: string }
type CardProps = { title: string; detail: string; options?: Choice[]; value?: string; onChange?: (value: string) => void; controls?: ReactNode; size?: string; states?: ReactNode; status?: ChartStatusValue; children: ReactNode }
function ChartCard({ title, detail, options, value, onChange, controls, size, states, status, children }: CardProps) {
  return (
    <Column width="xl" className={cx(c.stack, size)}>
      <Surface width="xl" className={c.card}>
        <header className={c.head}>
          <div>
            <h3 className={c.title}>{title}</h3>
            <p className={c.detail}>{detail}</p>
          </div>
          {controls ?? (options && onChange && <SegmentedControl label={`${title} range`} value={value ?? ''} onValueChange={onChange} options={options} />)}
        </header>
        <ChartStatus {...status}>{children}</ChartStatus>
      </Surface>
      {states}
    </Column>
  )
}

type View = 'Data' | 'Loading' | 'Empty' | 'Error'
/** The one row of state controls under a card. */
function useView(title: string, views: View[] = ['Data', 'Loading', 'Empty', 'Error']) {
  const [view, setView] = useState<View>('Data')
  const control = (
    <div className={c.states}>
      <span>Sample data</span>
      <SegmentedControl label={`${title} state`} value={view} onValueChange={(v) => setView(v as View)} options={pick(...views)} />
    </div>
  )
  // Sample behaviour: there is no request behind the error, so trying again shows the sample data.
  const status = useMemo<ChartStatusValue>(() => ({ error: view === 'Error', onRetry: () => setView('Data') }), [view])
  return { loading: view === 'Loading', empty: view === 'Empty', error: view === 'Error', status, control }
}

type HeadlineProps = { value: number; unit?: string; decimals?: number; change?: { change: number; text: string } | null; goodDirection?: 'up' | 'down'; caption: string; view: { loading: boolean; empty: boolean; error: boolean } }
/** The number a card leads with: large, rolling, with its change and what it covers. */
function Headline({ value, unit, decimals, change, goodDirection, caption, view }: HeadlineProps) {
  return (
    <div className={c.headline}>
      <p className={c.figure}>
        {view.loading || view.empty || view.error ? <span className={c.ghost} data-still={view.empty || view.error || undefined} aria-hidden="true" /> : (
          <>
            <span className={c.number}><InlineCounter value={value} decimals={decimals} />{unit && <span className={c.unit}>{unit}</span>}</span>
            {change && <SparklineDelta change={change.change} text={change.text} goodDirection={goodDirection} />}
          </>
        )}
      </p>
      <p className={c.caption}>{view.loading ? 'Loading' : view.error ? 'Not available' : view.empty ? 'Nothing recorded for this range' : caption}</p>
    </div>
  )
}

const services = ['api-gateway', 'web-app', 'billing-worker', 'docs-site']
const plural = (n: number, one: string, other: string) => `${n} ${n === 1 ? one : other}`
function deploys(year: number) {
  const growth = year === 2025 ? 1 : year === 2024 ? 0.86 : 0.7
  return Array.from({ length: 365 }, (_, i) => {
    const date = day(Date.UTC(year, 0, 1), i)
    const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6
    const quiet = noise(i, year) < (weekend ? 0.7 : 0.08)
    const count = quiet ? 0 : Math.ceil(noise(i + 7, year) ** 1.6 * (weekend ? 3 : 12) * growth)
    return { date: date.toISOString().slice(0, 10), count: date.toISOString().slice(5, 10) === '03-18' ? 8 : count }
  })
}
function HeatmapDemo() {
  const view = useView('Deploys')
  const [year, setYear] = useState('2025')
  const [selected, setSelected] = useState<string | null>('2025-03-18')
  const days = useMemo(() => deploys(Number(year)), [year])
  const previousTotal = useMemo(() => sum(deploys(Number(year) - 1).map((d) => d.count)), [year])
  const hit = days.find((d) => d.date === selected)
  const preview = hit ? Math.floor(hit.count / 3) : 0
  return (
    <ChartCard title="Deploys" detail="Every service, main branch" size={c.heat} states={view.control} status={view.status}
      controls={<SegmentedControl label="Year" value={year} onValueChange={(v) => { setYear(v); setSelected(`${v}-03-18`) }} options={pick('2025', '2024', '2023')} />}>
      <ActivityHeatmap label={`Deploys in ${year}`} period={year} unit={{ one: 'deploy', other: 'deploys' }} previousTotal={previousTotal} days={view.empty ? [] : days} loading={view.loading} selectedDate={selected} onSelectDate={setSelected} />
      <p className={c.note} aria-live="polite">
        {hit && !view.empty && !view.loading && !view.error
          ? `${long.format(new Date(`${hit.date}T00:00:00Z`))} · ${services[days.indexOf(hit) % services.length]} · ${plural(hit.count - preview, 'production deploy', 'production deploys')}, ${plural(preview, 'preview', 'previews')}`
          : view.error ? 'Deploys for this year did not load' : 'Select a day to see what shipped'}
      </p>
    </ChartCard>
  )
}

const weekMinutes = [212, 248, 231, 264, 189, 74, 58]
function BarDemo() {
  const view = useView('Build minutes')
  const [range, setRange] = useState('7 days')
  const week = range === '7 days'
  const data = useMemo(() => {
    const length = week ? 7 : 30
    const start = END - (length - 1) * DAY_MS
    return Array.from({ length }, (_, i) => {
      const date = day(start, i)
      const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6
      return { key: date.toISOString().slice(0, 10), label: long.format(date), axisLabel: week ? long.format(date).slice(0, 3) : i % 7 === 1 ? short.format(date) : '', value: week ? weekMinutes[i] : Math.round((weekend ? 50 : 170) + noise(i, 4) * (weekend ? 40 : 110)) }
    })
  }, [week])
  return (
    <ChartCard title="Build minutes" detail="CI runners for web-app" options={pick('7 days', '30 days')} value={range} onChange={setRange} states={view.control} status={view.status}>
      <BarChart label="Build minutes" period={week ? 'Sep 14 to 20' : 'Aug 22 to Sep 20'} unit="min" valueLabel="That day" goodDirection="down" previous={week ? 204 : 188} previousLabel={week ? 'vs the week before' : 'vs the 30 days before'} height={264} data={view.empty ? [] : data} loading={view.loading} />
    </ChartCard>
  )
}

const presets = [{ value: '30D', days: 30 }, { value: '90D', days: 90 }, { value: '1Y', days: 365 }, { value: 'All', days: Infinity }]
const releases = [{ at: 300, label: 'v3 API' }, { at: 430, label: 'Rate limits' }, { at: 540, label: 'EU region' }, { at: 650, label: 'SDK 2.0' }, { at: 700, label: 'Edge cache' }]
function BrushDemo() {
  const view = useView('API requests')
  const data = useMemo(() => Array.from({ length: 730 }, (_, i) => {
    const date = END - (729 - i) * DAY_MS
    const weekend = [0, 6].includes(new Date(date).getUTCDay())
    const lift = releases.reduce((total, release) => total + (i >= release.at ? 60_000 : 0), 0)
    // A quiet stretch over the winter break gives the overview a shape to steer by.
    const holiday = 1 - 0.24 * Math.exp(-((i - 465) ** 2) / 260)
    return { date, value: Math.round((520_000 + i * 1500 + lift + noise(i) * 110_000) * (weekend ? 0.68 : 1) * holiday) }
  }), [])
  const first = data[0].date
  const [range, setRange] = useState<[number, number]>([END - 89 * DAY_MS, END])
  const annotations = useMemo(() => releases.map(({ at, label }) => ({ date: data[at].date, label })), [data])
  const span = Math.round((range[1] - range[0]) / DAY_MS) + 1
  const mean = (from: number, to: number) => {
    const inside = data.filter((d) => d.date >= from && d.date <= to)
    return inside.length ? Math.round(sum(inside.map((d) => d.value)) / inside.length) : 0
  }
  const now = mean(range[0], range[1])
  const hasPrevious = range[0] - span * DAY_MS >= first - DAY_MS
  // Across a year boundary "Sep 21 to Sep 20" reads as one day short of nothing, so the years are named.
  const sameYear = new Date(range[0]).getUTCFullYear() === new Date(range[1]).getUTCFullYear()
  const active = range[0] <= first && range[1] >= END ? 'All' : presets.find((p) => p.days === span)?.value ?? ''
  const choose = (value: string) => {
    const preset = presets.find((p) => p.value === value)
    if (preset) setRange(preset.days === Infinity ? [first, END] : [END - (preset.days - 1) * DAY_MS, END])
  }
  return (
    <ChartCard title="API requests" detail="Production, all regions" options={presets.map(({ value }) => ({ value, label: value }))} value={active} onChange={choose} states={view.control} status={view.status}>
      <Headline view={view} value={now / 1_000_000} decimals={2} unit="million" change={hasPrevious ? percentChange(now, mean(range[0] - span * DAY_MS, range[0] - DAY_MS)) : null}
        caption={`Daily average, ${(sameYear ? short : dated).format(range[0])} to ${(sameYear ? short : dated).format(range[1])}${hasPrevious ? `, vs the ${span} days before` : ''}`} />
      <BrushChart label="API requests" data={view.empty ? [] : data} loading={view.loading} range={view.empty ? undefined : range} onRangeChange={setRange} annotations={view.empty ? [] : annotations} formatValue={(v) => compact.format(v)} />
    </ChartCard>
  )
}

const spendServices = ['Compute', 'Database', 'Storage', 'Bandwidth', 'Logs', 'Email', 'Search']
const spend: Record<string, { values: number[]; change: number; before: string }> = {
  Week: { values: [1690, 980, 545, 460, 235, 48, 41], change: 0.031, before: 'last week' },
  Month: { values: [7420, 4180, 2360, 1890, 940, 210, 180], change: 0.064, before: 'August' },
  Quarter: { values: [21800, 12400, 6900, 5700, 2800, 640, 520], change: -0.022, before: 'last quarter' },
}
function DonutDemo() {
  const view = useView('Cloud spend')
  const [range, setRange] = useState('Month')
  const { values, change, before } = spend[range]
  return (
    <ChartCard title="Cloud spend" detail={`By service, compared with ${before}`} size={c.donut} options={pick('Week', 'Month', 'Quarter')} value={range} onChange={setRange} states={view.control} status={view.status}>
      <DonutChart label="Cloud spend by service" totalLabel="Spend" maxSegments={6} goodDirection="down" change={{ value: change, text: `${change > 0 ? '+' : '−'}${Math.abs(change * 100).toFixed(1)}%` }}
        formatValue={(v) => `$${grouped.format(Math.round(v))}`} loading={view.loading} data={view.empty ? [] : spendServices.map((label, i) => ({ key: label, label, value: values[i] }))} />
    </ChartCard>
  )
}

const policies = ['Single sign-on', 'Two-factor for admins', 'Key rotation', 'Audit log export', 'Domain verification']
const LAST_WEEK = 13
function GaugeDemo() {
  const view = useView('Security posture', ['Data', 'Loading', 'Error'])
  const [passing, setPassing] = useState(15)
  const each = 20 / policies.length
  const moved = passing - LAST_WEEK
  return (
    <ChartCard title="Security posture" detail="Policy checks run every hour" size={c.gauge} states={view.control} status={view.status}
      controls={
        <div className={c.toggles}>
          <Button iconOnly size="sm" variant="secondary" aria-label="Fail one check" disabled={passing <= 0} onClick={() => setPassing(passing - 1)}><Minus size={iconSize.md} aria-hidden="true" /></Button>
          <Button iconOnly size="sm" variant="secondary" aria-label="Pass one check" disabled={passing >= 20} onClick={() => setPassing(passing + 1)}><Plus size={iconSize.md} aria-hidden="true" /></Button>
        </div>
      }>
      <div className={c.health}>
        <Gauge size="lg" showRange loading={view.loading} value={passing * 5} label="Policy score" detail={`${passing} of 20 checks passing`}
          change={{ value: moved, text: moved === 0 ? 'No change this week' : `${moved > 0 ? '+' : '−'}${Math.abs(moved)} this week` }}
          thresholds={[{ from: 0, tone: 'danger', label: 'At risk' }, { from: 50, tone: 'warning', label: 'Needs work' }, { from: 70, tone: 'success', label: 'Healthy' }]} />
        <ul className={c.checks}>
          {policies.map((name, i) => {
            const count = Math.max(0, Math.min(each, passing - i * each))
            return <li key={name} data-state={view.loading || view.error ? 'loading' : count === each ? 'ok' : count ? 'partial' : 'down'}><span>{name}</span><span>{view.loading ? 'Checking' : view.error ? 'Unknown' : `${count} of ${each}`}</span></li>
          })}
        </ul>
      </div>
    </ChartCard>
  )
}

function LineDemo() {
  const view = useView('New workspaces')
  const [range, setRange] = useState('30 days')
  const data = useMemo(() => {
    const n = Number(range.split(' ')[0])
    const start = END - (n - 1) * DAY_MS
    const every = n <= 7 ? 1 : n <= 30 ? 5 : 15
    return Array.from({ length: n }, (_, i) => {
      const date = day(start, i)
      const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6 ? 0.62 : 1
      return { key: date.toISOString().slice(0, 10), label: long.format(date), axisLabel: (n - 1 - i) % every === 0 ? short.format(date) : undefined, values: { now: Math.round((150 + noise(i, n) * 60 + (i / n) * 110) * weekend), before: Math.round((135 + noise(i, n + 3) * 55 + (i / n) * 60) * weekend) } }
    })
  }, [range])
  return (
    <ChartCard title="New workspaces" detail="Self-serve signups" options={pick('7 days', '30 days', '90 days')} value={range} onChange={setRange} states={view.control} status={view.status}>
      <LineChart headline headlineValue="sum" height={248} label="New workspaces" loading={view.loading} data={view.empty || view.loading ? [] : data} series={[{ key: 'now', label: 'This period', area: true }, { key: 'before', label: 'Previous period', dashed: true }]} />
    </ChartCard>
  )
}

const endpoints = ['/auth', '/search', '/billing', '/upload', '/export', '/webhooks', '/reports', '/invites']
const typical = [70, 140, 180, 340, 460, 110, 290, 95]
const regionsFactor: Record<string, number> = { 'US East': 1, 'EU West': 1.18, 'AP South': 1.42 }
const median = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b); const mid = sorted.length >> 1; return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2 }
function RidgeDemo() {
  const view = useView('Response time')
  const [region, setRegion] = useState('US East')
  const [active, setActive] = useState<string | null>(null)
  const series = useMemo(() => endpoints.map((label, m) => ({
    id: label,
    label,
    values: Array.from({ length: 64 }, (_, i) => {
      const bell = noise(i, m + 1) + noise(i, m + 9) + noise(i, m + 17) - 1.5
      const slow = noise(i, m + 31) > 0.9 ? 1.45 : 1
      return Math.round(typical[m] * regionsFactor[region] * (1 + bell * 0.36) * slow)
    }),
  })), [region])
  const shown = active ? series.filter((s) => s.id === active) : series
  const now = Math.round(median(shown.flatMap((s) => s.values)))
  const before = Math.round(now * (1.04 + noise(active ? endpoints.indexOf(active) : 8, regionsFactor[region] * 10) * 0.12))
  return (
    <ChartCard title="Response time" detail="Last 7 days, by endpoint" options={pick('US East', 'EU West', 'AP South')} value={region} onChange={setRegion} states={view.control} status={view.status}>
      <Headline view={view} value={now} unit="ms" change={percentChange(now, before)} goodDirection="down" caption={`Median for ${active ?? 'all endpoints'}, vs the week before`} />
      <Ridgeline label="Response time by endpoint" rowHeight={34} overlap={2.8} loading={view.loading} series={view.empty ? [] : series} domain={[0, 900]} formatValue={(v) => `${Math.round(v)} ms`} onActiveChange={setActive} />
    </ChartCard>
  )
}

const projects = ['web-app', 'api-gateway', 'mobile', 'docs-site', 'billing', 'pipeline']
const builds: Record<string, [number, number][]> = {
  Linux: [[9.4, 4.1], [6.8, 5.9], [8.1, 7.2], [3.2, 2.1], [4.9, 5.4], [11.6, 9.8]],
  macOS: [[11.2, 6.4], [8.3, 7.1], [14.8, 9.6], [4.0, 2.9], [5.7, 6.2], [13.1, 12.0]],
  Windows: [[13.5, 8.8], [9.9, 9.2], [12.4, 11.1], [4.8, 3.3], [7.2, 6.1], [15.9, 13.7]],
}
function SlopeDemo() {
  const view = useView('Build time')
  const [runner, setRunner] = useState('Linux')
  const [active, setActive] = useState<string | null>(null)
  const rows = builds[runner]
  const at = active ? projects.indexOf(active) : -1
  const before = at < 0 ? sum(rows.map((r) => r[0])) / rows.length : rows[at][0]
  const now = at < 0 ? sum(rows.map((r) => r[1])) / rows.length : rows[at][1]
  return (
    <ChartCard title="Build time" detail="Median minutes, before and after remote caching" size={c.slope} options={pick('Linux', 'macOS', 'Windows')} value={runner} onChange={setRunner} states={view.control} status={view.status}>
      <Headline view={view} value={now} decimals={1} unit="min" change={percentChange(now, before)} goodDirection="down" caption={`${active ?? 'Average across 6 projects'}, September vs August`} />
      <SlopeChart label="Median build time by project" ranks={false} height={312} startLabel="August" endLabel="September" highlightKey="web-app" onActiveChange={setActive} loading={view.loading} formatValue={(v) => `${v.toFixed(1)}m`} data={view.empty ? [] : projects.map((label, i) => ({ key: label, label, start: rows[i][0], end: rows[i][1] }))} />
    </ChartCard>
  )
}

const usage = {
  '7D': { requests: [1.52, 1.61, 1.58, 1.73, 1.7, 1.66, 1.84], step: 1, previous: 1.716 },
  '30D': { requests: [1.31, 1.38, 1.47, 1.42, 1.56, 1.63, 1.6, 1.72, 1.78, 1.84], step: 3, previous: 1.62 },
  '1Y': { requests: [0.62, 0.71, 0.69, 0.88, 1.02, 0.98, 1.21, 1.36, 1.33, 1.58, 1.66, 1.84], step: 30, previous: 0.81 },
}
function SparkDemo() {
  const view = useView('API usage')
  const [range, setRange] = useState<keyof typeof usage>('7D')
  const { requests, step, previous } = usage[range]
  const labels = requests.map((_, i) => (step === 30 ? monthName : short).format(END - (requests.length - 1 - i) * step * DAY_MS))
  const change = percentChange(requests[requests.length - 1], previous)
  const series = (data: number[]) => (view.empty ? [] : data)
  const errors = requests.map((v, i) => Math.round((0.9 - v * 0.26 + (i % 3) * 0.04) * 100) / 100)
  const latency = requests.map((_, i) => Math.round(212 - (requests.length - 1 - i) * (range === '7D' ? 1.5 : range === '30D' ? 1.2 : -2.4) + ((requests.length - 1 - i) % 2) * 9))
  const moved = (data: number[], digits: number, unit: string) => {
    const by = data[data.length - 1] - data[0]
    return { text: `${by > 0 ? '+' : '−'}${Math.abs(by).toFixed(digits)} ${unit}`, tone: by > 0 ? ('danger' as const) : ('success' as const) }
  }
  const errorMove = moved(errors, 2, 'pt')
  const latencyMove = moved(latency, 0, 'ms')
  return (
    <ChartCard title="API usage" detail="Production workspace" size={c.spark} options={pick('7D', '30D', '1Y')} value={range} onChange={(v) => setRange(v as '7D')} states={view.control} status={view.status}>
      {/* One frame around the three lines, so a failed request is reported once with one retry. */}
      <ChartFrame>
      <Sparkline size="lg" label="Requests per day" value={`${requests[requests.length - 1].toFixed(2)}M`} change={change?.text} tone="success" data={series(requests)} labels={labels} formatValue={(v) => `${v.toFixed(2)}M`} loading={view.loading} width={640} height={128} />
      <div className={c.pair}>
        <Sparkline label="Error rate" value={`${errors[errors.length - 1].toFixed(2)}%`} change={errorMove.text} tone={errorMove.tone} data={series(errors)} labels={labels} formatValue={(v) => `${v.toFixed(2)}%`} width={280} height={56} loading={view.loading} />
        <Sparkline label="p95 latency" value={`${latency[latency.length - 1]} ms`} change={latencyMove.text} tone={latencyMove.tone} data={series(latency)} labels={labels} formatValue={(v) => `${Math.round(v)} ms`} width={280} height={56} loading={view.loading} />
      </div>
      </ChartFrame>
    </ChartCard>
  )
}

const logServices = ['API gateway', 'Web app', 'Workers', 'Auth', 'Search', 'Billing']
const logBase = [96, 74, 62, 44, 38, 26]
/** Two years of weekly volume, so every range has a period before it to compare with. */
const logWeeks = Array.from({ length: 104 }, (_, i) => Object.fromEntries(logServices.map((name, k) => {
  const swell = 1 + 0.34 * Math.sin(i / (5 + k) + k * 2.1)
  const spike = 1.5 * Math.exp(-((i - (58 + k * 8)) ** 2) / 6)
  return [name, Math.round(logBase[k] * (swell + spike + noise(i, k + 2) * 0.16) * (0.84 + i / 520))]
})) as Record<string, number>)
const weekTotal = (week: Record<string, number>) => sum(Object.values(week))
function StreamDemo() {
  const view = useView('Log volume')
  const [range, setRange] = useState('1Y')
  const [hover, setHover] = useState<{ index: number | null; key: string | null }>({ index: null, key: null })
  const [hidden, setHidden] = useState<string[]>([])
  const n = range === '3M' ? 13 : range === '6M' ? 26 : 52
  const data = useMemo(() => {
    let lastMonth = -1
    return logWeeks.slice(-n).map((values, i) => {
      const date = day(END - (n - 1) * 7 * DAY_MS, i * 7)
      const month = date.getUTCMonth()
      const tick = month !== lastMonth && (n < 52 || month % 2 === 0)
      lastMonth = month
      return { key: date.toISOString().slice(0, 10), label: `Week of ${short.format(date)}`, axisLabel: tick && i > 0 ? monthName.format(date) : '', values }
    })
  }, [n])
  const read = (week: Record<string, number>) => (hover.key ? week[hover.key] ?? 0 : weekTotal(week) - sum(hidden.map((key) => week[key] ?? 0)))
  const at = hover.index === null ? null : data[Math.min(hover.index, data.length - 1)]
  const total = sum(logWeeks.slice(-n).map(read))
  const previous = sum(logWeeks.slice(-n * 2, -n).map(read))
  const who = hover.key ?? (hidden.length ? `${logServices.length - hidden.length} of ${logServices.length} services` : 'All services')
  return (
    <ChartCard title="Log volume" detail="Ingested per service, each week" options={pick('3M', '6M', '1Y')} value={range} onChange={(v) => { setRange(v); setHover({ index: null, key: null }) }} states={view.control} status={view.status}>
      <Headline view={view} value={(at ? read(at.values) : total) / 1000} decimals={at ? 2 : 1} unit="TB" goodDirection="down" change={at ? null : percentChange(total, previous)}
        caption={at ? `${who}, ${at.label.replace('Week', 'week')}` : `${who}, past ${n} weeks vs the ${n} before`} />
      <Streamgraph label="Log volume by service" unit="GB" height={272} loading={view.loading} data={view.empty ? [] : data} series={logServices.map((t) => ({ key: t, label: t }))} hiddenSeries={hidden} onHiddenSeriesChange={setHidden} onActiveChange={(index, key) => setHover({ index, key })} />
    </ChartCard>
  )
}

/** Name, terabytes, thousands of files, monthly growth in percent, median age in days. */
type Folder = [string, number, number, number, number]
const teams: [string, string, Folder[]][] = [
  ['eng', 'Engineering', [['Build artifacts', 18.4, 412, 14, 21], ['Datasets', 9.6, 38, 8, 140], ['Backups', 6.2, 12, 3, 210], ['Images', 2.3, 96, 21, 60]]],
  ['design', 'Design', [['Video', 6.8, 9, 26, 45], ['Source files', 4.4, 61, 9, 120], ['Exports', 2.1, 148, 18, 30]]],
  ['growth', 'Marketing', [['Campaigns', 6.4, 22, 34, 25], ['Events', 4.8, 4, 19, 90], ['Brand', 1.9, 7, 5, 300]]],
  ['support', 'Support', [['Tickets', 5.6, 184, 46, 75], ['Calls', 3.8, 31, 58, 50]]],
]
function TreemapDemo() {
  const view = useView('Storage')
  const [metric, setMetric] = useState('Size')
  const [colour, setColour] = useState('Growth')
  const [focus, setFocus] = useState('all')
  const size = metric === 'Size'
  const growth = colour === 'Growth'
  const data = useMemo(() => ({
    id: 'all',
    label: 'All teams',
    children: teams.map(([id, label, folders]) => ({ id, label, children: folders.map(([name, tb, files, rise, age]) => ({ id: name, label: name, value: size ? tb : files, color: growth ? rise : age })) })),
  }), [size, growth])
  const inside = data.children.find((team) => team.id === focus)
  const total = sum((inside ? [inside] : data.children).flatMap((team) => team.children.map((leaf) => leaf.value)))
  const change = 0.02 + noise(inside ? data.children.indexOf(inside) : 5, size ? 3 : 4) * 0.14
  return (
    <ChartCard title="Storage" detail="By team and kind of file" states={view.control} status={view.status}
      controls={
        <div className={c.toggles}>
          <SegmentedControl label="Size by" value={metric} onValueChange={setMetric} options={pick('Size', 'Files')} />
          <SegmentedControl label="Colour by" value={colour} onValueChange={setColour} options={pick('Growth', 'Age')} />
        </div>
      }>
      <Headline view={view} value={total} decimals={size ? 1 : 0} unit={size ? 'TB' : 'thousand files'} goodDirection="down" change={{ change, text: `+${(change * 100).toFixed(1)}%` }} caption={`${inside?.label ?? 'All teams'}, vs last month`} />
      <Treemap showTotal={false} label="Storage by team" height={400} focus={focus} onFocusChange={setFocus} loading={view.loading} data={view.empty ? { id: 'all', label: 'All teams', children: [] } : data}
        colorLabel={growth ? 'Growth' : 'Age'} colorDomain={growth ? [0, 60] : [0, 300]} formatColor={(v) => (growth ? `+${Math.round(v)}%` : `${Math.round(v)} days`)} formatValue={(v) => (size ? `${v.toFixed(1)} TB` : `${grouped.format(Math.round(v))}k`)} />
    </ChartCard>
  )
}

const steps = ['Tests', 'Install', 'Bundle', 'Type check', 'Deploy', 'Other']
const pipelines: Record<string, { shares: number[]; minutes: number; previous: number }> = {
  Web: { shares: [43, 18, 15, 12, 8, 4], minutes: 6420, previous: 6980 },
  API: { shares: [51, 16, 6, 14, 9, 4], minutes: 3180, previous: 3040 },
  Mobile: { shares: [29, 22, 31, 7, 8, 3], minutes: 2880, previous: 3310 },
}
function WaffleDemo() {
  const view = useView('Build steps')
  const [pipeline, setPipeline] = useState('Web')
  const { shares, minutes, previous } = pipelines[pipeline]
  return (
    <ChartCard title="Time by build step" detail="One square is one percent of runner minutes" size={c.waffle} options={pick('Web', 'API', 'Mobile')} value={pipeline} onChange={setPipeline} states={view.control} status={view.status}>
      <Headline view={view} value={minutes} unit="min" goodDirection="down" change={percentChange(minutes, previous)} caption={`${pipeline} pipeline, past 30 days vs the 30 before`} />
      <WaffleChart label="Time by build step" unit="min" loading={view.loading} data={view.empty ? [] : steps.map((label, i) => ({ key: label, label, value: Math.round((minutes * shares[i]) / 100) }))} />
    </ChartCard>
  )
}

export const chartDemos: Record<string, ComponentType> = {
  'activity-heatmap': HeatmapDemo,
  'bar-chart': BarDemo,
  'brush-chart': BrushDemo,
  'donut-chart': DonutDemo,
  gauge: GaugeDemo,
  'line-chart': LineDemo,
  ridgeline: RidgeDemo,
  'slope-chart': SlopeDemo,
  sparkline: SparkDemo,
  streamgraph: StreamDemo,
  treemap: TreemapDemo,
  'waffle-chart': WaffleDemo,
}
