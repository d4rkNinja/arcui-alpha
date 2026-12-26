'use client'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Swap } from '../../components/kit/kit'
import { DAYS, DAY_NAMES, HOURS, METRIC_INFO, buildGrid, hourLabel, readStats, type TerrainMetric } from './activity-surface-data'
import { TerrainEngine, resolvePalette, type Cell } from './activity-surface-engine'
import s from './activity-surface.module.css'

export type TerrainView = 'perspective' | 'top'

const MIXES = [0, 22, 40, 58, 78, 100]
const sameCell = (a: Cell | null, b: Cell | null) => !!a && !!b && a.day === b.day && a.hour === b.hour
/** The canvas needs a real browser; skip it in non-browser test environments. */
const canDraw = () => typeof window !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && !/jsdom/i.test(navigator.userAgent)

export interface ActivitySurfaceProps {
  /** Heading shown at the top. */
  title?: string
  /** Week and time zone line under the heading. */
  subtitle?: string
  /** Metric shown first. */
  defaultMetric?: TerrainMetric
  /** Camera shown first. */
  defaultView?: TerrainView
}

/** Hourly activity across a week as bars on a 3D grid. Drag to orbit, select a bar to read it, fly to an hour, or flatten to a top view. Counts are sample data. */
export function ActivitySurface({ title = 'Weekly activity', subtitle = 'Sep 14 to 20, 2026 · Workspace time', defaultMetric = 'sessions', defaultView = 'perspective' }: ActivitySurfaceProps) {
  const reduced = useReducedMotion()
  const [metric, setMetric] = useState<TerrainMetric>(defaultMetric)
  const [view, setView] = useState<TerrainView>(defaultView)
  const [selected, setSelected] = useState<Cell | null>(null)
  const [flown, setFlown] = useState<Cell | null>(null)
  const [dragging, setDragging] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<TerrainEngine | null>(null)
  const drag = useRef({ x: 0, y: 0, moved: false, vyaw: 0, vpitch: 0, active: false })
  const hintId = useId()

  const info = METRIC_INFO[metric]
  const grid = useMemo(() => buildGrid(metric), [metric])
  const stats = useMemo(() => readStats(grid), [grid])
  const cellValue = (c: Cell) => grid[c.day][c.hour]

  // Create the renderer once and keep it sized and themed.
  useEffect(() => {
    const canvas = canvasRef.current
    const stage = stageRef.current
    if (!canvas || !stage || !canDraw()) return
    const engine = new TerrainEngine(canvas)
    engineRef.current = engine
    const theme = () => engine.setPalette(resolvePalette(stage))
    theme()
    const size = () => engine.setSize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1)
    size()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(size)
    ro?.observe(stage)
    const mo = new MutationObserver(theme)
    mo.observe(document.documentElement, { attributes: true })
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      engine.zoomBy(e.deltaY < 0 ? 1.08 : 1 / 1.08)
    }
    stage.addEventListener('wheel', wheel, { passive: false })
    return () => {
      stage.removeEventListener('wheel', wheel)
      mo.disconnect()
      ro?.disconnect()
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    engine.reduced = reduced
    engine.setUnit(info.noun)
    engine.setData(grid, true)
  }, [grid, info.noun, reduced])

  useEffect(() => { engineRef.current?.setView(view) }, [view])
  useEffect(() => { engineRef.current?.setHighlight(null, selected) }, [selected])

  const point = (e: PointerEvent) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, moved: false, vyaw: 0, vpitch: 0, active: true }
    engineRef.current?.beginDrag()
    setDragging(true)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const engine = engineRef.current
    if (!engine) return
    const d = drag.current
    if (!d.active) {
      if (e.pointerType === 'mouse') {
        const p = point(e)
        engine.setHighlight(engine.pick(p.x, p.y), selected)
      }
      return
    }
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    d.x = e.clientX
    d.y = e.clientY
    if (Math.abs(dx) + Math.abs(dy) > 0) d.moved = d.moved || Math.hypot(dx, dy) > 1
    d.vyaw = -dx * 0.008
    d.vpitch = dy * 0.005
    if (engine.isTop) return
    engine.orbit(d.vyaw, d.vpitch, true)
  }
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const engine = engineRef.current
    const d = drag.current
    d.active = false
    setDragging(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (!engine) return
    engine.endDrag(d.vyaw * 5, d.vpitch * 5)
    if (!d.moved) {
      const p = point(e)
      const hit = engine.pick(p.x, p.y)
      setSelected((cur) => (sameCell(cur, hit) ? null : hit))
    }
  }
  const onLeave = () => engineRef.current?.setHighlight(null, selected)

  const fly = (cell: Cell | null) => {
    setFlown(cell)
    engineRef.current?.flyTo(cell)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const engine = engineRef.current
    const k = e.key
    if (e.shiftKey && k.startsWith('Arrow')) {
      e.preventDefault()
      engine?.orbit(k === 'ArrowLeft' ? 0.14 : k === 'ArrowRight' ? -0.14 : 0, k === 'ArrowUp' ? 0.08 : k === 'ArrowDown' ? -0.08 : 0, false)
      return
    }
    const cur = selected ?? stats.peaks[0]
    const move = (day: number, hour: number) => {
      e.preventDefault()
      const next = { day: Math.min(6, Math.max(0, day)), hour: Math.min(HOURS - 1, Math.max(0, hour)) }
      setSelected(next)
      if (flown) fly(next)
    }
    if (k === 'ArrowRight') move(cur.day, cur.hour + 1)
    else if (k === 'ArrowLeft') move(cur.day, cur.hour - 1)
    else if (k === 'ArrowDown') move(cur.day + 1, cur.hour)
    else if (k === 'ArrowUp') move(cur.day - 1, cur.hour)
    else if (k === 'Home') move(cur.day, 0)
    else if (k === 'End') move(cur.day, HOURS - 1)
    else if (k === '+' || k === '=') { e.preventDefault(); engine?.zoomBy(1.2) }
    else if (k === '-' || k === '_') { e.preventDefault(); engine?.zoomBy(1 / 1.2) }
    else if (k === 'Enter' || k === ' ') {
      e.preventDefault()
      const target = { day: cur.day, hour: cur.hour }
      setSelected(target)
      fly(sameCell(flown, target) ? null : target)
    } else if (k === 'Escape') {
      if (flown) { e.preventDefault(); fly(null) } else if (selected) { e.preventDefault(); setSelected(null) }
    }
  }

  const peakPress = (p: Cell) => {
    setSelected(p)
    fly(sameCell(flown, p) ? null : p)
  }

  const summary = `Activity by day and hour for the week of Sep 14. ${stats.total.toLocaleString('en-US')} ${info.noun} in total. Busiest day ${DAY_NAMES[stats.busiest.day]}. Peak hour ${DAYS[stats.peaks[0].day]} ${hourLabel(stats.peaks[0].hour)} with ${stats.peaks[0].value.toLocaleString('en-US')}.`
  const live = selected ? `${DAY_NAMES[selected.day]} ${hourLabel(selected.hour)}: ${cellValue(selected).toLocaleString('en-US')} ${info.noun}.` : ''
  const up = info.delta >= 0
  const good = up === info.goodWhenUp

  return (
    <div className={s.frame}>
      <section className={s.root} aria-label={title}>
        <header>
          <h3 className={s.title}>{title}</h3>
          <p className={s.sub}>{subtitle}</p>
        </header>

        <div className={s.layout}>
          <div className={s.plotCol}>
            <div className={s.controls}>
              <SegmentedControl label="Metric" value={metric} onValueChange={(v) => { setMetric(v as TerrainMetric); setSelected(null); fly(null) }} options={(Object.keys(METRIC_INFO) as TerrainMetric[]).map((m) => ({ value: m, label: METRIC_INFO[m].label }))} />
              <SegmentedControl label="View" value={view} onValueChange={(v) => setView(v as TerrainView)} options={[{ value: 'perspective', label: 'Perspective' }, { value: 'top', label: 'Top view' }]} />
            </div>

            <div
              ref={stageRef}
              className={s.stage}
              data-dragging={dragging || undefined}
              role="group"
              aria-label="Activity terrain"
              aria-describedby={hintId}
              tabIndex={0}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onPointerLeave={onLeave}
              onDoubleClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                const hit = engineRef.current?.pick(e.clientX - rect.left, e.clientY - rect.top) ?? null
                if (hit) { setSelected(hit); fly(sameCell(flown, hit) ? null : hit) }
              }}
              onKeyDown={onKey}
            >
              <canvas ref={canvasRef} className={s.canvas} role="img" aria-label={summary} />
            </div>
            <span id={hintId} className={s.sr}>Arrow keys move the highlighted hour. Shift and arrow keys orbit. Plus and minus zoom. Enter flies to the hour. Escape goes back.</span>

            <div className={s.legendRow}>
              <span className={s.legend} aria-hidden="true">
                Fewer
                <span className={s.swatches}>
                  {MIXES.map((pct) => <span key={pct} className={s.sw} style={{ '--c': pct === 0 ? 'color-mix(in oklab, var(--border) 60%, var(--surface-muted))' : `color-mix(in oklab, var(--accent) ${pct}%, color-mix(in oklab, var(--border) 60%, var(--surface-muted)))` } as CSSProperties} />)}
                </span>
                More
              </span>
              <span><span className={s.hintFine}>Drag to rotate or select a bar.</span><span className={s.hintCoarse}>Swipe to rotate or tap a bar.</span></span>
            </div>
          </div>

          <div className={s.stats}>
            <div className={s.stat}>
              <p className={s.statLabel}><Swap id={metric}>{info.label} this week</Swap></p>
              <div className={s.total}><InlineCounter value={stats.total} /></div>
              <span className={s.pill} style={good ? undefined : ({ '--tone': 'var(--danger)' } as CSSProperties)}>
                {up ? <ArrowUpRight size={12} aria-hidden="true" /> : <ArrowDownRight size={12} aria-hidden="true" />}
                {up ? '+' : '\u2212'}{Math.abs(info.delta).toFixed(1)}% vs last week
              </span>
            </div>
            <div className={s.stat}>
              <p className={s.statLabel}>Peak hours</p>
              <ul className={s.peaks}>
                {stats.peaks.map((p) => (
                  <li key={`${p.day}-${p.hour}`}>
                    <button type="button" className={s.peak} aria-pressed={sameCell(flown, p)} onClick={() => peakPress(p)}>
                      <span>{DAYS[p.day]} {hourLabel(p.hour)}</span>
                      <span className={s.peakVal}>{p.value.toLocaleString('en-US')}</span>
                      <span className={s.sr}> {info.noun}. Fly to this hour</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div className={s.stat}>
              <p className={s.statLabel}>Busiest day</p>
              <p className={s.day}><Swap id={`${metric}-${stats.busiest.day}`}>{DAY_NAMES[stats.busiest.day]}</Swap></p>
              <p className={s.dayNote}>{stats.busiest.total.toLocaleString('en-US')} {info.noun}, {stats.busiest.workingShare.toFixed(1)}% in working hours</p>
            </div>
          </div>
        </div>
        <span className={s.sr} role="status" aria-live="polite">{live}</span>
      </section>
    </div>
  )
}

/** Same component under the reference name. */
export const ActivityTerrain = ActivitySurface
