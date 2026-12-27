'use client'
import { animate, motion, useMotionValue, useTransform, type MotionValue } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { useEffect, useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { enter, transitions } from '../../design-system/motion/presets'
import { iconSize, spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Switch } from '../../components/inputs/switch/switch'
import { cx, seeded } from '../../utilities/cx'
import s from './regional-multiples.module.css'

export interface MultiplesSeries {
  id: string
  name: string
  /** One value per period, in booked seats. */
  values: number[]
}
export interface MultiplesPeriod {
  /** Short label such as "A3". */
  short: string
  /** Long label such as "Autumn term, week 3". */
  long: string
}
export type MultiplesSort = 'latest' | 'growth' | 'name'
export type MultiplesScale = 'independent' | 'shared'

const samplePeriods: MultiplesPeriod[] = Array.from({ length: 24 }, (_, i) => {
  const term = i < 12 ? 'Spring' : 'Autumn'
  const week = (i % 12) + 1
  return { short: `${term[0]}${week}`, long: `${term} term, week ${week}` }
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
  { id: 'hiphop', name: 'Hip hop', values: make(3, 142, 19.9, 0.01) },
  { id: 'ballet', name: 'Ballet', values: make(5, 84, 11.4, 0.01) },
  { id: 'salsa', name: 'Salsa', values: make(7, 78, 0.6, 0.12) },
  { id: 'contemporary', name: 'Contemporary', values: make(11, 64, 32.1, 0.01) },
  { id: 'jazzfunk', name: 'Jazz funk', values: make(13, 58, -0.5, 0.12) },
  { id: 'aerial', name: 'Aerial', values: make(17, 44, 52.7, 0.01) },
  { id: 'tap', name: 'Tap', values: make(19, 41, -11.9, 0.02) },
  { id: 'toddler', name: 'Toddler movement', values: make(23, 36, 3.4, 0.12) },
]

const minus = (text: string) => text.replace('-', '\u2212')
const seats = (v: number) => `${Math.round(v)} seats`
const tickSeats = (v: number) => `${Math.round(v)}`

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
        <div className={s.label}>
          <span className={s.name}>{item.name}</span>
          <div className={s.trend} data-tone={tone}>
            {tone === 'up' ? <ArrowUpRight size={iconSize.sm} aria-hidden="true" /> : tone === 'down' ? <ArrowDownRight size={iconSize.sm} aria-hidden="true" /> : <Minus size={iconSize.sm} aria-hidden="true" />}
            <span>{growth === null ? 'No earlier term' : `${flat ? 'Steady ' : ''}${minus(`${growth >= 0 ? '+' : ''}${(growth * 100).toFixed(1)}%`)}`}</span>
            {growth !== null && !flat && <span className={s.vs}>on last term</span>}
          </div>
        </div>
        <div className={s.chart}>
          <div className={s.ticks} aria-hidden="true">
            {ticks.map((t) => <Tick key={`${mode}:${t}`} value={t} lo={lo} hi={hi} format={formatTick} />)}
          </div>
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
        </div>
        <span className={s.value}>{formatValue(item.values[at])}</span>
      </div>
    </motion.div>
  )
}

export interface RegionalMultiplesProps {
  /** One row per series. Every series needs one value per period. */
  series?: MultiplesSeries[]
  /** Periods on the shared x axis, oldest first. */
  periods?: MultiplesPeriod[]
  /** Heading of the block. */
  title?: string
  /** Line under the heading. Pass an empty string to hide it. */
  description?: string
  /** Opening row order. */
  defaultSort?: MultiplesSort
  /** Opening y scale. Independent fits each row to its own range, shared compares size. */
  defaultScale?: MultiplesScale
  /** Whether rows with a steady trend start dimmed. */
  defaultDimFlat?: boolean
  /** Change below this absolute share counts as steady. */
  flatThreshold?: number
  /** Periods between the latest value and the value the change is measured against. */
  growthLag?: number
  /** Formats values at the end of each row and in the total. */
  formatValue?: (value: number) => string
  /** Formats axis ticks. */
  formatTick?: (value: number) => string
  /** Called when the synced crosshair moves to a period, or with null when it leaves. */
  onIndexChange?: (index: number | null) => void
  /** Class on the root element. */
  className?: string
}

/** A ledger of small line charts that reads as one chart, with a synced crosshair, sorting, a shared or independent scale and dimmed steady trends. */
export function RegionalMultiples({
  series = sampleSeries, periods = samplePeriods, title = 'Seats booked by dance style', description = 'Weekly booked seats across the spring and autumn terms of 2026. Sample data.',
  defaultSort = 'latest', defaultScale = 'independent', defaultDimFlat = true, flatThreshold = 0.05, growthLag = 12,
  formatValue = seats, formatTick = tickSeats, onIndexChange, className,
}: RegionalMultiplesProps) {
  const hint = useId()
  const headId = useId()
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
    setNote(`${periods[i].long}. All styles ${formatValue(totals[i])}. Busiest: ${top.name}, ${formatValue(top.values[i])}`)
  }
  const move = (i: number) => { const c = Math.min(last, Math.max(0, i)); setIndex(c); announce(c) }
  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = { ArrowLeft: at - 1, ArrowRight: at + 1, PageUp: at - 12, PageDown: at + 12, Home: 0, End: last }
    if (event.key === 'Escape') { setIndex(null); setNote(`Latest, ${periods[last].long}`); return }
    if (event.key in keys) { event.preventDefault(); move(keys[event.key]) }
  }

  return (
    <motion.section className={cx(s.root, className)} data-house="" aria-labelledby={headId} {...enter}>
      <header className={s.head}>
        <div className={s.titles}>
          <h3 id={headId} className={s.heading}>{title}</h3>
          {description && <p className={s.desc}>{description}</p>}
        </div>
        <div className={s.tools}>
          <SegmentedControl label="Sort" value={sort} onValueChange={(v) => { setSort(v as MultiplesSort); setNote(`Sorted by ${v}`) }} options={[{ value: 'latest', label: 'Busiest' }, { value: 'growth', label: 'Gain' }, { value: 'name', label: 'Name' }]} />
          <SegmentedControl label="Scale" value={scale} onValueChange={(v) => { setScale(v as MultiplesScale); setNote(`${v === 'shared' ? 'Common' : 'Per style'} scale`) }} options={[{ value: 'independent', label: 'Per style' }, { value: 'shared', label: 'Common' }]} />
        </div>
      </header>

      <div className={s.bar}>
        <div className={s.when}>
          <strong className={s.period}>{periods[at].long}</strong>
          {index === null && <span className={s.tag}>Latest week</span>}
          <span className={s.tag}>All styles <strong className={s.totalValue}>{formatValue(totals[at])}</strong></span>
        </div>
        <Switch label="Dim steady trends" checked={dimFlat} onCheckedChange={(v) => { setDimFlat(v); setNote(v ? 'Steady trends dimmed' : 'Steady trends shown at full strength') }} />
        <div className={s.key} aria-hidden="true">
          <span><i className={s.swatch} />One style</span>
          <span><i className={cx(s.swatch, s.swatchGhost)} />All styles, scaled to fit</span>
        </div>
      </div>

      <div
        className={s.grid}
        role="group"
        tabIndex={0}
        aria-label="Trend rows"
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
      <p id={hint} className={s.sr}>Use the left and right arrow keys to move the crosshair, Page up and Page down to jump a term, Escape to clear.</p>
      <div className={s.sr}>
        {/* reuse-ok: screen-reader copy of the chart data, visually hidden with nothing to sort. */}
        <table>
          <caption>{periods[at].long}</caption>
          <thead><tr><th scope="col">Dance style</th><th scope="col">Seats</th><th scope="col">Change on last term</th></tr></thead>
          <tbody>
            {ordered.map((x) => (
              <tr key={x.id}><th scope="row">{x.name}</th><td>{formatValue(x.values[at])}</td><td>{at >= growthLag ? minus(`${((x.values[at] / x.values[at - growthLag] - 1) * 100).toFixed(1)}%`) : 'Not available'}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </motion.section>
  )
}
