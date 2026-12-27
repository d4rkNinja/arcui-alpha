'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useMemo, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { TrendingUp } from 'lucide-react'
import { enter, transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import s from './cohort-retention.module.css'

export interface RetentionCohort {
  /** Cohort label, for example "Oct 2025". */
  label: string
  /** Skaters who first signed up in that month. */
  size: number
  /** Percent still skating in month 1, 2, 3 and so on. Shorter for newer cohorts. */
  rates: number[]
}

const COHORTS: RetentionCohort[] = [
  { label: 'Oct 2025', size: 212, rates: [68, 57, 49, 45, 41, 38, 37, 35, 34, 33, 33, 32] },
  { label: 'Nov 2025', size: 248, rates: [70, 59, 51, 46, 43, 40, 38, 37, 36, 35, 34] },
  { label: 'Dec 2025', size: 301, rates: [71, 61, 54, 49, 45, 42, 41, 39, 38, 37] },
  { label: 'Jan 2026', size: 344, rates: [73, 63, 56, 51, 47, 45, 43, 42, 40] },
  { label: 'Feb 2026', size: 398, rates: [75, 65, 57, 52, 48, 46, 44, 43] },
  { label: 'Mar 2026', size: 287, rates: [66, 55, 48, 44, 41, 39, 37] },
  { label: 'Apr 2026', size: 265, rates: [69, 58, 50, 46, 42, 40] },
  { label: 'May 2026', size: 233, rates: [67, 56, 49, 44, 41] },
  { label: 'Jun 2026', size: 204, rates: [65, 54, 47, 43] },
  { label: 'Jul 2026', size: 176, rates: [64, 53, 46] },
  { label: 'Aug 2026', size: 190, rates: [66, 55] },
  { label: 'Sep 2026', size: 205, rates: [67] },
]
/** The keys are part of the public prop type. `label` is what the reader sees. Share is the part of each cohort in the group, shift is a change in points. */
const SEGMENTS: Record<string, { label: string; share: number; shift: number }> = {
  All: { label: 'Everyone', share: 1, shift: 0 },
  'Self-serve': { label: 'Walk-ins', share: 0.68, shift: -6 },
  'Sales-led': { label: 'Party hosts', share: 0.32, shift: 14 },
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
  /** Group shown first. */
  defaultSegment?: 'All' | 'Self-serve' | 'Sales-led'
  /** Heatmap or curves on first render. */
  defaultView?: 'heatmap' | 'curves'
}

const weighted = (rows: Array<{ size: number; v: number }>) => {
  const total = rows.reduce((n, r) => n + r.size, 0)
  return total ? rows.reduce((n, r) => n + r.v * r.size, 0) / total : 0
}

/** Skater retention by signup month, with a side column of headline figures and a cell reading. The grid is a mosaic that draws into curves, with group filters and a keyboard cell cursor. */
export function CohortRetention({ title = 'Skater retention', description = 'Share of each signup month still skating, counted month by month through October 2026.', cohorts = COHORTS, defaultSegment = 'All', defaultView = 'heatmap' }: CohortRetentionProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [segment, setSegment] = useState<string>(defaultSegment)
  const [view, setView] = useState<string>(defaultView)
  const [cursor, setCursor] = useState<{ r: number; c: number } | null>(null)
  const seg = SEGMENTS[segment] ?? SEGMENTS.All
  const still = reduced ? transitions.instant : undefined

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
    return v === undefined ? '' : `${row.label}, month ${cursor.c + 1}: ${v}% still skating, ${Math.round((row.size * v) / 100)} of ${row.size} skaters`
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
  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }

  return (
    <motion.section className={s.panel} data-house="" aria-labelledby={`${uid}-t`} {...enter}>
      <header className={s.band}>
        <div className={s.grow}>
          <h3 id={`${uid}-t`} className={s.title}>{title}</h3>
          <p className={s.muted}>{description}</p>
        </div>
        <SegmentedControl label="Skater group" value={segment} onValueChange={(v: string) => { setSegment(v) }} options={Object.entries(SEGMENTS).map(([k, x]) => ({ value: k, label: x.label }))} />
      </header>

      <div className={s.layout}>
        <aside className={s.margin}>
          <dl className={s.kpis}>
            <div className={s.kpi}>
              <dt>Still skating after 1 month</dt>
              <dd className={s.big}><InlineCounter value={m1.value} decimals={1} suffix="%" label="Still skating after 1 month" /></dd>
              <dd className={s.delta} data-down={m1.delta < 0 || undefined}><TrendingUp size={iconSize.sm} aria-hidden="true" />{signed(m1.delta)} pts</dd>
              <dd className={s.note}>last 3 signup months against the first 3</dd>
            </div>
            <div className={s.kpi}>
              <dt>Still skating after 6 months</dt>
              <dd className={s.big}><InlineCounter value={m6.value} decimals={1} suffix="%" label="Still skating after 6 months" /></dd>
              <dd className={s.delta} data-down={m6.delta < 0 || undefined}><TrendingUp size={iconSize.sm} aria-hidden="true" />{signed(m6.delta)} pts</dd>
              <dd className={s.note}>last 3 signup months against the first 3</dd>
            </div>
            <div className={s.kpi}>
              <dt>New skaters</dt>
              <dd className={s.big}><InlineCounter value={total} label="New skaters" /></dd>
              <dd className={s.note}>Joined between Oct 2025 and Sep 2026</dd>
            </div>
          </dl>
          <div className={s.reading}>
            <h4 className={s.readingTitle}>Cell reading</h4>
            <p className={s.readout} role="status" aria-live="polite">{reading || 'Hover a cell or use the arrow keys. Escape clears it.'}</p>
          </div>
        </aside>

        <div className={s.plot}>
          <div className={s.plotBar}>
            <span className={s.plotTitle}>{view === 'heatmap' ? 'Month by month' : 'Retention lines'}</span>
            <SegmentedControl label="View" value={view} onValueChange={(v: string) => setView(v)} options={[{ value: 'heatmap', label: 'Mosaic' }, { value: 'curves', label: 'Lines' }]} />
          </div>

          <p className={s.scrollHint}>Swipe or scroll sideways to see every month.</p>
          <div className={s.scroll}>
            <AnimatePresence mode="wait" initial={false}>
              {view === 'heatmap' ? (
                <motion.div key="heat" className={s.stage} {...fade} transition={still ?? transitions.instant}>
                  <div className={s.grid} role="grid" aria-label="Skaters still skating, by joining month and months after joining" tabIndex={0} aria-activedescendant={cursor ? cellId(cursor.r, cursor.c) : undefined} onKeyDown={onKeyDown} onPointerLeave={() => setCursor(null)}>
                    <div className={cx(s.row, s.axis)} aria-hidden="true">
                      <span className={s.axisTitle}>Months after joining</span>
                      {Array.from({ length: MONTHS }, (_, i) => <span key={i} className={s.axisNum}>{i + 1}</span>)}
                    </div>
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
                      <span role="rowheader" className={s.rowLabel}>Overall</span>
                      <span role="gridcell" className={s.size}>{total.toLocaleString('en-US')}</span>
                      {average.map((v, c) => <span key={c} role="gridcell" className={s.cell} data-level={level(v)} style={{ '--i': rows.length + c } as CSSProperties}>{v}</span>)}
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div key="curves" className={s.stage} {...fade} transition={still ?? transitions.instant}>
                  <div className={s.chart} tabIndex={0} role="group" aria-label="Retention lines by joining month. Arrow keys move between cohorts and months." onKeyDown={onKeyDown} onPointerLeave={() => setCursor(null)}>
                    <svg viewBox="0 0 600 300" className={s.svg} role="img" aria-hidden="true">
                      {[0, 25, 50, 75, 100].map((t) => (
                        <g key={t}>
                          <line x1={X0} x2={X1} y1={py(t)} y2={py(t)} className={s.gridLine} />
                          <text x={X0 - 8} y={py(t) + 4} textAnchor="end" className={s.axisText}>{t}%</text>
                        </g>
                      ))}
                      {Array.from({ length: MONTHS }, (_, i) => <text key={i} x={px(i)} y={Y1 + 20} textAnchor="middle" className={s.axisText}>{i + 1}</text>)}
                      {rows.map((row, r) => (
                        <motion.path key={row.label} d={path(row.rates)} className={s.curve} data-active={cursor?.r === r || undefined} initial={reduced ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={still ?? { ...transitions.chart, delay: r * stagger.word * .75 }} onPointerEnter={() => setCursor({ r, c: Math.min(cursor?.c ?? 0, row.rates.length - 1) })} />
                      ))}
                      <motion.path d={path(average)} className={s.avgCurve} initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={still ?? { ...transitions.chart, delay: stagger.word * 5 }} />
                      {cur && <circle cx={px(cur.c)} cy={py(rows[cur.r].rates[cur.c])} r={5} className={s.dot} />}
                    </svg>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <footer className={s.legendBand}>
            <div className={s.legend} role="img" aria-label="Colour scale for percent still skating: 20, 35, 50, 65 and 80">
              <span className={s.legendTitle}>% still skating</span>
              <span className={s.swatches}>
                {[0, 1, 2, 3, 4, 5].map((l) => <span key={l} className={s.swatch} data-level={l} />)}
                {THRESHOLDS.map((t, i) => <span key={t} className={s.tick} style={{ left: `${((i + 1) / 6) * 100}%` }}>{t}</span>)}
              </span>
            </div>
            <span className={s.note}>Dark line in the lines view is the overall figure.</span>
          </footer>
        </div>
      </div>
    </motion.section>
  )
}
