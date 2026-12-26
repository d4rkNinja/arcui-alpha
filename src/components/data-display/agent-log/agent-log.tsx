'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, GitBranch, Loader, Play, RotateCcw, Snowflake, Square, TriangleAlert } from 'lucide-react'
import { useEffect, useId, useRef, useState, type HTMLAttributes, type ReactNode } from 'react'
import { collapse } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import s from './agent-log.module.css'

export type AgentLogStep =
  | { id: string; type: 'thought' | 'answer'; text: string }
  | { id: string; type: 'tool'; name: string; state: 'running' | 'done' | 'error'; result?: string; input?: string; output?: string; mark?: ReactNode; source?: string }

const stripeMark = <span className={s.letter} style={{ color: 'var(--tone-violet)' }} aria-hidden="true">S</span>
const snowMark = <Snowflake size={16} aria-hidden="true" style={{ color: 'var(--tone-sky)' }} />
const gitMark = <GitBranch size={16} aria-hidden="true" style={{ color: 'var(--foreground)' }} />

type Event =
  | { at: number; type: 'thought'; id: string; text: string }
  | { at: number; type: 'tool'; id: string; name: string; source: string; mark: ReactNode; doneAt: number; result: string; input: string; lines: [number, string][] }
  | { at: number; type: 'answer'; id: string; text: string }

const script: Event[] = [
  { at: 0, type: 'thought', id: 't1', text: 'Refunds by day first, to see if this is one event or a trend.' },
  { at: 600, type: 'tool', id: 'c1', name: 'List refunds', source: 'Stripe', mark: stripeMark, doneAt: 3400, result: '412 refunds', input: 'created >= 2026-12-14', lines: [[1200, 'Dec 14     58'], [1800, 'Dec 15     61'], [2500, 'Dec 16    293']] },
  { at: 3600, type: 'thought', id: 't2', text: 'One day. Next, which plans they came from.' },
  { at: 4200, type: 'tool', id: 'c2', name: 'Query refunds by plan', source: 'Snowflake', mark: snowMark, doneAt: 5800, result: '95% annual', input: "select plan, count(*) from refunds where day = '2026-12-16' group by 1", lines: [[4900, 'annual     279'], [5300, 'monthly     14']] },
  { at: 7500, type: 'thought', id: 't3', text: 'Annual plans renewed that day. Checking whether the price changed.' },
  { at: 8200, type: 'tool', id: 'c3', name: 'Read pricing changes', source: 'GitHub', mark: gitMark, doneAt: 10600, result: '1 change', input: 'path: billing/prices.ts', lines: [[8800, 'commit 4e1a9c2  Dec 15'], [9400, 'annual: 99 -> 129'], [10000, 'effective: 2026-12-16']] },
  { at: 11200, type: 'answer', id: 'a1', text: 'Refunds jumped on Dec 16, when annual plans renewed at the new price. 95% of the 293 refunds that day were annual, and the change shipped a day earlier in commit 4e1a9c2.' },
]
const WORD_MS = 90
const answerWords = (e: Event) => (e.type === 'answer' ? e.text.split(' ').length : 0)
const endAt = script.reduce((m, e) => Math.max(m, e.type === 'answer' ? e.at + answerWords(e) * WORD_MS + 400 : e.type === 'tool' ? e.doneAt : e.at), 0)
const START = 6000

function derive(clock: number): AgentLogStep[] {
  return script.filter((e) => clock >= e.at).map((e): AgentLogStep => {
    if (e.type === 'tool') {
      const done = clock >= e.doneAt
      return { id: e.id, type: 'tool', name: e.name, state: done ? 'done' : 'running', result: done ? e.result : undefined, input: e.input, output: e.lines.filter(([t]) => clock >= t).map(([, l]) => l).join('\n'), mark: e.mark, source: e.source }
    }
    if (e.type === 'answer') return { id: e.id, type: 'answer', text: e.text.split(' ').slice(0, Math.max(1, Math.floor((clock - e.at) / WORD_MS) + 1)).join(' ') }
    return { id: e.id, type: 'thought', text: e.text }
  })
}

/** Props for the agent console. */
export type AgentLogProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  /** The task the agent was given. */
  title?: string
  /** Thoughts, tool calls and the answer, in order. Leave out to play the built in simulated run. */
  steps?: AgentLogStep[]
  /** Lights the top border while running, and picks which button shows. */
  status?: 'running' | 'stopped' | 'done'
  /** Tokens used so far. The digits roll when it changes. */
  tokens?: number
  /** Cost so far in US dollars. */
  cost?: number
  /** Change it when a new run starts, so the old log fades out before the new one begins. */
  runId?: string | number
  /** Adds the Stop button while running. */
  onStop?: () => void
  /** Adds the Resume button once stopped. */
  onResume?: () => void
  /** Adds the Run again button when done. */
  onRestart?: () => void
}

/** An autonomous agent's live console: thoughts, tool calls and results folding into rows, with a lit top border while it works. Simulated run. */
export function AgentLog({ title = 'Why did refunds spike?', steps, status, tokens, cost, runId, onStop, onResume, onRestart, className, ...rest }: AgentLogProps) {
  const reduced = useReducedMotion()
  const simulated = steps === undefined
  const [clock, setClock] = useState(START)
  const [stopped, setStopped] = useState(false)
  const [run, setRun] = useState(0)
  const [userOpen, setUserOpen] = useState<Record<string, boolean>>({})
  const pinned = useRef(true)
  const body = useRef<HTMLDivElement>(null)
  const uid = useId()

  const simDone = clock >= endAt
  const sStatus = stopped ? 'stopped' : simDone ? 'done' : 'running'
  const shownStatus = status ?? (simulated ? sStatus : 'running')
  useInterval(() => setClock((c) => Math.min(endAt, c + 100)), simulated && shownStatus === 'running' ? 100 : null)

  const list = steps ?? derive(clock)
  const totalTokens = tokens ?? (simulated ? Math.round(3965 + clock * 3.45) : undefined)
  const totalCost = cost ?? (totalTokens !== undefined && simulated ? +(totalTokens * 0.0000077).toFixed(2) : undefined)
  const doneTools = list.filter((x) => x.type === 'tool' && x.state !== 'running').length
  const lastAnswer = [...list].reverse().find((x) => x.type === 'answer')
  const handleStop = onStop ?? (simulated ? () => setStopped(true) : undefined)
  const handleResume = onResume ?? (simulated ? () => setStopped(false) : undefined)
  const handleRestart = onRestart ?? (simulated ? () => { setClock(0); setStopped(false); setRun((r) => r + 1); setUserOpen({}) } : undefined)
  const key = runId ?? run

  useEffect(() => {
    const el = body.current
    if (el && pinned.current) el.scrollTo({ top: el.scrollHeight, behavior: reduced ? 'auto' : 'smooth' })
  }, [list.length, doneTools, lastAnswer && 'text' in lastAnswer ? lastAnswer.text.length : 0, reduced])
  const onScroll = () => {
    const el = body.current
    if (el) pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
  }
  const lit = shownStatus === 'running'

  return (
    <section {...rest} className={cx(s.card, className)} data-status={shownStatus} data-reduced={reduced || undefined} aria-label="Agent console">
      <div className={s.edge} data-lit={lit || undefined} aria-hidden="true">
        <i className={s.light} />
        <i className={s.light} />
        <i className={s.light} />
        <i key={doneTools} className={s.pulse} />
      </div>
      <header className={s.head}>
        <span className={s.logo} aria-hidden="true">
          <svg viewBox="0 0 16 16" width="16" height="16">{Array.from({ length: 16 }, (_, i) => <circle key={i} cx={2 + (i % 4) * 4} cy={2 + Math.floor(i / 4) * 4} r="1" fill="currentColor" opacity={0.35 + ((i * 7) % 5) * 0.16} />)}</svg>
        </span>
        <h3 className={s.title}>{title}</h3>
        <div className={s.totals}>
          {totalTokens !== undefined && <span className={s.total}><InlineCounter value={totalTokens} label="Tokens used" /> <span>tokens</span></span>}
          {totalCost !== undefined && <span className={s.total}><InlineCounter value={totalCost} prefix="$" decimals={2} label="Cost" /></span>}
        </div>
        {shownStatus === 'running' && handleStop && <button type="button" className={s.btn} onClick={handleStop} aria-label="Stop"><Square size={12} fill="currentColor" aria-hidden="true" /><span className={s.btnLabel}>Stop</span></button>}
        {shownStatus === 'stopped' && handleResume && <button type="button" className={s.btn} onClick={handleResume} aria-label="Resume"><Play size={14} aria-hidden="true" /><span className={s.btnLabel}>Resume</span></button>}
        {shownStatus === 'done' && handleRestart && <button type="button" className={s.btn} onClick={handleRestart} aria-label="Run again"><RotateCcw size={14} aria-hidden="true" /><span className={s.btnLabel}>Run again</span></button>}
      </header>
      <div ref={body} className={s.body} onScroll={onScroll} role="log" aria-label="Agent steps" aria-live="off">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={key} className={s.steps} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: { duration: duration.exit } }} transition={{ duration: reduced ? 0 : duration.standard, ease: easing.enter }}>
            {list.map((st) => {
              if (st.type !== 'tool') {
                return st.type === 'thought'
                  ? <p key={st.id} className={s.thought}>{st.text}</p>
                  : <p key={st.id} className={s.answer}>{st.text.split(' ').map((w, i) => <span key={i} className={s.word}>{w} </span>)}</p>
              }
              const isOpen = userOpen[st.id] ?? st.state === 'running'
              const panelId = `${uid}-${st.id}`
              return (
                <div key={st.id} className={s.tool} data-state={st.state}>
                  <button type="button" className={s.toolRow} aria-expanded={isOpen} aria-controls={panelId} onClick={() => { pinned.current = false; setUserOpen((p) => ({ ...p, [st.id]: !isOpen })) }}>
                    <span className={s.mark} aria-hidden="true">{st.state === 'running' ? <Loader className={s.spin} size={16} /> : st.state === 'error' ? <TriangleAlert size={16} style={{ color: 'var(--danger)' }} /> : st.mark}</span>
                    {st.source && <span className={s.sr}>{st.source}: </span>}
                    <span className={s.name}>{st.name}</span>
                    {st.state === 'running' && <span className={s.sr}>, running</span>}
                    <AnimatePresence initial={false}>
                      {st.result && <motion.span key="result" className={s.result} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : duration.considered, ease: easing.enter }}>{st.result}</motion.span>}
                    </AnimatePresence>
                    <ChevronRight className={s.chevron} data-open={isOpen || undefined} size={14} aria-hidden="true" />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (st.input || st.output) && (
                      <motion.div id={panelId} className={s.clip} {...(reduced ? { initial: false, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0, transition: { duration: 0 } }, transition: { duration: 0 } } : collapse)}>
                        <div className={s.io}>
                          {st.input && <pre className={s.code}><span className={s.label}>input</span>{st.input}</pre>}
                          {st.output && <pre className={s.code} tabIndex={0}><span className={s.label}>output</span>{st.output.split('\n').map((l, i) => <span key={i} className={s.outLine}>{l}{'\n'}</span>)}</pre>}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className={s.sr} role="status" aria-live="polite">
        {shownStatus === 'done' && lastAnswer && 'text' in lastAnswer ? lastAnswer.text : (() => { const t = [...list].reverse().find((x) => x.type === 'tool'); return t && t.type === 'tool' ? `${t.name}${t.state === 'running' ? ' started' : ' finished'}` : '' })()}
      </div>
    </section>
  )
}
