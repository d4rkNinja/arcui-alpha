'use client'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { enter, transitions } from '../../design-system/motion/presets'
import { spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Select } from '../../components/inputs/select/select'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { cx } from '../../utilities/cx'
import { regionAreas, regionMetrics, type RegionMetricId, type RegionTile } from './region-map-data'
import { floorDecor, floorRooms, floorViewBox } from './region-map-art'
import s from './region-map.module.css'

export interface RegionMapProps {
  /** Id of the building shown first: "main" or "annex". */
  defaultArea?: string
  /** Measure shown first. */
  defaultMetric?: RegionMetricId
  /** Heading of the block. */
  title?: string
  /** Line under the heading. Pass an empty string to hide it. */
  description?: string
  /** Called after the plan zooms into a room, with its id, or with null when it zooms back out. */
  onRegionOpen?: (id: string | null) => void
  /** Called after the measure changes. */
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

/** A floor plan of the studio rooms shaded on a stepped scale, with a camera zoom, a vertical key that lights matching rooms and a ranked ledger beside it. */
export function RegionMap({ defaultArea = 'main', defaultMetric = 'revenue', title = 'Room use across the buildings', description = 'Sample data. Class fees collected per room this term.', onRegionOpen, onMetricChange, className }: RegionMapProps) {
  const reduced = useReducedMotion()
  const headId = useId()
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
  const planMode = area.id === 'main'
  const svgRef = useRef<SVGSVGElement>(null)
  const [centers, setCenters] = useState<Record<string, [number, number]>>({})
  useEffect(() => {
    if (!planMode || !svgRef.current) return
    const [, , vw, vh] = floorViewBox.split(' ').map(Number)
    const next: Record<string, [number, number]> = {}
    svgRef.current.querySelectorAll<SVGPathElement>('path[data-id]').forEach((p) => {
      if (typeof p.getBBox !== 'function') return // Not available outside a browser (SSR tests).
      const b = p.getBBox()
      next[p.dataset.id ?? ''] = [(b.x + b.width / 2) / vw, (b.y + b.height / 2) / vh]
    })
    setCenters(next)
  }, [planMode])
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
    const c = planMode ? centers[t.id] : undefined
    const fx = c ? c[0] : (t.x + 0.5) / area.cols
    const fy = c ? c[1] : (t.y + 0.5) / area.rows
    return { x: `${clamp((0.5 - ZOOM * fx) * 100, (1 - ZOOM) * 100)}%`, y: `${clamp((0.5 - ZOOM * fy) * 100, (1 - ZOOM) * 100)}%`, scale: ZOOM }
  }, [selected, byId, area, planMode, centers])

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
  const cameraTransition = reduced ? transitions.instant : spring.smooth

  return (
    <motion.section className={cx(s.root, className)} data-house="" aria-labelledby={headId} {...enter} onKeyDown={onKeys}>
      <header className={s.head}>
        <div className={s.titles}>
          <h3 id={headId} className={s.heading}>{title}</h3>
          {description && <p className={s.desc}>{description}</p>}
        </div>
        <div className={s.tools}>
          <SegmentedControl label="Measure" value={metric.id} onValueChange={changeMetric} options={regionMetrics.map((m) => ({ value: m.id, label: m.label }))} />
          <Select
            label="Building"
            variant="inline"
            value={area.id}
            onValueChange={changeArea}
            options={regionAreas.map((a) => ({ value: a.id, label: a.name }))}
          />
        </div>
      </header>

      <div className={s.body}>
        <div className={s.figure}>
          <div className={s.figureTop}>
            <span>{focus ? focus.name : area.name}</span>
            {selected && <Button variant="ghost" size="sm" onClick={() => open(null)}>Back to all {area.noun}</Button>}
          </div>
          <p className={s.total}>
            <span className={s.big}><Count value={shownValue} format={metric.format} /></span>
            <span className={s.sub}>{metric.headline}</span>
          </p>
        </div>

        <div className={s.map} data-zoomed={selected ? '' : undefined}>
          <motion.div
            role="group"
            aria-label={`${area.name}, ${metric.label.toLowerCase()} by room`}
            className={planMode ? s.cameraPlan : s.camera}
            style={planMode ? { originX: 0, originY: 0 } : { originX: 0, originY: 0, ['--cols' as string]: area.cols, ['--rows' as string]: area.rows }}
            initial={false}
            animate={camera}
            transition={cameraTransition}
          >
            {planMode && (
              <svg ref={svgRef} className={s.svg} viewBox={floorViewBox} role="presentation">
                {floorDecor.map((d) => <path key={d} d={d} className={s.decor} />)}
                {floorRooms.map(([id, , d]) => {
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
            {!planMode && area.tiles.map((t) => {
              const v = values[t.id]
              const b = binOf(v)
              return (
                // reuse-ok: map tile placed on the floor plan or state grid.
                <button
                  key={t.id}
                  type="button"
                  className={s.tile}
                  data-bin={b}
                  data-dim={lit !== null && lit !== b ? '' : undefined}
                  data-selected={selected === t.id ? '' : undefined}
                  data-recede={selected && selected !== t.id ? '' : undefined}
                  aria-pressed={selected === t.id}
                  aria-label={`${t.id}, ${t.name}: ${metric.format(v)}`}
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

        <div className={s.key}>
          <p className={s.caption}>{metric.shaded}</p>
          <div className={s.steps} role="group" aria-label={`${metric.label} scale`}>
            {Array.from({ length: STEPS }, (_, n) => STEPS - 1 - n).map((i) => {
              const lo = i === 0 ? min : breaks[i - 1]
              const hi = i === STEPS - 1 ? max : breaks[i]
              return (
                // reuse-ok: colour-scale key swatch, part of the legend ramp.
                <button
                  key={i}
                  type="button"
                  className={s.step}
                  aria-pressed={pinned === i}
                  aria-label={`${metric.format(lo)} to ${metric.format(hi)}, ${counts[i]} ${area.noun}`}
                  onClick={() => setPinned(pinned === i ? null : i)}
                  onPointerEnter={() => setHoverBin(i)}
                  onPointerLeave={() => setHoverBin(null)}
                  onFocus={() => setHoverBin(i)}
                  onBlur={() => setHoverBin(null)}
                >
                  <i className={s.swatch} data-bin={i} aria-hidden="true" />
                  <span className={s.range}>{metric.format(lo)} to {metric.format(hi)}</span>{' '}
                  <span className={s.count}>{counts[i]}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className={s.ledger}>
          <div className={s.ledgerHead}>
            <span>{area.tiles.length} {area.noun}</span>
            <span className={s.sub}>Ranked by {metric.label.toLowerCase()}</span>
          </div>
          <div className={s.listWrap}>
            <GlideHighlight selector={`.${s.item}[data-active] .${s.rowBtn}`} hover={`.${s.rowBtn}`} className={s.glide} />
            <ol className={s.list} onKeyDown={onListKeys}>
            {visible.map((t, i) => {
              const v = values[t.id]
              return (
                <motion.li key={t.id} layout={!reduced} transition={transitions.layout} className={s.item} data-active={focusId === t.id ? '' : undefined}>
                  {/* reuse-ok: the whole ranked area row is one hit area. */}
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
                    <span className={s.rank}>{i + 1}</span>{' '}
                    <span className={s.name}>{t.name}</span>{' '}
                    <span className={s.track} aria-hidden="true">
                      <motion.span className={s.fill} initial={false} animate={{ scaleX: norm(v) }} transition={reduced ? transitions.instant : transitions.chart} />
                    </span>
                    <span className={s.val}>{metric.format(v)}</span>
                  </button>
                </motion.li>
              )
            })}
            </ol>
          </div>
          {sorted.length > VISIBLE && (
            <Button variant="ghost" size="sm" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? 'Show the top 5' : `Show all ${sorted.length}`}
            </Button>
          )}
        </div>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </motion.section>
  )
}
