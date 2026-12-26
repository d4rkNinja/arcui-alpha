'use client'
import { AnimatePresence, motion, useAnimationFrame, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react'
import { Asterisk, Bot, Check, Database, FileText, GitBranch, Pause, Play, RotateCcw, Search, Sparkles, Wrench, XCircle, Aperture, CornerDownRight } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp as clampBetween, cx } from '../../../utilities/cx'
import styles from './run-timeline.module.css'

/** Clamp to 0..1 unless another range is given. */
const clamp = (value: number, min = 0, max = 1) => clampBetween(value, min, max)

/* ---------- types ---------- */

export type Segment = { at: number; len: number; kind: 'think' | 'tool' | 'wait'; label: string }

export interface AgentTimelineAgent {
  /** Stable id used by spans and handoffs. */
  id: string
  /** Name drawn in the label column. */
  name: string
  /** Model name. A mark is inferred for Claude, GPT and Gemini. */
  model?: string
  /** Short description of the role. */
  role?: string
  /** CSS color for the row. */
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
  /** Rows, the first is the orchestrator. */
  agents: AgentTimelineAgent[]
  /** Everything the agents did. */
  spans: AgentTimelineSpan[]
  /** Work handed between agents. */
  handoffs?: AgentTimelineHandoff[]
  /** Length of the run in seconds. Defaults to the last span end. */
  duration?: number
}

export interface RunTimelineProps {
  /** The run to show. Defaults to a sample incident investigation. */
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
  /** Class on the root element. */
  className?: string
  /** Inline style on the root. */
  style?: CSSProperties
}

/* ---------- sample ---------- */

const SAMPLE_SECONDS = 26.4

const SAMPLE: AgentTimelineRun = {
  title: 'Checkout conversion drop on Oct 14',
  duration: SAMPLE_SECONDS,
  agents: [
    { id: 'lead', name: 'Orchestrator', model: 'Claude Opus 5.5', color: 'var(--accent)', price: 6 },
    { id: 'checker', name: 'Checker', model: 'GPT-6 Luna', color: 'var(--text-secondary)', price: 3 },
    { id: 'researcher', name: 'Researcher', model: 'Claude Sonnet 5.5', color: 'var(--tone-violet)', price: 3 },
    { id: 'analyst', name: 'Analyst', model: 'Claude Haiku 5.5', color: 'var(--tone-amber)', price: 1 },
    { id: 'writer', name: 'Writer', model: 'Gemini 3.8 Flash', color: 'var(--tone-teal)', price: 0.6 },
  ],
  spans: [
    { agentId: 'lead', kind: 'thinking', start: 0, end: 1.9, label: 'Planned the investigation', tokens: 2400 },
    { agentId: 'lead', kind: 'waiting', start: 1.9, end: 13.8, label: 'Waiting on the subagents' },
    { agentId: 'lead', kind: 'thinking', start: 13.8, end: 15.2, label: 'Reviewed the findings', tokens: 900 },
    { agentId: 'lead', kind: 'waiting', start: 15.2, end: 23, label: 'Waiting on the writer' },
    { agentId: 'lead', kind: 'thinking', start: 23, end: 26.4, label: 'Wrote the final report', tokens: 1800 },
    { agentId: 'checker', kind: 'thinking', start: 3.3, end: 3.9, label: 'Read the funnel events', tokens: 900 },
    { agentId: 'checker', kind: 'tool', tool: 'Web search', start: 4, end: 9, label: 'Checked the payment provider status page', tokens: 400 },
    { agentId: 'researcher', kind: 'thinking', start: 2.9, end: 3.4, label: 'Chose where to look', tokens: 1100 },
    { agentId: 'researcher', kind: 'tool', tool: 'GitHub', start: 3.6, end: 8, label: 'Searched the Oct 13 release notes', tokens: 600 },
    { agentId: 'researcher', kind: 'thinking', start: 8, end: 9.4, label: 'Summarized the changes', tokens: 1500 },
    { agentId: 'analyst', kind: 'thinking', start: 2.3, end: 2.9, label: 'Wrote the conversion query', tokens: 800 },
    { agentId: 'analyst', kind: 'tool', tool: 'PostgreSQL', start: 3.1, end: 5.2, label: 'Conversion query timed out', detail: 'Hit the 2s statement timeout on a full scan of orders', tokens: 410, status: 'failed' },
    { agentId: 'analyst', kind: 'thinking', start: 5.3, end: 5.9, label: 'Narrowed the query to one day', tokens: 600 },
    { agentId: 'analyst', kind: 'tool', tool: 'PostgreSQL', start: 6, end: 10.5, label: 'Ran the narrowed query', tokens: 700, retry: true },
    { agentId: 'analyst', kind: 'thinking', start: 10.5, end: 11.8, label: 'Compared checkout steps by device', tokens: 1200 },
    { agentId: 'writer', kind: 'thinking', start: 15.6, end: 17, label: 'Outlined the write-up', tokens: 1700 },
    { agentId: 'writer', kind: 'tool', tool: 'Notion', start: 17, end: 19, label: 'Saved the draft', tokens: 300 },
    { agentId: 'writer', kind: 'thinking', start: 19, end: 22.5, label: 'Polished the write-up', tokens: 4200 },
  ],
  handoffs: [
    { from: 'lead', to: 'analyst', at: 2, label: 'Find where checkout drops off' },
    { from: 'lead', to: 'researcher', at: 2.6, label: 'Look for risky changes' },
    { from: 'lead', to: 'checker', at: 3.2, label: 'Check the payment provider' },
    { from: 'checker', to: 'lead', at: 9, label: 'The provider is healthy' },
    { from: 'researcher', to: 'lead', at: 9.4, label: 'A new address form shipped Oct 13' },
    { from: 'analyst', to: 'lead', at: 11.8, label: 'Mobile drops at the address step' },
    { from: 'lead', to: 'writer', at: 15.4, label: 'Write this up' },
    { from: 'writer', to: 'lead', at: 22.5, label: 'Draft is ready' },
  ],
}

const PALETTE = ['var(--accent)', 'var(--text-secondary)', 'var(--tone-violet)', 'var(--tone-amber)', 'var(--tone-teal)', 'var(--tone-rose)', 'var(--tone-sky)', 'var(--tone-orchid)']
const ROW = 44

/* ---------- small helpers ---------- */

function ModelMark({ model }: { model?: string }) {
  if (!model) return null
  if (/claude/i.test(model)) return <Asterisk size={12} className={styles.markClaude} aria-hidden="true" />
  if (/gpt/i.test(model)) return <Aperture size={12} className={styles.markGpt} aria-hidden="true" />
  if (/gemini/i.test(model)) return <Sparkles size={12} className={styles.markGemini} aria-hidden="true" />
  return <Bot size={12} aria-hidden="true" />
}

function ToolMark({ tool }: { tool?: string }) {
  if (!tool) return null
  if (/postgres|sql|database/i.test(tool)) return <Database size={12} aria-hidden="true" />
  if (/github|git/i.test(tool)) return <GitBranch size={12} aria-hidden="true" />
  if (/search|web/i.test(tool)) return <Search size={12} aria-hidden="true" />
  if (/notion|doc/i.test(tool)) return <FileText size={12} aria-hidden="true" />
  return <Wrench size={12} aria-hidden="true" />
}

const fmtTime = (v: number) => `${v.toFixed(1)}s`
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

const tickStep = (duration: number) => [1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => duration / s <= 6) ?? 600

/* ---------- span button ---------- */

interface SpanButtonProps {
  n: Norm
  agentName: string
  color: string
  duration: number
  t: MotionValue<number>
  tabbable: boolean
  pinned: boolean
  dim: boolean
  setRef: (el: HTMLButtonElement | null) => void
  onHover: (on: boolean) => void
  onFocusSpan: () => void
  onPin: () => void
}

function SpanButton({ n, agentName, color, duration, t, tabbable, pinned, dim, setRef, onHover, onFocusSpan, onPin }: SpanButtonProps) {
  const { span } = n
  const length = Math.max(n.end - n.start, 0.001)
  const clip = useTransform(t, (v) => `inset(0 ${((1 - clamp((v - n.start) / length)) * 100).toFixed(2)}% 0 0)`)
  const visibility = useTransform(t, (v) => (v >= n.start ? 'visible' : 'hidden'))
  const failedAmount = useTransform(t, (v) => (span.status === 'failed' ? clamp((v - n.end) / 0.15) : 0))
  const failed = span.status === 'failed'
  const name = [
    agentName,
    span.kind === 'tool' ? `tool call${span.tool ? ` with ${span.tool}` : ''}` : span.kind,
    failed ? 'failed' : '',
  ]
    .filter(Boolean)
    .join(', ')
  const aria = `${name}: ${span.label}, ${n.start.toFixed(1)}s to ${n.end.toFixed(1)}s${span.tokens ? `, ${span.tokens.toLocaleString('en-US')} tokens` : ''}`
  return (
    <motion.button
      ref={setRef}
      type="button"
      data-span={n.id}
      className={styles.span}
      data-kind={span.kind}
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
        {failed ? <motion.span className={styles.failedFill} style={{ opacity: failedAmount }} /> : null}
        {span.retry ? <RotateCcw size={10} className={styles.retry} aria-hidden="true" /> : null}
      </motion.span>
      {failed ? (
        <motion.span className={styles.failedMark} style={{ opacity: failedAmount }} aria-hidden="true">
          <XCircle size={11} />
        </motion.span>
      ) : null}
    </motion.button>
  )
}

/* ---------- connector ---------- */

function Connector({ d, at, dot, color, dotAt, t, dim }: { d: string; at: number; dot: { x: number; y: number }; color: string; dotAt: number; t: MotionValue<number>; dim: boolean }) {
  const draw = useTransform(t, (v) => clamp((v - at) / 0.36))
  const dotOpacity = useTransform(t, (v) => (v >= dotAt ? 1 : 0))
  return (
    <g style={{ color, opacity: dim ? 0.25 : 1 }}>
      <motion.path d={d} className={styles.connector} style={{ pathLength: draw }} />
      <motion.circle cx={dot.x} cy={dot.y} r={3.5} className={styles.port} style={{ opacity: dotOpacity }} />
    </g>
  )
}

/** Replay one orchestrated agent run on a shared time axis, with handoffs, tool calls and a scrubbable playhead. */
export function RunTimeline({
  run,
  agents: agentsProp,
  spans: spansProp,
  handoffs: handoffsProp,
  title,
  autoPlay,
  speed = 1,
  speeds = [1, 2],
  live = false,
  onSpanSelect,
  onComplete,
  className,
  style,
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
  const [tick, setTick] = useState(0)
  const [hover, setHover] = useState<string | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)
  const [rovingId, setRovingId] = useState<string>(items[0]?.id ?? '')
  const visible = useRef(true)
  const started = useRef(false)
  const root = useRef<HTMLElement>(null)
  const plotRef = useRef<HTMLDivElement>(null)
  const refs = useRef(new Map<string, HTMLButtonElement>())
  const dragging = useRef<{ resume: boolean } | null>(null)
  const startedAt = useRef(0)
  const completed = useRef(false)
  const [plotW, setPlotW] = useState(0)

  useEffect(() => {
    const node = plotRef.current
    if (!node) return
    const measure = () => setPlotW(node.offsetWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const finish = useCallback(() => {
    setPlaying(false)
    setDone(true)
    setAnnounce(`Run finished`)
    if (!completed.current) {
      completed.current = true
      onComplete?.()
    }
  }, [onComplete])

  useMotionValueEvent(t, 'change', (v) => {
    const half = Math.round(v * 2) / 2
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
  const timeText = useTransform(t, fmtTime)
  const tokenText = useTransform(t, (v) => `${fmtTokens(tokensAt(v))} tokens`)
  const costText = useTransform(t, (v) => fmtCost(costAt(v)))
  const busy = items.filter((n) => n.span.kind !== 'waiting').reduce((sum, n) => sum + (n.end - n.start), 0)
  const speedup = duration > 0 ? busy / duration : 1
  const totalTokens = items.reduce((sum, n) => sum + (n.span.tokens ?? 0), 0)
  const totalCost = items.reduce((sum, n) => sum + ((n.span.tokens ?? 0) / 1e6) * price(n.agent), 0)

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
  const connectors = useMemo(() => {
    if (plotW === 0) return []
    return handoffs.flatMap((h, i) => {
      const a = indexOf.get(h.from)
      const b = indexOf.get(h.to)
      if (a === undefined || b === undefined) return []
      const x = (h.at / duration) * plotW
      const ya = a * ROW + ROW / 2
      const yb = b * ROW + ROW / 2
      const dir = yb > ya ? 1 : -1
      const dispatch = a < b
      const r = 5
      if (dispatch) {
        const targetSpan = byAgent[b].find((n) => n.start >= h.at - 0.05)
        const xt = targetSpan ? (targetSpan.start / duration) * plotW : x + 12
        const y0 = ya + 15 * dir
        return [{ key: `h${i}`, d: `M${x} ${y0} V${yb - r * dir} Q${x} ${yb} ${x + r} ${yb} H${Math.max(xt, x + r)}`, dot: { x, y: y0 }, color: colors[b], at: h.at, from: a, to: b }]
      }
      const last = [...byAgent[a]].reverse().find((n) => n.end <= h.at + 0.15)
      const xe = last ? (last.end / duration) * plotW : x
      const y1 = yb - 15 * dir
      const hx = Math.max(x - xe, 0)
      const d = hx > r * 2 ? `M${xe} ${ya} H${x - r} Q${x} ${ya} ${x} ${ya + r * dir} V${y1}` : `M${x} ${ya} V${y1}`
      return [{ key: `h${i}`, d, dot: { x, y: y1 }, color: colors[a], at: h.at, from: a, to: b }]
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handoffs, plotW, duration, byAgent, indexOf])

  const step = tickStep(duration)
  const ticks: number[] = []
  for (let v = 0; v <= duration + 0.001; v += step) ticks.push(v)
  const rowsH = agents.length * ROW
  const playheadLeft = useTransform(t, (v) => `${(clamp(v / duration) * 100).toFixed(3)}%`)
  const playheadOpacity = useTransform(t, (v) => (v >= duration ? 0 : 1))

  const cardFor = (n: Norm) => {
    const agent = agents[n.agent]
    const tool = n.span.tool
    const failed = n.span.status === 'failed'
    return (
      <div className={styles.cardInner}>
        <span className={styles.cardHead}>
          <span className={styles.dot} style={{ background: colors[n.agent] }} />
          <span className={styles.cardName}>{agent.name}</span>
          {agent.model ? <span className={styles.cardModel}>{agent.model}</span> : null}
        </span>
        <span className={styles.cardTitle}>{n.span.label}</span>
        <span className={styles.cardMeta}>
          {tool ? (
            <>
              <ToolMark tool={tool} />
              {tool}
              <span aria-hidden="true">·</span>
            </>
          ) : (
            <span className={styles.kind}>{n.span.kind}</span>
          )}
          {(n.end - n.start).toFixed(1)}s
          {n.span.tokens ? (
            <>
              <span aria-hidden="true">·</span>
              {n.span.tokens.toLocaleString('en-US')} tokens
            </>
          ) : null}
        </span>
        {failed ? (
          <span className={styles.cardFailed}>
            <XCircle size={13} aria-hidden="true" />
            Failed{n.span.detail ? `: ${n.span.detail}` : ''}
          </span>
        ) : null}
        {n.span.retry ? (
          <span className={styles.cardMeta}>
            <RotateCcw size={12} aria-hidden="true" />
            Retry of the failed call
          </span>
        ) : null}
      </div>
    )
  }

  const cardTop = active ? active.agent * ROW : 0
  const flip = cardTop < 150
  const cardLeft = active ? ((active.start + (active.end - active.start) / 2) / duration) * 100 : 0
  const summary: ReactNode = done ? (
    <span className={styles.summary}>
      <Check size={13} className={styles.check} aria-hidden="true" />
      {agents.length} agents <span aria-hidden="true">·</span> {fmtTime(duration)} <span aria-hidden="true">·</span> {speedup.toFixed(1)}x faster than sequential <span aria-hidden="true">·</span> {fmtCost(totalCost)}
      <span className={styles.srOnly}>, {fmtTokens(totalTokens)} tokens</span>
    </span>
  ) : (
    <span className={styles.summary}>
      {playing ? 'Running' : 'Paused'} <span aria-hidden="true">·</span> <motion.span className={styles.num}>{timeText}</motion.span> <span aria-hidden="true">·</span>{' '}
      <motion.span className={styles.num}>{tokenText}</motion.span> <span aria-hidden="true">·</span> <motion.span>{costText}</motion.span>
    </span>
  )

  return (
    <section ref={root} className={cx(styles.root, className)} style={style} aria-label={heading}>
      <header className={styles.head}>
        <h3 className={styles.title}>{heading}</h3>
        <p className={styles.status}>{summary}</p>
      </header>
      <div className={styles.frame}>
        <div className={styles.labels} style={{ height: rowsH }}>
          {agents.map((agent, i) => (
            <div key={agent.id} className={styles.label} style={{ height: ROW }}>
              <span className={styles.dot} style={{ background: colors[i] }} />
              <span className={styles.labelText}>
                <span className={styles.agentName}>{agent.name}</span>
                {agent.model ? (
                  <span className={styles.model}>
                    <ModelMark model={agent.model} />
                    {agent.model}
                  </span>
                ) : null}
              </span>
            </div>
          ))}
        </div>
        <div
          ref={plotRef}
          className={styles.plot}
          style={{ height: rowsH + 40 }}
          onPointerDown={onPlotDown}
          onPointerMove={onPlotMove}
          onPointerUp={onPlotUp}
          onPointerCancel={onPlotUp}
        >
          {ticks.map((v) => (
            <span key={`g${v}`} className={styles.grid} style={{ left: `${(v / duration) * 100}%`, height: rowsH }} />
          ))}
          <span className={styles.axisLine} style={{ top: rowsH }} />
          {ticks.map((v) => (
            <span key={`t${v}`} className={styles.tick} style={{ left: `${(v / duration) * 100}%`, top: rowsH + 14 }}>
              {v}s
            </span>
          ))}
          <div className={styles.lanes} style={{ height: rowsH }} onKeyDown={onSpanKeys}>
            {agents.map((agent, i) => (
              <div key={agent.id} role="group" aria-label={`${agent.name} spans`} className={styles.lane} style={{ top: i * ROW, height: ROW }}>
                {byAgent[i].map((n) => (
                  <SpanButton
                    key={n.id}
                    n={n}
                    agentName={agent.name}
                    color={colors[i]}
                    duration={duration}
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
              </div>
            ))}
          </div>
          <svg className={styles.connectors} width={plotW} height={rowsH} aria-hidden="true">
            {connectors.map((c) => (
              <Connector key={c.key} d={c.d} at={c.at} dot={c.dot} color={c.color} dotAt={c.at} t={t} dim={related !== null && !(related.has(c.from) && related.has(c.to))} />
            ))}
          </svg>
          <motion.span className={styles.playhead} style={{ left: playheadLeft, height: rowsH, opacity: playheadOpacity }} aria-hidden="true" />
          <motion.div className={styles.thumbWrap} style={{ left: playheadLeft, top: rowsH }}>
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
          <AnimatePresence>
            {active ? (
              <motion.div
                key={active.id}
                className={styles.card}
                aria-hidden="true"
                style={{ left: `clamp(8.75rem, ${cardLeft}%, calc(100% - 8.75rem))`, top: flip ? cardTop + ROW + 6 : cardTop - 6, translate: flip ? '-50% 0' : '-50% -100%' }}
                initial={reduced ? false : { opacity: 0, y: flip ? -4 : 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={transitions.enter}
              >
                {cardFor(active)}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
      <div className={styles.controls}>
        {live ? null : (
          <>
            <button type="button" className={styles.round} aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlay}>
              {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
            </button>
            <button type="button" className={styles.plain} aria-label="Restart" onClick={restart}>
              <RotateCcw size={15} aria-hidden="true" />
            </button>
            {speeds.length > 1 ? (
              <div className={styles.speeds} role="radiogroup" aria-label="Speed">
                {speeds.map((s) => (
                  <button key={s} type="button" role="radio" aria-checked={speedNow === s} className={styles.speed} onClick={() => setSpeedNow(s)}>
                    {s}x
                  </button>
                ))}
              </div>
            ) : null}
          </>
        )}
        <ul className={styles.legend}>
          <li><span className={cx(styles.swatch, styles.swThink)} aria-hidden="true" />Thinking</li>
          <li><span className={cx(styles.swatch, styles.swTool)} aria-hidden="true" />Tool call</li>
          <li><span className={cx(styles.swatch, styles.swWait)} aria-hidden="true" />Waiting</li>
          <li><CornerDownRight size={12} aria-hidden="true" />Handoff</li>
          <li><XCircle size={12} className={styles.legendFail} aria-hidden="true" />Failed</li>
        </ul>
      </div>
      <span className={styles.srOnly} role="status" aria-live="polite">{announce}</span>
    </section>
  )
}

/** Same component under the reference name. */
export const AgentTimeline = RunTimeline
