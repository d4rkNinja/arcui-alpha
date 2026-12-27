'use client'
import { animate, motion, useMotionValue } from 'motion/react'
import { useEffect, useId, useMemo, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { enter, transitions } from '../../design-system/motion/presets'
import { spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { cx, seeded } from '../../utilities/cx'
import s from './horizon-overview.module.css'

export interface HorizonRow {
  id: string
  name: string
  /** One value per day, as a signed distance from the baseline (12 means 12% above, -8 means 8% below). */
  values: number[]
}
export interface HorizonDay {
  /** Short label such as "7 Sep". */
  short: string
  /** Long label such as "Monday 7 September". */
  long: string
}
export type HorizonSort = 'name' | 'peak' | 'latest'
export type HorizonBands = 1 | 2 | 3 | 4

const DAYS = 119
const sampleDays: HorizonDay[] = Array.from({ length: DAYS }, (_, i) => {
  const date = new Date(Date.UTC(2026, 5, 1 + i))
  return {
    short: date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
    long: date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
  }
})
const sampleTicks = [{ index: 0, label: '1 Jun' }, { index: 30, label: '1 Jul' }, { index: 61, label: '1 Aug' }, { index: 92, label: '1 Sep' }, { index: 118, label: '27 Sep' }]

/** Event: start day, end day, direction (-1 below the baseline, 1 above), share of the peak. */
type Event = [number, number, number, number]
const spec: [string, number, number, Event[]][] = [
  ['Pier 3 to Gull Island', 38, 6, [[30, 52, 1, 1], [96, 112, -1, 0.4]]],
  ['Old Quay shuttle', 35, -9, [[10, 40, -1, 0.6], [64, 90, 1, 1]]],
  ['Lighthouse cruise', 33, 17, [[44, 118, 1, 1]]],
  ['Seal watch trip', 31, 3, [[22, 36, 1, 1], [70, 76, 1, 0.9]]],
  ['Mainland express', 29, -14, [[58, 118, -1, 1]]],
  ['Evening dinner boat', 27, 5, [[14, 34, -1, 0.8], [88, 118, 1, 0.9]]],
  ['Island school run', 25, 0, [[40, 62, -1, 1], [100, 118, -1, 0.3]]],
  ['Estuary taxi', 23, 11, [[6, 30, 1, 0.6], [66, 118, 1, 1]]],
  ['Cargo and post', 21, -3, [[48, 80, 1, 1]]],
  ['Bike ferry', 19, 9, [[26, 60, 1, 1]]],
  ['Fishing charter', 17, -7, [[34, 118, -1, 0.8]]],
  ['Ghost tour boat', 15, 14, [[84, 118, 1, 1]]],
  ['Winter reserve', 13, 2, [[0, 40, -1, 1]]],
  ['Lifeboat open day', 11, -4, [[52, 56, 1, 1], [100, 118, -1, 0.4]]],
]
const ramp = (d: number, a: number, b: number) => Math.min(1, Math.max(0, Math.min((d - a + 2) / 4, (b - d + 2) / 4)))
const sampleRows: HorizonRow[] = spec.map(([name, peak, latest, events], k) => {
  const r = seeded(k * 17 + 9)
  const values = Array.from({ length: DAYS }, (_, d) => {
    const event = events.reduce((a, [from, to, dir, share]) => a + dir * share * peak * ramp(d, from, to), 0)
    return event + (r() - 0.5) * 5 + Math.sin(d / 4 + k) * 1.5
  })
  const top = Math.max(...values.map(Math.abs)) || 1
  const scaled = values.map((v) => (v * peak) / top)
  scaled[DAYS - 1] = latest
  scaled[DAYS - 2] = (scaled[DAYS - 2] + latest) / 2
  return { id: name.toLowerCase().replace(/\s+/g, '-'), name, values: scaled }
})

const signed = (v: number) => {
  const r = Math.round(v)
  return r === 0 ? '0%' : `${r > 0 ? '+' : '\u2212'}${Math.abs(r)}%`
}

const toPath = (values: number[], extent: number, sign: 1 | -1) => {
  const n = values.length - 1
  const pts = values.map((v, i) => `${((i / n) * 100).toFixed(2)} ${(100 - Math.min(1, Math.max(0, (v * sign) / extent)) * 100).toFixed(2)}`)
  return `M0 100L${pts.join('L')}L100 100Z`
}

function Plot({ row, extent }: { row: HorizonRow; extent: number }) {
  const above = useMemo(() => toPath(row.values, extent, 1), [row.values, extent])
  const below = useMemo(() => toPath(row.values, extent, -1), [row.values, extent])
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={s.svg} aria-hidden="true">
      {[0, 1, 2, 3].map((k) => <g key={`b${k}`} className={s.below} style={{ ['--k' as string]: k }}><path d={below} /></g>)}
      {[0, 1, 2, 3].map((k) => <g key={`a${k}`} className={s.above} style={{ ['--k' as string]: k }}><path d={above} /></g>)}
    </svg>
  )
}

export interface HorizonOverviewProps {
  /** One row per series. */
  series?: HorizonRow[]
  /** Days on the shared x axis, oldest first. */
  days?: HorizonDay[]
  /** Labels on the x axis, each placed at a day index. */
  ticks?: { index: number; label: string }[]
  /** Heading of the block. */
  title?: string
  /** Line under the heading. Pass an empty string to hide it. */
  description?: string
  /** What the values are measured against. */
  baselineLabel?: string
  /** Opening row order. */
  defaultSort?: HorizonSort
  /** Opening number of bands each row folds into. */
  defaultBands?: HorizonBands
  /** Distance from the baseline that fills every band. Defaults to the largest value rounded up to a multiple of 12. */
  extent?: number
  /** Formats a value for the rows and key. */
  formatValue?: (value: number) => string
  /** Called after the row order changes. */
  onSortChange?: (sort: HorizonSort) => void
  /** Called after the band count changes. */
  onBandsChange?: (bands: HorizonBands) => void
  /** Called when the crosshair moves to a day, or with null when it clears. */
  onDayChange?: (index: number | null) => void
  /** Class on the root element. */
  className?: string
}

/** Many daily series folded into compact rows with a synced crosshair. The colour key sits in the header, the values sit in a column to the right of each row, and the order and layer controls are in a bar at the foot. */
export function HorizonOverview({
  series = sampleRows, days = sampleDays, ticks = sampleTicks, title = 'Ferry passengers against the season average',
  description = 'Daily passengers per route compared with the season average, 1 June to 27 September. Sample data.', baselineLabel = 'season average',
  defaultSort = 'latest', defaultBands = 3, extent, formatValue = signed, onSortChange, onBandsChange, onDayChange, className,
}: HorizonOverviewProps) {
  const reduced = useReducedMotion()
  const hint = useId()
  const headId = useId()
  const [sort, setSort] = useState<HorizonSort>(defaultSort)
  const [bands, setBands] = useState<HorizonBands>(defaultBands)
  const [index, setIndexState] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const last = days.length - 1
  const at = index ?? last
  const b = useMotionValue<number>(defaultBands)

  useEffect(() => {
    if (reduced) { b.set(bands); return }
    const c = animate(b, bands, spring.smooth)
    return () => c.stop()
  }, [bands, reduced, b])

  const max = extent ?? Math.max(12, Math.ceil(Math.max(...series.flatMap((x) => x.values.map(Math.abs))) / 12) * 12)
  const step = max / bands
  const ordered = useMemo(() => {
    const peak = (v: number[]) => Math.max(...v.map(Math.abs))
    return [...series].sort((a, c) => (sort === 'name' ? a.name.localeCompare(c.name) : sort === 'peak' ? peak(c.values) - peak(a.values) : c.values[last] - a.values[last]))
  }, [series, sort, last])

  const setIndex = (next: number | null) => {
    if (next === index) return
    setIndexState(next)
    onDayChange?.(next)
  }
  const announce = (i: number) => {
    const vals = series.map((x) => ({ name: x.name, v: x.values[i] })).sort((a, c) => c.v - a.v)
    setNote(`${days[i].long}. Highest ${vals[0].name} ${formatValue(vals[0].v)}, lowest ${vals[vals.length - 1].name} ${formatValue(vals[vals.length - 1].v)}`)
  }
  const move = (i: number) => { const c = Math.min(last, Math.max(0, i)); setIndex(c); announce(c) }
  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = { ArrowLeft: at - (event.shiftKey ? 7 : 1), ArrowRight: at + (event.shiftKey ? 7 : 1), Home: 0, End: last }
    if (event.key === 'Escape') { setIndex(null); setNote(`Final day, ${days[last].long}`); return }
    if (event.key in keys) { event.preventDefault(); move(keys[event.key]) }
  }
  const onPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    move(Math.round(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * last))
  }

  const swatch = (k: number): CSSProperties => ({ ['--k' as string]: k, ['--b' as string]: bands })
  const sortNames: Record<HorizonSort, string> = { name: 'A to Z', peak: 'biggest swing', latest: 'latest reading' }

  return (
    <motion.section className={cx(s.root, className)} data-house="" aria-labelledby={headId} {...enter}>
      <header className={s.band}>
        <div className={s.titles}>
          <h3 id={headId} className={s.heading}>{title}</h3>
          {description && <p className={s.desc}>{description}</p>}
        </div>
        <div className={s.key}>
          <div className={s.scale} role="img" aria-label={`Colour key: ${bands} ${bands === 1 ? 'layer' : 'layers'} of ${formatValue(step)} below and above the ${baselineLabel}, up to ${formatValue(max)}`}>
            <div className={s.swatches}>
              {Array.from({ length: bands }, (_, i) => bands - 1 - i).map((k) => <i key={`d${k}`} className={s.below} style={swatch(k)} />)}
              <span className={s.zero} />
              {Array.from({ length: bands }, (_, k) => k).map((k) => <i key={`u${k}`} className={s.above} style={swatch(k)} />)}
            </div>
            <div className={s.scaleLabels} aria-hidden="true">
              <span>{formatValue(-max)}</span><span>{baselineLabel}</span><span>{formatValue(max)}</span>
            </div>
          </div>
          <p className={s.caption}>{bands} {bands === 1 ? 'layer' : 'layers'} of {formatValue(step).replace('+', '')}. Left of centre is quieter, right is busier.</p>
        </div>
      </header>

      <div className={s.day}>
        <strong>{days[at].long}</strong>
        <span>{index === null ? 'Latest day' : `Day ${at + 1} of ${days.length}`}</span>
      </div>

      <div className={s.axis} aria-hidden="true">
        <span />
        <div className={s.axisTrack}>
          {ticks.map((t) => <span key={t.label} style={{ left: `${(t.index / last) * 100}%` }}>{t.label}</span>)}
        </div>
        <span />
      </div>

      <motion.div
        className={s.rows}
        role="group"
        tabIndex={0}
        aria-label="Passengers by route"
        aria-describedby={hint}
        style={{ ['--b' as string]: b }}
        onKeyDown={onKeys}
        onFocus={(e) => { if (index === null && e.target === e.currentTarget && e.currentTarget.matches(':focus-visible')) move(last) }}
        onBlur={(e) => { if (e.target === e.currentTarget) setIndex(null) }}
      >
        {ordered.map((row) => (
          <motion.div key={row.id} layout={!reduced} transition={transitions.layout} className={s.row}>
            <span className={s.name}>{row.name}</span>
            <div className={s.plot}><Plot row={row} extent={max} /></div>
            <span className={s.value} data-sign={row.values[at] > 0.5 ? 'up' : row.values[at] < -0.5 ? 'down' : undefined}>{formatValue(row.values[at])}</span>
          </motion.div>
        ))}
        <div className={s.hit} onPointerMove={onPointer} onPointerDown={onPointer} onPointerLeave={() => setIndex(null)}>
          <div className={s.cross} style={{ left: `${(at / last) * 100}%` }} data-on={index !== null ? '' : undefined} />
        </div>
      </motion.div>

      <div className={s.foot}>
        <div className={s.control}>
          <span className={s.controlLabel}>Order rows by</span>
          <SegmentedControl label="Order rows by" value={sort} onValueChange={(v) => { setSort(v as HorizonSort); onSortChange?.(v as HorizonSort); setNote(`Ordered by ${sortNames[v as HorizonSort]}`) }} options={[{ value: 'name', label: 'A to Z' }, { value: 'peak', label: 'Biggest swing' }, { value: 'latest', label: 'Latest reading' }]} />
        </div>
        <div className={s.control}>
          <span className={s.controlLabel}>Layers</span>
          <SegmentedControl label="Layers" value={String(bands)} onValueChange={(v) => { const n = Number(v) as HorizonBands; setBands(n); onBandsChange?.(n); setNote(`${n} ${n === 1 ? 'layer' : 'layers'} of ${formatValue(max / n).replace('+', '')}`) }} options={['1', '2', '3', '4'].map((v) => ({ value: v, label: v }))} />
        </div>
      </div>

      <p id={hint} className={s.sr}>Use the left and right arrow keys to move the crosshair, Shift with an arrow to move a week, Escape to clear.</p>
      <div className={s.sr}>
        {/* reuse-ok: screen-reader copy of the chart data, visually hidden with nothing to sort. */}
        <table>
          <caption>{days[at].long}, against the {baselineLabel}</caption>
          <thead><tr><th scope="col">Route</th><th scope="col">Value</th><th scope="col">Busiest</th><th scope="col">Quietest</th></tr></thead>
          <tbody>
            {ordered.map((x) => {
              const hi = x.values.indexOf(Math.max(...x.values))
              const lo = x.values.indexOf(Math.min(...x.values))
              return <tr key={x.id}><th scope="row">{x.name}</th><td>{formatValue(x.values[at])}</td><td>{formatValue(x.values[hi])} on {days[hi].short}</td><td>{formatValue(x.values[lo])} on {days[lo].short}</td></tr>
            })}
          </tbody>
        </table>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </motion.section>
  )
}
