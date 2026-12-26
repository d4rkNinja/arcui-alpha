'use client'
import { animate, motion, useMotionValue, useTransform, type MotionValue } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { useEffect, useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Panel } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Switch } from '../../components/inputs/switch/switch'
import { cx, seeded } from '../../utilities/cx'
import s from './regional-multiples.module.css'

export interface MultiplesSeries {
  id: string
  name: string
  /** One value per period, in thousands of US dollars. */
  values: number[]
}
export interface MultiplesPeriod {
  /** Short label such as "Sep 2026". */
  short: string
  /** Long label such as "September 2026". */
  long: string
}
export type MultiplesSort = 'latest' | 'growth' | 'name'
export type MultiplesScale = 'independent' | 'shared'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const samplePeriods: MultiplesPeriod[] = Array.from({ length: 24 }, (_, i) => {
  const m = (9 + i) % 12
  const y = 2024 + Math.floor((9 + i) / 12)
  return { short: `${MONTHS[m].slice(0, 3)} ${y}`, long: `${MONTHS[m]} ${y}` }
})

const make = (seed: number, end: number, growth: number, wave: number): number[] => {
  const r = seeded(seed)
  const at11 = end / (1 + growth / 100)
  const slope = (end - at11) / 12
  const values = Array.from({ length: 24 }, (_, i) => {
    const base = Math.max(at11 + slope * (i - 11), end * 0.4)
    return base + (r() - 0.5) * 0.05 * end + wave * end * Math.sin(i * 0.55 + seed)
  })
  values[11] = at11
  values[23] = end
  return values
}
const sampleSeries: MultiplesSeries[] = [
  { id: 'na', name: 'North America', values: make(3, 1710, 19.9, 0.01) },
  { id: 'uk', name: 'United Kingdom', values: make(5, 656, 11.4, 0.01) },
  { id: 'de', name: 'Germany', values: make(7, 626, 0.6, 0.12) },
  { id: 'nord', name: 'Nordics', values: make(11, 412, 32.1, 0.01) },
  { id: 'fr', name: 'France', values: make(13, 378, -0.5, 0.12) },
  { id: 'br', name: 'Brazil', values: make(17, 345, 52.7, 0.01) },
  { id: 'jp', name: 'Japan', values: make(19, 332, -11.9, 0.02) },
  { id: 'au', name: 'Australia', values: make(23, 272, 3.4, 0.12) },
]

const minus = (text: string) => text.replace('-', '\u2212')
const money = (v: number) => (v >= 1000 ? `$${(v / 1000).toFixed(2)}M` : `$${Math.round(v)}k`)
const tickMoney = (v: number) => (v >= 1000 ? `$${+(v / 1000).toFixed(1)}M` : `$${Math.round(v)}k`)

const ticksFor = (lo: number, hi: number) => {
  const raw = (hi - lo) / 3
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= raw) ?? raw
  const out: number[] = []
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) out.push(Math.round(t * 1e6) / 1e6)
  return out.slice(-3)
}

const linePath = (values: number[], lo: number, hi: number) =>
  values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * 100).toFixed(2)} ${(((hi - v) / (hi - lo || 1)) * 100).toFixed(2)}`).join('')
const valueAt = (values: number[], x: number) => {
  const f = Math.min(values.length - 1, Math.max(0, x))
  const i = Math.floor(f)
  return values[i] + ((values[Math.min(values.length - 1, i + 1)] - values[i]) * (f - i))
}
const domainFor = (values: number[], mode: MultiplesScale, sharedMax: number): [number, number] => {
  if (mode === 'shared') return [0, sharedMax * 1.08]
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const pad = (hi - lo) * 0.1 || 1
  return [lo - pad, hi + pad]
}

function Tick({ value, lo, hi, format }: { value: number; lo: MotionValue<number>; hi: MotionValue<number>; format: (v: number) => string }) {
  const y = useTransform([lo, hi], (v: number[]) => `calc(var(--plot-h) * ${(v[1] - value) / (v[1] - v[0] || 1)})`)
  const opacity = useTransform([lo, hi], (v: number[]) => { const f = (v[1] - value) / (v[1] - v[0] || 1); return f < -0.02 || f > 1.02 ? 0 : 1 })
  return <motion.span className={s.tick} style={{ y, opacity }}><span>{format(value)}</span></motion.span>
}

interface CellProps {
  item: MultiplesSeries
  index: number | null
  at: number
  lag: number
  flatBelow: number
  dim: boolean
  mode: MultiplesScale
  sharedMax: number
  ghost: string
  formatValue: (v: number) => string
  formatTick: (v: number) => string
  onIndex: (i: number | null) => void
}

function Cell({ item, index, at, lag, flatBelow, dim, mode, sharedMax, ghost, formatValue, formatTick, onIndex }: CellProps) {
  const reduced = useReducedMotion()
  const n = item.values.length
  const [dlo, dhi] = domainFor(item.values, mode, sharedMax)
  const lo = useMotionValue(dlo)
  const hi = useMotionValue(dhi)
  const x = useMotionValue(n - 1)
  useEffect(() => {
    if (reduced) { lo.set(dlo); hi.set(dhi); return }
    const a = animate(lo, dlo, spring.smooth)
    const b = animate(hi, dhi, spring.smooth)
    return () => { a.stop(); b.stop() }
  }, [dlo, dhi, reduced, lo, hi])
  useEffect(() => {
    const target = index ?? n - 1
    if (reduced) { x.set(target); return }
    const c = animate(x, target, spring.snappy)
    return () => c.stop()
  }, [index, n, reduced, x])

  const line = useTransform([lo, hi], (v: number[]) => linePath(item.values, v[0], v[1]))
  const area = useTransform(line, (d) => `${d}L100 100L0 100Z`)
  const trackX = useTransform(x, (v) => `${(v / (n - 1)) * 100}%`)
  const dotY = useTransform([lo, hi, x], (v: number[]) => `calc(var(--plot-h) * ${(v[1] - valueAt(item.values, v[2])) / (v[1] - v[0] || 1)})`)

  const growth = at >= lag ? item.values[at] / item.values[at - lag] - 1 : null
  const flat = growth !== null && Math.abs(growth) < flatBelow
  const tone = growth === null || flat ? 'flat' : growth > 0 ? 'up' : 'down'
  const ticks = useMemo(() => ticksFor(dlo, dhi), [dlo, dhi])

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    onIndex(Math.round(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * (n - 1)))
  }

  return (
    <motion.div layout={!reduced} transition={transitions.layout} className={s.cell}>
      <div className={s.inner} data-dim={dim && flat ? '' : undefined}>
        <div className={s.head}>
          <span className={s.name}>{item.name}</span>
          <span className={s.value}>{formatValue(item.values[at])}</span>
        </div>
        <div className={s.trend} data-tone={tone}>
          {tone === 'up' ? <ArrowUpRight size={14} aria-hidden="true" /> : tone === 'down' ? <ArrowDownRight size={14} aria-hidden="true" /> : <Minus size={14} aria-hidden="true" />}
          <span>{growth === null ? 'No prior year' : `${flat ? 'Flat ' : ''}${minus(`${growth >= 0 ? '+' : ''}${(growth * 100).toFixed(1)}%`)}`}</span>
          {growth !== null && !flat && <span className={s.vs}>vs year ago</span>}
        </div>
        <div className={s.chart}>
          <div className={s.plot} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => onIndex(null)}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className={s.svg}>
              <path d={ghost} className={s.ghost} vectorEffect="non-scaling-stroke" />
              <motion.path d={area} className={s.area} />
              <motion.path d={line} className={s.line} vectorEffect="non-scaling-stroke" />
            </svg>
            <motion.div className={s.track} style={{ x: trackX }}>
              {index !== null && <span className={s.cross} />}
              <motion.span className={s.dot} style={{ y: dotY }} />
            </motion.div>
          </div>
          <div className={s.ticks} aria-hidden="true">
            {ticks.map((t) => <Tick key={`${mode}:${t}`} value={t} lo={lo} hi={hi} format={formatTick} />)}
          </div>
        </div>
      </div>
    </motion.div>
  )
}

export interface RegionalMultiplesProps {
  /** One panel per series. Every series needs one value per period. */
  series?: MultiplesSeries[]
  /** Periods on the shared x axis, oldest first. */
  periods?: MultiplesPeriod[]
  /** Heading of the block. */
  title?: string
  /** Line under the heading. Pass an empty string to hide it. */
  description?: string
  /** Opening panel order. */
  defaultSort?: MultiplesSort
  /** Opening y scale. Independent fits each panel to its own range, shared compares size. */
  defaultScale?: MultiplesScale
  /** Whether panels with a flat trend start dimmed. */
  defaultDimFlat?: boolean
  /** Growth below this absolute share counts as flat. */
  flatThreshold?: number
  /** Periods between the latest value and the value growth is measured against. */
  growthLag?: number
  /** Formats values in panel headings and the total. */
  formatValue?: (value: number) => string
  /** Formats axis ticks. */
  formatTick?: (value: number) => string
  /** Called when the synced crosshair moves to a period, or with null when it leaves. */
  onIndexChange?: (index: number | null) => void
  /** Class on the root element. */
  className?: string
}

/** A trellis of small line charts that reads as one chart, with a synced crosshair, sorting, a shared or independent scale and dimmed flat trends. */
export function RegionalMultiples({
  series = sampleSeries, periods = samplePeriods, title = 'Revenue by region', description = 'Monthly net revenue, October 2024 to September 2026. Sample data.',
  defaultSort = 'latest', defaultScale = 'independent', defaultDimFlat = true, flatThreshold = 0.05, growthLag = 12,
  formatValue = money, formatTick = tickMoney, onIndexChange, className,
}: RegionalMultiplesProps) {
  const hint = useId()
  const [sort, setSort] = useState<MultiplesSort>(defaultSort)
  const [scale, setScale] = useState<MultiplesScale>(defaultScale)
  const [dimFlat, setDimFlat] = useState(defaultDimFlat)
  const [index, setIndexState] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const n = periods.length
  const last = n - 1
  const at = index ?? last

  const setIndex = (next: number | null) => {
    if (next === index) return
    setIndexState(next)
    onIndexChange?.(next)
  }
  const ordered = useMemo(() => {
    const growthOf = (v: number[]) => v[last] / v[last - growthLag] - 1
    return [...series].sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'growth' ? growthOf(b.values) - growthOf(a.values) : b.values[last] - a.values[last]))
  }, [series, sort, last, growthLag])
  const totals = useMemo(() => periods.map((_, i) => series.reduce((a, x) => a + x.values[i], 0)), [series, periods])
  const sharedMax = useMemo(() => Math.max(...series.flatMap((x) => x.values)), [series])
  const ghost = useMemo(() => linePath(totals, Math.min(...totals) - 0.1 * (Math.max(...totals) - Math.min(...totals)), Math.max(...totals) + 0.1 * (Math.max(...totals) - Math.min(...totals))), [totals])

  const announce = (i: number) => {
    const top = [...series].sort((a, b) => b.values[i] - a.values[i])[0]
    setNote(`${periods[i].long}. Total ${formatValue(totals[i])}. Highest: ${top.name}, ${formatValue(top.values[i])}`)
  }
  const move = (i: number) => { const c = Math.min(last, Math.max(0, i)); setIndex(c); announce(c) }
  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = { ArrowLeft: at - 1, ArrowRight: at + 1, PageUp: at - 12, PageDown: at + 12, Home: 0, End: last }
    if (event.key === 'Escape') { setIndex(null); setNote(`Latest, ${periods[last].long}`); return }
    if (event.key in keys) { event.preventDefault(); move(keys[event.key]) }
  }

  return (
    <Panel className={cx(s.root, className)} title={title} description={description || undefined}>
      <div className={s.controls}>
        <SegmentedControl label="Sort" value={sort} onValueChange={(v) => { setSort(v as MultiplesSort); setNote(`Sorted by ${v}`) }} options={[{ value: 'latest', label: 'Latest' }, { value: 'growth', label: 'Growth' }, { value: 'name', label: 'Name' }]} />
        <SegmentedControl label="Scale" value={scale} onValueChange={(v) => { setScale(v as MultiplesScale); setNote(`${v === 'shared' ? 'Shared' : 'Independent'} scale`) }} options={[{ value: 'independent', label: 'Independent' }, { value: 'shared', label: 'Shared' }]} />
        <Switch label="Dim flat trends" checked={dimFlat} onCheckedChange={(v) => { setDimFlat(v); setNote(v ? 'Flat trends dimmed' : 'Flat trends shown at full strength') }} />
      </div>

      <div className={s.readout}>
        <div className={s.when}>
          <strong className={s.period}>{periods[at].long}</strong>
          {index === null && <span className={s.tag}>Latest</span>}
          <span className={s.tag}>Total <strong className={s.totalValue}>{formatValue(totals[at])}</strong></span>
        </div>
        <div className={s.key} aria-hidden="true">
          <span><i className={s.swatch} />Region</span>
          <span><i className={cx(s.swatch, s.swatchGhost)} />All regions, scaled to fit</span>
        </div>
      </div>

      <div className={s.frame}>
        <div
          className={s.grid}
          role="group"
          tabIndex={0}
          aria-label="Trend panels"
          aria-describedby={hint}
          onKeyDown={onKeys}
          onFocus={(e) => { if (index === null && e.target === e.currentTarget && e.currentTarget.matches(':focus-visible')) move(last) }}
          onBlur={(e) => { if (e.target === e.currentTarget) setIndex(null) }}
        >
          {ordered.map((item) => (
            <Cell
              key={item.id}
              item={item}
              index={index}
              at={at}
              lag={growthLag}
              flatBelow={flatThreshold}
              dim={dimFlat}
              mode={scale}
              sharedMax={sharedMax}
              ghost={ghost}
              formatValue={formatValue}
              formatTick={formatTick}
              onIndex={(i) => { setIndex(i); if (i !== null) announce(i) }}
            />
          ))}
        </div>
      </div>
      <p id={hint} className={s.sr}>Use left and right arrow keys to move the crosshair, Page up and Page down for a year, Escape to clear.</p>
      <div className={s.sr}>
      <table>
        <caption>{periods[at].long}</caption>
        <thead><tr><th scope="col">Region</th><th scope="col">Value</th><th scope="col">Change on a year earlier</th></tr></thead>
        <tbody>
          {ordered.map((x) => (
            <tr key={x.id}><th scope="row">{x.name}</th><td>{formatValue(x.values[at])}</td><td>{at >= growthLag ? minus(`${((x.values[at] / x.values[at - growthLag] - 1) * 100).toFixed(1)}%`) : 'Not available'}</td></tr>
          ))}
        </tbody>
      </table>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </Panel>
  )
}
