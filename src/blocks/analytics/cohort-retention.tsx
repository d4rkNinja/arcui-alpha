'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useMemo, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { TrendingUp } from 'lucide-react'
import { enter, transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import s from './cohort-retention.module.css'

export interface RetentionCohort {
  /** Cohort label, for example "Aug 2025". */
  label: string
  /** Workspaces that signed up in that month. */
  size: number
  /** Percent retained in month 1, 2, 3 and so on. Shorter for newer cohorts. */
  rates: number[]
}

const COHORTS: RetentionCohort[] = [
  { label: 'Aug 2025', size: 360, rates: [73, 63, 55, 50, 46, 43, 42, 41, 39, 39, 39, 38] },
  { label: 'Sep 2025', size: 386, rates: [74, 63, 55, 51, 47, 45, 43, 41, 41, 40, 39] },
  { label: 'Oct 2025', size: 402, rates: [74, 64, 56, 51, 47, 44, 43, 42, 40, 39] },
  { label: 'Nov 2025', size: 416, rates: [75, 65, 57, 53, 48, 46, 44, 42, 41] },
  { label: 'Dec 2025', size: 395, rates: [76, 66, 58, 53, 49, 47, 45, 44] },
  { label: 'Jan 2026', size: 398, rates: [72, 63, 57, 52, 48, 46, 44] },
  { label: 'Feb 2026', size: 461, rates: [77, 67, 59, 54, 50, 48] },
  { label: 'Mar 2026', size: 434, rates: [77, 68, 60, 54, 51] },
  { label: 'Apr 2026', size: 459, rates: [79, 68, 61, 55] },
  { label: 'May 2026', size: 502, rates: [78, 67, 60] },
  { label: 'Jun 2026', size: 495, rates: [78, 69] },
  { label: 'Jul 2026', size: 491, rates: [80] },
]
/** Share of each cohort and a shift in points for each segment. */
const SEGMENTS: Record<string, { share: number; shift: number }> = {
  All: { share: 1, shift: 0 },
  'Self-serve': { share: 0.68, shift: -6 },
  'Sales-led': { share: 0.32, shift: 14 },
}
const MONTHS = 12
const THRESHOLDS = [20, 35, 50, 65, 80]
const level = (v: number) => THRESHOLDS.filter((t) => v >= t).length
const clampRate = (v: number) => Math.max(1, Math.min(99, Math.round(v)))

export interface CohortRetentionProps {
  /** Heading of the block. */
  title?: string
  /** Line under the heading. */
  description?: string
  /** Cohorts, oldest first. */
  cohorts?: RetentionCohort[]
  /** Segment shown first. */
  defaultSegment?: 'All' | 'Self-serve' | 'Sales-led'
  /** Heatmap or curves on first render. */
  defaultView?: 'heatmap' | 'curves'
}

const weighted = (rows: Array<{ size: number; v: number }>) => {
  const total = rows.reduce((n, r) => n + r.size, 0)
  return total ? rows.reduce((n, r) => n + r.v * r.size, 0) / total : 0
}

/** Cohort retention as a heatmap triangle that draws into curves, with segment filters, rolling headline figures and a keyboard cell cursor. */
export function CohortRetention({ title = 'Cohort retention', description = 'Monthly activity after signup through August 2026.', cohorts = COHORTS, defaultSegment = 'All', defaultView = 'heatmap' }: CohortRetentionProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [segment, setSegment] = useState<string>(defaultSegment)
  const [view, setView] = useState<string>(defaultView)
  const [cursor, setCursor] = useState<{ r: number; c: number } | null>(null)
  const seg = SEGMENTS[segment] ?? SEGMENTS.All

  const rows = useMemo(
    () => cohorts.map((c) => ({ label: c.label, size: Math.round(c.size * seg.share), rates: c.rates.map((v, i) => (i === 0 ? clampRate(v + seg.shift) : clampRate(v + seg.shift * (1 - i * 0.04)))) })),
    [cohorts, seg],
  )
  const average = useMemo(() => Array.from({ length: MONTHS }, (_, m) => Math.round(weighted(rows.filter((r) => r.rates[m] !== undefined).map((r) => ({ size: r.size, v: r.rates[m] }))))), [rows])
  const total = rows.reduce((n, r) => n + r.size, 0)

  const kpi = (month: number) => {
    const have = rows.filter((r) => r.rates[month - 1] !== undefined)
    const mean = (list: typeof have) => weighted(list.map((r) => ({ size: r.size, v: r.rates[month - 1] })))
    const now = mean(have)
    const delta = mean(have.slice(-3)) - mean(have.slice(0, 3))
    return { value: Math.round(now * 10) / 10, delta: Math.round(delta * 10) / 10 }
  }
  const m1 = kpi(1)
  const m6 = kpi(6)
  const signed = (n: number) => `${n >= 0 ? '+' : '-'}${Math.abs(n).toFixed(1)}`

  const cellId = (r: number, c: number) => `${uid}-${r}-${c}`
  const reading = cursor ? (() => {
    const row = rows[cursor.r]
    const v = row?.rates[cursor.c]
    return v === undefined ? '' : `${row.label}, month ${cursor.c + 1}: ${v}% retained, ${Math.round((row.size * v) / 100)} of ${row.size} workspaces`
  })() : ''

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { setCursor(null); return }
    const at = cursor ?? { r: 0, c: 0 }
    let { r, c } = at
    const last = (row: number) => rows[row].rates.length - 1
    if (!cursor && e.key.startsWith('Arrow')) { setCursor(at); e.preventDefault(); return }
    if (e.key === 'ArrowRight') c += 1
    else if (e.key === 'ArrowLeft') c -= 1
    else if (e.key === 'ArrowDown') r += 1
    else if (e.key === 'ArrowUp') r -= 1
    else if (e.key === 'Home') c = 0
    else if (e.key === 'End') c = last(r)
    else return
    e.preventDefault()
    r = Math.max(0, Math.min(rows.length - 1, r))
    c = Math.max(0, Math.min(last(r), c))
    setCursor({ r, c })
  }

  const X0 = 40, X1 = 588, Y0 = 16, Y1 = 270
  const px = (m: number) => X0 + ((X1 - X0) * m) / (MONTHS - 1)
  const py = (v: number) => Y1 - ((Y1 - Y0) * v) / 100
  const path = (list: number[]) => list.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join(' ')
  const cur = cursor && rows[cursor.r]?.rates[cursor.c] !== undefined ? cursor : null

  return (
    <motion.section className={s.card} aria-labelledby={`${uid}-t`} {...enter}>
      <header className={s.head}>
        <div className={s.grow}>
          <h3 id={`${uid}-t`} className={s.title}>{title}</h3>
          <p className={s.muted}>{description}</p>
        </div>
        <SegmentedControl label="Segment" value={segment} onValueChange={(v: string) => { setSegment(v) }} options={Object.keys(SEGMENTS).map((k) => ({ value: k, label: k }))} />
      </header>

      <dl className={s.kpis}>
        <div className={s.kpi}>
          <dt>Month 1 retention</dt>
          <dd className={s.big}><InlineCounter value={m1.value} decimals={1} suffix="%" label="Month 1 retention" /></dd>
          <dd className={s.delta} data-down={m1.delta < 0 || undefined}><TrendingUp size={14} aria-hidden="true" />{signed(m1.delta)} pts</dd>
          <dd className={s.muted}>latest 3 vs first 3 cohorts</dd>
        </div>
        <div className={s.kpi}>
          <dt>Month 6 retention</dt>
          <dd className={s.big}><InlineCounter value={m6.value} decimals={1} suffix="%" label="Month 6 retention" /></dd>
          <dd className={s.delta} data-down={m6.delta < 0 || undefined}><TrendingUp size={14} aria-hidden="true" />{signed(m6.delta)} pts</dd>
          <dd className={s.muted}>latest 3 vs first 3 cohorts</dd>
        </div>
        <div className={s.kpi}>
          <dt>New workspaces</dt>
          <dd className={s.big}><InlineCounter value={total} label="New workspaces" /></dd>
          <dd className={s.muted}>Signed up Aug 2025 to Jul 2026</dd>
        </div>
      </dl>

      <div className={s.bar}>
        <div className={s.legend} role="img" aria-label="Retained percent scale: 20, 35, 50, 65 and 80">
          <span className={s.legendTitle}>% retained</span>
          <span className={s.swatches}>
            {[0, 1, 2, 3, 4, 5].map((l) => <span key={l} className={s.swatch} data-level={l} />)}
            {THRESHOLDS.map((t, i) => <span key={t} className={s.tick} style={{ left: `${((i + 1) / 6) * 100}%` }}>{t}</span>)}
          </span>
        </div>
        <SegmentedControl label="View" value={view} onValueChange={(v: string) => setView(v)} options={[{ value: 'heatmap', label: 'Heatmap' }, { value: 'curves', label: 'Curves' }]} />
      </div>

      <div className={s.scroll}>
        <AnimatePresence mode="wait" initial={false}>
          {view === 'heatmap' ? (
            <motion.div key="heat" className={s.stage} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : { duration: duration.fast, ease: easing.standard }}>
              <div className={s.grid} role="grid" aria-label="Retention by cohort and month since signup" tabIndex={0} aria-activedescendant={cursor ? cellId(cursor.r, cursor.c) : undefined} onKeyDown={onKeyDown} onPointerLeave={() => setCursor(null)}>
                {rows.map((row, r) => (
                  <div key={row.label} role="row" className={s.row}>
                    <span role="rowheader" className={s.rowLabel}>{row.label}</span>
                    <span role="gridcell" className={s.size}>{row.size.toLocaleString('en-US')}</span>
                    {row.rates.map((v, c) => (
                      <span key={c} id={cellId(r, c)} role="gridcell" className={s.cell} data-level={level(v)} data-active={cursor?.r === r && cursor.c === c ? '' : undefined} style={{ '--i': r + c } as CSSProperties} onPointerEnter={() => setCursor({ r, c })}>{v}</span>
                    ))}
                  </div>
                ))}
                <div role="row" className={cx(s.row, s.avg)}>
                  <span role="rowheader" className={s.rowLabel}>Average</span>
                  <span role="gridcell" className={s.size}>{total.toLocaleString('en-US')}</span>
                  {average.map((v, c) => <span key={c} role="gridcell" className={s.cell} data-level={level(v)} style={{ '--i': rows.length + c } as CSSProperties}>{v}</span>)}
                </div>
                <div className={cx(s.row, s.axis)} aria-hidden="true">
                  <span className={s.axisTitle}>Months since signup</span>
                  {Array.from({ length: MONTHS }, (_, i) => <span key={i} className={s.axisNum}>{i + 1}</span>)}
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div key="curves" className={s.stage} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : { duration: duration.fast, ease: easing.standard }}>
              <div className={s.chart} tabIndex={0} role="group" aria-label="Retention curves by cohort. Arrow keys move between cohorts and months." onKeyDown={onKeyDown} onPointerLeave={() => setCursor(null)}>
                <svg viewBox="0 0 600 300" className={s.svg} role="img" aria-hidden="true">
                  {[0, 25, 50, 75, 100].map((t) => (
                    <g key={t}>
                      <line x1={X0} x2={X1} y1={py(t)} y2={py(t)} className={s.gridLine} />
                      <text x={X0 - 8} y={py(t) + 4} textAnchor="end" className={s.axisText}>{t}%</text>
                    </g>
                  ))}
                  {Array.from({ length: MONTHS }, (_, i) => <text key={i} x={px(i)} y={Y1 + 20} textAnchor="middle" className={s.axisText}>{i + 1}</text>)}
                  {rows.map((row, r) => (
                    <motion.path key={row.label} d={path(row.rates)} className={s.curve} data-active={cursor?.r === r || undefined} initial={reduced ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={reduced ? { duration: 0 } : { ...transitions.chart, delay: r * 0.03 }} onPointerEnter={() => setCursor({ r, c: Math.min(cursor?.c ?? 0, row.rates.length - 1) })} />
                  ))}
                  <motion.path d={path(average)} className={s.avgCurve} initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={reduced ? { duration: 0 } : { ...transitions.chart, delay: 0.2 }} />
                  {cur && <circle cx={px(cur.c)} cy={py(rows[cur.r].rates[cur.c])} r={5} className={s.dot} />}
                </svg>
                <p className={s.readout}>{reading || 'Hover or use arrow keys to read a cohort. The dark line is the average.'}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{reading}</span>
    </motion.section>
  )
}
