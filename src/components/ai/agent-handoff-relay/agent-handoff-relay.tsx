'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Package, Pause, Play, RotateCcw, Scissors, Send, X } from 'lucide-react'
import { useEffect, useReducer, useRef, useState } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { cascade, enter, shake, transitions } from '../../../design-system/motion/presets'
import { ElasticIndicator } from '../../../design-system/motion/indicator'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { Button } from '../../actions/button/button'
import { ChipGroup } from '../../inputs/chip-group/chip-group'
import { Switch } from '../../inputs/switch/switch'
import { clamp, clock, group, useKeepFocus, type LoadStatus } from '../sim/sim'
import { Meter, SampleNote, StateGlyph, StateView, Swap, sim, type GlyphState } from '../sim/sim-parts'
import s from './agent-handoff-relay.module.css'

/** One piece of context that can be handed over. */
export interface RelayContext {
  id: string
  /** A word or two naming it. */
  label: string
  /** Its size. A heavier packet takes the receiver longer to read. */
  tokens: number
}
export interface RelayAgent {
  id: string
  name: string
  /** Ids of the context it cannot start without. It sends the work back if one is missing. */
  needs: string[]
  /** What its own work adds, available to later handoffs. */
  adds: RelayContext
  /** Lines it writes while it works. */
  log: string[]
}

export const sampleRelayContext: RelayContext[] = [
  { id: 'goal', label: 'Goal', tokens: 240 },
  { id: 'constraints', label: 'Constraints', tokens: 380 },
  { id: 'chat', label: 'Chat history', tokens: 5200 },
]
export const sampleRelayAgents: RelayAgent[] = [
  { id: 'planner', name: 'Planner', needs: [], adds: { id: 'plan', label: 'Plan', tokens: 620 }, log: ['Split the request', 'Ordered the steps'] },
  { id: 'research', name: 'Researcher', needs: ['goal', 'plan'], adds: { id: 'findings', label: 'Findings', tokens: 1400 }, log: ['Searched the docs', 'Read client.ts', 'Two call sites skip the retry'] },
  { id: 'coder', name: 'Coder', needs: ['plan', 'findings', 'constraints'], adds: { id: 'patch', label: 'Patch', tokens: 2100 }, log: ['Added a backoff helper', 'Capped the delay at 30s', 'Updated 2 call sites'] },
  { id: 'review', name: 'Reviewer', needs: ['goal', 'patch'], adds: { id: 'verdict', label: 'Verdict', tokens: 180 }, log: ['Read the diff', 'No blocking issues'] },
]

export type RelayPhase = 'packing' | 'sending' | 'checking' | 'working' | 'returning' | 'done'
export interface RelayRecord { id: number; from: string; to: string; tokens: number; outcome: 'accepted' | 'refused' | 'cancelled'; missing: string[] }
export interface RelayState { holder: number; phase: RelayPhase; elapsed: number; packet: string[]; pool: RelayContext[]; history: RelayRecord[] }
export type RelayAction =
  | { type: 'pack'; packet: string[] }
  | { type: 'send' }
  | { type: 'cancel' }
  | { type: 'tick'; ms: number; agents: RelayAgent[]; auto: boolean }
  | { type: 'reset'; context: RelayContext[]; agents: RelayAgent[] }

/** Simulated time for each leg, in milliseconds. */
export const relayTimes = { send: 1000, check: 600, back: 700, pause: 500 }
export const packetTokens = (pool: RelayContext[], packet: string[]) => pool.reduce((n, c) => n + (packet.includes(c.id) ? c.tokens : 0), 0)
/** Reading takes longer the more is handed over, so a lean packet finishes sooner. */
export const workTime = (tokens: number) => 1200 + Math.min(3600, Math.round(tokens / 3))

export function initRelay(context: RelayContext[], agents: RelayAgent[]): RelayState {
  // The first agent has already done its part, so there is something to hand over straight away.
  const pool = agents[0] ? [...context, agents[0].adds] : context
  return { holder: 0, phase: agents.length > 1 ? 'packing' : 'done', elapsed: 0, packet: pool.map((c) => c.id), pool, history: [] }
}

export function relayReducer(st: RelayState, a: RelayAction): RelayState {
  switch (a.type) {
    case 'reset': return initRelay(a.context, a.agents)
    case 'pack': return st.phase === 'packing' ? { ...st, packet: a.packet } : st
    case 'send': return st.phase === 'packing' ? { ...st, phase: 'sending', elapsed: 0 } : st
    // The work can be called back until the receiver has accepted it.
    case 'cancel': return st.phase === 'sending' || st.phase === 'checking' ? { ...st, phase: 'returning', elapsed: 0 } : st
    case 'tick': {
      const elapsed = st.elapsed + a.ms
      const from = a.agents[st.holder]
      const to = a.agents[st.holder + 1]
      if (!from || !to) return st
      const record = (outcome: RelayRecord['outcome'], missing: string[] = []): RelayRecord[] => [{ id: st.history.length + 1, from: from.id, to: to.id, tokens: packetTokens(st.pool, st.packet), outcome, missing }, ...st.history]
      switch (st.phase) {
        case 'packing':
          return a.auto && elapsed >= relayTimes.pause ? { ...st, phase: 'sending', elapsed: 0 } : { ...st, elapsed }
        case 'sending':
          return elapsed >= relayTimes.send ? { ...st, phase: 'checking', elapsed: 0 } : { ...st, elapsed }
        case 'checking': {
          if (elapsed < relayTimes.check) return { ...st, elapsed }
          const missing = to.needs.filter((id) => !st.packet.includes(id))
          return missing.length ? { ...st, phase: 'returning', elapsed: 0, history: record('refused', missing) } : { ...st, phase: 'working', elapsed: 0, history: record('accepted') }
        }
        case 'returning': {
          if (elapsed < relayTimes.back) return { ...st, elapsed }
          const last = st.history[0]
          const refused = last?.outcome === 'refused' && last.to === to.id
          // On its own the sender adds what was asked for, so it never repeats a packet that was just refused.
          const packet = a.auto && refused ? [...new Set([...st.packet, ...last.missing])] : st.packet
          return { ...st, phase: 'packing', elapsed: 0, packet, history: refused ? st.history : record('cancelled') }
        }
        case 'working': {
          if (elapsed < workTime(packetTokens(st.pool, st.packet))) return { ...st, elapsed }
          const pool = [...st.pool, to.adds]
          const holder = st.holder + 1
          return { ...st, holder, pool, elapsed: 0, packet: pool.map((c) => c.id), phase: holder >= a.agents.length - 1 ? 'done' : 'packing' }
        }
        default: return st
      }
    }
  }
}

export interface AgentHandoffRelayProps {
  /** Agents in the order the work passes between them. */
  agents?: RelayAgent[]
  /** Context the first agent starts with, before its own result. */
  context?: RelayContext[]
  /** Hand off without asking. Ignored under reduced motion on mount. */
  autoplay?: boolean
  /** Shows a loading or error view in place of the relay. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
  /** Called each time a receiver accepts or refuses a handoff. */
  onHandoff?: (record: RelayRecord) => void
  /** Called once the last agent has finished. */
  onComplete?: () => void
}

/** One agent passes work to the next. Choose what goes in the packet: too little is sent back, too much is slow to read. */
export function AgentHandoffRelay({ agents = sampleRelayAgents, context = sampleRelayContext, autoplay = false, status = 'ready', onRetry, onHandoff, onComplete }: AgentHandoffRelayProps = {}) {
  const reduced = useReducedMotion()
  const [st, send] = useReducer(relayReducer, undefined, () => initRelay(context, agents))
  const [auto, setAuto] = useState(autoplay && !reduced)
  const [paused, setPaused] = useState(false)
  const moving = st.phase !== 'done' && (st.phase !== 'packing' || auto)
  useInterval(() => send({ type: 'tick', ms: 100, agents, auto }), moving && !paused ? 100 : null)
  const panel = useKeepFocus<HTMLDivElement>()

  const reported = useRef(0)
  useEffect(() => {
    const last = st.history[0]
    if (st.history.length > reported.current && last && last.outcome !== 'cancelled') onHandoff?.(last)
    reported.current = st.history.length
  }, [st.history, onHandoff])
  const finished = useRef(false)
  useEffect(() => {
    if (st.phase === 'done' && !finished.current) onComplete?.()
    finished.current = st.phase === 'done'
  }, [st.phase, onComplete])

  const from = agents[st.holder]
  const to = agents[st.holder + 1]
  const tokens = packetTokens(st.pool, st.packet)
  const label = (id: string) => st.pool.find((c) => c.id === id)?.label ?? agents.find((a) => a.adds.id === id)?.adds.label ?? id
  const agentName = (id: string) => agents.find((a) => a.id === id)?.name ?? id
  const missing = to ? to.needs.filter((id) => !st.packet.includes(id)) : []
  const refused = st.history[0]?.outcome === 'refused' && st.history[0].to === to?.id && (st.phase === 'returning' || st.phase === 'packing')
  const progress = st.phase === 'sending' ? st.elapsed / relayTimes.send : st.phase === 'returning' ? 1 - st.elapsed / relayTimes.back : st.phase === 'checking' || st.phase === 'working' ? 1 : 0
  // Where the packet sits, as a share of the row: the middle of the sender's column towards the middle of the receiver's.
  const at = (st.holder + (reduced ? Math.round(progress) : clamp(progress, 0, 1)) + 0.5) / Math.max(1, agents.length)
  const work = st.phase === 'working' && to ? clamp(st.elapsed / workTime(tokens), 0, 1) : 0

  const stateOf = (i: number): { glyph: GlyphState; word: string } => {
    if (i < st.holder) return { glyph: 'done', word: 'Done' }
    if (i === st.holder) return st.phase === 'done' ? { glyph: 'done', word: 'Done' } : { glyph: 'waiting', word: 'Holds it' }
    if (i === st.holder + 1 && st.phase === 'working') return { glyph: 'running', word: 'Working' }
    if (i === st.holder + 1 && st.phase === 'checking') return { glyph: 'running', word: 'Checking' }
    if (i === st.holder + 1 && refused) return { glyph: 'failed', word: 'Refused' }
    return { glyph: 'pending', word: 'Next' }
  }
  const sentence = st.phase === 'done' ? `${from?.name} finished. The work has passed through every agent.`
    : !from || !to ? 'There is nobody to hand over to.'
      : st.phase === 'sending' ? `Sending ${group(tokens)} tokens to ${to.name}.`
        : st.phase === 'checking' ? `${to.name} is checking what arrived.`
          : st.phase === 'working' ? `${to.name} accepted and is working, ${clock(workTime(tokens) - st.elapsed)} left.`
            : st.phase === 'returning' ? refused ? `${to.name} sent it back. Missing ${st.history[0].missing.map(label).join(', ').toLowerCase()}.` : 'Calling the handoff back.'
              : refused ? `${to.name} needs ${st.history[0].missing.map(label).join(', ').toLowerCase()}. Add it and hand off again.`
                : `${from.name} is ready to hand over to ${to.name}.`
  const inFlight = st.phase === 'sending' || st.phase === 'checking'

  return (
    <section className={sim.root} aria-labelledby="ahr-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="ahr-title" className={sim.title}>Agent handoff</h3>
          <p className={sim.sub}>Choose what goes with the work. The next agent sends it back if something it needs is missing.</p>
        </div>
        <Button size="sm" variant="ghost" onClick={() => { setAuto(false); setPaused(false); reported.current = 0; send({ type: 'reset', context, agents }) }}><RotateCcw size={iconSize.md} aria-hidden="true" />Reset</Button>
      </header>
      <StateView status={status} empty={!agents.length} emptyText="There are no agents to hand work between." error="The relay could not be loaded." onRetry={onRetry} rows={5}>
        <div ref={panel} className={sim.stack}>
          <div className={s.relay}>
            <ol className={s.agents} style={{ gridTemplateColumns: `repeat(${Math.max(1, agents.length)}, minmax(0, 1fr))` }} aria-label="Agents, in order">
              <ElasticIndicator selector="li[aria-current]" className={s.holder} />
              {agents.map((a, i) => {
                const x = stateOf(i)
                return (
                  <li key={a.id} className={s.agent} aria-current={i === st.holder ? 'step' : undefined}>
                    <motion.span className={s.agentIn} animate={!reduced && x.word === 'Refused' ? shake.animate : { x: 0 }} transition={shake.transition}>
                      <StateGlyph state={x.glyph} />
                      <span className={s.name}>{a.name}</span>
                      <span className={s.state}>{x.word}</span>
                    </motion.span>
                  </li>
                )
              })}
            </ol>
            <div className={s.track} aria-hidden="true">
              <span className={s.rail} style={{ insetInline: `${50 / Math.max(1, agents.length)}%` }} />
              <motion.span className={s.carrier} initial={false} animate={{ x: `${at * 100}%` }} transition={reduced ? { duration: 0 } : transitions.layout}>
                <span className={s.packet} data-refused={refused || undefined}><Package size={iconSize.sm} />{group(tokens)}</span>
              </motion.span>
            </div>
          </div>

          <p className={s.sentence} role="status" data-tone={refused ? 'danger' : st.phase === 'done' ? 'success' : undefined}>{sentence}</p>

          {to && st.phase !== 'done' && (
            <div className={s.pack}>
              <div className={s.packHead}>
                <h4 className={sim.subtitle}>Packet for {to.name}</h4>
                <Button size="xs" variant="ghost" disabled={st.phase !== 'packing'} onClick={() => send({ type: 'pack', packet: to.needs })}><Scissors size={iconSize.sm} aria-hidden="true" />Only what it needs</Button>
              </div>
              <p className={s.needs}>Needs {to.needs.length ? to.needs.map((id) => label(id).toLowerCase()).join(', ') : 'nothing in particular'}.</p>
              <ChipGroup label={`Context to hand to ${to.name}`} multiple disabled={st.phase !== 'packing'} value={st.packet} onValueChange={(packet) => send({ type: 'pack', packet })}
                options={st.pool.map((c) => ({ value: c.id, label: c.label, count: c.tokens }))} />
              <Meter value={work} label={`${to.name} progress`} style={{ visibility: st.phase === 'working' ? undefined : 'hidden' }} />
              <p className={s.estimate}>{group(tokens)} tokens, about {clock(workTime(tokens))} for {to.name}.{missing.length && st.phase === 'packing' ? ` ${missing.map(label).join(' and ')} ${missing.length > 1 ? 'are' : 'is'} left out.` : ''}</p>
            </div>
          )}

          <div className={sim.btnRow} role="group" aria-label="Handoff controls">
            {/* Cancel is its own button, so a double press on Hand off cannot call the work straight back. */}
            <Button variant="primary" data-focus-home disabled={st.phase !== 'packing' || !to} onClick={() => { setPaused(false); send({ type: 'send' }) }}><Send size={iconSize.md} aria-hidden="true" />Hand off</Button>
            <Button variant="secondary" disabled={!inFlight} onClick={() => send({ type: 'cancel' })}><X size={iconSize.md} aria-hidden="true" />Cancel</Button>
            <Button variant="ghost" iconOnly aria-label={paused ? 'Resume' : 'Pause'} title={paused ? 'Resume' : 'Pause'} aria-pressed={paused} disabled={!moving} onClick={() => setPaused((p) => !p)}>
              <Swap id={paused ? 'play' : 'pause'}>{paused ? <Play size={iconSize.md} aria-hidden="true" /> : <Pause size={iconSize.md} aria-hidden="true" />}</Swap>
            </Button>
          </div>
          <Switch label="Hand off without asking" checked={auto} onCheckedChange={(v) => { setAuto(v); setPaused(false) }} />

          {to && st.phase === 'working' && (
            <ul className={s.log} aria-label={`${to.name} is writing`}>
              {to.log.slice(0, Math.ceil(work * to.log.length)).map((line, i) => <motion.li key={line} {...(reduced ? {} : { ...enter, transition: cascade(i) })}>{line}</motion.li>)}
            </ul>
          )}

          <div>
            <h4 className={sim.subtitle}>Handoffs</h4>
            {st.history.length ? (
              <ol className={s.history} aria-label="Handoffs, newest first">
                <AnimatePresence initial={false} mode="popLayout">
                  {st.history.map((h) => (
                    <motion.li key={h.id} layout={reduced ? false : 'position'} {...(reduced ? {} : { initial: enter.initial, animate: enter.animate, transition: transitions.layout })}>
                      <StateGlyph state={h.outcome === 'accepted' ? 'done' : h.outcome === 'refused' ? 'failed' : 'waiting'} />
                      <span className={s.historyText}>
                        <span>{agentName(h.from)} to {agentName(h.to)}</span>
                        <span className={s.meta}>{h.outcome === 'accepted' ? 'Accepted' : h.outcome === 'refused' ? `Sent back, missing ${h.missing.map(label).join(', ').toLowerCase()}` : 'Called back'}</span>
                      </span>
                      <span className={s.meta}>{group(h.tokens)} tokens</span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
            ) : <p className={s.none}>Nothing has been handed over yet.</p>}
          </div>
        </div>
      </StateView>
      <SampleNote />
    </section>
  )
}
