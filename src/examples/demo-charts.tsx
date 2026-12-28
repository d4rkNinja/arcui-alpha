/** Demos for the vendored charts: a card with a period switch, so changing data shows the transition. */
import { iconSize } from '../design-system/tokens/tokens'
import { useMemo, useState, type ComponentType, type ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Button } from '../components/actions/button/button'
import { ActivityHeatmap } from '../components/charts/activity-heatmap/activity-heatmap'
import { BarChart } from '../components/charts/bar-chart/bar-chart'
import { BrushChart } from '../components/charts/brush-chart/brush-chart'
import { DonutChart } from '../components/charts/donut-chart/donut-chart'
import { Gauge } from '../components/charts/gauge/gauge'
import { LineChart } from '../components/charts/line-chart/line-chart'
import { Ridgeline } from '../components/charts/ridgeline/ridgeline'
import { SlopeChart } from '../components/charts/slope-chart/slope-chart'
import { Sparkline } from '../components/charts/sparkline/sparkline'
import { Streamgraph } from '../components/charts/streamgraph/streamgraph'
import { Treemap } from '../components/charts/treemap/treemap'
import { WaffleChart } from '../components/charts/waffle-chart/waffle-chart'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Row, Surface, Title } from './stage'
import c from './demo-charts.module.css'

/** Deterministic noise in 0..1 so charts look alive but render the same every time. */
const noise = (i: number, seed = 1) => Math.abs(Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453) % 1
const day = (start: number, i: number) => new Date(start + i * 86_400_000)
const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const monthName = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })

type Choice = { value: string; label: string }
function ChartCard({ title, detail, options, value, onChange, className, children }: { title: string; detail?: string; options: Choice[]; value: string; onChange: (v: string) => void; className?: string; children: ReactNode }) {
  return (
    <Surface width="xl" className={className}>
      <Row between>
        <Title detail={detail}>{title}</Title>
        <SegmentedControl label={`${title} view`} value={value} onValueChange={onChange} options={options} />
      </Row>
      {children}
    </Surface>
  )
}
const pick = (...values: string[]) => values.map((v) => ({ value: v, label: v }))

const repos = ['design-tokens', 'docs-site', 'motion-engine', 'registry-cli']
const plural = (n: number, one: string, other: string) => `${n} ${n === 1 ? one : other}`
function HeatmapDemo() {
  const [year, setYear] = useState('2025')
  const [selected, setSelected] = useState<string | null>('2025-03-18')
  const days = useMemo(() => Array.from({ length: 365 }, (_, i) => {
    const date = day(Date.UTC(Number(year), 0, 1), i).toISOString().slice(0, 10)
    const count = date.slice(5) === '03-18' ? 8 : noise(i, Number(year)) < 0.22 ? 0 : Math.floor(noise(i + 7, Number(year)) ** 2 * 12)
    return { date, count }
  }), [year])
  const hit = days.find((d) => d.date === selected)
  const index = hit ? days.indexOf(hit) : 0
  const reviews = hit ? Math.floor(hit.count / 4) : 0
  return (
    <Surface width="xl" className={c.heat}>
      <ActivityHeatmap
        label={`Contributions in ${year}`}
        period={year}
        days={days}
        selectedDate={selected}
        onSelectDate={setSelected}
        actions={<SegmentedControl label="Year" value={year} onValueChange={(v) => { setYear(v); setSelected(`${v}-03-18`) }} options={pick('2025', '2024', '2023')} />}
      />
      <p className={c.foot}>
        {hit ? `${short.format(new Date(`${hit.date}T00:00:00Z`))} · ${repos[index % repos.length]} · ${plural(hit.count - reviews * 2, 'commit', 'commits')}, ${plural(reviews, 'PR', 'PRs')}, ${plural(reviews, 'review', 'reviews')}` : 'Select a day to see its activity'}
      </p>
    </Surface>
  )
}

const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const weekValues = [47, 58, 24, 41, 87, 67, 18]
function BarDemo() {
  const [range, setRange] = useState('Week')
  const data = useMemo(() => {
    const week = range === 'Week'
    const start = Date.UTC(2026, 8, week ? 15 : 1)
    return Array.from({ length: week ? 7 : 30 }, (_, i) => {
      const date = day(start, i)
      return { key: date.toISOString().slice(0, 10), label: weekday.format(date), axisLabel: week ? weekday.format(date)[0] : i % 5 === 0 ? String(i + 1) : '', value: week ? weekValues[i] : Math.round(18 + noise(i, 4) * 70) }
    })
  }, [range])
  return (
    <ChartCard title="Active minutes" className={c.wide} options={pick('Week', 'Month')} value={range} onChange={setRange}>
      <BarChart label="Active minutes" period={range === 'Week' ? 'Sep 15–21, 2026' : 'September 2026'} unit="min" data={data} />
    </ChartCard>
  )
}

const DAY_MS = 86_400_000
const dayShort = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const presets = [{ value: '30D', label: '30D', days: 30 }, { value: '90D', label: '90D', days: 90 }, { value: '1Y', label: '1Y', days: 365 }, { value: 'All', label: 'All', days: Infinity }]
function BrushDemo() {
  const data = useMemo(() => {
    const end = Date.UTC(2026, 8, 20)
    return Array.from({ length: 365 }, (_, i) => {
      const date = end - (364 - i) * DAY_MS
      const weekend = [0, 6].includes(new Date(date).getUTCDay())
      return { date, value: Math.round((9000 + i * 28 + noise(i) * 900) * (weekend ? 0.72 : 1)) }
    })
  }, [])
  const first = data[0].date
  const last = data[data.length - 1].date
  const [range, setRange] = useState<[number, number]>([last - 89 * DAY_MS, last])
  const annotations = useMemo(() => [
    { date: data[69].date, label: 'Launch' },
    { date: data[146].date, label: 'Pricing' },
    { date: data[204].date, label: 'v2' },
    { date: data[274].date, label: 'Mobile' },
    { date: data[314].date, label: 'Offline' },
  ], [data])
  const inRange = data.filter((d) => d.date >= range[0] && d.date <= range[1])
  const mean = Math.round(inRange.reduce((sum, d) => sum + d.value, 0) / (inRange.length || 1))
  const span = Math.round((range[1] - range[0]) / DAY_MS) + 1
  const active = range[0] <= first && range[1] >= last ? 'All' : presets.find((p) => p.days === span)?.value ?? ''
  const choose = (value: string) => {
    const preset = presets.find((p) => p.value === value)
    if (preset) setRange(preset.days === Infinity ? [first, last] : [last - (preset.days - 1) * DAY_MS, last])
  }
  return (
    <Surface width="xl" className={c.heat}>
      <Row between>
        <Title detail={`${mean.toLocaleString('en-US')} daily · ${dayShort.format(range[0])} – ${dayShort.format(range[1])}`}>Daily active users</Title>
        <SegmentedControl label="Range" value={active} onValueChange={choose} options={presets.map(({ value, label }) => ({ value, label }))} />
      </Row>
      <BrushChart label="Daily active users" data={data} range={range} onRangeChange={setRange} annotations={annotations} />
    </Surface>
  )
}

const visits: Record<string, number[]> = { Week: [4120, 2010, 1310, 1620, 720, 170, 110], Month: [16840, 8120, 5260, 6430, 2910, 620, 430], Year: [182000, 96400, 74100, 61800, 30500, 9100, 5800] }
const sources = ['Search', 'Direct', 'Newsletter', 'Referrals', 'Social', 'Podcasts', 'Partners']
function DonutDemo() {
  const [range, setRange] = useState('Month')
  return (
    <Surface width="xl" className={c.donut}>
      <Row between><Title>Visits by source</Title><SegmentedControl label="Period" value={range} onValueChange={setRange} options={pick('Week', 'Month', 'Year')} /></Row>
      <DonutChart label="Visits by source" totalLabel="Visits" maxSegments={6} data={sources.map((label, i) => ({ key: label, label, value: visits[range][i] }))} />
    </Surface>
  )
}

const healthChecks = ['Uptime monitor', 'Nightly backup', 'Dependency audit', 'Error budget', 'Access review']
function GaugeDemo() {
  const [passing, set] = useState(15)
  const each = Math.ceil(20 / healthChecks.length)
  return (
    <Surface width="lg">
      <Row between><Title detail="Sample checks, run every hour">Release health</Title><Row>
        <Button iconOnly size="sm" variant="secondary" aria-label="One check fails" disabled={passing <= 0} onClick={() => set(Math.max(0, passing - 3))}><Minus size={iconSize.md} /></Button>
        <Button iconOnly size="sm" variant="secondary" aria-label="One check passes" disabled={passing >= 20} onClick={() => set(Math.min(20, passing + 3))}><Plus size={iconSize.md} /></Button>
      </Row></Row>
      <div className={c.health}>
        <Gauge value={passing * 5} label="Workspace health" detail={`${passing} of 20 checks passing`} thresholds={[{ from: 0, tone: 'danger', label: 'At risk' }, { from: 50, tone: 'warning', label: 'Watch' }, { from: 70, tone: 'success', label: 'Healthy' }]} />
        <ul className={c.checks}>
          {healthChecks.map((name, i) => {
            const count = Math.max(0, Math.min(each, passing - i * each))
            return <li key={name} data-state={count === each ? 'ok' : count ? 'partial' : 'down'}><span>{name}</span><span>{count} of {each}</span></li>
          })}
        </ul>
      </div>
    </Surface>
  )
}

function LineDemo() {
  const [range, setRange] = useState('30 days')
  const data = useMemo(() => {
    const n = Number(range.split(' ')[0])
    const start = Date.UTC(2026, 8, 21) - (n - 1) * 86_400_000
    return Array.from({ length: n }, (_, i) => ({ key: `${i}`, label: short.format(day(start, i)), values: { now: Math.round(160 + noise(i, n) * 140 + (i / n) * 120), before: Math.round(130 + noise(i, n + 3) * 110 + (i / n) * 70) } }))
  }, [range])
  return (
    <ChartCard title="Trial signups" detail="Sample data" options={pick('7 days', '30 days', '90 days')} value={range} onChange={setRange}>
      <LineChart label="Trial signups" data={data} series={[{ key: 'now', label: 'This period', area: true }, { key: 'before', label: 'Previous period', dashed: true }]} />
    </ChartCard>
  )
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const climate: Record<string, [number, number]> = { Zurich: [3, 22], Lisbon: [14, 28], Denver: [7, 31] }
function RidgeDemo() {
  const [city, setCity] = useState('Zurich')
  const series = useMemo(() => months.map((label, m) => {
    const [low, high] = climate[city]
    const centre = low + ((high - low) * (1 - Math.cos((m / 12) * Math.PI * 2))) / 2
    return { id: label, label, values: Array.from({ length: 30 }, (_, i) => Math.round((centre + (noise(i, m + 1) + noise(i, m + 9) - 1) * 9) * 10) / 10) }
  }), [city])
  return (
    <ChartCard title="Daily highs" detail="2025 · °C" className={c.heat} options={pick('Zurich', 'Lisbon', 'Denver')} value={city} onChange={setCity}>
      <Ridgeline label="Daily highs" series={series} domain={[-10, 40]} formatValue={(v) => `${Math.round(v)}°`} />
    </ChartCard>
  )
}

const channels = ['Direct', 'Organic', 'Email', 'Paid search', 'Referral', 'Paid social']
const rates: Record<string, [number, number][]> = {
  Americas: [[3.9, 3.7], [3.4, 3.6], [3.1, 4.6], [2.8, 2.5], [2.6, 3.2], [1.9, 1.3]],
  Europe: [[3.2, 3.9], [3.8, 3.1], [2.4, 2.9], [3.1, 3.4], [2.0, 2.2], [1.5, 2.4]],
  APAC: [[2.6, 2.4], [2.9, 3.8], [3.5, 3.3], [2.1, 2.9], [1.8, 1.6], [2.3, 3.0]],
}
function SlopeDemo() {
  const [region, setRegion] = useState('Americas')
  return (
    <ChartCard title="Conversion by channel" detail="Q1 to Q2 2026" className={c.slope} options={pick('Americas', 'Europe', 'APAC')} value={region} onChange={setRegion}>
      <SlopeChart label="Conversion by channel" ranks={false} startLabel="Q1" endLabel="Q2" highlightKey="Email" formatValue={(v) => `${v.toFixed(1)}%`} data={channels.map((label, i) => ({ key: label, label, start: rates[region][i][0], end: rates[region][i][1] }))} />
    </ChartCard>
  )
}

const users = { '1W': [2260, 2350, 2310, 2420, 2400, 2350, 2486], '1M': [1980, 2040, 2150, 2100, 2240, 2310, 2280, 2390, 2420, 2486], '1Y': [900, 1100, 1080, 1420, 1600, 1550, 1900, 2100, 2050, 2300, 2400, 2486] }
function SparkDemo() {
  const [range, setRange] = useState<keyof typeof users>('1W')
  return (
    <Surface width="lg">
      <Row between><Title detail="Sample product data">Audience</Title><SegmentedControl label="Period" value={range} onValueChange={(v) => setRange(v as '1W')} options={pick('1W', '1M', '1Y')} /></Row>
      <Sparkline label="Daily active users" value="2,486" change="+7.2%" tone="success" data={users[range]} width={480} height={96} />
      <div className={c.pair}>
        <Sparkline label="New signups" value="318" change="+3.1%" tone="accent" data={[...users[range]].map((v, i) => Math.round(v / 8 + (i % 3) * 14))} width={220} height={48} />
        <Sparkline label="Churned" value="24" change="−1.4%" tone="danger" data={[...users[range]].reverse().map((v, i) => Math.round(v / 90 + (i % 2) * 3))} width={220} height={48} />
      </div>
    </Surface>
  )
}

const ticketTopics = ['Bugs', 'Billing', 'Integrations', 'Onboarding', 'Account access', 'Feature requests']
function StreamDemo() {
  const [range, setRange] = useState('1Y')
  const data = useMemo(() => {
    const n = range === '3M' ? 13 : range === '6M' ? 26 : 52
    let lastMonth = -1
    return Array.from({ length: n }, (_, i) => {
      const date = day(Date.UTC(2026, 8, 21) - (n - 1) * 7 * 86_400_000, i * 7)
      const month = date.getUTCMonth()
      const tick = month !== lastMonth && (n < 52 || month % 2 === 0)
      lastMonth = month
      return { key: `${i}`, label: short.format(date), axisLabel: tick ? monthName.format(date) : '', values: Object.fromEntries(ticketTopics.map((t, k) => [t, Math.round(40 + 40 * noise(Math.floor(i / 4), k + 2) + 8 * noise(i, k) + 8 * Math.sin(i / 6 + k))])) }
    })
  }, [range])
  const total = data.reduce((sum, d) => sum + Object.values(d.values).reduce((a, b) => a + (b ?? 0), 0), 0)
  return (
    <ChartCard title="Support tickets by topic" detail={`${total.toLocaleString('en-US')} tickets`} className={c.heat} options={pick('3M', '6M', '1Y')} value={range} onChange={setRange}>
      <Streamgraph label="Support tickets by topic" data={data} series={ticketTopics.map((t) => ({ key: t, label: t }))} />
    </ChartCard>
  )
}

const leaf = (id: string, value: number, color: number) => ({ id, label: id, value, color })
const group = (id: string, label: string, children: ReturnType<typeof leaf>[]) => ({ id, label, children })
const regions = (scale: number, shade: (growth: number) => number) => {
  const l = (id: string, value: number, growth: number) => leaf(id, value * scale, shade(growth))
  return { id: 'all', label: 'All regions', children: [
    group('na', 'North America', [l('United States', 18.4, 12), l('Canada', 2.0, 8), l('Mexico', 1.0, 21)]),
    group('eu', 'Europe', [l('Germany', 4.1, 18), l('UK', 3.9, 7), l('France', 2.2, 9), l('Nordics', 1.6, 26), l('Spain', 1.2, 14), l('Italy', 1.0, 11)]),
    group('ap', 'APAC', [l('Japan', 2.8, 15), l('Australia', 1.7, 11), l('India', 1.1, 34), l('Korea', 0.8, 19), l('Singapore', 0.6, 46)]),
    group('la', 'Latin America', [l('Brazil', 1.2, 40), l('Argentina', 0.5, 52), l('Chile', 0.4, 64)]),
  ] }
}
function TreemapDemo() {
  const [metric, setMetric] = useState('ARR')
  const [colour, setColour] = useState('Growth')
  const growth = colour === 'Growth'
  const data = useMemo(() => regions(metric === 'ARR' ? 1 : 0.55, (g) => (growth ? g : 98 - g / 4)), [metric, growth])
  return (
    <Surface width="xl" className={c.heat}>
      <Row between>
        <Title>Revenue by region</Title>
        <div className={c.toggles}>
          <SegmentedControl label="Size by" value={metric} onValueChange={setMetric} options={pick('ARR', 'Customers')} />
          <SegmentedControl label="Colour by" value={colour} onValueChange={setColour} options={pick('Growth', 'Retention')} />
        </div>
      </Row>
      <Treemap label="Revenue by region" data={data} height={420} colorLabel={colour} colorDomain={growth ? [8, 64] : [82, 98]} formatColor={(v) => (growth ? `+${Math.round(v)}%` : `${Math.round(v)}%`)} formatValue={(v) => (metric === 'ARR' ? `$${v.toFixed(1)}M` : `${Math.round(v * 120).toLocaleString('en-US')}`)} />
    </Surface>
  )
}

const mix: Record<string, number[]> = { DE: [43, 4, 1, 15, 26, 11], FR: [14, 12, 65, 6, 0, 3], UK: [34, 2, 14, 35, 1, 14], US: [15, 6, 18, 43, 16, 2] }
const mixDetail: Record<string, string> = { DE: 'Germany · 2023 · 507 TWh', FR: 'France · 2023 · 494 TWh', UK: 'United Kingdom · 2023 · 286 TWh', US: 'United States · 2023 · 4,178 TWh' }
const energy = ['Wind and solar', 'Hydro', 'Nuclear', 'Gas', 'Coal', 'Other']
function WaffleDemo() {
  const [country, setCountry] = useState('DE')
  return (
    <ChartCard title="Electricity mix" detail={mixDetail[country]} className={c.waffle} options={pick('DE', 'FR', 'UK', 'US')} value={country} onChange={setCountry}>
      <WaffleChart label="Electricity mix" unit="%" data={energy.map((label, i) => ({ key: label, label, value: mix[country][i] }))} />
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
