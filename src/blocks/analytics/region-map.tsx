'use client'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { ChevronDown, ChevronRight, Globe, MapPin } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Panel } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { cx } from '../../utilities/cx'
import { regionAreas, regionMetrics, type RegionMetricId, type RegionTile } from './region-map-data'
import { usStates, usViewBox } from './region-map-states'
import s from './region-map.module.css'

export interface RegionMapProps {
  /** Id of the area shown first: "us" or "ca". */
  defaultArea?: string
  /** Metric shown first. */
  defaultMetric?: RegionMetricId
  /** Heading of the block. */
  title?: string
  /** Line under the heading. Pass an empty string to hide it. */
  description?: string
  /** Called after the map zooms into a region, with its id, or with null when it zooms back out. */
  onRegionOpen?: (id: string | null) => void
  /** Called after the metric changes. */
  onMetricChange?: (id: RegionMetricId) => void
  /** Class on the root element. */
  className?: string
}

const ZOOM = 2.4
const STEPS = 5
const VISIBLE = 5

function Count({ value, format }: { value: number; format: (n: number) => string }) {
  const reduced = useReducedMotion()
  const mv = useMotionValue(value)
  const text = useTransform(mv, format)
  useEffect(() => {
    if (reduced) { mv.set(value); return }
    const controls = animate(mv, value, spring.roll)
    return () => controls.stop()
  }, [value, reduced, mv])
  return <motion.span>{text}</motion.span>
}

/** A tile map shading each state or province on a stepped scale, with a camera zoom, a hoverable legend and a synced ranked list. */
export function RegionMap({ defaultArea = 'us', defaultMetric = 'revenue', title = 'Revenue by state', description = 'Sample data. Annual recurring revenue by state.', onRegionOpen, onMetricChange, className }: RegionMapProps) {
  const reduced = useReducedMotion()
  const [areaId, setAreaId] = useState(defaultArea)
  const [metricId, setMetricId] = useState<RegionMetricId>(defaultMetric)
  const [selected, setSelected] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [hoverBin, setHoverBin] = useState<number | null>(null)
  const [pinned, setPinned] = useState<number | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [note, setNote] = useState('')

  const area = regionAreas.find((a) => a.id === areaId) ?? regionAreas[0]
  const svgMode = area.id === 'us'
  const svgRef = useRef<SVGSVGElement>(null)
  const [centers, setCenters] = useState<Record<string, [number, number]>>({})
  useEffect(() => {
    if (!svgMode || !svgRef.current) return
    const [, , vw, vh] = usViewBox.split(' ').map(Number)
    const next: Record<string, [number, number]> = {}
    svgRef.current.querySelectorAll<SVGPathElement>('path[data-id]').forEach((p) => {
      if (typeof p.getBBox !== 'function') return // Not available outside a browser (SSR tests).
      const b = p.getBBox()
      next[p.dataset.id ?? ''] = [(b.x + b.width / 2) / vw, (b.y + b.height / 2) / vh]
    })
    setCenters(next)
  }, [svgMode])
  const metric = regionMetrics.find((m) => m.id === metricId) ?? regionMetrics[0]
  const values = area.values[metric.id]
  const weights = area.values.revenue
  const byId = useMemo(() => new Map(area.tiles.map((t) => [t.id, t])), [area])

  const sorted = useMemo(() => [...area.tiles].sort((a, b) => values[b.id] - values[a.id]), [area, values])
  const breaks = useMemo(() => {
    const asc = sorted.map((t) => values[t.id]).reverse()
    return [1, 2, 3, 4].map((k) => asc[Math.floor((asc.length * k) / STEPS)])
  }, [sorted, values])
  const binOf = (v: number) => breaks.filter((b) => v >= b).length
  const counts = useMemo(() => {
    const c = Array.from({ length: STEPS }, () => 0)
    area.tiles.forEach((t) => (c[breaks.filter((b) => values[t.id] >= b).length] += 1))
    return c
  }, [area, breaks, values])

  const total = area.tiles.reduce((a, t) => a + weights[t.id], 0)
  const headline = metric.id === 'revenue' ? total : area.tiles.reduce((a, t) => a + values[t.id] * weights[t.id], 0) / total
  const focusId = selected ?? hover
  const focus = focusId ? byId.get(focusId) : undefined
  const shownValue = focus ? values[focus.id] : headline
  const lit = pinned ?? hoverBin

  const max = Math.max(...Object.values(values))
  const min = Math.min(0, ...Object.values(values))
  const norm = (v: number) => Math.max(0.03, (v - min) / (max - min || 1))

  const camera = useMemo(() => {
    const t = selected ? byId.get(selected) : undefined
    if (!t) return { x: '0%', y: '0%', scale: 1 }
    const clamp = (v: number, lo: number) => Math.min(0, Math.max(lo, v))
    const c = svgMode ? centers[t.id] : undefined
    const fx = c ? c[0] : (t.x + 0.5) / area.cols
    const fy = c ? c[1] : (t.y + 0.5) / area.rows
    return { x: `${clamp((0.5 - ZOOM * fx) * 100, (1 - ZOOM) * 100)}%`, y: `${clamp((0.5 - ZOOM * fy) * 100, (1 - ZOOM) * 100)}%`, scale: ZOOM }
  }, [selected, byId, area, svgMode, centers])

  const open = (id: string | null) => {
    setSelected(id)
    onRegionOpen?.(id)
    const t = id ? byId.get(id) : undefined
    setNote(t ? `Zoomed to ${t.name}: ${metric.format(values[t.id])}` : `Showing all ${area.noun}`)
  }
  const toggle = (t: RegionTile) => open(selected === t.id ? null : t.id)
  const changeMetric = (id: string) => {
    const next = regionMetrics.find((m) => m.id === id)
    if (!next) return
    setMetricId(next.id)
    setPinned(null)
    onMetricChange?.(next.id)
    const top = [...area.tiles].sort((a, b) => area.values[next.id][b.id] - area.values[next.id][a.id])[0]
    setNote(`${next.label}. Highest: ${top.name}, ${next.format(area.values[next.id][top.id])}`)
  }
  const changeArea = (id: string) => {
    setAreaId(id)
    setSelected(null)
    setPinned(null)
    setHover(null)
    setCursor(0)
    setExpanded(false)
    onRegionOpen?.(null)
    setNote(`Showing ${regionAreas.find((a) => a.id === id)?.name ?? ''}`)
  }

  const onKeys = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      if (pinned !== null) setPinned(null)
      else if (selected) open(null)
    }
  }
  const onListKeys = (event: KeyboardEvent<HTMLOListElement>) => {
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button'))
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'ArrowDown' ? at + 1 : event.key === 'ArrowUp' ? at - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : -1
    if (next < 0 || next >= buttons.length) return
    event.preventDefault()
    setCursor(next)
    buttons[next].focus()
  }

  const visible = expanded ? sorted : sorted.slice(0, VISIBLE)
  const cameraTransition = reduced ? { duration: 0 } : spring.smooth

  return (
    <Panel className={cx(s.root, className)} title={title} description={description || undefined} onKeyDown={onKeys}>
      <div className={s.controls}>
        <SegmentedControl label="Metric" value={metric.id} onValueChange={changeMetric} options={regionMetrics.map((m) => ({ value: m.id, label: m.label }))} />
        <label className={s.select}>
          <Globe size={16} aria-hidden="true" />
          <select aria-label="Area" value={area.id} onChange={(e) => changeArea(e.target.value)}>
            {regionAreas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </label>
      </div>

      <div className={s.figure}>
        <div className={s.figureTop}>
          <span className={s.area}>{focus ? focus.name : area.name}</span>
          {selected && <button type="button" className={s.back} onClick={() => open(null)}>All {area.noun}</button>}
        </div>
        <p className={s.total}>
          <span className={s.big}><Count value={shownValue} format={metric.format} /></span>
          <span className={s.sub}>{metric.headline}</span>
        </p>
      </div>

      <div className={s.map} data-zoomed={selected ? '' : undefined}>
        <motion.div
          role="group"
          aria-label={`${area.name} by ${metric.label.toLowerCase()}`}
          className={svgMode ? s.cameraSvg : s.camera}
          style={svgMode ? { originX: 0, originY: 0 } : { originX: 0, originY: 0, ['--cols' as string]: area.cols, ['--rows' as string]: area.rows }}
          initial={false}
          animate={camera}
          transition={cameraTransition}
        >
          {svgMode && (
            <svg ref={svgRef} className={s.svg} viewBox={usViewBox} role="presentation">
              {usStates.map(([id, , d]) => {
                const t = byId.get(id)
                if (!t) return null
                const v = values[id]
                const b = binOf(v)
                return (
                  <path
                    key={id}
                    d={d}
                    data-id={id}
                    className={s.shape}
                    data-bin={b}
                    data-dim={lit !== null && lit !== b ? '' : undefined}
                    data-selected={selected === id ? '' : undefined}
                    data-recede={selected && selected !== id ? '' : undefined}
                    role="button"
                    tabIndex={0}
                    aria-pressed={selected === id}
                    aria-label={`${t.name}: ${metric.format(v)}`}
                    onClick={() => toggle(t)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        toggle(t)
                      }
                    }}
                    onPointerEnter={() => setHover(id)}
                    onPointerLeave={() => setHover(null)}
                    onFocus={() => setHover(id)}
                    onBlur={() => setHover(null)}
                  />
                )
              })}
            </svg>
          )}
          {!svgMode && area.tiles.map((t) => {
            const v = values[t.id]
            const b = binOf(v)
            return (
              <button
                key={t.id}
                type="button"
                className={s.tile}
                data-bin={b}
                data-dim={lit !== null && lit !== b ? '' : undefined}
                data-selected={selected === t.id ? '' : undefined}
                data-recede={selected && selected !== t.id ? '' : undefined}
                aria-pressed={selected === t.id}
                aria-label={`${t.name}: ${metric.format(v)}`}
                style={{ gridColumn: t.x + 1, gridRow: t.y + 1, ['--col' as string]: t.x }}
                onClick={() => toggle(t)}
                onPointerEnter={() => setHover(t.id)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(t.id)}
                onBlur={() => setHover(null)}
              >
                {t.id}
              </button>
            )
          })}
        </motion.div>
      </div>

      <div className={s.legend}>
        <div className={s.steps} role="group" aria-label={`${metric.label} scale`}>
          {Array.from({ length: STEPS }, (_, i) => {
            const lo = i === 0 ? min : breaks[i - 1]
            const hi = i === STEPS - 1 ? max : breaks[i]
            return (
              <button
                key={i}
                type="button"
                className={s.step}
                data-bin={i}
                aria-pressed={pinned === i}
                aria-label={`${counts[i]} ${area.noun}, ${metric.format(lo)} to ${metric.format(hi)}`}
                onClick={() => setPinned(pinned === i ? null : i)}
                onPointerEnter={() => setHoverBin(i)}
                onPointerLeave={() => setHoverBin(null)}
                onFocus={() => setHoverBin(i)}
                onBlur={() => setHoverBin(null)}
              />
            )
          })}
        </div>
        <div className={s.breaks} aria-hidden="true">
          {breaks.map((b, i) => <span key={i} style={{ left: `${((i + 1) * 100) / STEPS}%` }}>{metric.format(b)}</span>)}
        </div>
        <p className={s.caption}>{metric.shaded}</p>
      </div>

      <div className={s.listHead}>
        <span>{area.tiles.length} {area.noun}</span>
        <span className={s.sub}>Ranked by {metric.label.toLowerCase()}</span>
      </div>
      <ol className={s.list} onKeyDown={onListKeys}>
        {visible.map((t, i) => {
          const v = values[t.id]
          return (
            <motion.li key={t.id} layout={!reduced} transition={transitions.layout} className={s.item} data-active={focusId === t.id ? '' : undefined}>
              <button
                type="button"
                className={s.rowBtn}
                tabIndex={i === cursor ? 0 : -1}
                aria-current={selected === t.id ? 'true' : undefined}
                aria-label={`${i + 1}. ${t.name}, ${metric.format(v)}`}
                onClick={() => { setCursor(i); toggle(t) }}
                onPointerEnter={() => setHover(t.id)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => { setCursor(i); setHover(t.id) }}
                onBlur={() => setHover(null)}
              >
                <MapPin size={16} aria-hidden="true" className={s.pin} />
                <span className={s.name}>{t.name}</span>
                <span className={s.val}>{metric.format(v)}</span>
                <ChevronRight size={14} aria-hidden="true" className={s.chev} />
                <span className={s.track} aria-hidden="true">
                  <motion.span className={s.fill} initial={false} animate={{ scaleX: norm(v) }} transition={reduced ? { duration: 0 } : transitions.chart} />
                </span>
              </button>
            </motion.li>
          )
        })}
      </ol>
      {sorted.length > VISIBLE && (
        <button type="button" className={s.more} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show top 5' : `Show all ${sorted.length}`}
        </button>
      )}
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </Panel>
  )
}
