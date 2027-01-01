'use client'
import { Box, Database, FileText, Globe, KeyRound, Mail, Percent, Receipt, RotateCcw, Webhook, XCircle } from 'lucide-react'
import { animate, motion, useInView, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { ChartState, chartStyles, DataTable, useWidth } from '../core/chart'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import styles from './trace-waterfall.module.css'

/* ---------- types ---------- */

export interface TraceSpan {
  /** Stable id used for parents. */
  id: string
  /** Operation name. */
  name: string
  /** Id of the service that ran the span. */
  service: string
  /** Id of the parent span. Leave out for the root. */
  parent?: string
  /** Start in milliseconds from the start of the trace. */
  start: number
  /** Length of the span in milliseconds. */
  ms: number
  /** True, or a short code such as "408", when the span failed. */
  error?: boolean | string
  /** Marks the span to highlight. Otherwise the span with the most time of its own is picked. */
  slow?: boolean
}

/** Kept for existing imports. */
export type Span = TraceSpan

export interface TraceService {
  /** Matches TraceSpan.service. */
  id: string
  /** Name shown in the service map and beside its spans. */
  label?: string
  /** SVG path data on a 24 by 24 viewBox, an image URL, or any ReactNode. */
  icon?: string | ReactNode
  /** Color for path data icons. */
  color?: string
  /** Replaces the line read out for the service on its map node. */
  detail?: string
}

export interface TraceWaterfallProps {
  /** The spans of one trace. */
  spans?: TraceSpan[]
  /** Names and marks for the services. */
  services?: TraceService[]
  /** Name of the traced request. Defaults to the root span name. */
  title?: string
  /** The usual duration of this request in milliseconds. Gives the headline its change. */
  typical?: number
  /** Words for the slow and failed spans and the line under the title. */
  labels?: { slow?: string; error?: string; spans?: string; services?: string }
  /** Multiplies the pace of the sweep. 0 holds still. */
  speed?: number
  /** Holds the sweep where it is. */
  paused?: boolean
  /** Repeats the sweep. By default it plays once, rests on the finished trace and can be replayed. */
  loop?: boolean
  /** Color of the playhead, the highlighted path and the slow span. Defaults to the accent token. */
  accent?: string
  /** Hides the service map under the spans. */
  hideMap?: boolean
  /** Accessible description of the trace. Built from the spans when left out. */
  label?: string
  /** Optional visible caption under the chart. */
  caption?: ReactNode
  /** Extra class on the card. */
  className?: string
  /** Inline styles around the card. */
  style?: CSSProperties
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

const SAMPLE: TraceSpan[] = [
  { id: 'root', name: 'POST /api/invoices', service: 'gateway', start: 0, ms: 820 },
  { id: 'auth', name: 'session.check', service: 'auth', parent: 'root', start: 14, ms: 48 },
  { id: 'create', name: 'invoice.create', service: 'billing', parent: 'root', start: 70, ms: 724 },
  { id: 'tax', name: 'tax.calculate', service: 'tax', parent: 'create', start: 104, ms: 124 },
  { id: 'rates', name: 'rates.query', service: 'database', parent: 'tax', start: 120, ms: 64 },
  { id: 'pdf', name: 'pdf.render', service: 'documents', parent: 'create', start: 238, ms: 408 },
  { id: 'hook', name: 'webhook.send', service: 'webhooks', parent: 'create', start: 654, ms: 126, error: '504' },
]
const SAMPLE_SERVICES: TraceService[] = [
  { id: 'gateway', label: 'Gateway' },
  { id: 'auth', label: 'Auth' },
  { id: 'billing', label: 'Billing' },
  { id: 'tax', label: 'Tax' },
  { id: 'database', label: 'Database' },
  { id: 'documents', label: 'PDF' },
  { id: 'webhooks', label: 'Webhooks' },
]

const SWEEP = duration.deliberate * 6
const ICONS = [[/gate|api|edge/i, Globe], [/auth|session/i, KeyRound], [/bill|invoice|pay/i, Receipt], [/tax/i, Percent], [/data|db|store/i, Database], [/doc|pdf|render/i, FileText], [/hook/i, Webhook], [/mail|email/i, Mail]] as const

function ServiceIcon({ service }: { service: TraceService }) {
  const icon = service.icon
  if (icon === undefined) {
    const Icon = ICONS.find(([pattern]) => pattern.test(service.id))?.[1] ?? Box
    return <Icon size={iconSize.md} aria-hidden="true" />
  }
  if (typeof icon !== 'string') return <>{icon}</>
  if (/^(https?:|\/|data:)/.test(icon)) return <img src={icon} alt="" width={iconSize.md} height={iconSize.md} />
  return (
    <svg viewBox="0 0 24 24" width={iconSize.md} height={iconSize.md} aria-hidden="true" style={service.color ? { color: service.color } : undefined}>
      <path d={icon} fill="currentColor" />
    </svg>
  )
}

interface Row {
  span: TraceSpan
  depth: number
}

/** Spans in call order: each parent followed by its children, earliest first. */
function buildRows(spans: TraceSpan[]): Row[] {
  const ids = new Set(spans.map((s) => s.id))
  const rows: Row[] = []
  const visit = (span: TraceSpan, depth: number) => {
    rows.push({ span, depth })
    for (const child of spans.filter((s) => s.parent === span.id).sort((a, b) => a.start - b.start)) visit(child, depth + 1)
  }
  for (const root of spans.filter((s) => !s.parent || !ids.has(s.parent)).sort((a, b) => a.start - b.start)) visit(root, 0)
  return rows
}

const niceStep = (raw: number) => [10, 25, 50, 100, 200, 250, 500, 1000, 2500, 5000].find((n) => n >= raw) ?? 10000

interface SpanRowProps {
  row: Row
  service: string
  scale: number
  head: MotionValue<number>
  slow: boolean
  lit: boolean
  dim: boolean
  pinned: boolean
  words: { slow: string; error: string }
  onHover: (on: boolean) => void
  onPin: () => void
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void
}

function SpanRow({ row, service, scale, head, slow, lit, dim, pinned, words, onHover, onPin, onKeyDown }: SpanRowProps) {
  const { span, depth } = row
  const grow = useTransform(head, (h) => clamp((h - span.start) / Math.max(1, span.ms), 0, 1))
  const started = useTransform(head, (h) => (h >= span.start ? 1 : 0))
  const finished = useTransform(head, (h) => (h >= span.start + span.ms ? 1 : 0))
  const failed = !!span.error
  const code = typeof span.error === 'string' ? span.error : words.error
  return (
    <li>
      <button
        type="button"
        className={styles.row}
        data-slow={slow || undefined}
        data-failed={failed || undefined}
        data-lit={lit || undefined}
        data-dim={dim || undefined}
        aria-pressed={pinned}
        onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(true)}
        onPointerLeave={() => onHover(false)}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && onHover(true)}
        onBlur={() => onHover(false)}
        onClick={onPin}
        onKeyDown={onKeyDown}
      >
        <span className={styles.name} style={{ '--depth': depth } as CSSProperties}>{span.name}</span>{' '}
        <motion.span className={styles.time} style={{ opacity: finished }}>
          {failed && <XCircle size={iconSize.sm} aria-hidden="true" />}
          {failed ? `${code}, ` : ''}{span.ms} ms
        </motion.span>
        <span className={chartStyles.srTable}>, {service}, starts at {span.start} ms{failed ? `, ${words.error.toLowerCase()}` : ''}{slow ? `, ${words.slow.toLowerCase()} span` : ''}</span>
        <span className={styles.track}>
          <motion.span className={styles.bar} style={{ left: `${(span.start / scale) * 100}%`, width: `${(span.ms / scale) * 100}%`, scaleX: grow, opacity: started }} />
        </span>
      </button>
    </li>
  )
}

interface NodeSpot {
  id: string
  column: number
  x: number
  y: number
  start: number
}

/** Services laid out left to right by how deep in the call chain they first appear. */
function buildMap(rows: Row[], spans: TraceSpan[]) {
  const byId = new Map(spans.map((s) => [s.id, s]))
  const nodes: NodeSpot[] = []
  const edges: { from: string; to: string }[] = []
  for (const { span } of rows) {
    if (nodes.some((n) => n.id === span.service)) continue
    const parent = span.parent ? byId.get(span.parent) : undefined
    const from = parent && nodes.find((n) => n.id === parent.service)
    nodes.push({ id: span.service, column: from ? from.column + 1 : 0, x: 0, y: 0, start: span.start })
    if (from) edges.push({ from: from.id, to: span.service })
  }
  const columns = Math.max(0, ...nodes.map((n) => n.column)) + 1
  const tallest = Math.max(1, ...Array.from({ length: columns }, (_, c) => nodes.filter((n) => n.column === c).length))
  for (let c = 0; c < columns; c++) {
    const list = nodes.filter((n) => n.column === c)
    list.forEach((n, i) => {
      n.x = ((c + 0.5) / columns) * 100
      n.y = ((i + 0.5 + (tallest - list.length) / 2) / tallest) * 100
    })
  }
  return { nodes, edges, columns, tallest }
}

function MapNode({ node, service, head, lit, dim, detail, onHover }: { node: NodeSpot; service: TraceService; head: MotionValue<number>; lit: boolean; dim: boolean; detail: string; onHover: (on: boolean) => void }) {
  const reached = useTransform(head, (h) => (h >= node.start ? 1 : 0.4))
  return (
    <motion.div className={styles.node} data-lit={lit || undefined} data-dim={dim || undefined} style={{ left: `${node.x}%`, top: `${node.y}%` }} title={detail} onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(true)} onPointerLeave={() => onHover(false)}>
      {/* Only the icon tile waits for the playhead; the name stays readable throughout. */}
      <motion.span className={styles.tile} style={{ opacity: reached }}><ServiceIcon service={service} /></motion.span>
      <span className={styles.nodeName}>{service.label ?? service.id}</span>
    </motion.div>
  )
}

/** One request traced: the total leads, spans fill in as a playhead sweeps, and a service map lights the path of whatever you point at. */
export function TraceWaterfall({
  spans = SAMPLE,
  services = SAMPLE_SERVICES,
  title,
  typical = spans === SAMPLE ? 590 : undefined,
  labels,
  speed = 1,
  paused = false, loop = false,
  accent,
  hideMap = false,
  label,
  caption,
  className,
  style, loading = false,
}: TraceWaterfallProps) {
  const words = { slow: 'Slowest', error: 'Failed', spans: 'spans', services: 'services', ...labels }
  const reduced = useReducedMotion()
  const rows = useMemo(() => buildRows(spans), [spans])
  const map = useMemo(() => buildMap(rows, spans), [rows, spans])
  const length = Math.max(0, ...spans.map((s) => s.start + s.ms))
  // The axis needs a span of at least 1 to divide by; the figures report the real length.
  const total = Math.max(1, length)
  const slowSpan = useMemo(() => {
    const own = (s: TraceSpan) => s.ms - spans.filter((k) => k.parent === s.id).reduce((sum, k) => sum + k.ms, 0)
    return spans.find((s) => s.slow) ?? [...spans].sort((a, b) => own(b) - own(a))[0]
  }, [spans])
  const failedSpan = spans.find((s) => s.error)
  const info = (id: string): TraceService => services.find((s) => s.id === id) ?? { id }
  const nameOf = (id: string) => info(id).label ?? id

  const [sizeRef, width] = useWidth(600)
  const narrow = width < 480
  const figure = useRef<HTMLDivElement>(null)
  const inView = useInView(figure, { once: true, amount: 0.2 })
  const head = useMotionValue(total)
  const [run, setRun] = useState(0)
  const [done, setDone] = useState(true)
  const started = useRef(false)
  const [hover, setHover] = useState<string | null>(null)
  const [hoverService, setHoverService] = useState<string | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)

  useMotionValueEvent(head, 'change', (v) => setDone(v >= total))
  useEffect(() => {
    if (reduced || speed <= 0) {
      head.set(total)
      return
    }
    if (!inView || paused) return
    /* The first sweep and every replay start from zero; letting go of a pause carries on. */
    if (!started.current || head.get() >= total) head.set(0)
    started.current = true
    const controls = animate(head, total, {
      duration: ((total - head.get()) / total) * (SWEEP / speed),
      ease: 'linear', // motion-ok: a playhead moves at the pace of time
      repeat: loop ? Infinity : 0,
      repeatDelay: duration.ambient,
    })
    return () => controls.stop()
  }, [inView, paused, reduced, speed, loop, total, run, head])
  const replay = () => {
    head.set(0)
    setRun((n) => n + 1)
  }

  const read = spans.find((s) => s.id === (hover ?? pinned))
  const scale = total
  const step = niceStep(total / (narrow ? 3 : 4))
  const ticks: number[] = []
  for (let v = 0; v <= total - step * 0.4; v += step) ticks.push(v)

  const byId = new Map(spans.map((s) => [s.id, s]))
  const chain = new Set<string>()
  for (let at = read; at && !chain.has(at.id); at = at.parent ? byId.get(at.parent) : undefined) chain.add(at.id)
  const litServices = new Set(read ? [...chain].map((id) => byId.get(id)!.service) : hoverService ? [hoverService] : [])
  const focused = !!read || !!hoverService

  const headPercent = useTransform(head, (h) => `${(Math.min(h, total) / scale) * 100}%`)
  const count = useTransform(head, (h) => String(Math.round(Math.min(h, length))))
  const heading = title ?? rows[0]?.span.name ?? 'Trace'
  const description =
    label ??
    `Trace of ${heading} across ${map.nodes.length} ${words.services}, ${length} ms in total.` +
      (slowSpan ? ` The slowest span is ${slowSpan.name}, ${slowSpan.ms} ms.` : '') +
      (failedSpan ? ` ${failedSpan.name} failed${typeof failedSpan.error === 'string' ? ` with ${failedSpan.error}` : ''}.` : '')
  const captionText = read
    ? `${read.name} on ${nameOf(read.service)}, ${read.ms} ms from ${read.start} ms`
    : [slowSpan && `${words.slow}: ${slowSpan.name}, ${slowSpan.ms} ms`, failedSpan && `${words.error}: ${failedSpan.name}`].filter(Boolean).join('. ')

  const move = (index: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Escape') { setPinned(null); setHover(null) }
    const next = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: rows.length - 1 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    e.currentTarget.closest('ul')?.querySelectorAll('button')[clamp(next, 0, rows.length - 1)]?.focus()
  }

  return (
    <div ref={figure} className={styles.root} style={{ ...(accent ? ({ '--trace-accent': accent } as CSSProperties) : null), ...style }}>
      <ChartCard
        title={heading}
        detail={`One request, ${spans.length} ${spans.length === 1 && !labels?.spans ? 'span' : words.spans} across ${map.nodes.length} ${map.nodes.length === 1 && !labels?.services ? 'service' : words.services}`}
        className={cx(className)}
        actions={!reduced && speed > 0 && !loading && rows.length > 0 && <Button size="sm" variant="secondary" onClick={replay}><RotateCcw size={iconSize.sm} aria-hidden="true" />Replay</Button>}
      >
        <ChartHeadline
          loading={loading}
          empty={!rows.length}
          figure={<motion.span>{count}</motion.span>}
          unit="ms"
          goodDirection="down"
          change={done ? percentChange(total, typical) : null}
          caption={captionText}
        />
        <div ref={sizeRef} className={styles.measure}>
          {loading || !rows.length ? <ChartState state={loading ? 'loading' : 'empty'} shape="rows" height={320} message="No spans recorded" /> : (
            <div className={styles.chart} data-narrow={narrow || undefined} role="group" aria-label={description}>
              <div className={styles.axis} aria-hidden="true">
                <span />
                <span className={styles.ticks}>{ticks.map((v) => <span key={v} className={styles.tick} style={{ left: `${(v / scale) * 100}%` }}>{v === 0 ? '0' : `${v} ms`}</span>)}</span>
                <span />
              </div>
              <div className={styles.body}>
                <div className={styles.plane} aria-hidden="true">
                  {ticks.map((v) => <span key={v} className={styles.grid} style={{ left: `${(v / scale) * 100}%` }} />)}
                  {!done && <motion.span className={styles.playhead} style={{ left: headPercent }} />}
                </div>
                <ul className={styles.list}>
                  {rows.map((row, index) => (
                    <SpanRow
                      key={row.span.id}
                      row={row}
                      service={nameOf(row.span.service)}
                      scale={scale}
                      head={head}
                      slow={row.span.id === slowSpan?.id}
                      lit={read?.id === row.span.id}
                      dim={focused && !(read ? chain.has(row.span.id) : row.span.service === hoverService)}
                      pinned={pinned === row.span.id}
                      words={words}
                      onHover={(on) => setHover(on ? row.span.id : null)}
                      onPin={() => setPinned((p) => (p === row.span.id ? null : row.span.id))}
                      onKeyDown={move(index)}
                    />
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
        {!hideMap && !loading && rows.length > 0 && (
          <div className={styles.map} style={{ '--tall': map.tallest } as CSSProperties} aria-hidden="true">
            <svg className={styles.wires} viewBox="0 0 100 100" preserveAspectRatio="none">
              {map.edges.map((edge) => {
                const a = map.nodes.find((n) => n.id === edge.from)!
                const b = map.nodes.find((n) => n.id === edge.to)!
                const mid = (a.x + b.x) / 2
                const lit = litServices.has(edge.from) && litServices.has(edge.to)
                return <path key={edge.to} className={styles.wire} data-lit={lit || undefined} d={`M${a.x},${a.y}C${mid},${a.y} ${mid},${b.y} ${b.x},${b.y}`} />
              })}
            </svg>
            {map.nodes.map((node) => (
              <MapNode
                key={node.id}
                node={node}
                service={info(node.id)}
                head={head}
                lit={litServices.has(node.id)}
                dim={focused && !litServices.has(node.id)}
                detail={info(node.id).detail ?? `${nameOf(node.id)}: ${spans.filter((s) => s.service === node.id).reduce((sum, s) => sum + s.ms, 0)} ms`}
                onHover={(on) => setHoverService(on ? node.id : null)}
              />
            ))}
          </div>
        )}
        {caption ? <p className={styles.caption}>{caption}</p> : null}
        <span className={chartStyles.srTable} role="status">{read && pinned ? captionText : ''}</span>
        <DataTable caption={description} head={['Span', 'Service', 'Start', 'Duration', 'Result']} rows={rows.map(({ span }) => [span.name, nameOf(span.service), `${span.start} ms`, `${span.ms} ms`, span.error ? `${words.error} ${typeof span.error === 'string' ? span.error : ''}` : 'OK'])} />
      </ChartCard>
    </div>
  )
}

/** Same component under the reference name. */
export const ObservabilityTrace = TraceWaterfall
