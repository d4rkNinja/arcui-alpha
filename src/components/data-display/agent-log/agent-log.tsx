'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDown, Check, ChevronRight, Play, RotateCcw, Square, TriangleAlert, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type HTMLAttributes, type ReactNode } from 'react'
import { collapse, enter, transitions } from '../../../design-system/motion/presets'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { InlineCounter } from '../../kit/kit'
import { toolMarks } from './agent-log-art'
import s from './agent-log.module.css'

export type AgentLogStep =
  | { id: string; type: 'thought'; text: string }
  | { id: string; type: 'answer'; text: string }
  | { id: string; type: 'tool'; name: string; state: 'running' | 'done' | 'error'; result?: string; input?: string; output?: string; mark?: ReactNode; source?: string }

type Event =
  | { at: number; type: 'thought'; id: string; text: string }
  | { at: number; type: 'tool'; id: string; name: string; source: string; kind: keyof typeof toolMarks; doneAt: number; result: string; input: string; lines: [number, string][] }
  | { at: number; type: 'answer'; id: string; text: string }

const script: Event[] = [
  { at: 0, type: 'thought', id: 't1', text: 'Compare the checkout steps day by day to find where people dropped off.' },
  { at: 600, type: 'tool', id: 'c1', name: 'Query checkout events', source: 'Warehouse', kind: 'data', doneAt: 3300, result: '4 days', input: 'payment to paid, by day, since 9 Mar', lines: [[1200, 'Mon    61.2%'], [1900, 'Tue    44.8%'], [2600, 'Wed    45.1%']] },
  { at: 3500, type: 'thought', id: 't2', text: 'The loss is all at the payment step and starts Tuesday. Check what shipped that day.' },
  { at: 4100, type: 'tool', id: 'c2', name: 'Search deploys', source: 'Deploys', kind: 'deploy', doneAt: 5700, result: '1 match', input: 'checkout-web, Tuesday', lines: [[4800, '#4821  14:20  Require postal code'], [5300, '       on the card form']] },
  { at: 7300, type: 'thought', id: 't3', text: 'That deploy changed the card form. The error logs should confirm it.' },
  { at: 8000, type: 'tool', id: 'c3', name: 'Read error logs', source: 'Logs', kind: 'logs', doneAt: 10300, result: '1,204 errors', input: 'checkout-web, validation failures', lines: [[8600, 'postal_code required    1,204'], [9300, 'from IE, HK and AE        93%']] },
  { at: 11000, type: 'answer', id: 'a1', text: 'Deploy #4821 made the postal code required, so shoppers in countries without one cannot pay. Make the field optional for those countries, or roll the deploy back.' },
]
const WORD_MS = 90
const answerWords = (e: Event) => (e.type === 'answer' ? e.text.split(' ').length : 0)
const endAt = script.reduce((m, e) => Math.max(m, e.type === 'answer' ? e.at + answerWords(e) * WORD_MS + 400 : e.type === 'tool' ? e.doneAt : e.at), 0)
/* The sample opens part way through, with enough of the run on screen to fill the column and a lookup still open. */
const START = 8700

const marks = Object.fromEntries(Object.entries(toolMarks).map(([k, { Icon, tone }]) => [k, <Icon key={k} size={iconSize.md} style={{ color: tone }} aria-hidden="true" />])) as Record<keyof typeof toolMarks, ReactNode>

function derive(clock: number): AgentLogStep[] {
  return script.filter((e) => clock >= e.at).map((e): AgentLogStep => {
    if (e.type === 'tool') {
      const done = clock >= e.doneAt
      return { id: e.id, type: 'tool', name: e.name, state: done ? 'done' : 'running', result: done ? e.result : undefined, input: e.input, output: e.lines.filter(([t]) => clock >= t).map(([, l]) => l).join('\n'), mark: marks[e.kind], source: e.source }
    }
    if (e.type === 'answer') return { id: e.id, type: 'answer', text: e.text.split(' ').slice(0, Math.max(1, Math.floor((clock - e.at) / WORD_MS) + 1)).join(' ') }
    return { id: e.id, type: 'thought', text: e.text }
  })
}

const statusWord = { running: 'Working', stopped: 'Stopped', done: 'Done' } as const

/** Props for the run record. */
export type AgentLogProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  /** The question the agent was given. */
  title?: string
  /** Notes, lookups and the answer, in order. Leave out to play the built in simulated run. */
  steps?: AgentLogStep[]
  /** Moves the status line and the run button. */
  status?: 'running' | 'stopped' | 'done'
  /** Tokens used so far. The digits roll when it changes. */
  tokens?: number
  /** Cost so far in US dollars. */
  cost?: number
  /** Change it when a new run starts, so the old record is replaced by the new one. */
  runId?: string | number
  /** Adds the Stop run button while running. */
  onStop?: () => void
  /** Adds the Resume run button once stopped. */
  onResume?: () => void
  /** Adds the Start again button when complete. */
  onRestart?: () => void
}

/**
 * An agent's run as one live column: notes in plain text, tool calls as rows that open into what was sent and what came
 * back, then the answer. The running call stays open and folds away when it finishes, and the view follows the newest
 * step until you scroll up. Simulated run when no steps are passed.
 */
export function AgentLog({ title = 'Why did checkout conversion drop on Tuesday?', steps, status, tokens, cost, runId, onStop, onResume, onRestart, className, ...rest }: AgentLogProps) {
  const reduced = useReducedMotion()
  const simulated = steps === undefined
  const [clock, setClock] = useState(START)
  const [stopped, setStopped] = useState(false)
  const [run, setRun] = useState(0)
  const [userOpen, setUserOpen] = useState<Record<string, boolean>>({})
  const [atEnd, setAtEnd] = useState(true)
  const streamRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const stick = useRef(true)
  const uid = useId()

  const sStatus = stopped ? 'stopped' : clock >= endAt ? 'done' : 'running'
  const shownStatus = status ?? (simulated ? sStatus : 'running')
  useInterval(() => setClock((c) => Math.min(endAt, c + 100)), simulated && shownStatus === 'running' ? 100 : null)

  const list = steps ?? derive(clock)
  const totalTokens = tokens ?? (simulated ? Math.round(2140 + clock * 2.9) : undefined)
  const totalCost = cost ?? (totalTokens !== undefined && simulated ? +(totalTokens * 0.000011).toFixed(2) : undefined)
  const lastAnswer = [...list].reverse().find((x) => x.type === 'answer')
  const lastTool = [...list].reverse().find((x) => x.type === 'tool')
  const handleStop = onStop ?? (simulated ? () => setStopped(true) : undefined)
  const handleResume = onResume ?? (simulated ? () => setStopped(false) : undefined)
  const handleRestart = onRestart ?? (simulated ? () => { setClock(0); setStopped(false); setRun((r) => r + 1); setUserOpen({}); stick.current = true; setAtEnd(true) } : undefined)
  const key = runId ?? run

  const control = shownStatus === 'running' && handleStop ? { label: 'Stop run', act: handleStop, icon: <Square size={iconSize.xs} fill="currentColor" aria-hidden="true" /> }
    : shownStatus === 'stopped' && handleResume ? { label: 'Resume run', act: handleResume, icon: <Play size={iconSize.sm} aria-hidden="true" /> }
      : shownStatus === 'done' && handleRestart ? { label: 'Start again', act: handleRestart, icon: <RotateCcw size={iconSize.sm} aria-hidden="true" /> }
        : null

  // Follow the newest step. Scrolling up, or opening an older row, pauses the follow.
  useEffect(() => {
    const view = streamRef.current
    const content = listRef.current
    if (!view || !content) return
    const follow = () => {
      if (stick.current) view.scrollTop = view.scrollHeight
      else setAtEnd(view.scrollHeight - view.scrollTop - view.clientHeight < 24)
    }
    follow()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(follow)
    observer.observe(content)
    return () => observer.disconnect()
  }, [key])

  const onScroll = () => {
    const el = streamRef.current
    if (!el) return
    const end = el.scrollHeight - el.scrollTop - el.clientHeight < 24
    stick.current = end
    setAtEnd(end)
  }
  const jump = () => {
    stick.current = true
    setAtEnd(true)
    streamRef.current?.scrollTo?.({ top: streamRef.current.scrollHeight, behavior: reduced ? 'auto' : 'smooth' })
  }

  const row = (st: AgentLogStep) => {
    if (st.type === 'thought') return <p className={s.thought}>{st.text}</p>
    if (st.type === 'answer') {
      return (
        <div className={s.answer}>
          <h4 className={s.answerHead}>Answer</h4>
          <p className={s.answerText}>{st.text.split(' ').map((w, i) => <span key={i} className={s.word}>{w} </span>)}</p>
        </div>
      )
    }
    const halted = st.state === 'running' && shownStatus === 'stopped'
    const hasDetail = Boolean(st.input || st.output)
    const isOpen = hasDetail && (userOpen[st.id] ?? st.state === 'running')
    const panelId = `${uid}-${st.id}`
    const state = halted ? 'stopped' : st.state
    return (
      <div className={s.tool} data-state={state}>
        <button type="button" data-row="" className={s.toolRow} aria-expanded={hasDetail ? isOpen : undefined} aria-controls={isOpen ? panelId : undefined} disabled={!hasDetail}
          onClick={() => { stick.current = false; setUserOpen((p) => ({ ...p, [st.id]: !isOpen })) }}>
          <span className={s.mark}>
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span key={state} className={s.markIn} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.press}>
                {state === 'running' ? <span className={s.spinner} aria-hidden="true" />
                  : state === 'error' ? <TriangleAlert className={s.danger} size={iconSize.md} aria-hidden="true" />
                    : state === 'stopped' ? <X className={s.muted} size={iconSize.md} aria-hidden="true" />
                      : st.mark ?? <Check className={s.success} size={iconSize.md} aria-hidden="true" />}
              </motion.span>
            </AnimatePresence>
          </span>
          <span className={s.toolName}>{st.name}{st.source && <span className={s.source}>{st.source}</span>}</span>
          <span className={s.result}>
            {state === 'running' ? 'Running' : state === 'stopped' ? 'Stopped' : st.result ?? (state === 'error' ? 'Failed' : 'Done')}
          </span>
          {hasDetail ? <ChevronRight className={s.chevron} data-open={isOpen || undefined} size={iconSize.sm} aria-hidden="true" /> : <span />}
        </button>
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div key="detail" id={panelId} className={s.clip} {...(reduced ? { initial: false, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0 }, transition: transitions.instant } : collapse)}>
              <div className={s.detail}>
                {st.input && <pre className={s.input}><span className={s.srOnly}>Sent: </span>{st.input}</pre>}
                {st.output && <pre className={s.output} tabIndex={0} aria-label={`${st.name} returned`}>{st.output.split('\n').map((l, i) => <span key={i} className={s.outLine}>{l}{'\n'}</span>)}</pre>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    )
  }

  return (
    <section {...rest} data-house="" className={cx(s.root, className)} data-status={shownStatus} data-reduced={reduced || undefined} aria-label="Run record">
      <header className={s.head}>
        <div className={s.headText}>
          <h3 className={s.title}>{title}</h3>
          <p className={s.meta}>
            <span className={s.state} data-status={shownStatus}>
              {shownStatus === 'running' ? <span className={s.spinner} aria-hidden="true" /> : shownStatus === 'done' ? <Check size={iconSize.sm} aria-hidden="true" /> : <Square size={iconSize.xs} fill="currentColor" aria-hidden="true" />}
              {statusWord[shownStatus]}
            </span>
            {totalTokens !== undefined && <span className={s.total}><InlineCounter value={totalTokens} label="Tokens used" /> tokens</span>}
            {totalCost !== undefined && <span className={s.total}><InlineCounter value={totalCost} prefix="$" decimals={2} label="Cost" /></span>}
          </p>
        </div>
        {control && <Button variant="secondary" size="md" iconOnly aria-label={control.label} title={control.label} onClick={control.act}>{control.icon}</Button>}
      </header>

      <div className={s.viewport}>
        <div ref={streamRef} className={s.stream} role="log" aria-label="Run steps" aria-live="off" tabIndex={0} onScroll={onScroll}>
          {list.length === 0 && <p className={s.empty}>No steps yet. They appear here as the agent works.</p>}
          <ol ref={listRef} key={key} className={s.list}>
            <GlideHighlight hover="[data-row]:not(:disabled)" className={s.highlight} />
            <AnimatePresence initial={false}>
              {list.map((st) => (
                <motion.li key={st.id} data-type={st.type} {...(reduced ? { initial: false } : enter)}>{row(st)}</motion.li>
              ))}
            </AnimatePresence>
          </ol>
        </div>
        <AnimatePresence>
          {!atEnd && (
            <motion.div key="jump" className={s.jump} {...(reduced ? { initial: false } : enter)}>
              <Button variant="secondary" size="sm" onClick={jump}><ArrowDown size={iconSize.sm} aria-hidden="true" />Latest step</Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className={s.srOnly} role="status" aria-live="polite">
        {shownStatus === 'done' && lastAnswer && 'text' in lastAnswer ? lastAnswer.text
          : shownStatus === 'stopped' ? 'Run stopped'
            : lastTool && lastTool.type === 'tool' ? `${lastTool.name}${lastTool.state === 'running' ? ' started' : ' finished'}` : ''}
      </div>
    </section>
  )
}

export { AgentLogDemo } from './agent-log-demo'
