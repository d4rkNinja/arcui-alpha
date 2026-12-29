'use client'
import { AnimatePresence, motion, useAnimationFrame, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react'
import { Check, Database, FileText, GitBranch, Pause, Play, RotateCcw, Search, Wrench, XCircle } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp as clampBetween } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Pill } from '../../kit/kit'
import { ChartState, chartStyles, useWidth } from '../core/chart'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import styles from './run-timeline.module.css'

/** Clamp to 0..1 unless another range is given. */
const clamp = (value: number, min = 0, max = 1) => clampBetween(value, min, max)
/* ---------- types ---------- */

export type Segment = { at: number; len: number; kind: 'think' | 'tool' | 'wait'; label: string }

export interface AgentTimelineAgent {
  /** Stable id used by spans and handoffs. */
  id: string
  /** Name drawn above the lane. */
  name: string
  /** Model name, drawn next to the name. */
  model?: string
  /** Short description of the role. */
  role?: string
  /** CSS color for the lane. */
  color?: string
  /** USD per million tokens, a blended rate used for cost. */
  price?: number
}

export interface AgentTimelineSpan {
  /** Stable id. Defaults to the agent id and position. */
  id?: string
  /** Id of the agent that ran the span. */
  agentId: string
  /** What the agent was doing. */
  kind: 'thinking' | 'tool' | 'waiting'
  /** Start in seconds from the start of the run. */
  start: number
  /** End in seconds. Leave out while a span is open in a live run. */
  end?: number
  /** Short description of what happened. */
  label: string
  /** Longer detail, shown for failures. */
  detail?: string
  /** Tool name for tool calls. */
  tool?: string
  /** Tokens used by the span. */
  tokens?: number
  /** Outcome of a tool call. */
  status?: 'ok' | 'failed'
  /** Marks the call that retried a failure. */
  retry?: boolean
}

export interface AgentTimelineHandoff {
  /** Id of the agent that hands off. */
  from: string
  /** Id of the agent that receives. */
  to: string
  /** Time of the handoff in seconds. */
  at: number
  /** Short note carried by the handoff. */
  label?: string
}

export interface AgentTimelineRun {
  /** Heading of the run. */
  title?: string
  /** Lanes, the first is the lead. */
  agents: AgentTimelineAgent[]
  /** Everything the agents did. */
  spans: AgentTimelineSpan[]
  /** Work handed between agents. */
  handoffs?: AgentTimelineHandoff[]
  /** Length of the run in seconds. Defaults to the last span end. */
  duration?: number
}

export interface RunTimelineProps {
  /** The run to show. Defaults to a sample latency investigation. */
  run?: AgentTimelineRun
  /** Overrides run.agents. */
  agents?: AgentTimelineAgent[]
  /** Overrides run.spans. */
  spans?: AgentTimelineSpan[]
  /** Overrides run.handoffs. */
  handoffs?: AgentTimelineHandoff[]
  /** Heading. Defaults to run.title, then "Agent run". */
  title?: string
  /** Replay from zero when the timeline scrolls into view. Defaults to true for the sample and false with data. */
  autoPlay?: boolean
  /** Starting playback speed. */
  speed?: number
  /** Options in the speed control. The control hides when only one remains. */
  speeds?: number[]
  /** Follow a run in progress: the clock runs from mount and open spans grow to now. */
  live?: boolean
  /** Called when a span is pinned, with the span, or unpinned, with null. */
  onSpanSelect?: (span: AgentTimelineSpan | null) => void
  /** Called each time a replay reaches the end or a live run ends. */
  onComplete?: () => void
  /** Class on the card. */
  className?: string
  /** Inline style on the root. */
  style?: CSSProperties
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

/* ---------- sample ---------- */

const SAMPLE_SECONDS = 72.4

const SAMPLE: AgentTimelineRun = {
  title: 'Checkout latency on Tuesday',
  duration: SAMPLE_SECONDS,
  agents: [
    { id: 'lead', name: 'Lead', color: 'var(--accent)', price: 5 },
    { id: 'logs', name: 'Log reader', color: 'var(--text-secondary)', price: 2 },
    { id: 'metrics', name: 'Metrics', color: 'var(--tone-violet)', price: 3 },
    { id: 'code', name: 'Code review', color: 'var(--tone-amber)', price: 1 },
    { id: 'writer', name: 'Writer', color: 'var(--tone-teal)', price: 0.6 },
  ],
  spans: [
    { agentId: 'lead', kind: 'thinking', start: 0, end: 4.5, label: 'Split the question into three checks', tokens: 2600 },
    { agentId: 'lead', kind: 'waiting', start: 4.5, end: 41, label: 'Waiting for the three checks' },
    { agentId: 'lead', kind: 'thinking', start: 41, end: 46, label: 'Compared what came back', tokens: 1400 },
    { agentId: 'lead', kind: 'waiting', start: 46, end: 61, label: 'Waiting for the summary' },
    { agentId: 'lead', kind: 'thinking', start: 61, end: 72.4, label: 'Checked and sent the summary', tokens: 2100 },
    { agentId: 'logs', kind: 'thinking', start: 8, end: 10, label: 'Chose the log window', tokens: 700 },
    { agentId: 'logs', kind: 'tool', tool: 'Log search', start: 10, end: 24, label: 'Searched gateway logs', tokens: 500 },
    { agentId: 'logs', kind: 'tool', tool: 'Log search', start: 24, end: 31, label: 'Payment logs', tokens: 300 },
    { agentId: 'metrics', kind: 'thinking', start: 7, end: 9, label: 'Picked the dashboards', tokens: 900 },
    { agentId: 'metrics', kind: 'tool', tool: 'Metrics query', start: 9, end: 27, label: 'Queried p95 latency', tokens: 600 },
    { agentId: 'metrics', kind: 'thinking', start: 27, end: 33, label: 'Found two spikes', tokens: 1700 },
    { agentId: 'code', kind: 'thinking', start: 6, end: 8, label: 'Listed recent changes', tokens: 800 },
    { agentId: 'code', kind: 'tool', tool: 'Repository', start: 8, end: 15, label: 'Diff request timed out', detail: 'The request covered every service at once', tokens: 400, status: 'failed' },
    { agentId: 'code', kind: 'thinking', start: 15.5, end: 18, label: 'Narrowed to checkout', tokens: 600 },
    { agentId: 'code', kind: 'tool', tool: 'Repository', start: 18, end: 36, label: 'Read the checkout diff', tokens: 700, retry: true },
    { agentId: 'code', kind: 'thinking', start: 36, end: 41, label: 'Matched a change to the spike', tokens: 1300 },
    { agentId: 'writer', kind: 'thinking', start: 46.5, end: 51, label: 'Outlined the summary', tokens: 1800 },
    { agentId: 'writer', kind: 'tool', tool: 'Incident doc', start: 51, end: 55, label: 'Draft', tokens: 300 },
    { agentId: 'writer', kind: 'thinking', start: 55, end: 61, label: 'Tightened the wording', tokens: 3600 },
  ],
  handoffs: [
    { from: 'lead', to: 'code', at: 5.4, label: 'Find changes shipped on Tuesday' },
    { from: 'lead', to: 'metrics', at: 6.4, label: 'Find when latency rose' },
    { from: 'lead', to: 'logs', at: 7.4, label: 'Look for errors in that window' },
    { from: 'logs', to: 'lead', at: 31, label: 'No new error types' },
    { from: 'metrics', to: 'lead', at: 33, label: 'p95 doubled at 14:10' },
    { from: 'code', to: 'lead', at: 41, label: 'A new query runs once per cart item' },
    { from: 'lead', to: 'writer', at: 46, label: 'Write this up' },
    { from: 'writer', to: 'lead', at: 61, label: 'Draft is ready' },
  ],
}

const PALETTE = ['var(--accent)', 'var(--text-secondary)', 'var(--tone-violet)', 'var(--tone-amber)', 'var(--tone-teal)', 'var(--tone-rose)', 'var(--tone-sky)', 'var(--tone-orchid)']

/* The plot: a ruler, then one row per agent. Narrow charts put the name above its bars. */
const RULER = 28
const BAR = 24
const NAMES = 112

/* ---------- small helpers ---------- */

const TOOL_ICONS = [[/log|search|lookup/i, Search], [/metric|query|database/i, Database], [/repo|git|code/i, GitBranch], [/doc|note|file/i, FileText]] as const

function ToolMark({ tool }: { tool?: string }) {
  if (!tool) return null
  const Icon = TOOL_ICONS.find(([pattern]) => pattern.test(tool))?.[1] ?? Wrench
  return <Icon size={iconSize.xs} aria-hidden="true" />
}

const KIND_TEXT = { thinking: 'reasoning', tool: 'tool use', waiting: 'standing by' } as const

const fmtTime = (v: number) => `${v.toFixed(1)}s`
const fmtClock = (v: number) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`
const fmtTokens = (n: number) => Math.round(n).toLocaleString('en-US')
const fmtCost = (n: number) => `$${n.toFixed(2)}`

interface Norm {
  id: string
  agent: number
  span: AgentTimelineSpan
  start: number
  end: number
  open: boolean
}

const tickStep = (duration: number, most: number) => [5, 10, 15, 30, 60, 120, 300].find((s) => duration / s <= most) ?? 600

/* ---------- span button ---------- */

interface SpanButtonProps {
  n: Norm
  agentName: string
  color: string
  duration: number
  width: number
  t: MotionValue<number>
  tabbable: boolean
  pinned: boolean
  dim: boolean
  setRef: (el: HTMLButtonElement | null) => void
  onHover: (on: boolean) => void
  onFocusSpan: () => void
  onPin: () => void
}

function SpanButton({ n, agentName, color, duration, width, t, tabbable, pinned, dim, setRef, onHover, onFocusSpan, onPin }: SpanButtonProps) {
  const { span } = n
  const length = Math.max(n.end - n.start, 0.001)
  const clip = useTransform(t, (v) => `inset(0 ${((1 - clamp((v - n.start) / length)) * 100).toFixed(2)}% 0 0)`)
  const visibility = useTransform(t, (v) => (v >= n.start ? 'visible' : 'hidden'))
  const failed = span.status === 'failed'
  const failedAmount = useTransform(t, (v) => (failed ? clamp((v - n.end) / 0.15) : 0))
  const name = [agentName, span.kind === 'tool' ? `tool use${span.tool ? ` with ${span.tool}` : ''}` : KIND_TEXT[span.kind], failed ? 'failed' : ''].filter(Boolean).join(', ')
  const aria = `${name}: ${span.label}, ${n.start.toFixed(1)}s to ${n.end.toFixed(1)}s${span.tokens ? `, ${span.tokens.toLocaleString('en-US')} tokens` : ''}`
  /* A label is printed only where the whole of it fits, so no bar ever shows a cut-off word. */
  const room = (length / duration) * width
  const text = span.kind === 'tool' && !failed ? [span.label, span.tool].find((value) => value && room > value.length * 7 + 36) : undefined
  return (
    <motion.button
      ref={setRef}
      type="button"
      data-span={n.id}
      className={styles.span}
      data-kind={span.kind}
      data-failed={failed || undefined}
      data-dim={dim || undefined}
      aria-label={aria}
      aria-pressed={pinned}
      tabIndex={tabbable ? 0 : -1}
      style={{ left: `${(n.start / duration) * 100}%`, width: `${(length / duration) * 100}%`, visibility, '--agent': color } as unknown as CSSProperties}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(true)}
      onPointerLeave={() => onHover(false)}
      onFocus={onFocusSpan}
      onBlur={() => onHover(false)}
      onClick={onPin}
    >
      <motion.span className={styles.bar} style={{ clipPath: clip }}>
        {text && (
          <span className={styles.barText}>
            <ToolMark tool={span.tool} />
            {text}
          </span>
        )}
      </motion.span>
      {failed ? (
        <motion.span className={styles.failedMark} style={{ opacity: failedAmount }} aria-hidden="true">
          <XCircle size={iconSize.sm} />
        </motion.span>
      ) : null}
    </motion.button>
  )
}

/* ---------- connector ---------- */

function Connector({ d, at, dot, color, t, dim }: { d: string; at: number; dot: { x: number; y: number }; color: string; t: MotionValue<number>; dim: boolean }) {
  const draw = useTransform(t, (v) => clamp((v - at) / 0.36))
  const dotOpacity = useTransform(t, (v) => (v >= at ? 1 : 0))
  return (
    <g style={{ color, opacity: dim ? 0.2 : 1 }}>
      <motion.path d={d} className={styles.connector} style={{ pathLength: draw, opacity: dotOpacity }} />
      <motion.circle cx={dot.x} cy={dot.y} r={3.5} className={styles.port} style={{ opacity: dotOpacity }} />
    </g>
  )
}

/** Replay one lead and helper agent run on a shared time axis, with handoffs, tool calls, a scrubbable playhead and a line that reads the run as it goes. */
export function RunTimeline({
  run,
  agents: agentsProp,
  spans: spansProp,
  handoffs: handoffsProp,
  title,
  autoPlay,
  speed = 1,
  speeds = [1, 4],
  live = false,
  onSpanSelect,
  onComplete,
  className,
  style, loading = false,
}: RunTimelineProps) {
  const reduced = useReducedMotion()
  const source = run ?? SAMPLE
  const agents = agentsProp ?? source.agents
  const rawSpans = spansProp ?? source.spans
  const handoffs = handoffsProp ?? source.handoffs ?? []
  const heading = title ?? source.title ?? 'Agent run'
  const shouldAutoPlay = autoPlay ?? run === undefined

  const colors = agents.map((a, i) => a.color ?? PALETTE[i % PALETTE.length])
  const indexOf = useMemo(() => new Map(agents.map((a, i) => [a.id, i])), [agents])

  const [liveEnd, setLiveEnd] = useState(10)
  const runEnd = useMemo(() => Math.max(source.duration ?? 0, ...rawSpans.map((s) => s.end ?? s.start)), [source.duration, rawSpans])
  const duration = live ? Math.max(runEnd, liveEnd) : runEnd

  const items = useMemo<Norm[]>(
    () =>
      rawSpans
        .map((span, i) => ({
          id: span.id ?? `${span.agentId}-${i}`,
          agent: indexOf.get(span.agentId) ?? 0,
          span,
          start: span.start,
          end: span.end ?? duration,
          open: span.end === undefined,
        }))
        .sort((a, b) => a.agent - b.agent || a.start - b.start),
    [rawSpans, indexOf, duration],
  )
  const byAgent = useMemo(() => agents.map((_, i) => items.filter((n) => n.agent === i)), [agents, items])

  const t = useMotionValue(shouldAutoPlay || live ? 0 : duration)
  const [playing, setPlaying] = useState(false)
  const [speedNow, setSpeedNow] = useState(speed)
  const [done, setDone] = useState(!shouldAutoPlay && !live)
  const [announce, setAnnounce] = useState('')
  const [tick, setTick] = useState(() => (shouldAutoPlay || live ? 0 : duration))
  const [hover, setHover] = useState<string | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)
  const [rovingId, setRovingId] = useState<string>(items[0]?.id ?? '')
  const visible = useRef(true)
  const started = useRef(false)
  const root = useRef<HTMLDivElement>(null)
  const plotRef = useRef<HTMLDivElement>(null)
  const refs = useRef(new Map<string, HTMLButtonElement>())
  const dragging = useRef<{ resume: boolean } | null>(null)
  const startedAt = useRef(0)
  const completed = useRef(false)
  const [sizeRef, cardWidth] = useWidth(600)
  const narrow = cardWidth < 500
  const names = narrow ? 0 : NAMES
  /* Room at both ends for the playhead handle and the last tick. */
  const plotW = Math.max(cardWidth - names - 12, 0)
  const caption = narrow ? 24 : 0
  const lane = narrow ? 36 : 44
  const ROW = caption + lane
  const laneY = (i: number) => i * ROW + caption + lane / 2
  const EDGE = BAR / 2
  const finish = useCallback(() => {
    setPlaying(false)
    setDone(true)
    setAnnounce('Run finished')
    if (!completed.current) {
      completed.current = true
      onComplete?.()
    }
  }, [onComplete])

  useMotionValueEvent(t, 'change', (v) => {
    const half = Math.min(Math.round(v * 2) / 2, duration)
    setTick((prev) => (prev === half ? prev : half))
    if (!live) setDone(v >= duration - 0.0001)
  })

  useEffect(() => {
    if (live) {
      startedAt.current = performance.now()
      setPlaying(true)
      setDone(false)
    }
  }, [live])

  useEffect(() => {
    const node = root.current
    if (!node || !shouldAutoPlay || live || reduced || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting
      if (entry.isIntersecting && !started.current) {
        started.current = true
        t.set(0)
        completed.current = false
        setDone(false)
        setPlaying(true)
        setAnnounce('Replay started')
      }
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [shouldAutoPlay, live, reduced, t])

  useEffect(() => {
    if (reduced && shouldAutoPlay && !live && !started.current) {
      t.set(duration)
      setDone(true)
    }
  }, [reduced, shouldAutoPlay, live, duration, t])

  useAnimationFrame((_, delta) => {
    if (!playing || !visible.current) return
    if (live) {
      const now = (performance.now() - startedAt.current) / 1000
      t.set(now)
      if (now > duration - 2) setLiveEnd(Math.ceil((now + 6) / 5) * 5)
      return
    }
    const next = t.get() + (Math.min(delta, 64) / 1000) * speedNow
    if (next >= duration) {
      t.set(duration)
      finish()
    } else t.set(next)
  })

  const seek = (value: number) => t.set(clamp(value, 0, duration))
  const togglePlay = () => {
    if (playing) {
      setPlaying(false)
      setAnnounce('Paused')
      return
    }
    if (t.get() >= duration) {
      t.set(0)
      completed.current = false
    }
    setDone(false)
    setPlaying(true)
    setAnnounce('Replay started')
  }
  const restart = () => {
    t.set(0)
    completed.current = false
    setDone(false)
    setPlaying(true)
    setAnnounce('Replay started')
  }

  /* totals */
  const price = (i: number) => agents[i]?.price ?? 0
  const tokensAt = useCallback(
    (v: number) => items.reduce((sum, n) => sum + (n.span.tokens ?? 0) * clamp((v - n.start) / Math.max(n.end - n.start, 0.001)), 0),
    [items],
  )
  const costAt = useCallback(
    (v: number) => items.reduce((sum, n) => sum + (((n.span.tokens ?? 0) * clamp((v - n.start) / Math.max(n.end - n.start, 0.001))) / 1e6) * price(n.agent), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, agents],
  )
  const timeText = useTransform(t, fmtClock)
  const tokenText = useTransform(t, (v) => fmtTokens(tokensAt(v)))
  const costText = useTransform(t, (v) => fmtCost(costAt(v)))

  /* selection and keyboard */
  const select = (id: string | null) => {
    setPinned(id)
    onSpanSelect?.(id ? (items.find((n) => n.id === id)?.span ?? null) : null)
  }
  const focusSpan = (id: string | undefined) => {
    if (!id) return
    setRovingId(id)
    refs.current.get(id)?.focus()
  }
  const onSpanKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-span]')
    if (!target) return
    const current = items.find((n) => n.id === target.dataset.span)
    if (!current) return
    const row = byAgent[current.agent]
    const at = row.findIndex((n) => n.id === current.id)
    if (event.key === 'Escape') {
      if (pinned) select(null)
      return
    }
    let next: Norm | undefined
    if (event.key === 'ArrowRight') next = row[at + 1]
    else if (event.key === 'ArrowLeft') next = row[at - 1]
    else if (event.key === 'Home') next = row[0]
    else if (event.key === 'End') next = row[row.length - 1]
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const step = event.key === 'ArrowDown' ? 1 : -1
      for (let r = current.agent + step; r >= 0 && r < byAgent.length && !next; r += step) {
        next = [...byAgent[r]].sort((a, b) => Math.abs(a.start - current.start) - Math.abs(b.start - current.start))[0]
      }
    } else return
    event.preventDefault()
    focusSpan(next?.id)
  }

  const active = items.find((n) => n.id === pinned) ?? items.find((n) => n.id === hover)
  const pinnedItem = items.find((n) => n.id === pinned)
  const related = useMemo(() => {
    if (!pinnedItem) return null
    const set = new Set<number>([pinnedItem.agent])
    for (const h of handoffs) {
      const a = indexOf.get(h.from)
      const b = indexOf.get(h.to)
      if (a === pinnedItem.agent && b !== undefined) set.add(b)
      if (b === pinnedItem.agent && a !== undefined) set.add(a)
    }
    return set
  }, [pinnedItem, handoffs, indexOf])

  /* scrubbing on the axis */
  const timeFromPointer = (event: PointerEvent<HTMLElement>) => {
    const rect = plotRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return 0
    return ((event.clientX - rect.left) / rect.width) * duration
  }
  const onPlotDown = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('[data-span]') || live) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragging.current = { resume: playing }
    setPlaying(false)
    seek(timeFromPointer(event))
  }
  const onPlotMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) seek(timeFromPointer(event))
  }
  const onPlotUp = () => {
    const d = dragging.current
    dragging.current = null
    if (d?.resume && t.get() < duration) setPlaying(true)
  }
  const onSliderKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const big = event.shiftKey ? 5 : 0.5
    const v = t.get()
    const map: { [k: string]: number } = {
      ArrowRight: v + big,
      ArrowUp: v + big,
      ArrowLeft: v - big,
      ArrowDown: v - big,
      PageUp: v + 5,
      PageDown: v - 5,
      Home: 0,
      End: duration,
    }
    if (event.key in map) {
      event.preventDefault()
      seek(map[event.key])
    }
  }

  /* geometry for connectors */
  const connectors = plotW === 0 ? [] : handoffs.flatMap((h, i) => {
    const a = indexOf.get(h.from)
    const b = indexOf.get(h.to)
    if (a === undefined || b === undefined) return []
    const x = (h.at / duration) * plotW
    const ya = laneY(a)
    const yb = laneY(b)
    const dir = yb > ya ? 1 : -1
    const r = 5
    if (a < b) {
      const targetSpan = byAgent[b]?.find((n) => n.start >= h.at - 0.05)
      const xt = targetSpan ? (targetSpan.start / duration) * plotW : x + 12
      const y0 = ya + EDGE * dir
      return [{ key: `h${i}`, d: `M${x} ${y0} V${yb - r * dir} Q${x} ${yb} ${x + r} ${yb} H${Math.max(xt, x + r)}`, dot: { x, y: y0 }, color: colors[b]!, at: h.at, from: a, to: b }]
    }
    const last = [...(byAgent[a] ?? [])].reverse().find((n) => n.end <= h.at + 0.15)
    const xe = last ? (last.end / duration) * plotW : x
    const y1 = yb - EDGE * dir
    const d = x - xe > r * 2 ? `M${xe} ${ya} H${x - r} Q${x} ${ya} ${x} ${ya + r * dir} V${y1}` : `M${x} ${ya} V${y1}`
    return [{ key: `h${i}`, d, dot: { x, y: y1 }, color: colors[a]!, at: h.at, from: a, to: b }]
  })

  const step = tickStep(duration, narrow ? 4 : 6)
  const ticks: number[] = []
  for (let v = 0; v <= duration + 0.001; v += step) ticks.push(v)
  const rowsH = agents.length * ROW
  const playheadLeft = useTransform(t, (v) => `${(clamp(v / duration) * 100).toFixed(3)}%`)

  /* The line under the plot reads the span in hand, or else the latest thing that was passed on. */
  const passed = [...handoffs].filter((h) => h.at <= tick + 0.25).sort((a, b) => a.at - b.at).at(-1)
  const nameOf = (id: string) => agents[indexOf.get(id) ?? 0]?.name ?? id
  const readout = active
    ? {
        key: active.id,
        color: colors[active.agent]!,
        head: `${agents[active.agent]?.name}: ${active.span.label}`,
        meta: [active.span.tool, `${(active.end - active.start).toFixed(1)}s`, active.span.tokens ? `${fmtTokens(active.span.tokens)} tokens` : '', active.span.retry ? 'retry of the failed call' : ''].filter(Boolean).join(', '),
        failed: active.span.status === 'failed' ? `Failed${active.span.detail ? `: ${active.span.detail}` : ''}` : '',
      }
    : passed
      ? { key: `pass-${passed.at}`, color: colors[indexOf.get(passed.from) ?? 0]!, head: passed.label ?? 'Passed on', meta: `${fmtClock(passed.at)}, ${nameOf(passed.from)} to ${nameOf(passed.to)}`, failed: '' }
      : { key: 'start', color: colors[0]!, head: 'Run started', meta: `${agents.length} agents`, failed: '' }

  return (
    <div ref={root} style={style} className={styles.root}>
      <ChartCard title={heading} detail={`One lead and ${Math.max(agents.length - 1, 0)} helpers`} className={className}>
        <ChartHeadline
          loading={loading}
          empty={items.length === 0}
          figure={<motion.span>{timeText}</motion.span>}
          unit={`of ${fmtClock(duration)}`}
          badge={<Pill tone={done ? 'success' : 'neutral'}>{done && <Check size={iconSize.sm} aria-hidden="true" />}{done ? 'Finished' : playing ? (live ? 'Live' : 'Replaying') : 'Paused'}</Pill>}
          caption={<><motion.span>{tokenText}</motion.span> tokens, <motion.span>{costText}</motion.span> spent</>}
        />
        <div ref={sizeRef} className={styles.measure}>
          {loading || items.length === 0 ? <ChartState state={loading ? 'loading' : 'empty'} shape="rows" height={RULER + rowsH || 240} message="No spans recorded" /> : (
            <div className={styles.chart} data-narrow={narrow || undefined} style={{ height: RULER + rowsH }}>
              {!narrow && agents.map((agent, i) => (
                <span key={agent.id} className={styles.name} style={{ top: RULER + i * ROW, height: ROW, width: names }} aria-hidden="true">
                  <span className={styles.dot} style={{ background: colors[i] }} />
                  <span className={styles.agentName}>{agent.name}</span>
                </span>
              ))}
              <div
                ref={plotRef}
                className={styles.plot}
                style={{ left: names + 4, width: plotW, height: RULER + rowsH }}
                onPointerDown={onPlotDown}
                onPointerMove={onPlotMove}
                onPointerUp={onPlotUp}
                onPointerCancel={onPlotUp}
              >
                {ticks.map((v) => <span key={`g${v}`} className={styles.grid} style={{ left: `${(v / duration) * 100}%`, top: RULER, height: rowsH }} />)}
                {ticks.map((v) => <span key={`t${v}`} className={styles.tick} data-edge={v === 0 ? 'start' : undefined} style={{ left: `${(v / duration) * 100}%` }}>{fmtClock(v)}</span>)}
                <svg className={styles.connectors} style={{ top: RULER }} width={plotW} height={rowsH} aria-hidden="true">
                  {connectors.map((c) => <Connector key={c.key} d={c.d} at={c.at} dot={c.dot} color={c.color} t={t} dim={related !== null && !(related.has(c.from) && related.has(c.to))} />)}
                </svg>
                <div className={styles.lanes} style={{ top: RULER, height: rowsH }} onKeyDown={onSpanKeys}>
                  {agents.map((agent, i) => (
                    <div key={agent.id} role="group" aria-label={`${agent.name} spans`} className={styles.lane} style={{ top: i * ROW, height: ROW }}>
                      {narrow && (
                        <span className={styles.caption} aria-hidden="true">
                          <span className={styles.dot} style={{ background: colors[i] }} />
                          {agent.name}
                        </span>
                      )}
                      <span className={styles.track} style={{ top: caption + (lane - BAR) / 2, height: BAR }}>
                        {byAgent[i]?.map((n) => (
                          <SpanButton
                            key={n.id}
                            n={n}
                            agentName={agent.name}
                            color={colors[i]!}
                            duration={duration}
                            width={plotW}
                            t={t}
                            tabbable={n.id === rovingId}
                            pinned={pinned === n.id}
                            dim={related !== null && !related.has(i)}
                            setRef={(el) => {
                              if (el) refs.current.set(n.id, el)
                              else refs.current.delete(n.id)
                            }}
                            onHover={(on) => setHover(on ? n.id : null)}
                            onFocusSpan={() => {
                              setRovingId(n.id)
                              setHover(n.id)
                            }}
                            onPin={() => select(pinned === n.id ? null : n.id)}
                          />
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
                <motion.span className={styles.playhead} style={{ left: playheadLeft, top: RULER, height: rowsH }} aria-hidden="true" />
                <motion.div className={styles.thumbWrap} style={{ left: playheadLeft, top: RULER }}>
                  <div
                    role="slider"
                    tabIndex={0}
                    aria-label="Time"
                    aria-valuemin={0}
                    aria-valuemax={Number(duration.toFixed(1))}
                    aria-valuenow={tick}
                    aria-valuetext={`${tick.toFixed(1)}s of ${fmtTime(duration)}`}
                    className={styles.thumb}
                    onKeyDown={onSliderKey}
                  />
                </motion.div>
              </div>
            </div>
          )}
        </div>

        {!loading && items.length > 0 && (
          <>
            <div className={styles.readout} aria-hidden="true">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={readout.key} className={styles.readoutInner} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: transitions.instant }} transition={transitions.enter}>
                  <span className={styles.dot} style={{ background: readout.color }} />
                  <span className={styles.readoutHead}>{readout.head}</span>
                  <span className={styles.readoutMeta}>{readout.meta}</span>
                  {readout.failed && <span className={styles.readoutFailed}>{readout.failed}</span>}
                </motion.div>
              </AnimatePresence>
            </div>
            <div className={styles.foot}>
              {!live && (
                <div className={styles.transport}>
                  <button type="button" className={styles.round} aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlay}>
                    {playing ? <Pause size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}
                  </button>
                  <button type="button" className={styles.round} aria-label="Replay from start" onClick={restart}>
                    <RotateCcw size={iconSize.md} aria-hidden="true" />
                  </button>
                  {speeds.length > 1 && <SegmentedControl label="Speed" value={String(speedNow)} onValueChange={(v) => setSpeedNow(Number(v))} options={speeds.map((s) => ({ value: String(s), label: `${s}x` }))} />}
                </div>
              )}
              <ul className={styles.legend} aria-label="Bar kinds">
                <li><span className={styles.swatch} data-kind="thinking" aria-hidden="true" />Reasoning</li>
                <li><span className={styles.swatch} data-kind="tool" aria-hidden="true" />Tool use</li>
                <li><span className={styles.swatch} data-kind="waiting" aria-hidden="true" />Waiting</li>
              </ul>
            </div>
          </>
        )}
        <span className={chartStyles.srTable} role="status" aria-live="polite">{announce}</span>
      </ChartCard>
    </div>
  )
}

/** Same component under the reference name. */
export const AgentTimeline = RunTimeline

export { RunTimelineDemo } from './run-timeline-demo'
