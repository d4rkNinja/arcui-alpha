'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, Loader, Play, RotateCcw, Square, TriangleAlert } from 'lucide-react'
import { useEffect, useId, useRef, useState, type HTMLAttributes, type ReactNode } from 'react'
import { collapse, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import { crateMark, frostMark, leafMark, treeMark, type MarkPiece } from './agent-log-art'
import s from './agent-log.module.css'

export type AgentLogStep =
  | { id: string; type: 'thought'; text: string }
  | { id: string; type: 'answer'; text: string }
  | { id: string; type: 'tool'; name: string; state: 'running' | 'done' | 'error'; result?: string; input?: string; output?: string; mark?: ReactNode; source?: string }

function Mark({ piece, tone }: { piece: MarkPiece; tone?: string }) {
  return (
    <svg className={s.glyph} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" style={tone ? { color: tone } : undefined}>
      {piece.shapes.map((sh) => (sh.kind === 'fill' ? <path key={sh.d} d={sh.d} fill="currentColor" /> : <path key={sh.d} d={sh.d} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />))}
    </svg>
  )
}
const treeIcon = <Mark piece={treeMark} tone="var(--tone-teal)" />
const crateIcon = <Mark piece={crateMark} tone="var(--tone-amber)" />
const frostIcon = <Mark piece={frostMark} tone="var(--tone-sky)" />

type Event =
  | { at: number; type: 'thought'; id: string; text: string }
  | { at: number; type: 'tool'; id: string; name: string; source: string; mark: ReactNode; doneAt: number; result: string; input: string; lines: [number, string][] }
  | { at: number; type: 'answer'; id: string; text: string }

const script: Event[] = [
  { at: 0, type: 'thought', id: 't1', text: 'Begin with the ripeness readings, since they decide which rows cannot wait.' },
  { at: 600, type: 'tool', id: 'c1', name: 'List ripeness readings', source: 'Orchard sheet', mark: treeIcon, doneAt: 3300, result: '9 rows', input: 'block: north slope; reading above: 82', lines: [[1200, 'row 4     reading 91'], [1900, 'row 11    reading 88'], [2600, 'row 16    reading 84']] },
  { at: 3500, type: 'thought', id: 't2', text: 'Three rows are ripe. Next, see which of them have pick orders waiting.' },
  { at: 4100, type: 'tool', id: 'c2', name: 'Count pending pick orders', source: 'Orders desk', mark: crateIcon, doneAt: 5700, result: '17 crates', input: 'rows: 4, 11, 16; state: pending', lines: [[4800, 'row 4     11 crates'], [5300, 'row 16    6 crates']] },
  { at: 7300, type: 'thought', id: 't3', text: 'Row 11 has no orders. Rows 4 and 16 are the ones a frost would cost us, so check the forecast.' },
  { at: 8000, type: 'tool', id: 'c3', name: 'Read frost forecast', source: 'Weather post', mark: frostIcon, doneAt: 10300, result: 'Low of 1 degree', input: 'site: north slope; nights: next 3', lines: [[8600, 'Thursday    low 4'], [9300, 'Friday      low 1'], [9900, 'Saturday    low 3']] },
  { at: 11000, type: 'answer', id: 'a1', text: 'Pick row 4 first, then row 16, and finish both before Friday night when frost is forecast. Row 11 is ripe but has no orders, so it can wait until Saturday.' },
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

const kindWord = { thought: 'Note', tool: 'Lookup', answer: 'Answer' } as const
const statusWord = { running: 'In progress', stopped: 'Stopped', done: 'Complete' } as const
const railLabel = (st: AgentLogStep) => (st.type === 'tool' ? st.name : st.type === 'answer' ? 'Final answer' : st.text)

/** Props for the run record. */
export type AgentLogProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  /** The question the agent was given. */
  title?: string
  /** Notes, lookups and the answer, in order. Leave out to play the built in simulated run. */
  steps?: AgentLogStep[]
  /** Moves the progress line, the status chip and the footer button. */
  status?: 'running' | 'stopped' | 'done'
  /** Tokens used so far. The digits roll when it changes. */
  tokens?: number
  /** Cost so far in US dollars. */
  cost?: number
  /** Change it when a new run starts, so the old record fades out before the new one begins. */
  runId?: string | number
  /** Adds the Stop run button while running. */
  onStop?: () => void
  /** Adds the Resume run button once stopped. */
  onResume?: () => void
  /** Adds the Start again button when complete. */
  onRestart?: () => void
}

/** A record of an agent's run in two panes: a rail of numbered steps on one side, and the chosen step on the other, with each lookup drawn as a card that opens into what was sent and what came back. Totals and run controls sit in the footer. Simulated run. */
export function AgentLog({ title = 'Which orchard rows should be picked first this week?', steps, status, tokens, cost, runId, onStop, onResume, onRestart, className, ...rest }: AgentLogProps) {
  const reduced = useReducedMotion()
  const simulated = steps === undefined
  const [clock, setClock] = useState(START)
  const [stopped, setStopped] = useState(false)
  const [run, setRun] = useState(0)
  const [userOpen, setUserOpen] = useState<Record<string, boolean>>({})
  const [picked, setPicked] = useState<string | null>(null)
  const railRef = useRef<HTMLOListElement>(null)
  const uid = useId()

  const simDone = clock >= endAt
  const sStatus = stopped ? 'stopped' : simDone ? 'done' : 'running'
  const shownStatus = status ?? (simulated ? sStatus : 'running')
  useInterval(() => setClock((c) => Math.min(endAt, c + 100)), simulated && shownStatus === 'running' ? 100 : null)

  const list = steps ?? derive(clock)
  const totalTokens = tokens ?? (simulated ? Math.round(2140 + clock * 2.9) : undefined)
  const totalCost = cost ?? (totalTokens !== undefined && simulated ? +(totalTokens * 0.000011).toFixed(2) : undefined)
  const toolCount = list.filter((x) => x.type === 'tool').length
  const doneTools = list.filter((x) => x.type === 'tool' && x.state !== 'running').length
  const progress = toolCount ? doneTools / toolCount : shownStatus === 'done' ? 1 : 0
  const lastAnswer = [...list].reverse().find((x) => x.type === 'answer')
  const handleStop = onStop ?? (simulated ? () => setStopped(true) : undefined)
  const handleResume = onResume ?? (simulated ? () => setStopped(false) : undefined)
  const handleRestart = onRestart ?? (simulated ? () => { setClock(0); setStopped(false); setRun((r) => r + 1); setUserOpen({}); setPicked(null) } : undefined)
  const key = runId ?? run

  const latest = list[list.length - 1]
  const selected = (picked !== null ? list.find((x) => x.id === picked) : undefined) ?? latest
  const following = selected === latest

  useEffect(() => { setPicked(null) }, [key])
  useEffect(() => {
    const el = railRef.current
    if (el && picked === null) el.scrollTo({ top: el.scrollHeight, behavior: reduced ? 'auto' : 'smooth' })
  }, [list.length, picked, reduced])
  const lit = shownStatus === 'running'

  const detail = (st: AgentLogStep) => {
    const word = <span className={s.srOnly}>{kindWord[st.type]}: </span>
    if (st.type === 'thought') return <p className={s.thought}>{word}{st.text}</p>
    if (st.type === 'answer') return <p className={s.answer}>{word}{st.text.split(' ').map((w, i) => <span key={i} className={s.word}>{w} </span>)}</p>
    const isOpen = userOpen[st.id] ?? st.state === 'running'
    const panelId = `${uid}-${st.id}`
    return (
      <article className={s.card} data-state={st.state} aria-label={st.name}>
        <header className={s.cardHead}>
          <span className={s.mark} aria-hidden="true">{st.state === 'running' ? <Loader className={s.spin} size={iconSize.md} /> : st.state === 'error' ? <TriangleAlert size={iconSize.md} style={{ color: 'var(--danger)' }} /> : st.mark}</span>
          <h4 className={s.cardTitle}>{word}{st.name}</h4>
          {st.source && <span className={s.source}>{st.source}</span>}
          {st.state === 'running' && <span className={s.cardState}>In progress</span>}
          <AnimatePresence initial={false}>
            {st.result && <motion.span key="result" className={s.result} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? transitions.instant : transitions.page}>{st.result}</motion.span>}
          </AnimatePresence>
        </header>
        {st.input && (
          <div className={s.section}>
            <button type="button" className={s.disclose} aria-expanded={isOpen} aria-controls={panelId} onClick={() => setUserOpen((p) => ({ ...p, [st.id]: !isOpen }))}>
              <ChevronRight className={s.chevron} data-open={isOpen || undefined} size={iconSize.sm} aria-hidden="true" />
              Asked
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div id={panelId} className={s.clip} {...(reduced ? { initial: false, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0, transition: transitions.instant }, transition: transitions.instant } : collapse)}>
                  <pre className={s.code}>{st.input}</pre>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
        {st.output && (
          <div className={s.section}>
            <h5 className={s.codeLabel}>Came back</h5>
            <pre className={s.code} tabIndex={0}>{st.output.split('\n').map((l, i) => <span key={i} className={s.outLine}>{l}{'\n'}</span>)}</pre>
          </div>
        )}
      </article>
    )
  }

  return (
    <section {...rest} data-house="" className={cx(s.root, className)} data-status={shownStatus} data-reduced={reduced || undefined} aria-label="Run record">
      <header className={s.head}>
        <span className={s.logo}><Mark piece={leafMark} /></span>
        <h3 className={s.title}>{title}</h3>
        <span className={s.chip} data-status={shownStatus}><i className={s.dot} aria-hidden="true" />{statusWord[shownStatus]}</span>
      </header>
      <div className={s.progress} data-lit={lit || undefined} aria-hidden="true">
        <i className={s.runner} style={{ transform: `scaleX(${progress})` }} />
        <i key={doneTools} className={s.pulse} />
      </div>
      <div className={s.split}>
        <nav className={s.railBox} aria-label="Run steps">
          <ol ref={railRef} className={s.rail}>
            {list.map((st, n) => (
              <li key={`${key}-${st.id}`} className={s.railItem} data-type={st.type} data-state={st.type === 'tool' ? st.state : undefined}>
                <button type="button" className={s.railBtn} aria-current={selected?.id === st.id ? 'step' : undefined} onClick={() => setPicked(st.id === latest?.id ? null : st.id)}>
                  <span className={s.num} aria-hidden="true">{n + 1}</span>
                  <span className={s.railText}><span className={s.srOnly}>{kindWord[st.type]}: </span>{railLabel(st)}</span>
                  {st.type === 'tool' && st.result && <span className={s.railResult}>{st.result}</span>}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <div className={s.pane} role="log" aria-label="Chosen step" aria-live="off">
          <AnimatePresence mode="wait" initial={false}>
            {selected && (
              <motion.div key={`${key}-${selected.id}`} className={s.paneInner} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, transition: transitions.exit }} transition={reduced ? transitions.instant : transitions.page}>
                {detail(selected)}
              </motion.div>
            )}
          </AnimatePresence>
          {!following && (
            <button type="button" className={s.follow} onClick={() => setPicked(null)}>Follow the latest step</button>
          )}
        </div>
      </div>
      <footer className={s.foot}>
        {(totalTokens !== undefined || totalCost !== undefined) && (
          <div className={s.totals}>
            {totalTokens !== undefined && <span className={s.total}><InlineCounter value={totalTokens} label="Tokens used" /> <span>tokens used</span></span>}
            {totalCost !== undefined && <span className={s.total}><InlineCounter value={totalCost} prefix="$" decimals={2} label="Cost" /> <span>so far</span></span>}
          </div>
        )}
        <div className={s.actions}>
          {shownStatus === 'running' && handleStop && <button type="button" className={s.btn} onClick={handleStop}><Square size={iconSize.xs} fill="currentColor" aria-hidden="true" />Stop run</button>}
          {shownStatus === 'stopped' && handleResume && <button type="button" className={s.btn} onClick={handleResume}><Play size={iconSize.sm} aria-hidden="true" />Resume run</button>}
          {shownStatus === 'done' && handleRestart && <button type="button" className={s.btn} onClick={handleRestart}><RotateCcw size={iconSize.sm} aria-hidden="true" />Start again</button>}
        </div>
      </footer>
      <div className={s.sr} role="status" aria-live="polite">
        {shownStatus === 'done' && lastAnswer && 'text' in lastAnswer ? lastAnswer.text : (() => { const t = [...list].reverse().find((x) => x.type === 'tool'); return t && t.type === 'tool' ? `${t.name}${t.state === 'running' ? ' started' : ' finished'}` : '' })()}
      </div>
    </section>
  )
}

export { AgentLogDemo } from './agent-log-demo'
