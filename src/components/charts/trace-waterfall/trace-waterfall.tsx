'use client'
import { motion, useAnimationFrame, useMotionValue, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp as clampRange, cx } from '../../../utilities/cx'
import { FALLBACK_PATH, PARCEL_PATH, SERVICE_PATHS } from './trace-waterfall-art'
import styles from './trace-waterfall.module.css'
import { ChartFrame } from '../core/chart'

const clamp = (value: number, min = 0, max = 1) => clampRange(value, min, max)

/* ---------- types ---------- */

export interface TraceSpan {
  /** Stable id used for parents. */
  id: string
  /** Operation name drawn above its bar. */
  name: string
  /** Id of the service that ran the span. */
  service: string
  /** Id of the parent span. Leave out for the root. */
  parent?: string
  /** Start in milliseconds from the start of the trace. */
  start: number
  /** Length of the span in milliseconds. */
  ms: number
  /** True, or a short code such as "408", when the span failed. It is drawn as a marker on the bar. */
  error?: boolean | string
  /** Marks the span to highlight. Otherwise the span with the most time of its own is picked. */
  slow?: boolean
}

/** Kept for existing imports. */
export type Span = TraceSpan

export interface TraceService {
  /** Matches TraceSpan.service. */
  id: string
  /** Name drawn at the start of the lane. */
  label?: string
  /** SVG path data on a 24 by 24 viewBox, an image URL, or any ReactNode. */
  icon?: string | ReactNode
  /** Color for path data icons. */
  color?: string
  /** Replaces the hover tag text. */
  detail?: string
}

export interface TraceWaterfallProps {
  /** The spans of one trace. */
  spans?: TraceSpan[]
  /** Names and marks for the lanes. */
  services?: TraceService[]
  /** Name of the traced request in the header. Defaults to the root span name. */
  title?: string
  /** Words for the slow chip, the failure marker, and the summary line under the lanes. */
  labels?: { slow?: string; error?: string; spans?: string; services?: string }
  /** Multiplies the pace. 0 holds still. */
  speed?: number
  /** Holds the diagram still where it is. */
  paused?: boolean
  /** Color of the playhead, running spans, hand-off lines and the slow span. Defaults to the accent token. */
  accent?: string
  /** Hides the hand-off lines between lanes and the "after" line under each service name. */
  hideMap?: boolean
  /** Accessible description of the diagram. Built from the spans when left out. */
  label?: string
  /** Optional visible caption under the diagram. */
  caption?: ReactNode
  /** Extra class on the root figure. */
  className?: string
  /** Inline styles on the root figure. */
  style?: CSSProperties
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

const SAMPLE: TraceSpan[] = [
  { id: 'root', name: 'POST /parcel-intake', service: 'gate', start: 0, ms: 820 },
  { id: 'tag', name: 'tag.scan', service: 'scanner', parent: 'root', start: 16, ms: 46 },
  { id: 'route', name: 'route.plan', service: 'router', parent: 'root', start: 70, ms: 700 },
  { id: 'shelf', name: 'shelf.claim', service: 'shelves', parent: 'route', start: 108, ms: 118 },
  { id: 'look', name: 'manifest.lookup', service: 'manifest', parent: 'shelf', start: 122, ms: 62 },
  { id: 'cold', name: 'cold.reserve', service: 'coldroom', parent: 'route', start: 236, ms: 410 },
  { id: 'dock', name: 'dock.label', service: 'labeler', parent: 'route', start: 656, ms: 84, error: '408' },
]
const SAMPLE_SERVICES: TraceService[] = [
  { id: 'gate', label: 'Gatehouse' },
  { id: 'scanner', label: 'Tag scanner' },
  { id: 'router', label: 'Route planner' },
  { id: 'shelves', label: 'Shelf allocator' },
  { id: 'manifest', label: 'Manifest store' },
  { id: 'coldroom', label: 'Cold room' },
  { id: 'labeler', label: 'Dock labeler' },
]

/* ---------- timeline ---------- */

const CYCLE = 9.5
const START = 0.3
const SWEEP = 4.6
const EXIT = 8.1
const SETTLED = 6
const ease = (p: number) => (1 - Math.cos(Math.PI * clamp(p, 0, 1))) / 2
const blendAt = (t: number) => clamp((t - SWEEP) / 0.5, 0, 1)
const exitAt = (t: number) => clamp((t - EXIT) / 1.2, 0, 1)

/* ---------- derived structure ---------- */

interface Row {
  span: TraceSpan
  depth: number
  index: number
}

function buildRows(spans: TraceSpan[]): Row[] {
  const ids = new Set(spans.map((s) => s.id))
  const kids = new Map<string, TraceSpan[]>()
  const roots: TraceSpan[] = []
  for (const s of spans) {
    if (s.parent && ids.has(s.parent)) kids.set(s.parent, [...(kids.get(s.parent) ?? []), s])
    else roots.push(s)
  }
  const rows: Row[] = []
  const visit = (s: TraceSpan, depth: number) => {
    rows.push({ span: s, depth, index: rows.length })
    for (const k of [...(kids.get(s.id) ?? [])].sort((a, b) => a.start - b.start)) visit(k, depth + 1)
  }
  for (const r of roots.sort((a, b) => a.start - b.start)) visit(r, 0)
  return rows
}

interface Edge {
  parent: string
  child: string
  startMs: number
}

interface LaneItem {
  span: TraceSpan
  /** 0 for the first bar at a moment, higher when bars of one service overlap. */
  slot: number
}

interface Lane {
  id: string
  index: number
  first: number
  last: number
  /** Time the service spent on its own top level spans. */
  ms: number
  items: LaneItem[]
}

function buildLanes(rows: Row[]): Lane[] {
  const order: string[] = []
  for (const r of rows) if (!order.includes(r.span.service)) order.push(r.span.service)
  return order.map((id, index) => {
    const mine = rows.map((r) => r.span).filter((s) => s.service === id).sort((a, b) => a.start - b.start)
    const ends: number[] = []
    const items = mine.map((span) => {
      let slot = ends.findIndex((e) => e <= span.start)
      if (slot === -1) slot = ends.length
      ends[slot] = span.start + span.ms
      return { span, slot }
    })
    return {
      id,
      index,
      first: mine[0].start,
      last: Math.max(...mine.map((s) => s.start + s.ms)),
      ms: items.filter((i) => i.slot === 0).reduce((n, i) => n + i.span.ms, 0),
      items,
    }
  })
}

function ServiceIcon({ service }: { service: TraceService }) {
  const icon = service.icon
  if (icon === undefined) {
    return (
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={SERVICE_PATHS[service.id] ?? FALLBACK_PATH} />
      </svg>
    )
  }
  if (typeof icon !== 'string') return <>{icon}</>
  if (/^(https?:|\/|data:)/.test(icon)) return <img src={icon} alt="" width={14} height={14} />
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" style={service.color ? { color: service.color } : undefined}>
      <path d={icon} fill="currentColor" />
    </svg>
  )
}

/* ---------- pieces driven by the clock ---------- */

interface LinkProps {
  edge: Edge
  from: number
  to: number
  scale: number
  total: number
  head: MotionValue<number>
  clock: MotionValue<number>
  hot: boolean
}

/** A hand-off line dropped from the calling lane to the called lane at the moment of the call. */
function Link({ edge, from, to, scale, total, head, clock, hot }: LinkProps) {
  const down = to >= from
  const grow = useTransform(head, (h) => clamp((h - edge.startMs) / (total * 0.05)))
  const lit = useTransform(clock, (t) => (t < SWEEP ? 1 : 1 - blendAt(t) + (hot ? blendAt(t) : 0)) * (1 - exitAt(t)))
  const base = useTransform(clock, (t) => 1 - exitAt(t))
  const left = `${(edge.startMs / scale) * 100}%`
  return (
    <>
      <motion.span
        className={styles.link}
        style={{ left, top: `calc(${Math.min(from, to)} * var(--lane-h) + var(--bar-y))`, height: `calc(${Math.abs(to - from)} * var(--lane-h))`, scaleY: grow, originY: down ? 0 : 1 }}
      >
        <motion.span className={styles.linkBase} style={{ opacity: base }} />
        <motion.span className={styles.linkLit} style={{ opacity: lit }} />
      </motion.span>
      <motion.span className={styles.joint} style={{ left, top: `calc(${to} * var(--lane-h) + var(--bar-y))`, opacity: grow }} />
    </>
  )
}

interface BarProps {
  item: LaneItem
  total: number
  scale: number
  head: MotionValue<number>
  clock: MotionValue<number>
  slow: boolean
  errorWord: string
}

function SpanBar({ item, total, scale, head, clock, slow, errorWord }: BarProps) {
  const { span, slot } = item
  const end = span.start + span.ms
  const grow = useTransform(head, (h) => clamp((h - span.start) / span.ms))
  const labelOp = useTransform(head, (h) => clamp((h - span.start) / (total * 0.05)))
  const accentOp = useTransform([head, clock], ([h, t]: number[]) => {
    const p = (h - span.start) / span.ms
    if (p <= 0) return 0
    if (p < 1) return 1
    const settle = slow ? blendAt(t) * (1 - exitAt(t)) : 0
    return Math.max(settle, 1 - clamp((h - end) / (total * 0.04)))
  })
  const doneOp = useTransform(head, (h) => clamp((h - end) / (total * 0.03)))
  const failed = Boolean(span.error)
  const code = typeof span.error === 'string' ? span.error : errorWord
  const startAt = (span.start / scale) * 100
  const endAt = (end / scale) * 100
  const late = startAt > 55
  return (
    <>
      <motion.span className={styles.bar} data-slot={Math.min(slot, 2)} style={{ left: `${startAt}%`, width: `${(span.ms / scale) * 100}%`, scaleX: grow }}>
        <span className={styles.barBase} data-error={failed || undefined} />
        {failed ? null : <motion.span className={styles.barAccent} style={{ opacity: accentOp }} />}
      </motion.span>
      {slot === 0 ? (
        <motion.span className={styles.spanName} style={late ? { right: `${100 - endAt}%`, opacity: labelOp } : { left: `${startAt}%`, opacity: labelOp }}>
          {span.name}
        </motion.span>
      ) : null}
      {failed ? (
        <motion.span className={styles.marker} style={{ left: `${endAt}%`, opacity: doneOp }}>
          <span className={styles.markerDot} aria-hidden="true" />
          {code}
        </motion.span>
      ) : null}
    </>
  )
}

interface LaneRowProps {
  lane: Lane
  service: TraceService
  after: string | null
  scale: number
  total: number
  head: MotionValue<number>
  clock: MotionValue<number>
  hot: boolean
  tag: string | null
  slowId: string | undefined
  slowWord: string
  errorWord: string
  onHover: (on: boolean) => void
}

function LaneRow({ lane, service, after, scale, total, head, clock, hot, tag, slowId, slowWord, errorWord, onHover }: LaneRowProps) {
  const inAmount = useTransform(head, (h) => clamp((h - lane.first) / (total * 0.05)))
  const leaving = useTransform(clock, (t) => clamp((t - EXIT - lane.index * 0.1) / 0.35))
  const opacity = useTransform([inAmount, leaving], ([a, b]: number[]) => a * (1 - b))
  const x = useTransform([inAmount, leaving], ([a, b]: number[]) => (1 - a) * -10 + b * -10)
  const window = Math.max(total * 0.07, 30)
  const lit = useTransform([head, clock], ([hd, t]: number[]) => {
    const ramp = clamp((hd - lane.first) / (window * 0.4))
    const f = blendAt(t)
    return (ramp * (1 - f) + (hot ? 1 : 0) * f) * (1 - exitAt(t))
  })
  const doneOp = useTransform(head, (h) => clamp((h - lane.last) / (total * 0.03)))
  const hasSlow = lane.items.some((i) => i.span.id === slowId)
  const slowMs = lane.items.find((i) => i.span.id === slowId)?.span.ms ?? 0
  const slowChip = useTransform(clock, (t) => (hasSlow ? blendAt(t) : 0))
  const plain = useTransform([doneOp, slowChip], ([a, b]: number[]) => a * (1 - b))
  const chip = useTransform([doneOp, slowChip], ([a, b]: number[]) => a * b)
  return (
    <motion.li
      className={styles.lane}
      data-hot={hot || undefined}
      style={{ opacity, x }}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(true)}
      onPointerLeave={() => onHover(false)}
    >
      <span className={styles.who}>
        <span className={styles.circle}>
          <motion.span className={styles.circleLit} style={{ opacity: lit }} />
          <span className={styles.circleIcon}><ServiceIcon service={service} /></span>
        </span>
        <span className={styles.whoText}>
          <span className={styles.serviceName}>{service.label ?? service.id}</span>
          {after ? <span className={styles.after}>after {after}</span> : null}
        </span>
      </span>
      <span className={styles.track}>
        {lane.items.map((item) => (
          <SpanBar key={item.span.id} item={item} total={total} scale={scale} head={head} clock={clock} slow={item.span.id === slowId} errorWord={errorWord} />
        ))}
      </span>
      <span className={styles.time}>
        <motion.span className={styles.duration} style={{ opacity: plain }}>
          {lane.ms} ms
        </motion.span>
        {hasSlow ? (
          <motion.span className={styles.slow} style={{ opacity: chip }}>
            {slowWord} {slowMs} ms
          </motion.span>
        ) : null}
      </span>
      {tag ? <span className={styles.tag}>{tag}</span> : null}
    </motion.li>
  )
}

const niceStep = (raw: number) => {
  const pool = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000]
  return pool.find((n) => n >= raw) ?? pool[pool.length - 1]
}

/** An animated trace of one parcel intake: a lane for each service, a playhead that draws its spans in order, and hand-off lines that drop between lanes at each call. */
export function TraceWaterfall({
  spans = SAMPLE,
  services = SAMPLE_SERVICES,
  title,
  labels,
  speed = 1,
  paused = false,
  accent,
  hideMap = false,
  label,
  caption,
  className,
  style, loading = false,
}: TraceWaterfallProps) {
  const words = { slow: 'Slowest', error: 'Failed', spans: 'calls', services: 'stations', ...labels }
  const reduced = useReducedMotion()
  const rows = useMemo(() => buildRows(spans), [spans])
  const lanes = useMemo(() => buildLanes(rows), [rows])
  const total = Math.max(1, ...spans.map((s) => s.start + s.ms))
  const scale = total * 1.1
  const slowSpan = useMemo(() => {
    const flagged = spans.find((s) => s.slow)
    if (flagged) return flagged
    let best: TraceSpan | undefined
    let bestSelf = -1
    for (const s of spans) {
      const kids = spans.filter((k) => k.parent === s.id).reduce((n, k) => n + k.ms, 0)
      const self = s.ms - kids
      if (self > bestSelf) {
        bestSelf = self
        best = s
      }
    }
    return best
  }, [spans])

  const edges = useMemo(() => {
    const byId = new Map(spans.map((s) => [s.id, s]))
    const out: Edge[] = []
    for (const r of rows) {
      const parent = r.span.parent ? byId.get(r.span.parent) : undefined
      if (parent && parent.service !== r.span.service && !out.some((e) => e.child === r.span.service)) {
        out.push({ parent: parent.service, child: r.span.service, startMs: r.span.start })
      }
    }
    return out
  }, [rows, spans])
  const parentOf = useMemo(() => new Map(edges.map((e) => [e.child, e.parent])), [edges])
  const laneOf = useMemo(() => new Map(lanes.map((l) => [l.id, l.index])), [lanes])

  const info = (id: string): TraceService => services.find((s) => s.id === id) ?? { id }
  const nameOf = (id: string) => info(id).label ?? id
  const [hoverService, setHoverService] = useState<string | null>(null)

  const chain = (id: string | null | undefined) => {
    const out = new Set<string>()
    let at = id ?? undefined
    while (at && !out.has(at)) {
      out.add(at)
      at = parentOf.get(at)
    }
    return out
  }
  const hot = new Set([...chain(slowSpan?.service), ...chain(hoverService)])

  const clock = useMotionValue(SETTLED)
  const rate = useRef(paused || reduced ? 0 : 1)
  const hover = useRef(false)
  const visible = useRef(true)
  const figure = useRef<HTMLElement>(null)
  useEffect(() => {
    hover.current = hoverService !== null
  }, [hoverService])
  useEffect(() => {
    if (reduced) clock.set(SETTLED)
  }, [reduced, clock])
  useEffect(() => {
    const node = figure.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  useAnimationFrame((_, delta) => {
    if (reduced || !visible.current) return
    const dt = Math.min(delta, 64)
    const goal = paused || speed === 0 ? 0 : speed * (hover.current ? 0.5 : 1)
    rate.current += (goal - rate.current) * (1 - Math.exp(-dt / 140))
    if (Math.abs(goal - rate.current) < 0.002) rate.current = goal
    if (rate.current === 0) return
    clock.set((clock.get() + (dt / 1000) * rate.current) % CYCLE)
  })

  const head = useTransform(clock, (t) => total * ease((t - START) / (SWEEP - START)))
  const headPercent = useTransform(head, (h) => `${(h / scale) * 100}%`)
  const headOpacity = useTransform(clock, (t) => (t < START ? 0 : 1 - clamp((t - SWEEP) / 0.4)))
  const count = useTransform(head, (h) => `${Math.round(h)} ms`)

  const step = niceStep(total / 4)
  const ticks: number[] = []
  for (let v = 0; v <= total; v += step) ticks.push(v)

  const rootName = rows[0]?.span.name ?? ''
  const failedSpan = spans.find((s) => s.error)
  const description =
    label ??
    `Trace of ${title ?? rootName} across ${lanes.length} ${words.services}, ${total} ms in total.` +
      (slowSpan ? ` The slowest span is ${slowSpan.name}, ${slowSpan.ms} ms.` : '') +
      (failedSpan ? ` ${failedSpan.name} failed${typeof failedSpan.error === 'string' ? ` with ${failedSpan.error}` : ''}.` : '')

  const tagFor = (id: string) => {
    const mine = spans.filter((s) => s.service === id)
    const ms = mine.reduce((n, s) => n + s.ms, 0)
    return info(id).detail ?? `${nameOf(id)}: ${mine.length} span${mine.length === 1 ? '' : 's'}, ${ms} ms`
  }

  return (
    <ChartFrame loading={loading} shape="rows"><figure
      ref={figure}
      data-house=""
      className={cx(styles.root, className)}
      style={{ ...(accent ? ({ '--trace-accent': accent } as CSSProperties) : null), ...style }}
    >
      <div className={styles.panel}>
        <div className={styles.head}>
          <svg className={styles.headIcon} viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d={PARCEL_PATH} />
          </svg>
          <span className={styles.title}>{title ?? rootName}</span>
          <motion.span className={styles.total}>{count}</motion.span>
        </div>
        <div className={styles.body} role="img" aria-label={description}>
          <div className={styles.chart}>
            <div className={styles.plane} aria-hidden="true">
              {ticks.map((v) => (
                <span key={v} className={styles.grid} style={{ left: `${(v / scale) * 100}%` }} />
              ))}
              {hideMap
                ? null
                : edges.map((e) => {
                    const from = laneOf.get(e.parent)
                    const to = laneOf.get(e.child)
                    if (from === undefined || to === undefined) return null
                    return <Link key={e.child} edge={e} from={from} to={to} scale={scale} total={total} head={head} clock={clock} hot={hot.has(e.child)} />
                  })}
              <motion.span className={styles.playhead} style={{ left: headPercent, opacity: headOpacity }} />
            </div>
            <ul className={styles.list}>
              {lanes.map((lane) => {
                const caller = parentOf.get(lane.id)
                return (
                  <LaneRow
                    key={lane.id}
                    lane={lane}
                    service={info(lane.id)}
                    after={!hideMap && caller ? nameOf(caller) : null}
                    scale={scale}
                    total={total}
                    head={head}
                    clock={clock}
                    hot={hot.has(lane.id)}
                    tag={hoverService === lane.id ? tagFor(lane.id) : null}
                    slowId={slowSpan?.id}
                    slowWord={words.slow}
                    errorWord={words.error}
                    onHover={(on) => setHoverService(on ? lane.id : null)}
                  />
                )
              })}
            </ul>
            <div className={styles.axis} aria-hidden="true">
              <span />
              <span className={styles.axisTrack}>
                {ticks.map((v) => (
                  <span key={v} className={styles.tick} style={{ left: `${(v / scale) * 100}%` }}>
                    {v === 0 ? '0' : `${v} ms`}
                  </span>
                ))}
              </span>
              <span />
            </div>
          </div>
          <p className={styles.summary} aria-hidden="true">
            {lanes.length} {words.services} took {spans.length} {words.spans} to clear this parcel.
            {failedSpan ? ` ${failedSpan.name} did not finish.` : ''}
          </p>
        </div>
      </div>
      {caption ? <figcaption className={styles.caption}>{caption}</figcaption> : null}
    </figure></ChartFrame>
  )
}

/** Same component under the reference name. */
export const ObservabilityTrace = TraceWaterfall
