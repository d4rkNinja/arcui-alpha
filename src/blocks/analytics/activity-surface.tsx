'use client'
import { motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Collapse, InlineCounter, Swap } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { DAYS, DAY_NAMES, HOURS, METRIC_INFO, buildGrid, hourLabel, readStats, type TerrainMetric } from './activity-surface-data'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import s from './activity-surface.module.css'

/** Which scale the ridges share. The value `perspective` keeps one scale for the whole week and `top` gives each day its own peak. The names are kept so saved choices still work. */
export type TerrainView = 'perspective' | 'top'

interface Cell { day: number; hour: number }
const KEYS = Object.keys(METRIC_INFO) as TerrainMetric[]
const AXIS_HOURS = [3, 9, 15, 21]
const sameCell = (a: Cell | null, b: Cell | null) => !!a && !!b && a.day === b.day && a.hour === b.hour
const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export interface ActivitySurfaceProps {
  /** Heading in the header band. */
  title?: string
  /** Week and time line under the heading. */
  subtitle?: string
  /** Measure opened first. */
  defaultMetric?: TerrainMetric
  /** Scale used first: `perspective` shares one scale, `top` scales each day to its own peak. */
  defaultView?: TerrainView
}

/** A week of hourly creamery activity drawn as seven stacked ridge lines, one per day, with a ledger of measures on the right. Pick a measure to open its busiest hours, point at or step through the hours to read them, and isolate a day. Counts are sample data. */
export function ActivitySurface({ title = 'Shop rhythm by hour', subtitle = 'Nov 2 to 8, 2026 · Local shop time', defaultMetric = 'sessions', defaultView = 'perspective' }: ActivitySurfaceProps) {
  const reduced = useReducedMotion()
  const calm = transitions.instant
  const hintId = useId()
  const [metric, setMetric] = useState<TerrainMetric>(defaultMetric)
  const [view, setView] = useState<TerrainView>(defaultView)
  const [selected, setSelected] = useState<Cell | null>(null)
  const [hover, setHover] = useState<Cell | null>(null)
  const [isolated, setIsolated] = useState<number | null>(null)
  const [width, setWidth] = useState(560)
  const stageRef = useRef<HTMLDivElement>(null)

  const grids = useMemo(() => Object.fromEntries(KEYS.map((k) => [k, buildGrid(k)])) as Record<TerrainMetric, number[][]>, [])
  const info = METRIC_INFO[metric]
  const grid = grids[metric]
  const stats = useMemo(() => readStats(grid), [grid])

  useEffect(() => {
    const node = stageRef.current
    if (!node) return
    setWidth(Math.max(240, node.clientWidth))
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(Math.max(240, node.clientWidth)))
    ro.observe(node)
    return () => ro.disconnect()
  }, [])

  const ml = width < 420 ? 34 : 44
  const pr = 12
  const pw = width - ml - pr
  const step = width < 420 ? 30 : 36
  const amp = step * 2.2
  const top = 14
  const base = (d: number) => top + amp + d * step
  const height = top + amp + 6 * step + 28
  const x = (h: number) => ml + (h / (HOURS - 1)) * pw
  const dayMax = grid.map((row) => Math.max(1, ...row))
  const weekMax = Math.max(1, ...dayMax)
  const scaleFor = (d: number) => (view === 'top' ? dayMax[d] : weekMax)
  const ridge = (d: number, flat: boolean) => {
    const pts = grid[d].map((v, h) => [x(h), base(d) - (flat ? 0 : (v / scaleFor(d)) * amp)] as const)
    let line = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
    for (let i = 1; i < pts.length - 1; i++) {
      const [px, py] = pts[i]
      const [nx, ny] = pts[i + 1]
      line += ` Q${px.toFixed(1)} ${py.toFixed(1)} ${((px + nx) / 2).toFixed(1)} ${((py + ny) / 2).toFixed(1)}`
    }
    const last = pts[pts.length - 1]
    line += ` L${last[0].toFixed(1)} ${last[1].toFixed(1)}`
    return { line, area: `${line} L${last[0].toFixed(1)} ${base(d)} L${pts[0][0].toFixed(1)} ${base(d)} Z` }
  }

  const pick = (e: PointerEvent<HTMLElement>): Cell => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    const py = e.clientY - rect.top
    return { hour: clampTo(Math.round(((px - ml) / pw) * (HOURS - 1)), 0, HOURS - 1), day: clampTo(Math.ceil((py - base(0)) / step), 0, 6) }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => { if (e.pointerType === 'mouse') setHover(pick(e)) }
  const onTap = (e: PointerEvent<HTMLDivElement>) => {
    const hit = pick(e)
    setSelected((cur) => (sameCell(cur, hit) ? null : hit))
  }
  const isolate = (day: number | null) => setIsolated(day)
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key
    const cur = selected ?? stats.peaks[0]
    const move = (day: number, hour: number) => {
      e.preventDefault()
      const next = { day: clampTo(day, 0, 6), hour: clampTo(hour, 0, HOURS - 1) }
      setSelected(next)
      if (isolated !== null) isolate(next.day)
    }
    if (k === 'ArrowRight') move(cur.day, cur.hour + 1)
    else if (k === 'ArrowLeft') move(cur.day, cur.hour - 1)
    else if (k === 'ArrowDown') move(cur.day + 1, cur.hour)
    else if (k === 'ArrowUp') move(cur.day - 1, cur.hour)
    else if (k === 'Home') move(cur.day, 0)
    else if (k === 'End') move(cur.day, HOURS - 1)
    else if (k === 'Enter' || k === ' ') {
      e.preventDefault()
      setSelected({ day: cur.day, hour: cur.hour })
      isolate(isolated === cur.day ? null : cur.day)
    } else if (k === 'Escape') {
      if (isolated !== null) { e.preventDefault(); isolate(null) } else if (selected) { e.preventDefault(); setSelected(null) }
    }
  }
  const peakPress = (p: Cell) => {
    setSelected({ day: p.day, hour: p.hour })
    isolate(isolated === p.day && sameCell(selected, p) ? null : p.day)
  }
  const chooseMetric = (k: TerrainMetric) => { setMetric(k); setSelected(null); setHover(null); setIsolated(null) }

  const shown = hover ?? selected
  const shownValue = shown ? grid[shown.day][shown.hour] : 0
  const readout = shown ? `${DAY_NAMES[shown.day]} ${hourLabel(shown.hour)}: ${shownValue.toLocaleString('en-US')} ${info.noun}` : null
  const top1 = stats.peaks[0]
  const summary = `Seven ridge lines, one per day, of ${info.noun} by hour for the week of Nov 2. ${stats.total.toLocaleString('en-US')} in total. Top day ${DAY_NAMES[stats.busiest.day]}. Busiest hour ${DAYS[top1.day]} ${hourLabel(top1.hour)} with ${top1.value.toLocaleString('en-US')}.`
  const live = selected ? `${DAY_NAMES[selected.day]} ${hourLabel(selected.hour)}: ${grid[selected.day][selected.hour].toLocaleString('en-US')} ${info.noun}.${isolated !== null ? ` ${DAY_NAMES[isolated]} isolated.` : ''}` : isolated !== null ? `${DAY_NAMES[isolated]} isolated.` : ''

  return (
    <div className={s.frame} data-house>
      <section className={s.root} aria-label={title}>
        <header className={s.head}>
          <div className={s.headText}>
            <h3 className={s.title}>{title}</h3>
            <p className={s.sub}>{subtitle}</p>
          </div>
          <SegmentedControl label="Scale" value={view} onValueChange={(v) => setView(v as TerrainView)} options={[{ value: 'perspective', label: 'Shared scale' }, { value: 'top', label: 'Each day’s peak' }]} />
        </header>

        <div className={s.layout}>
          <div className={s.plotCol}>
            <p className={s.readout} aria-hidden="true">
              <Swap id={readout ?? 'none'}>{readout ?? 'Point at a ridge or use the arrow keys to read an hour.'}</Swap>
            </p>
            <div
              ref={stageRef}
              className={s.stage}
              role="group"
              aria-label="Hourly ridges by day"
              aria-describedby={hintId}
              tabIndex={0}
              onPointerMove={onMove}
              onPointerLeave={() => setHover(null)}
              onPointerUp={onTap}
              onDoubleClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                const day = clampTo(Math.ceil((e.clientY - rect.top - base(0)) / step), 0, 6)
                isolate(isolated === day ? null : day)
              }}
              onKeyDown={onKey}
            >
              <svg className={s.svg} width={width} height={height} role="img" aria-label={summary}>
                <rect className={s.band} x={x(10)} y={top} width={x(20) - x(10)} height={height - top - 24} />
                <text className={s.bandText} x={x(10) + 6} y={top + 12}>Shop open</text>
                {AXIS_HOURS.map((h) => (
                  <g key={h}>
                    <line className={s.grid} x1={x(h)} x2={x(h)} y1={top} y2={height - 24} />
                    <text className={s.tick} x={x(h)} y={height - 8} textAnchor="middle">{hourLabel(h)}</text>
                  </g>
                ))}
                {DAYS.map((name, d) => {
                  const paths = ridge(d, false)
                  const flat = ridge(d, true)
                  const dim = isolated !== null && isolated !== d
                  return (
                    <g key={name} className={s.ridge} data-dim={dim || undefined} data-on={isolated === d || undefined}>
                      <line className={s.baseline} x1={ml} x2={width - pr} y1={base(d)} y2={base(d)} />
                      <motion.path className={s.area} initial={reduced ? false : { d: flat.area }} animate={{ d: paths.area }} transition={reduced ? calm : { ...transitions.chart, delay: d * stagger.word * 1.25 }} />
                      <motion.path className={s.line} initial={reduced ? false : { d: flat.line }} animate={{ d: paths.line }} transition={reduced ? calm : { ...transitions.chart, delay: d * stagger.word * 1.25 }} />
                      <text className={s.dayText} x={ml - 8} y={base(d) - 2} textAnchor="end">{name}</text>
                    </g>
                  )
                })}
                {stats.peaks.map((p, i) => <circle key={`${p.day}-${p.hour}`} className={s.peakDot} cx={x(p.hour)} cy={base(p.day) - (p.value / scaleFor(p.day)) * amp} r={4} data-rank={i + 1} />)}
                {shown && (
                  <motion.g initial={false} animate={{ x: x(shown.hour) }} transition={reduced ? calm : transitions.press}>
                    <line className={s.guide} y1={top} y2={height - 24} />
                    <circle className={s.guideDot} cy={base(shown.day) - (shownValue / scaleFor(shown.day)) * amp} r={5} />
                  </motion.g>
                )}
              </svg>
            </div>
            <span id={hintId} className={s.sr}>Arrow keys move the marked hour. Enter isolates the day of the marked hour. Escape steps back.</span>
            <p className={s.hint}>
              <span className={s.hintFine}>Click an hour to mark it. Double click a ridge to isolate that day.</span>
              <span className={s.hintCoarse}>Tap an hour to mark it. Double tap a ridge to isolate that day.</span>
            </p>
          </div>

          <aside className={s.ledger} aria-label="Measures">
            <ul className={s.measures}>
              <ElasticIndicator selector='[aria-pressed="true"]' className={s.mark} />
              {KEYS.map((k) => {
                const m = METRIC_INFO[k]
                const on = k === metric
                const up = m.delta >= 0
                const good = up === m.goodWhenUp
                return (
                  <li key={k} className={s.measure} data-on={on || undefined}>
                    {/* reuse-ok: the whole measure row is one disclosure hit area. */}
                    <button type="button" className={s.measureHead} aria-pressed={on} aria-expanded={on} aria-controls={`${hintId}-${k}`} onClick={() => chooseMetric(k)}>
                      <span className={s.measureName}>{m.label}</span>
                      <span className={s.measureTotal}><InlineCounter value={m.total} /></span>
                    </button>
                    <Collapse open={on} id={`${hintId}-${k}`}>
                      <div className={s.measureBody}>
                        <p className={s.change} data-bad={!good || undefined}>
                          {up ? <ArrowUpRight size={iconSize.sm} aria-hidden="true" /> : <ArrowDownRight size={iconSize.sm} aria-hidden="true" />}
                          {up ? '+' : '\u2212'}{Math.abs(m.delta).toFixed(1)}% against last week
                        </p>
                        <p className={s.listLabel}>Busiest hours</p>
                        <ol className={s.peaks}>
                          {readStats(grids[k]).peaks.map((p, i) => {
                            const lead = readStats(grids[k]).peaks[0].value
                            return (
                              <li key={`${p.day}-${p.hour}`}>
                                {/* reuse-ok: the whole ranked hour row with its bar is one hit area. */}
                                <button type="button" className={s.peak} aria-pressed={sameCell(selected, p) && isolated === p.day} onClick={() => peakPress(p)}>
                                  <span className={s.rank} aria-hidden="true">{i + 1}</span>
                                  <span className={s.peakName}>{DAYS[p.day]} {hourLabel(p.hour)}</span>
                                  <span className={s.peakVal}>{p.value.toLocaleString('en-US')}</span>
                                  <span className={s.bar} aria-hidden="true"><span className={s.fill} style={{ transform: `scaleX(${p.value / (lead || 1)})` }} /></span>
                                  <span className={s.sr}> {m.noun}. Isolate this day</span>
                                </button>
                              </li>
                            )
                          })}
                        </ol>
                        <p className={s.listLabel}>Top day</p>
                        <p className={s.day}>{DAY_NAMES[readStats(grids[k]).busiest.day]}</p>
                        <p className={s.dayNote}>{readStats(grids[k]).busiest.total.toLocaleString('en-US')} {m.noun}, {readStats(grids[k]).busiest.servingShare.toFixed(1)}% between {hourLabel(10)} and {hourLabel(20)}</p>
                      </div>
                    </Collapse>
                  </li>
                )
              })}
            </ul>
          </aside>
        </div>
        <span className={s.sr} role="status" aria-live="polite">{live}</span>
      </section>
    </div>
  )
}

/** Same component under its longer name. */
export const ActivityTerrain = ActivitySurface
