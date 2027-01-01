'use client'
import { ArrowDownRight, ArrowUpRight, Minus, Plus, RotateCcw } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { InlineCounter, Pill } from '../../components/kit/kit'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { DAYS, DAY_NAMES, HOURS, METRIC_INFO, buildGrid, hourLabel, readStats, type TerrainMetric } from './activity-surface-data'
import { TerrainEngine, resolvePalette, type Cell } from './activity-surface-engine'
import s from './activity-surface.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

/** The camera: `perspective` tilts the week into columns and `top` flattens it into a heatmap. */
export type TerrainView = 'perspective' | 'top'

const KEYS = Object.keys(METRIC_INFO) as TerrainMetric[]
const sameCell = (a: Cell | null, b: Cell | null) => !!a && !!b && a.day === b.day && a.hour === b.hour
const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** Radians turned per pixel dragged. */
const TURN = 0.008

export interface ActivitySurfaceProps {
  /** Heading of the block. */
  title?: string
  /** Week and time zone line under the heading. */
  subtitle?: string
  /** Measure opened first. */
  defaultMetric?: TerrainMetric
  /** Camera used first: `perspective` shows columns, `top` shows a flat heatmap. */
  defaultView?: TerrainView
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

/** A week of hourly activity as a terrain of columns, one per hour of each day. Drag to turn it, zoom, fly to a peak or flatten it into a heatmap, and switch between sessions, deploys and errors. Counts are sample data. */
export function ActivitySurface({ status = 'ready', onRetry, title = 'Weekly activity', subtitle = 'Sample week, Nov 2 to 8, 2026, workspace time', defaultMetric = 'sessions', defaultView = 'perspective' }: ActivitySurfaceProps) {
  const reduced = useReducedMotion()
  const titleId = useId()
  const hintId = useId()
  const [metric, setMetric] = useState<TerrainMetric>(defaultMetric)
  const [view, setView] = useState<TerrainView>(defaultView)
  const [selected, setSelected] = useState<Cell | null>(null)
  const [hover, setHover] = useState<Cell | null>(null)
  const [dragging, setDragging] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<TerrainEngine | null>(null)
  const drag = useRef<{ x: number; y: number; moved: boolean; vx: number; vy: number; at: number } | null>(null)

  const grids = useMemo(() => Object.fromEntries(KEYS.map((k) => [k, buildGrid(k)])) as Record<TerrainMetric, number[][]>, [])
  const info = METRIC_INFO[metric]
  const grid = grids[metric]
  const stats = useMemo(() => readStats(grid), [grid])

  useEffect(() => {
    const node = stage.current
    const surface = canvas.current
    if (!node || !surface) return
    const world = new TerrainEngine(surface)
    engine.current = world
    const paint = () => world.setPalette(resolvePalette(node))
    const size = () => {
      world.setSize(node.clientWidth, node.clientHeight, window.devicePixelRatio || 1)
      world.draw()
    }
    paint()
    size()
    const resize = new ResizeObserver(size)
    resize.observe(node)
    const theme = new MutationObserver(paint)
    theme.observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ['data-theme', 'data-accent', 'data-brand', 'class'] })
    void document.fonts?.ready.then(paint)
    // A plain scroll moves the page; pinch and ctrl or command scroll zoom the terrain.
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      world.zoomBy(Math.exp(-event.deltaY * 0.006))
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => {
      resize.disconnect()
      theme.disconnect()
      node.removeEventListener('wheel', wheel)
      world.dispose()
      engine.current = null
    }
  }, [])

  useEffect(() => { if (engine.current) engine.current.reduced = reduced }, [reduced])
  useEffect(() => {
    engine.current?.setUnit(info.noun)
    engine.current?.setData(grid, true)
  }, [grid, info.noun])
  useEffect(() => { engine.current?.setView(view) }, [view])
  useEffect(() => { engine.current?.setHighlight(hover, selected) }, [hover, selected])

  const select = (cell: Cell | null) => {
    setSelected(cell)
    engine.current?.flyTo(cell)
  }
  const reset = () => {
    select(null)
    setView(defaultView)
    const world = engine.current
    if (!world) return
    world.flyTo(null)
    world.resetOrbit(defaultView)
  }

  const at = (event: PointerEvent) => {
    const box = stage.current!.getBoundingClientRect()
    return engine.current?.pick(event.clientX - box.left, event.clientY - box.top) ?? null
  }
  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return
    drag.current = { x: event.clientX, y: event.clientY, moved: false, vx: 0, vy: 0, at: event.timeStamp }
  }
  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const from = drag.current
    if (from) {
      const dx = event.clientX - from.x
      const dy = event.clientY - from.y
      if (!from.moved && Math.hypot(dx, dy) < 5) return
      if (!from.moved) {
        from.moved = true
        event.currentTarget.setPointerCapture(event.pointerId)
        engine.current?.beginDrag()
        setDragging(true)
        setHover(null)
        if (view === 'top') setView('perspective')
      }
      const span = Math.max(1, event.timeStamp - from.at)
      engine.current?.orbit(dx * TURN, dy * TURN, true)
      drag.current = { x: event.clientX, y: event.clientY, moved: true, vx: (dx / span) * 16, vy: (dy / span) * 16, at: event.timeStamp }
      return
    }
    if (event.pointerType === 'touch') return
    const hit = at(event)
    setHover((was) => (sameCell(was, hit) ? was : hit))
  }
  const up = (event: PointerEvent<HTMLCanvasElement>) => {
    const from = drag.current
    drag.current = null
    if (!from) return
    if (from.moved) {
      setDragging(false)
      // A flick keeps turning for a moment.
      engine.current?.endDrag(from.vx * TURN * 4, from.vy * TURN * 2)
      return
    }
    const hit = at(event)
    select(sameCell(selected, hit) ? null : hit)
  }
  const cancel = () => {
    if (drag.current?.moved) engine.current?.endDrag(0, 0)
    drag.current = null
    setDragging(false)
  }

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const key = event.key
    const current = selected ?? stats.peaks[0]
    const step = (day: number, hour: number) => select({ day: clampTo(day, 0, 6), hour: clampTo(hour, 0, HOURS - 1) })
    if (event.shiftKey && key.startsWith('Arrow')) {
      if (view === 'top') setView('perspective')
      engine.current?.orbit(key === 'ArrowLeft' ? -0.2 : key === 'ArrowRight' ? 0.2 : 0, key === 'ArrowUp' ? 0.12 : key === 'ArrowDown' ? -0.12 : 0, false)
    } else if (key === 'ArrowRight') step(current.day, current.hour + 1)
    else if (key === 'ArrowLeft') step(current.day, current.hour - 1)
    else if (key === 'ArrowDown') step(current.day + 1, current.hour)
    else if (key === 'ArrowUp') step(current.day - 1, current.hour)
    else if (key === 'Home') step(current.day, 0)
    else if (key === 'End') step(current.day, HOURS - 1)
    else if (key === 'Enter' || key === ' ') select(current)
    else if (key === '+' || key === '=') engine.current?.zoomBy(1.3)
    else if (key === '-') engine.current?.zoomBy(1 / 1.3)
    else if (key === 'Escape') reset()
    else return
    event.preventDefault()
  }

  const top1 = stats.peaks[0]
  const good = info.delta >= 0 === info.goodWhenUp
  const value = selected ? grid[selected.day][selected.hour] : 0
  const summary = `${info.label} by day and hour. ${stats.total.toLocaleString('en-US')} in total. Busiest day ${DAY_NAMES[stats.busiest.day]}. Busiest hour ${DAYS[top1.day]} ${hourLabel(top1.hour)} with ${top1.value.toLocaleString('en-US')}.`

  return (
    <section className={s.root} aria-labelledby={titleId} data-house="">
      <header className={s.head}>
        <div className={s.intro}>
          <h3 id={titleId} className={s.title}>{title}</h3>
          <p className={s.sub}>{subtitle}</p>
        </div>
        <div className={s.switches}>
          <SegmentedControl label="Measure" value={metric} onValueChange={(v) => { setMetric(v as TerrainMetric); select(null); setHover(null) }} options={KEYS.map((k) => ({ value: k, label: METRIC_INFO[k].label }))} />
          <SegmentedControl label="View" value={view} onValueChange={(v) => setView(v as TerrainView)} options={[{ value: 'perspective', label: 'Perspective' }, { value: 'top', label: 'Top view' }]} />
        </div>
      </header>

      <BlockState status={status} onRetry={onRetry} subject="activity" emptyTitle="No activity this week" emptyDescription="The terrain fills in as sessions are recorded.">
      <div className={s.layout}>
        <div className={s.plot}>
          <div ref={stage} className={s.stage} role="group" tabIndex={0} aria-label={`${info.label} terrain`} aria-describedby={hintId} onKeyDown={onKey}>
            <canvas
              ref={canvas}
              className={s.canvas}
              role="img"
              aria-label={summary}
              data-dragging={dragging || undefined}
              data-target={hover ? true : undefined}
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={cancel}
              onPointerLeave={() => setHover(null)}
            />
          </div>
          <div className={s.foot}>
            <div className={s.scale} aria-hidden="true">
              Fewer
              {[0, 1, 2, 3, 4, 5].map((i) => <i key={i} data-level={i} />)}
              More
            </div>
            <div className={s.zoom} role="group" aria-label="Camera">
              <Button variant="ghost" size="sm" iconOnly aria-label="Zoom out" onClick={() => engine.current?.zoomBy(1 / 1.3)}><Minus size={iconSize.md} aria-hidden="true" /></Button>
              <Button variant="ghost" size="sm" iconOnly aria-label="Zoom in" onClick={() => engine.current?.zoomBy(1.3)}><Plus size={iconSize.md} aria-hidden="true" /></Button>
              <Button variant="ghost" size="sm" iconOnly aria-label="Reset view" onClick={reset}><RotateCcw size={iconSize.md} aria-hidden="true" /></Button>
            </div>
          </div>
          <p id={hintId} className={s.sr}>Arrow keys move between hours. Shift with arrows turns the view. Plus and minus zoom. Escape resets.</p>
        </div>

        <aside className={s.ledger} aria-label="Week summary">
          <div>
            <span className={s.caption}>{info.label} this week</span>
            <span className={s.big}><InlineCounter value={stats.total} /></span>
            <Pill tone={good ? 'success' : 'danger'}>
              {info.delta >= 0 ? <ArrowUpRight size={iconSize.sm} aria-hidden="true" /> : <ArrowDownRight size={iconSize.sm} aria-hidden="true" />}
              {info.delta >= 0 ? '+' : '\u2212'}{Math.abs(info.delta).toFixed(1)}% on last week
            </Pill>
          </div>
          <div>
            <span className={s.caption}>Busiest day</span>
            <span className={s.day}>{DAY_NAMES[stats.busiest.day]}</span>
            <span className={s.note}>{stats.busiest.total.toLocaleString('en-US')} {info.noun}, {Math.round(stats.busiest.workingShare)}% in working hours</span>
          </div>
          <div className={s.peakBlock}>
            <span className={s.caption}>Peak hours</span>
            <ol className={s.peaks}>
              <GlideHighlight hover="li" className={s.glide} />
              {stats.peaks.map((p) => (
                <li key={`${p.day}-${p.hour}`}>
                  {/* reuse-ok: a full width data row that flies the camera to its column. */}
                  <button type="button" className={s.peak} aria-pressed={sameCell(selected, p)} onClick={() => select(sameCell(selected, p) ? null : { day: p.day, hour: p.hour })}>
                    <span>{DAYS[p.day]} {hourLabel(p.hour)}</span>
                    <span>{p.value.toLocaleString('en-US')}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
      </BlockState>
      <span className={s.sr} role="status">{selected ? `${DAY_NAMES[selected.day]} ${hourLabel(selected.hour)}: ${value.toLocaleString('en-US')} ${info.noun}` : ''}</span>
    </section>
  )
}

/** Same component under its longer name. */
export const ActivityTerrain = ActivitySurface
