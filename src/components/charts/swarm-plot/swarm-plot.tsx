'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { defocus, transitions } from '../../../design-system/motion/presets'
import { blur, duration, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, compact, cx, seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartState, useWidth } from '../core/chart'
import { niceTicks } from '../core/scale'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import styles from './swarm-plot.module.css'

/** A plain named item with one number per metric. Used by SwarmPlot when you pass your own items. */
export type Item = { name: string; values: Record<string, number> }

/** Dot packing: each dot, left to right, takes the free offset closest to the centre line of its row. */
export function pack(xs: number[], radius: number): number[] {
  const order = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0])
  const placed: [number, number][] = []
  const ys = new Array<number>(xs.length).fill(0)
  for (const [x, i] of order) {
    const near = placed.filter((p) => Math.abs(p[0] - x) < radius * 2)
    for (let k = 0; ; k++) {
      const y = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * radius
      if (near.every((p) => (p[0] - x) ** 2 + (p[1] - y) ** 2 >= (radius * 2) ** 2 - 0.01)) { placed.push([x, y]); ys[i] = y; break }
    }
  }
  return ys
}

export type BeeswarmItem = { id: string; label: string; category: string; values: Record<string, number>; groups?: Record<string, string> }
export type BeeswarmMetric = { key: string; label: string; scale?: 'linear' | 'log'; format?: (v: number) => string; formatTick?: (v: number) => string; /** Axis values to label, in place of the automatic ones. */ ticks?: number[] }
export type BeeswarmCategory = { key: string; label: string; color?: string }
export type BeeswarmProps = {
  /** One entry per dot. Stable ids let dots flow between layouts. */
  data: BeeswarmItem[]
  /** The measures the x axis can show. */
  metrics: BeeswarmMetric[]
  /** Key of the metric on the x axis. */
  metric: string
  /** Legend entries and dot colours. Colours follow the category, never its rank. */
  categories: BeeswarmCategory[]
  /** Attribute key in groups to split the swarm into rows. */
  groupBy?: string | null
  /** Row order per attribute. Unlisted values follow in order of appearance. */
  groupOrder?: Record<string, string[]>
  /** Names the chart for assistive technology. */
  label: string
  /** Controlled selection in metric units. */
  brush?: [number, number] | null
  /** Initial selection when uncontrolled. */
  defaultBrush?: [number, number] | null
  /** Called while brushing and with null when cleared. Changing the metric clears it. */
  onBrushChange?: (range: [number, number] | null, selected: BeeswarmItem[]) => void
  /** Controlled hidden categories. */
  hiddenCategories?: string[]
  /** Initial hidden categories when uncontrolled. */
  defaultHiddenCategories?: string[]
  /** Called when a legend toggle is pressed. */
  onHiddenCategoriesChange?: (hidden: string[]) => void
  /** The live line above the plot. Receives the brushed items, or every shown item. */
  summarize?: (items: BeeswarmItem[], brushed: boolean) => string
  /** Plot height in pixels, shared by the rows. */
  height?: number
  /** Shown when every category is hidden. */
  emptyLabel?: string
  /** Extra class on the figure. */
  className?: string
  /** The live line above the plot. Turn it off when the surrounding card states the same thing. */
  showSummary?: boolean
}

const PAD = 14
const AXIS = 30
const MAX_R = 5.5
const MIN_R = 1.4
const WAVE_MS = Math.round((duration.considered + duration.spring) * 1000)
const palette = ['var(--series-1)', 'var(--tone-orchid)', 'var(--tone-amber)', 'var(--tone-teal)']
type Dot = { x: number; y: number; r: number; vx: number; vy: number; vr: number; tx: number; ty: number; tr: number; release: number }
type Place = { x: number; y: number; r: number; row: number; shown: boolean; cy: number }

/* The metric value as a pixel position along one row. */
function makeScale(kind: 'linear' | 'log', values: number[], width: number, chosen?: number[]) {
  const pos = kind === 'log' ? values.filter((v) => v > 0) : values
  const lo = pos.length ? Math.min(...pos) : 0, hi = pos.length ? Math.max(...pos) : 1
  const f = (v: number) => (kind === 'log' ? Math.log10(Math.max(v, lo || 1)) : v)
  const a = f(lo), b = f(hi)
  const span = b === a ? 1 : b - a
  const fwd = (v: number) => PAD + ((f(v) - a) / span) * Math.max(1, width - PAD * 2)
  const inv = (x: number) => { const t = a + ((x - PAD) / Math.max(1, width - PAD * 2)) * span; return kind === 'log' ? 10 ** t : t }
  const ticks = (): number[] => {
    if (chosen) return chosen.filter((t) => t >= lo && t <= hi)
    if (kind === 'log') {
      const out: number[] = []
      for (let e = Math.ceil(Math.log10(lo || 1)); e <= Math.floor(Math.log10(hi || 1)); e++) out.push(10 ** e)
      if (out.length >= 2) return out
    }
    return niceTicks(lo, hi, 5).filter((t) => t >= lo && t <= hi)
  }
  return { fwd, inv, ticks, lo, hi }
}

function layoutSwarm(items: BeeswarmItem[], metric: BeeswarmMetric, groupBy: string | null, groupOrder: Record<string, string[]> | undefined, hidden: string[], width: number, height: number) {
  const values = items.map((i) => i.values[metric.key]).filter((v) => Number.isFinite(v))
  const scale = makeScale(metric.scale ?? 'linear', values, width, metric.ticks)
  const rowOf = (i: BeeswarmItem) => (groupBy ? i.groups?.[groupBy] ?? 'Other' : '')
  const seen: string[] = []
  for (const i of items) if (!seen.includes(rowOf(i))) seen.push(rowOf(i))
  const preset = groupBy ? groupOrder?.[groupBy] ?? [] : []
  const rows = groupBy ? [...preset.filter((r) => seen.includes(r)), ...seen.filter((r) => !preset.includes(r))] : ['']
  const band = height / rows.length
  const shownItems = items.filter((i) => !hidden.includes(i.category))
  const byRow = rows.map((row) => shownItems.filter((i) => rowOf(i) === row))
  let radius = MAX_R
  for (; radius > MIN_R; radius -= 0.2) {
    const fits = byRow.every((list) => {
      const ys = pack(list.map((i) => scale.fwd(i.values[metric.key])), radius + 1)
      return ys.every((y) => Math.abs(y) + radius <= band / 2 - 2)
    })
    if (fits) break
  }
  radius = Math.max(MIN_R, radius)
  const places = new Map<string, Place>()
  rows.forEach((row, ri) => {
    const cy = band * ri + band / 2
    const list = byRow[ri]
    const ys = pack(list.map((i) => scale.fwd(i.values[metric.key])), radius + 1)
    list.forEach((i, k) => places.set(i.id, { x: scale.fwd(i.values[metric.key]), y: cy + ys[k], r: radius, row: ri, shown: true, cy }))
    items.filter((i) => rowOf(i) === row && hidden.includes(i.category)).forEach((i) => places.set(i.id, { x: scale.fwd(i.values[metric.key]), y: cy, r: 0, row: ri, shown: false, cy }))
  })
  return { places, rows, band, scale, radius }
}

/** Every item as a dot, packed so none overlap. Dots glide to their new place when the measure or the rows change, and a drag across the plot selects a range. */
export function Beeswarm({ data, metrics, metric, categories, groupBy = null, groupOrder, label, brush: brushProp, defaultBrush = null, onBrushChange, hiddenCategories, defaultHiddenCategories = [], onHiddenCategoriesChange, summarize, height = 340, emptyLabel = 'Every group is switched off', className, showSummary = true }: BeeswarmProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [wrap, width] = useWidth(560)
  const m = metrics.find((x) => x.key === metric) ?? metrics[0]
  const [brushState, setBrushState] = useState<[number, number] | null>(defaultBrush)
  const [hiddenState, setHiddenState] = useState<string[]>(defaultHiddenCategories)
  const brush = brushProp !== undefined ? brushProp : brushState
  const hidden = hiddenCategories ?? hiddenState
  const [hover, setHover] = useState<string | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [isolate, setIsolate] = useState<string | null>(null)
  const [prevMetric, setPrevMetric] = useState(metric)
  const sim = useRef(new Map<string, Dot>())
  const els = useRef(new Map<string, SVGCircleElement>())
  const raf = useRef(0)
  const anchor = useRef<string | null>(null)
  const dragFrom = useRef<number | null>(null)
  const dragged = useRef(false)

  const setBrush = (next: [number, number] | null, shown?: BeeswarmItem[]) => {
    if (brushProp === undefined) setBrushState(next)
    const list = next ? (shown ?? data).filter((i) => !hidden.includes(i.category) && i.values[m.key] >= next[0] && i.values[m.key] <= next[1]) : []
    onBrushChange?.(next, list)
  }
  if (prevMetric !== metric) { setPrevMetric(metric); if (brushProp === undefined && brushState) setBrushState(null) }

  const hiddenKey = hidden.join('|')
  const layout = useMemo(
    () => layoutSwarm(data, m, groupBy, groupOrder, hiddenKey ? hiddenKey.split('|') : [], width, height),
    [data, m, groupBy, groupOrder, hiddenKey, width, height],
  )
  const itemById = useMemo(() => new Map(data.map((i) => [i.id, i])), [data])
  const color = (key: string) => { const i = categories.findIndex((c) => c.key === key); return categories[i]?.color ?? palette[Math.max(0, i) % palette.length] }
  const catLabel = (key: string) => categories.find((c) => c.key === key)?.label ?? key
  const fmt = (v: number) => (m.format ?? ((n: number) => compact(n)))(v)
  const shown = data.filter((i) => !hidden.includes(i.category))
  const inBrush = (i: BeeswarmItem) => !!brush && i.values[m.key] >= brush[0] && i.values[m.key] <= brush[1]
  const brushed = brush ? shown.filter(inBrush) : []
  const summary = (summarize ?? ((list: BeeswarmItem[], b: boolean) => (b ? `${list.length} selected` : `${list.length} items`)))(brush ? brushed : shown, !!brush)

  /* ----- the spring that moves every dot ----- */
  useLayoutEffect(() => {
    const now = performance.now()
    const ids = [...layout.places.keys()]
    const ranked = ids.map((id) => [id, layout.places.get(id)!.x] as const).sort((a, b) => a[1] - b[1])
    const rank = new Map(ranked.map(([id], i) => [id, i]))
    for (const id of [...sim.current.keys()]) if (!layout.places.has(id)) sim.current.delete(id)
    for (const id of ids) {
      const t = layout.places.get(id)!
      let d = sim.current.get(id)
      if (!d) { d = { x: t.x, y: t.cy, r: 0, vx: 0, vy: 0, vr: 0, tx: t.x, ty: t.y, tr: t.r, release: 0 }; sim.current.set(id, d) }
      d.tx = t.x; d.ty = t.y; d.tr = t.r
      d.release = reduced ? 0 : now + ((rank.get(id) ?? 0) / Math.max(1, ids.length)) * WAVE_MS
    }
    const write = (id: string, d: Dot) => {
      const el = els.current.get(id)
      if (!el) return
      el.setAttribute('cx', d.x.toFixed(2)); el.setAttribute('cy', d.y.toFixed(2)); el.setAttribute('r', Math.max(0, d.r).toFixed(2))
    }
    if (reduced) { sim.current.forEach((d, id) => { d.x = d.tx; d.y = d.ty; d.r = d.tr; d.vx = d.vy = d.vr = 0; write(id, d) }); return }
    sim.current.forEach((d, id) => write(id, d))
    if (raf.current) return
    let last = performance.now()
    const K = 190, C = 2 * Math.sqrt(K) * 0.92
    const tick = (time: number) => {
      const dt = Math.min(0.033, (time - last) / 1000)
      last = time
      let busy = false
      sim.current.forEach((d, id) => {
        if (time < d.release) { busy = true; return }
        d.vx += (K * (d.tx - d.x) - C * d.vx) * dt; d.x += d.vx * dt
        d.vy += (K * (d.ty - d.y) - C * d.vy) * dt; d.y += d.vy * dt
        d.vr += (K * (d.tr - d.r) - C * d.vr) * dt; d.r += d.vr * dt
        const still = Math.abs(d.tx - d.x) + Math.abs(d.ty - d.y) + Math.abs(d.tr - d.r) < 0.02 && Math.abs(d.vx) + Math.abs(d.vy) + Math.abs(d.vr) < 0.05
        if (still) { d.x = d.tx; d.y = d.ty; d.r = d.tr } else busy = true
        write(id, d)
      })
      raf.current = busy ? requestAnimationFrame(tick) : 0
    }
    raf.current = requestAnimationFrame(tick)
  }, [layout, reduced])
  useEffect(() => () => { cancelAnimationFrame(raf.current); raf.current = 0 }, [])

  /* ----- interaction ----- */
  const nearest = (px: number, py: number) => {
    let best: string | null = null, bd = 24 * 24
    layout.places.forEach((p, id) => {
      if (!p.shown) return
      const d = (p.x - px) ** 2 + (p.y - py) ** 2
      if (d < bd) { bd = d; best = id }
    })
    return best
  }
  const local = (e: ReactPointerEvent<HTMLElement>) => { const b = e.currentTarget.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const }
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const [x, y] = local(e)
    dragFrom.current = x; dragged.current = false
    if (e.pointerType !== 'mouse') setHover(nearest(x, y))
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const [x, y] = local(e)
    if (dragFrom.current !== null && e.currentTarget.hasPointerCapture(e.pointerId)) {
      if (Math.abs(x - dragFrom.current) > 4) dragged.current = true
      if (dragged.current) {
        const a = layout.scale.inv(dragFrom.current), b = layout.scale.inv(clamp(x, PAD, width - PAD))
        setBrush([Math.min(a, b), Math.max(a, b)], shown)
        return
      }
    }
    if (e.pointerType === 'mouse') setHover(nearest(x, y))
  }
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (!dragged.current && brush && !nearest(...local(e))) setBrush(null)
    dragFrom.current = null
  }
  const rowIds = useMemo(() => {
    const rows: string[][] = layout.rows.map(() => [])
    layout.places.forEach((p, id) => { if (p.shown) rows[p.row].push(id) })
    rows.forEach((r) => r.sort((a, b) => layout.places.get(a)!.x - layout.places.get(b)!.x))
    return rows
  }, [layout])
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const key = e.key
    if (key === 'Escape') { setFocusId(null); setHover(null); anchor.current = null; if (brush) setBrush(null); return }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)) return
    e.preventDefault()
    const cur = focusId ? layout.places.get(focusId) : null
    const firstRow = rowIds.findIndex((r) => r.length)
    if (!cur || !focusId) { const id = rowIds[firstRow]?.[0]; if (id) setFocusId(id); return }
    const list = rowIds[cur.row] ?? []
    const at = list.indexOf(focusId)
    let next: string | undefined
    if (key === 'ArrowRight') next = list[Math.min(list.length - 1, at + 1)]
    else if (key === 'ArrowLeft') next = list[Math.max(0, at - 1)]
    else if (key === 'Home') next = list[0]
    else if (key === 'End') next = list[list.length - 1]
    else {
      const step = key === 'ArrowUp' ? -1 : 1
      let r = cur.row + step
      while (rowIds[r] && !rowIds[r].length) r += step
      const target = rowIds[r]
      if (target?.length) next = target.reduce((best, id) => (Math.abs(layout.places.get(id)!.x - cur.x) < Math.abs(layout.places.get(best)!.x - cur.x) ? id : best), target[0])
    }
    if (!next) return
    if (e.shiftKey && (key === 'ArrowLeft' || key === 'ArrowRight')) {
      anchor.current ??= focusId
      const a = itemById.get(anchor.current)?.values[m.key], b = itemById.get(next)?.values[m.key]
      if (a !== undefined && b !== undefined) setBrush([Math.min(a, b), Math.max(a, b)], shown)
    } else anchor.current = null
    setFocusId(next)
  }
  const toggle = (key: string) => {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key]
    if (hiddenCategories === undefined) setHiddenState(next)
    onHiddenCategoriesChange?.(next)
  }

  const active = hover ?? focusId
  const activeItem = active ? itemById.get(active) : undefined
  const activePlace = active ? layout.places.get(active) : undefined
  const ticks = layout.scale.ticks()
  const ticked = (t: number) => (m.formatTick ?? m.format ?? ((n: number) => compact(n)))(t)
  const liveText = activeItem && activePlace ? `${activeItem.label}, ${fmt(activeItem.values[m.key])}, ${catLabel(activeItem.category)}${groupBy ? `, ${layout.rows[activePlace.row]}` : ''}` : ''
  const sorted = useMemo(() => [...data].sort((a, b) => a.values[m.key] - b.values[m.key]), [data, m])
  const bx = brush ? [clamp(layout.scale.fwd(brush[0]), 0, width), clamp(layout.scale.fwd(brush[1]), 0, width)] : null
  const allHidden = shown.length === 0

  return (
    <figure className={cx(styles.figure, className)} data-house>
      {showSummary && <p className={styles.summary} role="status" aria-live="polite">{summary}</p>}
      <div ref={wrap} className={styles.plot} style={{ height: height + AXIS }}>
        <div className={styles.surface} role="group" tabIndex={0} aria-label={`${label}. ${shown.length} dots plotted by ${m.label}. Arrow keys step between dots. Shift with left or right arrow selects a range.`} onKeyDown={onKey}
          onFocus={(e) => { if (!focusId && e.currentTarget.matches(':focus-visible')) { const id = rowIds.find((r) => r.length)?.[0]; if (id) setFocusId(id) } }} onBlur={() => { setFocusId(null) }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={() => setHover(null)}>
          <svg className={styles.svg} width={width} height={height + AXIS} viewBox={`0 0 ${width} ${height + AXIS}`} aria-hidden="true">
            {ticks.map((t) => (
              <g key={t}>
                <line className={styles.grid} x1={layout.scale.fwd(t)} x2={layout.scale.fwd(t)} y1={0} y2={height} />
                <text className={styles.tick} x={layout.scale.fwd(t)} y={height + 20} textAnchor="middle">{ticked(t)}</text>
              </g>
            ))}
            <line className={styles.axis} x1={0} x2={width} y1={height} y2={height} />
            {groupBy && layout.rows.map((row, ri) => (
              <g key={row}>
                {ri > 0 && <line className={styles.rowLine} x1={0} x2={width} y1={layout.band * ri} y2={layout.band * ri} />}
                <text className={styles.rowLabel} x={width - PAD} y={layout.band * ri + 14} textAnchor="end">{row}</text>
              </g>
            ))}
            {bx && <rect className={styles.brush} x={Math.min(bx[0], bx[1])} y={0} width={Math.abs(bx[1] - bx[0])} height={height} />}
            {data.map((i) => {
              const dim = (!!brush && !inBrush(i)) || (!!isolate && i.category !== isolate)
              return <circle key={i.id} ref={(el) => { if (el) els.current.set(i.id, el); else els.current.delete(i.id) }} className={styles.dot} cx={0} cy={0} r={0} fill={color(i.category)} data-dim={dim || undefined} />
            })}
            {activePlace && activeItem && activePlace.shown && (
              <motion.circle className={styles.ring} fill="none" stroke={color(activeItem.category)} strokeWidth={2} initial={false}
                animate={{ cx: activePlace.x, cy: activePlace.y, r: activePlace.r + 3 }} transition={reduced ? transitions.instant : spring.snappy} />
            )}
          </svg>
          <AnimatePresence>
            {activeItem && activePlace?.shown && (
              <motion.div key="tip" className={styles.tip} role="presentation" initial={{ opacity: 0, filter: defocus(blur.soft), left: clamp(activePlace.x, 112, Math.max(112, width - 112)), top: activePlace.y - activePlace.r - 12 }} animate={{ opacity: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' }, left: clamp(activePlace.x, 112, Math.max(112, width - 112)), top: activePlace.y - activePlace.r - 12 }} exit={{ opacity: 0, filter: defocus(blur.exit) }} transition={reduced ? transitions.instant : { default: spring.snappy, filter: transitions.enter }}>
                <span className={styles.tipName}>{activeItem.label}</span>
                <span className={styles.tipMeta}>{fmt(activeItem.values[m.key])} {m.label} · {catLabel(activeItem.category)}{groupBy ? ` · ${layout.rows[activePlace.row]}` : ''}</span>
              </motion.div>
            )}
          </AnimatePresence>
          {allHidden && <p className={styles.empty}>{emptyLabel}</p>}
        </div>
      </div>
      <ul className={styles.legend} aria-label="Categories">
        {categories.map((c) => (
          <li key={c.key}>
            <button type="button" className={styles.key} aria-pressed={!hidden.includes(c.key)} onPointerEnter={() => setIsolate(c.key)} onPointerLeave={() => setIsolate(null)} onFocus={() => setIsolate(c.key)} onBlur={() => setIsolate(null)} onClick={() => toggle(c.key)}>
              <span className={styles.swatch} style={{ background: color(c.key) }} aria-hidden="true" />
              <span className={styles.keyName}>{c.label}</span>
              <span className={styles.count}>{data.filter((i) => i.category === c.key).length}</span>
            </button>
          </li>
        ))}
      </ul>
      <span className={styles.sr} role="status" aria-live="polite">{liveText}</span>
      <div className={styles.sr}><table>
        <caption>{label}</caption>
        <thead><tr><th scope="col">Name</th><th scope="col">Category</th>{metrics.map((x) => <th key={`${uid}-${x.key}`} scope="col">{x.label}</th>)}</tr></thead>
        <tbody>{sorted.map((i) => <tr key={i.id}><th scope="row">{i.label}</th><td>{catLabel(i.category)}</td>{metrics.map((x) => <td key={x.key}>{(x.format ?? ((n: number) => compact(n)))(i.values[x.key])}</td>)}</tr>)}</tbody>
      </table></div>
    </figure>
  )
}

/* ---------- sample support tickets ---------- */
const channels = [
  { key: 'email', label: 'Email', count: 150 },
  { key: 'chat', label: 'Chat', count: 90 },
  { key: 'phone', label: 'Phone', count: 60 },
]
const teamNames = ['Billing', 'Technical', 'Accounts', 'Onboarding']
const priorityNames = ['Urgent', 'High', 'Normal']

/** Three hundred sample support tickets with channel, team, priority, first reply, resolution time and messages. Deterministic. */
export function sampleCustomers(): BeeswarmItem[] {
  const r = seeded(29)
  const bell = () => (r() + r() + r() - 1.5) / 0.5
  const out: BeeswarmItem[] = []
  let n = 0
  for (const channel of channels) {
    for (let k = 0; k < channel.count; k++, n++) {
      const g = bell()
      const reply = channel.key === 'email' ? clamp(95 * Math.exp(g * 0.55), 20, 600) : channel.key === 'chat' ? clamp(6 * Math.exp(g * 0.55), 1, 30) : clamp(2.4 * Math.exp(g * 0.45), 0.6, 9)
      const hours = channel.key === 'email' ? clamp(14 * Math.exp(g * 0.45 + bell() * 0.25), 2, 60) : channel.key === 'chat' ? clamp(5 * Math.exp(g * 0.5 + bell() * 0.3), 0.5, 30) : clamp(8 * Math.exp(g * 0.45 + bell() * 0.3), 1, 40)
      out.push({
        id: `t${n + 1}`, label: `Ticket ${4800 + n}`, category: channel.key,
        values: { reply: Math.round(reply * 10) / 10, hours: Math.round(hours * 10) / 10, messages: Math.max(2, Math.round(7 + bell() * 2.6 + (channel.key === 'chat' ? 5 : 0))) },
        groups: { team: teamNames[Math.floor(r() * teamNames.length)]!, priority: priorityNames[Math.floor(r() * priorityNames.length)]! },
      })
    }
  }
  return out
}
const num = (v: number) => `${Math.round(v * 10) / 10}`
const minutes = (v: number) => (v >= 60 ? `${num(v / 60)} h` : `${num(v)} min`)
const ticketMetrics: BeeswarmMetric[] = [
  { key: 'reply', label: 'First reply', scale: 'log', format: minutes, formatTick: minutes, ticks: [1, 5, 15, 60, 240] },
  { key: 'hours', label: 'Resolution', scale: 'linear', format: (v) => `${num(v)} h`, formatTick: (v) => `${num(v)} h` },
  { key: 'messages', label: 'Messages', scale: 'linear', format: (v) => `${num(v)} messages`, formatTick: num },
]
/* Last week's medians, so the headline has something to be compared with. */
const lastWeek: Record<string, number> = { reply: 24, hours: 10.4, messages: 8 }
const ticketCategories: BeeswarmCategory[] = channels.map((p) => ({ key: p.key, label: p.label }))
const groupOrderPreset = { team: teamNames, priority: priorityNames }
const groupChoices = [{ value: 'all', label: 'One row' }, { value: 'team', label: 'Team' }, { value: 'priority', label: 'Priority' }]

export type SwarmPlotProps = {
  /** Plain items to plot instead of the sample tickets. Each has a name and one number per metric. */
  items?: Item[]
  /** Plot height in px. */
  height?: number
  /** Card title. */
  title?: string
  /** One quiet line under the title. */
  detail?: string
  /** Median of each metric in the previous period, by metric key. Gives the headline its change. */
  previousMedian?: Record<string, number>
  /** Which way is good news for the headline median. */
  goodDirection?: 'up' | 'down'
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid]! : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
}

/** Every item as a dot in a card: the headline is the median, a switch changes the measure, and a drag selects a range to read. */
export function SwarmPlot({ items, height = 300, title = 'Support tickets', detail = items ? undefined : 'This week, one dot per ticket', previousMedian = items ? undefined : lastWeek, goodDirection = 'down', loading = false }: SwarmPlotProps) {
  const custom = useMemo(() => {
    if (!items?.length) return null
    const keys = Object.keys(items[0]!.values)
    return {
      data: items.map((it) => ({ id: it.name, label: it.name, category: 'all', values: it.values })),
      metrics: keys.map((k): BeeswarmMetric => ({ key: k, label: k, scale: 'linear' })),
      categories: [{ key: 'all', label: title }],
    }
  }, [items, title])
  const tickets = useMemo(() => sampleCustomers(), [])
  const data = custom?.data ?? (items ? [] : tickets)
  const metrics = custom?.metrics ?? ticketMetrics
  const categories = custom?.categories ?? ticketCategories
  const [metric, setMetric] = useState(metrics[0]!.key)
  const [group, setGroup] = useState('all')
  const [brush, setBrush] = useState<[number, number] | null>(null)
  const [hidden, setHidden] = useState<string[]>([])
  const current = metrics.find((m) => m.key === metric) ?? metrics[0]!
  const shown = data.filter((i) => !hidden.includes(i.category))
  const picked = brush ? shown.filter((i) => i.values[current.key]! >= brush[0] && i.values[current.key]! <= brush[1]) : shown
  const empty = data.length === 0
  const format = current.format ?? ((v: number) => compact(v))
  const value = picked.length ? median(picked.map((i) => i.values[current.key]!)) : 0
  const compare = brush ? (shown.length ? median(shown.map((i) => i.values[current.key]!)) : undefined) : hidden.length ? undefined : previousMedian?.[current.key]
  const caption = brush
    ? `Median ${current.label.toLowerCase()} of ${picked.length} selected, compared with all ${shown.length}`
    : `Median ${current.label.toLowerCase()} of ${shown.length}${compare === undefined ? '' : ', compared with last week'}`

  return (
    <ChartCard
      title={title}
      detail={detail}
      actions={metrics.length > 1 && <SegmentedControl label="Measure" value={current.key} onValueChange={(v) => { setMetric(v); setBrush(null) }} options={metrics.map((m) => ({ value: m.key, label: m.label }))} />}
    >
      <ChartHeadline loading={loading} empty={empty} value={value} text={picked.length ? format(value) : 'None'} goodDirection={goodDirection} change={picked.length ? percentChange(value, compare) : null} caption={caption} />
      {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} shape="cells" height={height} message="Nothing to plot" /> : (
        <Beeswarm data={data} metrics={metrics} metric={current.key} categories={categories} groupBy={custom || group === 'all' ? null : group} groupOrder={groupOrderPreset} label={`${title} by ${current.label}`} height={height} showSummary={false} brush={brush} onBrushChange={setBrush} hiddenCategories={hidden} onHiddenCategoriesChange={setHidden} />
      )}
      {!custom && !empty && !loading && (
        <div className={styles.foot}>
          <span>{brush ? <button type="button" className={styles.clear} onClick={() => setBrush(null)}>Clear selection</button> : 'Drag across the dots to select'}</span>
          <SegmentedControl label="Split rows by" value={group} onValueChange={setGroup} options={groupChoices} />
        </div>
      )}
    </ChartCard>
  )
}

export { SwarmPlotDemo } from './swarm-plot-demo'
