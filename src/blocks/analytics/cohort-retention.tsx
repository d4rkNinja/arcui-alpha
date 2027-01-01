'use client'
import { motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { InlineCounter } from '../../components/kit/kit'
import s from './cohort-retention.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

export interface RetentionCohort {
  /** Cohort label, for example "Oct 2025". */
  label: string
  /** Workspaces that signed up in that month. */
  size: number
  /** Percent still active in month 1, 2, 3 and so on. Shorter for newer cohorts. */
  rates: number[]
}

const COHORTS: RetentionCohort[] = [
  { label: 'Oct 2025', size: 412, rates: [72, 62, 55, 50, 46, 43, 42, 40, 39, 38, 38, 37] },
  { label: 'Nov 2025', size: 448, rates: [74, 63, 55, 51, 47, 45, 43, 41, 41, 40, 39] },
  { label: 'Dec 2025', size: 401, rates: [74, 64, 56, 51, 47, 44, 43, 42, 40, 39] },
  { label: 'Jan 2026', size: 544, rates: [75, 65, 57, 53, 48, 46, 44, 42, 41] },
  { label: 'Feb 2026', size: 498, rates: [76, 66, 58, 53, 49, 47, 45, 44] },
  { label: 'Mar 2026', size: 487, rates: [72, 63, 57, 52, 48, 46, 44] },
  { label: 'Apr 2026', size: 465, rates: [77, 67, 59, 54, 50, 48] },
  { label: 'May 2026', size: 433, rates: [77, 68, 60, 54, 51] },
  { label: 'Jun 2026', size: 504, rates: [79, 68, 61, 55] },
  { label: 'Jul 2026', size: 476, rates: [78, 67, 60] },
  { label: 'Aug 2026', size: 490, rates: [78, 69] },
  { label: 'Sep 2026', size: 505, rates: [80] },
]
/** Share is the part of each cohort in the group, shift is a change in points. */
const SEGMENTS = {
  All: { share: 1, shift: 0 },
  'Self-serve': { share: 0.68, shift: -6 },
  'Sales-led': { share: 0.32, shift: 12 },
} as const
type SegmentKey = keyof typeof SEGMENTS
const MONTHS = 12
const THRESHOLDS = [20, 35, 50, 65, 80]
const level = (v: number) => THRESHOLDS.filter((t) => v >= t).length
const clampRate = (v: number) => Math.max(1, Math.min(99, Math.round(v)))
const count = (n: number) => n.toLocaleString('en-US')
const shortLabel = (label: string) => label.replace(/ 20(\d\d)$/, ' \u2019$1')

export interface CohortRetentionProps {
  /** Heading of the block. */
  title?: string
  /** Line under the heading. */
  description?: string
  /** Cohorts, oldest first. */
  cohorts?: RetentionCohort[]
  /** Group shown first. */
  defaultSegment?: SegmentKey
  /** Heatmap or curves on first render. */
  defaultView?: 'heatmap' | 'curves'
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

const weighted = (rows: Array<{ size: number; v: number }>) => {
  const total = rows.reduce((n, r) => n + r.size, 0)
  return total ? rows.reduce((n, r) => n + r.v * r.size, 0) / total : 0
}

/** Retention by signup month: a cohort triangle that morphs into retention curves, with headline figures and a segment filter. Sample data. */
export function CohortRetention({ status = 'ready', onRetry, title = 'Cohort retention', description = 'Workspaces still active each month after signup, through October 2026. Sample data.', cohorts = COHORTS, defaultSegment = 'All', defaultView = 'heatmap' }: CohortRetentionProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [segment, setSegment] = useState<SegmentKey>(defaultSegment)
  const [view, setView] = useState(defaultView)
  const [cursor, setCursor] = useState<{ r: number; c: number } | null>(null)
  const [width, setWidth] = useState(640)
  const host = useRef<HTMLDivElement>(null)
  const seg = SEGMENTS[segment] ?? SEGMENTS.All
  const heat = view === 'heatmap'
  const blank = cohorts.length === 0

  useEffect(() => {
    const node = host.current
    if (!node) return
    const measure = () => setWidth(node.clientWidth || 640)
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(node)
    return () => watch.disconnect()
  }, [blank])

  const rows = useMemo(
    () => cohorts.map((c) => ({ label: c.label, size: Math.round(c.size * seg.share), rates: c.rates.slice(0, MONTHS).map((v, i) => clampRate(v + seg.shift * (1 - i * 0.04))) })),
    [cohorts, seg],
  )
  const average = useMemo(
    () => Array.from({ length: MONTHS }, (_, m) => rows.filter((r) => r.rates[m] !== undefined)).filter((have) => have.length).map((have, m) => Math.round(weighted(have.map((r) => ({ size: r.size, v: r.rates[m] }))))),
    [rows],
  )
  const total = rows.reduce((n, r) => n + r.size, 0)
  const kpi = (month: number) => {
    const have = rows.filter((r) => r.rates[month - 1] !== undefined)
    const mean = (list: typeof have) => weighted(list.map((r) => ({ size: r.size, v: r.rates[month - 1] })))
    const round = (n: number) => Math.round(n * 10) / 10
    return { value: round(mean(have)), delta: round(mean(have.slice(-3)) - mean(have.slice(0, 3))) }
  }

  // Geometry. Both views share the month columns, so a cell travels straight down to its point on the curve.
  const narrow = width < 480
  const left = narrow ? 48 : 72
  const rowH = narrow ? 28 : 32
  const colW = (width - left) / MONTHS
  const gapAbove = 8
  const avgY = rows.length * rowH + gapAbove
  const height = avgY + rowH + 28
  const plotBottom = avgY + rowH - 8
  const x = (c: number) => left + c * colW + colW / 2
  const y = (v: number) => 12 + (1 - v / 100) * (plotBottom - 12)
  const path = (list: number[]) => list.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join(' ')
  const gap = narrow ? 1 : 2
  const cur = cursor && rows[cursor.r]?.rates[cursor.c] !== undefined ? cursor : null
  const value = cur ? rows[cur.r].rates[cur.c] : 0
  const reading = cur ? `${rows[cur.r].label}, month ${cur.c + 1}: ${value}% active, ${count(Math.round((rows[cur.r].size * value) / 100))} of ${count(rows[cur.r].size)} workspaces` : ''
  const move = reduced ? transitions.instant : transitions.layout

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { setCursor(null); return }
    if (!cur && event.key.startsWith('Arrow')) { setCursor({ r: 0, c: 0 }); event.preventDefault(); return }
    let { r, c } = cur ?? { r: 0, c: 0 }
    if (event.key === 'ArrowRight') c += 1
    else if (event.key === 'ArrowLeft') c -= 1
    else if (event.key === 'ArrowDown') r += 1
    else if (event.key === 'ArrowUp') r -= 1
    else if (event.key === 'Home') c = 0
    else if (event.key === 'End') c = MONTHS
    else return
    event.preventDefault()
    r = Math.max(0, Math.min(rows.length - 1, r))
    setCursor({ r, c: Math.max(0, Math.min(rows[r].rates.length - 1, c)) })
  }
  const onPointer = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const c = Math.floor((event.clientX - box.left - left) / colW)
    const py = event.clientY - box.top
    if (c < 0 || c >= MONTHS) { setCursor(null); return }
    let r = Math.floor(py / rowH)
    if (!heat) {
      let best = Infinity
      rows.forEach((row, i) => {
        if (row.rates[c] === undefined) return
        const d = Math.abs(y(row.rates[c]) - py)
        if (d < best) { best = d; r = i }
      })
    }
    setCursor(rows[r]?.rates[c] === undefined ? null : { r, c })
  }

  return (
    <section className={s.panel} data-house="" aria-labelledby={`${uid}-t`}>
      <header className={s.head}>
        <div className={s.intro}>
          <h3 id={`${uid}-t`} className={s.title}>{title}</h3>
          <p className={s.description}>{description}</p>
        </div>
        <SegmentedControl label="Segment" value={segment} onValueChange={(v) => setSegment(v as SegmentKey)} options={Object.keys(SEGMENTS).map((k) => ({ value: k, label: k }))} />
      </header>

      <BlockState status={status} blank={blank} onRetry={onRetry} subject="retention" className={s.data} emptyTitle="No cohorts yet" emptyDescription="The triangle fills in after the first month of signups.">
      <dl className={s.kpis}>
        {([['Month 1 retention', kpi(1)], ['Month 6 retention', kpi(6)]] as const).map(([label, k]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className={s.big}><InlineCounter value={k.value} decimals={1} suffix="%" /></dd>
            <dd className={s.delta} data-down={k.delta < 0 || undefined}>
              {k.delta < 0 ? <ArrowDownRight size={iconSize.sm} aria-hidden="true" /> : <ArrowUpRight size={iconSize.sm} aria-hidden="true" />}
              {k.delta < 0 ? '\u2212' : '+'}{Math.abs(k.delta).toFixed(1)} pts
              <span>latest 3 cohorts against first 3</span>
            </dd>
          </div>
        ))}
        <div>
          <dt>New workspaces</dt>
          <dd className={s.big}><InlineCounter value={total} /></dd>
          <dd className={s.note}>{cohorts[0]?.label} to {cohorts[cohorts.length - 1]?.label}</dd>
        </div>
      </dl>

      <div className={s.bar}>
        <div className={s.legend} role="img" aria-label={`Colour scale for percent active, with steps at ${THRESHOLDS.join(', ')}`} data-hidden={!heat || undefined}>
          <span>% active</span>
          <span className={s.swatches}>
            {[0, 1, 2, 3, 4, 5].map((l) => <span key={l} className={s.swatch} data-level={l}><i>{THRESHOLDS[l - 1] ?? 0}</i></span>)}
          </span>
        </div>
        <SegmentedControl label="View" value={view} onValueChange={(v) => setView(v as 'heatmap' | 'curves')} options={[{ value: 'heatmap', label: 'Heatmap' }, { value: 'curves', label: 'Curves' }]} />
      </div>

      <div
        ref={host}
        className={s.chart}
        role="group"
        tabIndex={0}
        aria-label={`Retention ${heat ? 'triangle' : 'curves'}. Arrow keys move between cohorts and months.`}
        onKeyDown={onKeyDown}
        onBlur={() => setCursor(null)}
      >
        <svg width={width} height={height} aria-hidden="true" data-view={view} onPointerMove={onPointer} onPointerDown={onPointer} onPointerLeave={() => setCursor(null)}>
          <motion.g initial={false} animate={{ opacity: heat ? 1 : 0 }} transition={move}>
            {rows.map((row, r) => <text key={row.label} className={s.rowLabel} data-active={cur?.r === r || undefined} x={0} y={r * rowH + rowH / 2}>{shortLabel(row.label)}</text>)}
            <text className={s.avgLabel} x={0} y={avgY + rowH / 2}>Average</text>
          </motion.g>
          <motion.g initial={false} animate={{ opacity: heat ? 0 : 1 }} transition={move}>
            {[0, 25, 50, 75, 100].map((t) => (
              <g key={t}>
                <line className={s.gridLine} x1={left} x2={width} y1={y(t)} y2={y(t)} />
                <text className={s.axisText} x={0} y={y(t)}>{t}%</text>
              </g>
            ))}
          </motion.g>

          {rows.map((row, r) => (
            <motion.path
              key={row.label}
              className={s.curve}
              data-active={cur?.r === r || undefined}
              data-dim={(cur && cur.r !== r) || undefined}
              initial={false}
              animate={{ d: path(row.rates), pathLength: heat ? 0 : 1, opacity: heat ? 0 : 1 }}
              transition={reduced ? transitions.instant : { ...transitions.chart, delay: heat ? 0 : r * stagger.word * 0.5 }}
            />
          ))}
          <motion.path className={s.average} initial={false} animate={{ d: path(average), pathLength: heat ? 0 : 1, opacity: heat ? 0 : 1 }} transition={reduced ? transitions.instant : transitions.chart} />

          {[...rows, { label: 'Average', rates: average }].map((row, r) => {
            const top = r === rows.length ? avgY : r * rowH
            return row.rates.map((v, c) => {
              const active = cur?.r === r && cur.c === c
              const shape = heat
                ? { x: left + c * colW + gap / 2, y: top + gap / 2, width: Math.max(0, colW - gap), height: rowH - gap, rx: 6 }
                : { x: x(c) - (active ? 5 : 2), y: y(v) - (active ? 5 : 2), width: active ? 10 : 4, height: active ? 10 : 4, rx: active ? 5 : 2 }
              return (
                <g key={`${row.label}-${c}`} className={s.mark} data-active={active || undefined}>
                  <motion.rect className={s.cell} data-level={heat || r === rows.length ? level(v) : undefined} data-avg={r === rows.length || undefined} data-dim={(!heat && cur && cur.r !== r && r !== rows.length) || undefined} initial={false} animate={{ ...shape, opacity: !heat && r === rows.length ? 0 : 1 }} transition={reduced ? transitions.instant : { ...transitions.layout, delay: c * stagger.word * 0.4 }} />
                  <motion.text className={s.cellText} data-level={level(v)} x={x(c)} y={top + rowH / 2} initial={false} animate={{ opacity: heat ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.press}>{v}</motion.text>
                </g>
              )
            })
          })}
          {Array.from({ length: MONTHS }, (_, c) => <text key={c} className={s.monthText} data-active={cur?.c === c || undefined} x={x(c)} y={height - 10}>{c + 1}</text>)}
          <text className={s.axisText} x={0} y={height - 10}>Month</text>
        </svg>
        {cur && (
          <div className={s.tip} aria-hidden="true" data-flip={cur.c > 5 || undefined} style={{ left: x(cur.c), top: heat ? cur.r * rowH + rowH : y(value) }}>
            <span>{rows[cur.r].label}, month {cur.c + 1}</span>
            <strong>{value}% active</strong>
            <span>{count(Math.round((rows[cur.r].size * value) / 100))} of {count(rows[cur.r].size)} workspaces</span>
          </div>
        )}
      </div>

      <div className={s.sr}>
      {/* reuse-ok: Screen readers get a static data table for the visual heat map. */}
      <table>
        <caption>Percent of workspaces active by signup month and months since signup</caption>
        <thead><tr><th scope="col">Cohort</th>{Array.from({ length: MONTHS }, (_, c) => <th key={c} scope="col">Month {c + 1}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => <tr key={row.label}><th scope="row">{row.label}</th>{Array.from({ length: MONTHS }, (_, c) => <td key={c}>{row.rates[c] === undefined ? '' : `${row.rates[c]}%`}</td>)}</tr>)}
        </tbody>
      </table>
      </div>
      <span className={s.sr} role="status">{reading}</span>
      </BlockState>
    </section>
  )
}
