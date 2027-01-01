'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Send } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { enter, pop, transitions } from '../../../design-system/motion/presets'
import { ElasticIndicator } from '../../../design-system/motion/indicator'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { Button } from '../../actions/button/button'
import { ChipGroup } from '../../inputs/chip-group/chip-group'
import { Select } from '../../inputs/select/select'
import { InlineCounter } from '../../kit/kit'
import { clamp, clock, usePlayback, type LoadStatus } from '../sim/sim'
import { SampleNote, StateGlyph, StateView, Transport, sim, type GlyphState } from '../sim/sim-parts'
import s from './agent-communication-network.module.css'

export interface NetworkAgent {
  id: string
  name: string
  /** Position in the diagram, as a percentage of its width and height. */
  x: number
  y: number
}
export interface NetworkMessage {
  id: string
  from: string
  to: string
  text: string
  /** When the message is sent, in virtual milliseconds. */
  at: number
}
/** A change to a link at a moment in the run. Messages sent afterwards route around a link that is down. */
export interface LinkChange { link: string; at: number; up: boolean }

export const sampleAgents: NetworkAgent[] = [
  { id: 'planner', name: 'Planner', x: 50, y: 13 },
  { id: 'research', name: 'Researcher', x: 15, y: 45 },
  { id: 'coder', name: 'Coder', x: 85, y: 45 },
  { id: 'runner', name: 'Runner', x: 72, y: 87 },
  { id: 'review', name: 'Reviewer', x: 28, y: 87 },
]
export const sampleLinks: [string, string][] = [['planner', 'research'], ['planner', 'coder'], ['planner', 'review'], ['research', 'coder'], ['coder', 'runner'], ['runner', 'review']]
export const sampleMessages: NetworkMessage[] = [
  { id: 'c1', from: 'planner', to: 'research', text: 'Find how retries are handled today', at: 0 },
  { id: 'c2', from: 'planner', to: 'coder', text: 'Draft a backoff helper', at: 600 },
  { id: 'c3', from: 'research', to: 'coder', text: 'Two call sites skip the retry', at: 2200 },
  { id: 'c4', from: 'coder', to: 'runner', text: 'Run the retry tests', at: 4000 },
  { id: 'c5', from: 'runner', to: 'planner', text: 'One test fails on the delay cap', at: 5600 },
  { id: 'c6', from: 'planner', to: 'coder', text: 'Cap the delay at 30 seconds', at: 7600 },
  { id: 'c7', from: 'coder', to: 'review', text: 'Ready for review', at: 9000 },
  { id: 'c8', from: 'review', to: 'planner', text: 'Approved, no blocking issues', at: 11000 },
]

const hop = 900
export const linkId = (a: string, b: string) => [a, b].sort().join(':')

/** Which links were up at a moment. Later changes to the same link win. */
export function linksAt(links: [string, string][], changes: LinkChange[], at: number) {
  const state = new Map(links.map(([a, b]) => [linkId(a, b), true]))
  for (const c of changes) if (c.at <= at) state.set(c.link, c.up)
  return links.filter(([a, b]) => state.get(linkId(a, b)))
}

/** The shortest path from one agent to another over the given links, or null when there is none. */
export function route(links: [string, string][], from: string, to: string): string[] | null {
  const queue: string[][] = [[from]]
  const seen = new Set([from])
  while (queue.length) {
    const path = queue.shift()!
    const last = path[path.length - 1]
    if (last === to) return path
    for (const [a, b] of links) {
      const next = a === last ? b : b === last ? a : null
      if (next && !seen.has(next)) {
        seen.add(next)
        queue.push([...path, next])
      }
    }
  }
  return null
}

export type Delivery = 'scheduled' | 'transit' | 'delivered' | 'failed'
export function deliveryAt(message: NetworkMessage, path: string[] | null, t: number): Delivery {
  if (t < message.at) return 'scheduled'
  if (!path) return 'failed'
  return t < message.at + (path.length - 1) * hop ? 'transit' : 'delivered'
}

export interface AgentCommunicationNetworkProps {
  /** Agents and where they sit in the diagram. */
  agents?: NetworkAgent[]
  /** Pairs of agent ids that can talk directly. */
  links?: [string, string][]
  /** Scripted messages of the sample run. */
  messages?: NetworkMessage[]
  /** Where the clock starts, in milliseconds. */
  startAt?: number
  /** Start playing on mount. Ignored under reduced motion. */
  autoplay?: boolean
  /** Shows a loading or error view in place of the network. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
  /** Called when a message is sent from the form. */
  onSend?: (message: NetworkMessage) => void
}

const glyph: Record<Delivery, GlyphState> = { scheduled: 'pending', transit: 'running', delivered: 'done', failed: 'failed' }
const requests = ['Share your latest findings', 'Please take another look', 'Status update, please', 'Hand me the open items']

/** Messages travelling between agents. Cut a link and later messages find another way round, or fail to arrive. */
export function AgentCommunicationNetwork({ agents = sampleAgents, links = sampleLinks, messages = sampleMessages, startAt = 2600, autoplay = false, status = 'ready', onRetry, onSend }: AgentCommunicationNetworkProps = {}) {
  const reduced = useReducedMotion()
  const [sent, setSent] = useState<NetworkMessage[]>([])
  const [changes, setChanges] = useState<LinkChange[]>([])
  const all = useMemo(() => [...messages, ...sent].sort((a, b) => a.at - b.at), [messages, sent])
  const routed = useMemo(() => all.map((m) => ({ m, path: route(linksAt(links, changes, m.at), m.from, m.to) })), [all, links, changes])
  const duration = Math.max(1, ...routed.map(({ m, path }) => m.at + (path ? path.length - 1 : 0) * hop)) + 600
  const pb = usePlayback({ duration, autoplay, initial: Math.min(startAt, duration), step: 33 })
  const t = pb.time
  const [focus, setFocus] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [from, setFrom] = useState(agents[0]?.id ?? '')
  const [to, setTo] = useState(agents[agents.length - 1]?.id ?? '')
  const count = useRef(0)

  const byId = useMemo(() => new Map(agents.map((a) => [a.id, a])), [agents])
  const name = (id: string) => byId.get(id)?.name ?? id
  const up = new Set(linksAt(links, changes, t).map(([a, b]) => linkId(a, b)))
  const flying = routed.filter(({ m, path }) => deliveryAt(m, path, t) === 'transit')
  // The log reads top to bottom in send order, with what has not been sent yet waiting below.
  const visible = routed.filter(({ m }) => !focus || m.from === focus || m.to === focus)
  const newest = visible.filter(({ m }) => m.at <= t).pop()?.m.id
  const chosen = routed.find((r) => r.m.id === picked)
  const trace = new Set((chosen?.path ?? []).slice(1).map((id, i) => linkId(chosen!.path![i], id)))
  const delivered = routed.filter(({ m, path }) => deliveryAt(m, path, t) === 'delivered').length
  const failed = routed.filter(({ m, path }) => deliveryAt(m, path, t) === 'failed').length

  // Keep the newest sent message in view inside the log, never scrolling the page.
  const log = useRef<HTMLOListElement>(null)
  const followed = picked && visible.some((r) => r.m.id === picked) ? picked : newest
  useEffect(() => {
    const box = log.current
    const row = box?.querySelector<HTMLElement>(`[data-id="${followed}"]`)
    if (box && row) box.scrollTo?.({ top: Math.max(0, row.offsetTop - box.clientHeight + row.offsetHeight * 2), behavior: reduced ? 'auto' : 'smooth' })
  }, [followed, status, reduced])
  const toggleLink = (id: string) => setLinks(up.has(id) ? [...up].filter((x) => x !== id) : [...up, id])

  const setLinks = (next: string[]) => {
    const at = Math.round(t)
    const flipped = links.map(([a, b]) => linkId(a, b)).filter((id) => up.has(id) !== next.includes(id))
    // A change made now replaces anything previously scheduled from this moment on for the same link.
    setChanges((list) => [...list.filter((c) => !(flipped.includes(c.link) && c.at >= at)), ...flipped.map((link) => ({ link, at, up: next.includes(link) }))])
  }
  const send = () => {
    if (!from || !to || from === to) return
    const n = ++count.current
    const message = { id: `u${n}`, from, to, text: requests[(n - 1) % requests.length], at: Math.round(t) }
    setSent((list) => [...list, message])
    setPicked(message.id)
    onSend?.(message)
    pb.play()
  }
  const starts = [...new Set(all.map((m) => m.at))]
  const jump = (dir: 1 | -1) => {
    const target = dir === 1 ? starts.find((v) => v > t + 1) : [...starts].reverse().find((v) => v < t - 1)
    pb.pause()
    pb.seek(target ?? (dir === 1 ? duration : 0))
  }
  const reset = () => {
    pb.pause()
    pb.seek(Math.min(startAt, duration))
    setSent([])
    setChanges([])
    setPicked(null)
    setFocus(null)
    count.current = 0
  }
  /** Which hop of a route a message is on, and how far along it. Reduced motion parks it half way. */
  const hopOf = (path: string[], elapsed: number) => {
    const along = elapsed / hop
    const i = clamp(Math.floor(along), 0, path.length - 2)
    return { p: byId.get(path[i])!, q: byId.get(path[i + 1])!, f: reduced ? 0.5 : clamp(along - i, 0, 1) }
  }
  const options = agents.map((a) => ({ value: a.id, label: a.name }))

  return (
    <section className={sim.root} aria-labelledby="acn-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="acn-title" className={sim.title}>Agent network</h3>
          <p className={sim.sub}>Watch messages hop between agents. Cut a link and see what finds another way round.</p>
        </div>
        <Button size="sm" variant="ghost" onClick={reset}>Reset</Button>
      </header>
      <StateView status={status} empty={!agents.length} emptyText="There are no agents in this network." error="The network could not be loaded." onRetry={onRetry} rows={5}>
        <div className={sim.stack}>
          <Transport playback={pb} label="Network clock" marks={starts} onPrev={() => jump(-1)} onNext={() => jump(1)} />
          <p className={s.tally}>
            <span><InlineCounter value={delivered} /> delivered</span>
            <span><InlineCounter value={flying.length} /> in transit</span>
            <span><InlineCounter value={failed} /> undeliverable</span>
          </p>
          <div className={s.split}>
            <div className={s.column}>
              <div className={s.map} role="group" aria-label="Agents. Select one to filter the messages.">
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  {links.map(([a, b]) => {
                    const p = byId.get(a)
                    const q = byId.get(b)
                    if (!p || !q) return null
                    const id = linkId(a, b)
                    return (
                      <g key={id} className={s.edge} data-down={!up.has(id) || undefined} data-trace={trace.has(id) || undefined}>
                        <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} className={s.link} vectorEffect="non-scaling-stroke" />
                        {/* A wide invisible stroke, so a line can be cut where it is drawn. The chips below do the same from the keyboard. */}
                        <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} className={s.hit} vectorEffect="non-scaling-stroke" onClick={() => toggleLink(id)}>
                          <title>{`${up.has(id) ? 'Cut' : 'Restore'} ${name(a)} to ${name(b)}`}</title>
                        </line>
                      </g>
                    )
                  })}
                  {flying.map(({ m, path }) => {
                    const { p, q, f } = hopOf(path!, t - m.at)
                    // The hops already made, then the part of this one covered so far.
                    const done = path!.slice(0, path!.indexOf(p.id) + 1).map((id) => byId.get(id)!)
                    return <polyline key={m.id} className={s.trail} points={[...done.map((n) => `${n.x},${n.y}`), `${p.x + (q.x - p.x) * f},${p.y + (q.y - p.y) * f}`].join(' ')} vectorEffect="non-scaling-stroke" />
                  })}
                </svg>
                {flying.map(({ m, path }) => {
                  const { p, q, f } = hopOf(path!, t - m.at)
                  return <span key={m.id} className={s.packet} aria-hidden="true" data-picked={m.id === picked || undefined} style={{ transform: `translate(${p.x + (q.x - p.x) * f}%, ${p.y + (q.y - p.y) * f}%)` }} />
                })}
                {agents.map((a) => {
                  const arrivals = routed.filter(({ m, path }) => path && m.to === a.id && t >= m.at + (path.length - 1) * hop)
                  const receiving = arrivals.some(({ m, path }) => t < m.at + (path!.length - 1) * hop + 700)
                  return (
                    <button key={a.id} type="button" className={s.node} style={{ '--x': `${a.x}%`, '--y': `${a.y}%` } as CSSProperties} data-receiving={receiving || undefined} aria-pressed={focus === a.id} aria-label={arrivals.length ? `${a.name} ${arrivals.length} received` : a.name} onClick={() => setFocus((f) => (f === a.id ? null : a.id))}>
                      {a.name}{' '}
                      <AnimatePresence initial={false}>
                        {arrivals.length > 0 && <motion.span key={arrivals.length} className={s.badge} aria-hidden="true" {...(reduced ? {} : pop)}>{arrivals.length}</motion.span>}
                      </AnimatePresence>
                    </button>
                  )
                })}
              </div>
              <div className={s.field}>
                <span className={sim.faint} aria-hidden="true">Links that are up. Press a line or a name to cut it.</span>
                <ChipGroup label="Links that are up" multiple value={[...up]} onValueChange={setLinks} options={links.map(([a, b]) => ({ value: linkId(a, b), label: `${name(a)} · ${name(b)}` }))} />
              </div>
            </div>
            <div className={s.column}>
              <div className={s.compose}>
                <Select label="From" value={from} onValueChange={(v) => { if (v === to) setTo(from); setFrom(v) }} options={options} />
                <Select label="To" value={to} onValueChange={(v) => { if (v === from) setFrom(to); setTo(v) }} options={options} />
                <Button variant="primary" onClick={send} disabled={from === to}><Send size={iconSize.md} aria-hidden="true" />Send</Button>
              </div>
              <h4 className={sim.subtitle}>{focus ? `Messages with ${name(focus)}` : 'Messages'}</h4>
              <ol className={s.log} ref={log}>
                <ElasticIndicator selector="li[data-selected]" className={s.marker} />
                <AnimatePresence initial={false} mode="popLayout">
                  {visible.map(({ m, path }) => {
                    const state = deliveryAt(m, path, t)
                    const via = path && path.length > 2 ? `, via ${path.slice(1, -1).map(name).join(' and ')}` : ''
                    const word = state === 'scheduled' ? `Sends at ${clock(m.at)}` : `${state === 'failed' ? 'No route' : state === 'transit' ? 'In transit' : 'Delivered'}, sent ${clock(m.at)}`
                    return (
                      <motion.li key={m.id} data-id={m.id} data-state={state} data-selected={m.id === picked ? '' : undefined} layout={reduced ? false : 'position'}
                        {...(reduced ? {} : { initial: enter.initial, animate: enter.animate, exit: { opacity: 0, transition: transitions.exit }, transition: transitions.layout })}>
                        <button type="button" className={s.message} aria-pressed={m.id === picked} onClick={() => setPicked((p) => (p === m.id ? null : m.id))}>
                          <StateGlyph state={glyph[state]} />
                          <span className={s.text}>
                            <span>{m.text}</span>
                            <span className={s.meta}>{name(m.from)} to {name(m.to)}{via}. {word}</span>
                          </span>
                        </button>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ol>
              {!visible.length && <p className={s.none}>This agent has no messages.</p>}
            </div>
          </div>
        </div>
      </StateView>
      <SampleNote />
    </section>
  )
}
