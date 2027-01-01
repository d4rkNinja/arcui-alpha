'use client'
import { AnimatePresence, motion, useAnimationFrame } from 'motion/react'
import { Code, GitPullRequestArrow, Inbox, Pause, Play, Rocket, SkipBack, SkipForward, Split } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { swap, transitions } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { arcGeometry, pointOnArc } from './agent-handoffs-geometry'
import s from './agent-handoffs.module.css'

/** One agent or tool that can hold the work. */
export interface HandoffAgent {
  /** Stable id used by `from` and `to`. */
  id: string
  /** Name under the mark. Keep it to a word or two. */
  name: string
  /** An icon or logo. The first letter of the name is used without one. */
  mark?: ReactNode
}

/** One pass of work from an agent to another. */
export interface Handoff {
  /** Id of the agent that passed the work on. */
  from: string
  /** Id of the agent that received it. */
  to: string
  /** A few words on what was passed. */
  note: string
  /** Tokens carried. A thicker arc carried more. */
  tokens: number
  /** Seconds the receiver then worked. This sets the length of the step in playback. */
  seconds: number
  /** Marks the pass as returned work. Left out, it is inferred when it goes left to whoever had passed work to the sender. */
  sentBack?: boolean
}

const icon = { size: iconSize.lg, 'aria-hidden': true } as const

/** Sample agents for a support fix, in order from left to right. */
export const handoffSampleAgents: HandoffAgent[] = [
  { id: 'inbox', name: 'Inbox', mark: <Inbox {...icon} /> },
  { id: 'triage', name: 'Triage', mark: <Split {...icon} /> },
  { id: 'engineer', name: 'Engineer', mark: <Code {...icon} /> },
  { id: 'reviewer', name: 'Reviewer', mark: <GitPullRequestArrow {...icon} /> },
  { id: 'release', name: 'Release', mark: <Rocket {...icon} /> },
]

/** Sample run: a bug report is fixed, sent back once in review, shipped and answered. */
export const handoffSampleSteps: Handoff[] = [
  { from: 'inbox', to: 'triage', note: 'A customer cannot export invoices', tokens: 1800, seconds: 22 },
  { from: 'triage', to: 'engineer', note: 'Reproduced, large exports time out', tokens: 6400, seconds: 48 },
  { from: 'engineer', to: 'reviewer', note: 'Streaming export with two tests', tokens: 12400, seconds: 64 },
  { from: 'reviewer', to: 'engineer', note: 'Handle an empty date range', tokens: 2100, seconds: 26 },
  { from: 'engineer', to: 'reviewer', note: 'Fixed, all tests pass', tokens: 3200, seconds: 30 },
  { from: 'reviewer', to: 'release', note: 'Approved for the next deploy', tokens: 1500, seconds: 18 },
  { from: 'release', to: 'inbox', note: 'Shipped, ready to reply', tokens: 900, seconds: 14 },
]

export interface AgentHandoffsProps {
  /** Who took part, from left to right. */
  agents?: HandoffAgent[]
  /** Every pass of work, in order. */
  handoffs?: Handoff[]
  /** Position in the run in seconds, when controlled. */
  time?: number
  /** Position on first render when uncontrolled. */
  defaultTime?: number
  /** Called while the timeline is moved, and once per handoff during playback. */
  onTimeChange?: (time: number) => void
  /** Seconds of the run that pass per real second during playback. */
  speed?: number
  /** When a live run appends handoffs while the playhead is at the end, play them. Uncontrolled time only. */
  follow?: boolean
  /** Heading and accessible name. */
  title?: string
  /** Class on the root element. */
  className?: string
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
const tokenText = (n: number) => (n < 1000 ? `${n} tokens` : `${+(n / 1000).toFixed(1)}k tokens`)
/** Share of a step spent travelling along the arc, before the receiver starts to work. */
const TRAVEL = 0.35

/**
 * Who passed the work to whom, as arcs you can play back. Passes to the right arch over the row and passes to the left arch
 * under it. Work returned to whoever sent it is coloured and labelled, and a thicker arc carried more tokens. On narrow screens the row turns into a column.
 */
export function AgentHandoffs({
  agents = handoffSampleAgents,
  handoffs = handoffSampleSteps,
  time,
  defaultTime = 0,
  onTimeChange,
  speed = 14,
  follow = true,
  title = 'Handoffs',
  className,
}: AgentHandoffsProps) {
  const reduced = useReducedMotion()
  const titleId = useId()
  const [inner, setInner] = useState(defaultTime)
  const [playing, setPlaying] = useState(false)
  const [width, setWidth] = useState(560)
  const stage = useRef<HTMLDivElement>(null)
  const held = useRef(0)

  const starts = handoffs.map((_, i) => handoffs.slice(0, i).reduce((sum, h) => sum + h.seconds, 0))
  const total = handoffs.reduce((sum, h) => sum + h.seconds, 0)
  // A live run grows. If the viewer was at the end, the new pass is played from its start instead of appearing finished.
  const [seenTotal, setSeenTotal] = useState(total)
  if (total !== seenTotal) {
    setSeenTotal(total)
    if (follow && time === undefined && total > seenTotal && inner >= seenTotal) {
      setInner(seenTotal)
      setPlaying(true)
    }
  }
  const now = clamp(time ?? inner, 0, total)
  const index = Math.max(0, starts.reduce((found, start, i) => (now >= start ? i : found), 0))
  const current = handoffs[index]
  const done = total > 0 && now >= total
  const progress = current ? clamp((now - starts[index]) / (current.seconds || 1), 0, 1) : 0
  const flight = reduced ? 1 : clamp(progress / TRAVEL, 0, 1)
  const work = clamp((progress - TRAVEL) / (1 - TRAVEL), 0, 1)
  // The caption rolls forward or back with the playhead.
  const [roll, setRoll] = useState<{ index: number; direction: 1 | -1 }>({ index, direction: 1 })
  if (roll.index !== index) setRoll({ index, direction: index > roll.index ? 1 : -1 })

  useLayoutEffect(() => {
    const node = stage.current
    if (!node) return
    const read = () => { if (node.clientWidth) setWidth(node.clientWidth) }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const seek = (next: number, report = true) => {
    const value = clamp(next, 0, total)
    if (time === undefined) setInner(value)
    if (report) onTimeChange?.(value)
  }

  useAnimationFrame((_, delta) => {
    if (!playing || reduced) return
    const next = Math.min(total, now + (Math.min(delta, 64) / 1000) * speed)
    seek(next, next >= total || starts.some((start) => start > now && start <= next))
    if (next >= total) setPlaying(false)
  })

  // Reduced motion keeps playback, one finished handoff at a time.
  useEffect(() => {
    if (!playing || !reduced) return
    held.current = window.setTimeout(() => {
      if (index >= handoffs.length - 1) {
        seek(total)
        setPlaying(false)
      } else seek(starts[index + 1] + handoffs[index + 1].seconds * 0.999)
    }, 1400)
    return () => window.clearTimeout(held.current)
  })

  const toggle = () => {
    if (!playing && done) seek(0)
    setPlaying((value) => !value)
  }
  const step = (direction: 1 | -1) => {
    setPlaying(false)
    const target = clamp(index + direction, 0, handoffs.length - 1)
    // Land where the message has arrived, so the whole arc is visible.
    seek(starts[target] + handoffs[target].seconds * TRAVEL)
  }

  const nameOf = (id: string) => agents.find((a) => a.id === id)?.name ?? id
  const layout = arcGeometry(width, agents.map((a) => a.id), handoffs)
  const arc = layout.arcs[index]
  const dot = arc ? pointOnArc(arc, flight) : null
  const sentence = current ? `${nameOf(current.from)} to ${nameOf(current.to)}: ${current.note}` : ''

  if (!handoffs.length || !agents.length) {
    return (
      <section className={cx(s.card, className)} aria-labelledby={titleId}>
        <h3 id={titleId} className={s.title}>{title}</h3>
        <p className={s.empty}>No handoffs yet</p>
      </section>
    )
  }

  return (
    <section className={cx(s.card, className)} aria-labelledby={titleId}>
      <header className={s.head}>
        <h3 id={titleId} className={s.title}>{title}</h3>
        <p className={s.clock}><span>{clock(now)}</span> of {clock(total)}</p>
      </header>

      <div ref={stage} className={s.stage} style={{ height: layout.height }} data-vertical={layout.vertical || undefined}>
        <svg className={s.arcs} width="100%" height={layout.height} aria-hidden="true">
          {layout.arcs.map((a, i) => {
            const state = i < index || done ? 'past' : i === index ? 'now' : 'next'
            return (
              <g key={i} data-state={state} data-back={a.rework || undefined}>
                <path className={s.arc} d={a.d} style={{ strokeWidth: state === 'next' ? undefined : a.weight }} />
                {state === 'now' && !done ? <path className={s.live} d={a.d} pathLength={1} strokeDasharray="1" strokeDashoffset={1 - flight} style={{ strokeWidth: a.weight }} /> : null}
                <path className={s.hit} d={a.d} onClick={() => { setPlaying(false); seek(starts[i] + handoffs[i].seconds * TRAVEL) }} />
              </g>
            )
          })}
          {dot && !done && !reduced && flight < 1 ? <circle className={s.packet} data-back={arc.rework || undefined} cx={dot.x} cy={dot.y} /> : null}
        </svg>
        {agents.map((agent, i) => {
          const node = layout.nodes[i]
          const receiving = !done && current.to === agent.id && flight >= 1
          const sending = !done && current.from === agent.id && flight < 1
          return (
            <div key={agent.id} className={s.agent} data-active={receiving || sending || undefined} style={{ left: node.x, top: node.y }} aria-hidden="true">
              <span className={s.mark}>
                {agent.mark ?? agent.name.charAt(0)}
                {receiving ? (
                  <svg className={s.ring} viewBox="0 0 44 44">
                    <circle cx="22" cy="22" r="21" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - work} />
                  </svg>
                ) : null}
              </span>
              <span className={s.name}>{agent.name}</span>
            </div>
          )
        })}
      </div>

      <div className={s.transport}>
        <Button variant="secondary" iconOnly aria-label="Previous handoff" disabled={index === 0 && now === 0} onClick={() => step(-1)}>
          <SkipBack size={iconSize.md} aria-hidden="true" />
        </Button>
        <Button iconOnly aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
          {playing ? <Pause size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}
        </Button>
        <Button variant="secondary" iconOnly aria-label="Next handoff" disabled={index === handoffs.length - 1} onClick={() => step(1)}>
          <SkipForward size={iconSize.md} aria-hidden="true" />
        </Button>
        <div className={s.rail}>
          <div className={s.segments} aria-hidden="true">
            {handoffs.map((h, i) => (
              <span key={i} data-back={layout.arcs[i]?.rework || undefined} style={{ flexGrow: h.seconds, '--filled': `${clamp((now - starts[i]) / (h.seconds || 1), 0, 1) * 100}%` } as CSSProperties} />
            ))}
          </div>
          <input
            type="range"
            className={s.scrub}
            min={0}
            max={total}
            step={1}
            value={Math.round(now)}
            aria-label="Time in the run"
            aria-valuetext={`${clock(now)}, handoff ${index + 1} of ${handoffs.length}, ${sentence}`}
            onChange={(event) => { setPlaying(false); seek(Number(event.target.value)) }}
          />
        </div>
      </div>

      <div className={s.caption} aria-live="polite">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={index} {...(reduced ? { initial: false, exit: { opacity: 0, transition: { duration: 0 } }, transition: transitions.instant } : swap(roll.direction))}>
            <p className={s.route}>
              <span>{index + 1} of {handoffs.length}</span>
              <span>{nameOf(current.from)} to {nameOf(current.to)}</span>
              {arc?.rework ? <span className={s.badge}>Sent back</span> : null}
            </p>
            <p className={s.note}>{current.note}</p>
            <p className={s.meta}>{tokenText(current.tokens)}, {current.seconds} s of work</p>
          </motion.div>
        </AnimatePresence>
      </div>

      <ol className={s.sr} aria-label="All handoffs">
        {handoffs.map((h, i) => (
          <li key={i}>{`${nameOf(h.from)} to ${nameOf(h.to)}: ${h.note}. ${tokenText(h.tokens)}, ${h.seconds} seconds.`}</li>
        ))}
      </ol>
    </section>
  )
}

/** A finished support fix, opened part way through so both directions show. Sample data. */
export function AgentHandoffsDemo() {
  return (
    <div className={s.demo}>
      <AgentHandoffs title="Invoice export fix" defaultTime={168} />
      <p className={s.sample}>Sample run.</p>
    </div>
  )
}
