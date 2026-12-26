'use client'
import { motion, useAnimationFrame, useMotionValue, useTransform, type MotionValue } from 'motion/react'
import { Activity, CreditCard, Database, Globe, Mail, Package, Server, ShieldCheck, ShoppingCart } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp as clampRange, cx } from '../../../utilities/cx'
import styles from './trace-waterfall.module.css'

const clamp = (value: number, min = 0, max = 1) => clampRange(value, min, max)

/* ---------- types ---------- */

export interface TraceSpan {
  /** Stable id used for parents. */
  id: string
  /** Operation name drawn in the waterfall. */
  name: string
  /** Id of the service that ran the span. */
  service: string
  /** Id of the parent span. Leave out for the root. */
  parent?: string
  /** Start in milliseconds from the start of the trace. */
  start: number
  /** Length of the span in milliseconds. */
  ms: number
  /** True, or a short badge text such as "503", when the span failed. */
  error?: boolean | string
  /** Marks the span to highlight. Otherwise the span with the most time of its own is picked. */
  slow?: boolean
}

/** Kept for existing imports. */
export type Span = TraceSpan

export interface TraceService {
  /** Matches TraceSpan.service. */
  id: string
  /** Name drawn under the node. */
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
  /** Names and marks for the service map. */
  services?: TraceService[]
  /** Name of the traced request in the header. Defaults to the root span name. */
  title?: string
  /** Words for the slow chip, the error badge and the header counts. */
  labels?: { slow?: string; error?: string; spans?: string; services?: string }
  /** Multiplies the pace. 0 holds still. */
  speed?: number
  /** Holds the diagram still where it is. */
  paused?: boolean
  /** Color of the playhead, running spans, packets and the slow span. Defaults to the accent token. */
  accent?: string
  /** Hides the service map and gives the waterfall the full width. */
  hideMap?: boolean
  /** Accessible description of the diagram. Built from the spans when left out. */
  label?: string
  /** Optional visible caption under the diagram. */
  caption?: ReactNode
  /** Extra class on the root figure. */
  className?: string
  /** Inline styles on the root figure. */
  style?: CSSProperties
}

const SAMPLE: TraceSpan[] = [
  { id: 'root', name: 'GET /checkout', service: 'gateway', start: 0, ms: 842 },
  { id: 'auth', name: 'auth.verify', service: 'auth', parent: 'root', start: 24, ms: 46 },
  { id: 'order', name: 'checkout.create', service: 'checkout', parent: 'root', start: 60, ms: 762 },
  { id: 'stock', name: 'inventory.reserve', service: 'inventory', parent: 'order', start: 110, ms: 108 },
  { id: 'query', name: 'SELECT stock', service: 'postgres', parent: 'stock', start: 124, ms: 64 },
  { id: 'charge', name: 'payments.charge', service: 'payments', parent: 'order', start: 202, ms: 520 },
  { id: 'email', name: 'email.send', service: 'email', parent: 'order', start: 736, ms: 78, error: '503' },
]
const SAMPLE_SERVICES: TraceService[] = [
  { id: 'gateway', label: 'Gateway' },
  { id: 'auth', label: 'Auth' },
  { id: 'checkout', label: 'Checkout' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'postgres', label: 'Postgres' },
  { id: 'payments', label: 'Payments' },
  { id: 'email', label: 'Email' },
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

const GAP = 55
const PAD_X = 37
const PAD_Y = 38
const NODE = 26

function layoutMap(ids: string[], edges: Edge[]) {
  const parentOf = new Map(edges.map((e) => [e.child, e.parent]))
  const kids = new Map<string, string[]>()
  for (const e of edges) kids.set(e.parent, [...(kids.get(e.parent) ?? []), e.child])
  const pos = new Map<string, { x: number; y: number }>()
  let slot = 0
  let deepest = 0
  const place = (id: string, depth: number): number => {
    deepest = Math.max(deepest, depth)
    const children = kids.get(id) ?? []
    let y: number
    if (children.length === 0) {
      y = slot * 56
      slot += 1
    } else {
      const ys = children.map((c) => place(c, depth + 1))
      y = (ys[0] + ys[ys.length - 1]) / 2
    }
    pos.set(id, { x: depth * GAP + PAD_X, y: y + PAD_Y })
    return y
  }
  for (const id of ids) if (!parentOf.has(id)) place(id, 0)
  return { pos, parentOf, w: deepest * GAP + PAD_X * 2, h: Math.max(slot - 1, 0) * 56 + PAD_Y + 62 }
}

const ICONS: { [id: string]: ReactNode } = {
  gateway: <Globe size={14} aria-hidden="true" />,
  auth: <ShieldCheck size={14} aria-hidden="true" />,
  checkout: <ShoppingCart size={14} aria-hidden="true" />,
  inventory: <Package size={14} aria-hidden="true" />,
  postgres: <Database size={14} aria-hidden="true" />,
  payments: <CreditCard size={14} aria-hidden="true" />,
  email: <Mail size={14} aria-hidden="true" />,
}

function ServiceIcon({ service }: { service: TraceService }) {
  const icon = service.icon
  if (icon === undefined) return <>{ICONS[service.id] ?? <Server size={14} aria-hidden="true" />}</>
  if (typeof icon !== 'string') return <>{icon}</>
  if (/^(https?:|\/|data:)/.test(icon)) return <img src={icon} alt="" width={14} height={14} />
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" style={service.color ? { color: service.color } : undefined}>
      <path d={icon} fill="currentColor" />
    </svg>
  )
}

const cubic = (a: number, b: number, c: number, d: number, s: number) => (1 - s) ** 3 * a + 3 * (1 - s) ** 2 * s * b + 3 * (1 - s) * s * s * c + s ** 3 * d

/* ---------- pieces driven by the clock ---------- */

function EdgeLine({ from, to, startMs, window, head, clock, hot }: { from: { x: number; y: number }; to: { x: number; y: number }; startMs: number; window: number; head: MotionValue<number>; clock: MotionValue<number>; hot: boolean }) {
  const x0 = from.x + NODE / 2
  const x1 = to.x - NODE / 2
  const mid = (x0 + x1) / 2
  const d = `M${x0} ${from.y} C${mid} ${from.y} ${mid} ${to.y} ${x1} ${to.y}`
  const progress = useTransform(head, (h) => clamp((h - (startMs - window)) / window))
  const accent = useTransform(clock, (t) => (t < SWEEP ? 1 : (1 - blendAt(t)) + (hot ? blendAt(t) : 0)) * (1 - exitAt(t)))
  const neutral = useTransform(clock, (t) => 1 - exitAt(t))
  const px = useTransform(progress, (p) => cubic(x0, mid, mid, x1, p))
  const py = useTransform(progress, (p) => cubic(from.y, from.y, to.y, to.y, p))
  const packet = useTransform(progress, (p) => (p > 0 && p < 1 ? 1 : 0))
  return (
    <g>
      <path className={styles.edge} d={d} />
      <motion.path className={styles.edgeDrawn} d={d} style={{ pathLength: progress, opacity: neutral }} />
      <motion.path className={styles.edgeLit} d={d} style={{ pathLength: progress, opacity: accent }} />
      <motion.circle className={styles.packet} r={3} cx={px} cy={py} style={{ opacity: packet }} />
    </g>
  )
}

function ServiceNode({ service, at, w, h, firstStart, window, head, clock, hot, error, tag, onHover }: { service: TraceService; at: { x: number; y: number }; w: number; h: number; firstStart: number; window: number; head: MotionValue<number>; clock: MotionValue<number>; hot: boolean; error: boolean; tag: string | null; onHover: (on: boolean) => void }) {
  const lit = useTransform([head, clock], ([hd, t]: number[]) => {
    const ramp = clamp((hd - firstStart) / (window * 0.4))
    const f = blendAt(t)
    return (ramp * (1 - f) + (hot ? 1 : 0) * f) * (1 - exitAt(t))
  })
  const dot = useTransform([head, clock], ([hd, t]: number[]) => (hd >= firstStart ? 1 : 0) * (1 - exitAt(t)))
  return (
    <div
      className={styles.service}
      style={{ left: `${(at.x / w) * 100}%`, top: `${(at.y / h) * 100}%` }}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(true)}
      onPointerLeave={() => onHover(false)}
    >
      <span className={styles.circle}>
        <motion.span className={styles.circleLit} style={{ opacity: lit }} />
        <span className={styles.circleIcon}><ServiceIcon service={service} /></span>
        {error ? <motion.span className={styles.errorDot} style={{ opacity: dot }} /> : null}
      </span>
      <span className={styles.serviceName}>{service.label ?? service.id}</span>
      {tag ? <span className={styles.tag}>{tag}</span> : null}
    </div>
  )
}

interface RowProps {
  row: Row
  total: number
  scale: number
  head: MotionValue<number>
  clock: MotionValue<number>
  slow: boolean
  hot: boolean
  slowWord: string
  errorWord: string
  onHover: (on: boolean) => void
}

function WaterfallRow({ row, total, scale, head, clock, slow, hot, slowWord, errorWord, onHover }: RowProps) {
  const { span, depth, index } = row
  const end = span.start + span.ms
  const inAmount = useTransform(head, (h) => clamp((h - span.start) / (total * 0.05)))
  const leaving = useTransform(clock, (t) => clamp((t - EXIT - index * 0.1) / 0.35))
  const opacity = useTransform([inAmount, leaving], ([a, b]: number[]) => a * (1 - b))
  const x = useTransform([inAmount, leaving], ([a, b]: number[]) => (1 - a) * -10 + b * -10)
  const grow = useTransform(head, (h) => clamp((h - span.start) / span.ms))
  const accentOp = useTransform([head, clock], ([h, t]: number[]) => {
    const p = (h - span.start) / span.ms
    if (p <= 0) return 0
    if (p < 1) return 1
    const settle = slow ? blendAt(t) * (1 - exitAt(t)) : 0
    return Math.max(settle, 1 - clamp((h - end) / (total * 0.04)))
  })
  const doneOp = useTransform(head, (h) => clamp((h - end) / (total * 0.03)))
  const slowChip = useTransform(clock, (t) => (slow ? blendAt(t) : 0))
  const plain = useTransform([doneOp, slowChip], ([a, b]: number[]) => a * (1 - b))
  const chip = useTransform([doneOp, slowChip], ([a, b]: number[]) => a * b)
  const failed = Boolean(span.error)
  const badge = typeof span.error === 'string' ? span.error : errorWord
  const left = `${(span.start / scale) * 100}%`
  const after = `calc(${(end / scale) * 100}% + var(--space-2))`
  return (
    <motion.li
      className={styles.row}
      data-hot={hot || undefined}
      style={{ opacity, x }}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(true)}
      onPointerLeave={() => onHover(false)}
    >
      <span className={styles.name} style={{ paddingInlineStart: `calc(${depth} * var(--space-4))` }}>
        <span className={styles.elbow} data-root={depth === 0 || undefined} aria-hidden="true" />
        <span className={styles.nameText}>{span.name}</span>
      </span>
      <span className={styles.track}>
        <motion.span className={styles.bar} style={{ left, width: `${(span.ms / scale) * 100}%`, scaleX: grow }}>
          <span className={styles.barBase} data-error={failed || undefined} />
          {failed ? null : <motion.span className={styles.barAccent} style={{ opacity: accentOp }} />}
        </motion.span>
        {failed ? (
          <motion.span className={styles.badge} style={{ left: after, opacity: doneOp }}>
            <span className={styles.badgeDot} aria-hidden="true" />
            {badge}
          </motion.span>
        ) : (
          <>
            <motion.span className={styles.duration} style={{ left: after, opacity: plain }}>
              {span.ms} ms
            </motion.span>
            {slow ? (
              <motion.span className={styles.slow} style={{ left: after, opacity: chip }}>
                {slowWord} {span.ms} ms
              </motion.span>
            ) : null}
          </>
        )}
      </span>
    </motion.li>
  )
}

const niceStep = (raw: number) => {
  const pool = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000]
  return pool.find((n) => n >= raw) ?? pool[pool.length - 1]
}

/** An animated distributed trace: a playhead builds the waterfall span by span while a service map lights up. */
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
  style,
}: TraceWaterfallProps) {
  const words = { slow: 'Slow', error: 'Error', spans: 'spans', services: 'services', ...labels }
  const reduced = useReducedMotion()
  const rows = useMemo(() => buildRows(spans), [spans])
  const total = Math.max(1, ...spans.map((s) => s.start + s.ms))
  const scale = total * 1.34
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

  const model = useMemo(() => {
    const byId = new Map(spans.map((s) => [s.id, s]))
    const ids: string[] = []
    for (const r of rows) if (!ids.includes(r.span.service)) ids.push(r.span.service)
    const edges: Edge[] = []
    for (const r of rows) {
      const parent = r.span.parent ? byId.get(r.span.parent) : undefined
      if (parent && parent.service !== r.span.service && !edges.some((e) => e.child === r.span.service)) {
        edges.push({ parent: parent.service, child: r.span.service, startMs: r.span.start })
      }
    }
    const first = new Map<string, number>()
    for (const r of rows) first.set(r.span.service, Math.min(first.get(r.span.service) ?? Infinity, r.span.start))
    return { ids, edges, first, map: layoutMap(ids, edges) }
  }, [rows, spans])

  const info = (id: string): TraceService => services.find((s) => s.id === id) ?? { id }
  const [hoverSpan, setHoverSpan] = useState<string | null>(null)
  const [hoverService, setHoverService] = useState<string | null>(null)
  const hoveredId = hoverSpan ? (spans.find((s) => s.id === hoverSpan)?.service ?? null) : hoverService

  const chain = (id: string | null | undefined) => {
    const out = new Set<string>()
    let at = id ?? undefined
    while (at && !out.has(at)) {
      out.add(at)
      at = model.map.parentOf.get(at)
    }
    return out
  }
  const hot = new Set([...chain(slowSpan?.service), ...chain(hoveredId)])

  const startClock = SETTLED
  const clock = useMotionValue(startClock)
  const rate = useRef(paused || reduced ? 0 : 1)
  const hover = useRef(false)
  const visible = useRef(true)
  const figure = useRef<HTMLElement>(null)
  useEffect(() => {
    hover.current = hoveredId !== null
  }, [hoveredId])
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
  const window = Math.max(total * 0.07, 30)

  const step = niceStep(total / 4)
  const ticks: number[] = []
  for (let v = 0; v <= total; v += step) ticks.push(v)

  const rootName = rows[0]?.span.name ?? ''
  const failedSpan = spans.find((s) => s.error)
  const description =
    label ??
    `Trace of ${title ?? rootName} across ${model.ids.length} ${words.services}, ${total} ms in total.` +
      (slowSpan ? ` The slow span is ${slowSpan.name}, ${slowSpan.ms} ms.` : '') +
      (failedSpan ? ` ${failedSpan.name} failed${typeof failedSpan.error === 'string' ? ` with ${failedSpan.error}` : ''}.` : '')

  const tagFor = (id: string) => {
    const mine = spans.filter((s) => s.service === id)
    const ms = mine.reduce((n, s) => n + s.ms, 0)
    return info(id).detail ?? `${info(id).label ?? id}, ${mine.length} span${mine.length === 1 ? '' : 's'}, ${ms} ms`
  }
  const errorServices = new Set(spans.filter((s) => s.error).map((s) => s.service))

  return (
    <figure
      ref={figure}
      className={cx(styles.root, className)}
      style={{ ...(accent ? ({ '--trace-accent': accent } as CSSProperties) : null), ...style }}
    >
      <div className={styles.card}>
        <div className={styles.head}>
          <Activity size={14} className={styles.headIcon} aria-hidden="true" />
          <span className={styles.title}>{title ?? rootName}</span>
          <span className={styles.counts}>
            {spans.length} {words.spans}, {model.ids.length} {words.services}
          </span>
          <motion.span className={styles.total}>{count}</motion.span>
        </div>
        <div className={styles.body} role="img" aria-label={description}>
          <div className={styles.waterfall}>
            <div className={styles.axis} aria-hidden="true">
              <span />
              <span className={styles.axisTrack}>
                {ticks.map((v) => (
                  <span key={v} className={styles.tick} style={{ left: `${(v / scale) * 100}%` }}>
                    {v === 0 ? '0' : `${v} ms`}
                  </span>
                ))}
              </span>
            </div>
            <div className={styles.rows}>
              <div className={styles.plane} aria-hidden="true">
                {ticks.map((v) => (
                  <span key={v} className={styles.grid} style={{ left: `${(v / scale) * 100}%` }} />
                ))}
                <motion.span className={styles.playhead} style={{ left: headPercent, opacity: headOpacity }} />
              </div>
              <ul className={styles.list}>
                {rows.map((row) => (
                  <WaterfallRow
                    key={row.span.id}
                    row={row}
                    total={total}
                    scale={scale}
                    head={head}
                    clock={clock}
                    slow={row.span.id === slowSpan?.id}
                    hot={hoverSpan === row.span.id || (hoveredId !== null && row.span.service === hoveredId)}
                    slowWord={words.slow}
                    errorWord={words.error}
                    onHover={(on) => setHoverSpan(on ? row.span.id : null)}
                  />
                ))}
              </ul>
            </div>
          </div>
          {hideMap ? null : (
            <div className={styles.mapWrap}>
              <div className={styles.map} style={{ width: model.map.w, aspectRatio: `${model.map.w} / ${model.map.h}` }}>
                <svg className={styles.mapSvg} viewBox={`0 0 ${model.map.w} ${model.map.h}`} aria-hidden="true">
                  {model.edges.map((e) => {
                    const a = model.map.pos.get(e.parent)
                    const b = model.map.pos.get(e.child)
                    if (!a || !b) return null
                    return <EdgeLine key={e.child} from={a} to={b} startMs={e.startMs} window={window} head={head} clock={clock} hot={hot.has(e.child)} />
                  })}
                </svg>
                {model.ids.map((id) => {
                  const at = model.map.pos.get(id)
                  if (!at) return null
                  return (
                    <ServiceNode
                      key={id}
                      service={info(id)}
                      at={at}
                      w={model.map.w}
                      h={model.map.h}
                      firstStart={model.first.get(id) ?? 0}
                      window={window}
                      head={head}
                      clock={clock}
                      hot={hot.has(id)}
                      error={errorServices.has(id)}
                      tag={hoveredId === id ? tagFor(id) : null}
                      onHover={(on) => setHoverService(on ? id : null)}
                    />
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
      {caption ? <figcaption className={styles.caption}>{caption}</figcaption> : null}
    </figure>
  )
}

/** Same component under the reference name. */
export const ObservabilityTrace = TraceWaterfall
