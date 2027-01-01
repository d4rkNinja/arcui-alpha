'use client'
import { AnimatePresence, motion } from 'motion/react'
import { RefreshCw, RotateCcw, Send, SendHorizontal, Square } from 'lucide-react'
import { Fragment, useEffect, useReducer, useRef, useState, type KeyboardEvent } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { enter, page, transitions } from '../../../design-system/motion/presets'
import { ElasticIndicator } from '../../../design-system/motion/indicator'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { group, type LoadStatus } from '../sim/sim'
import { SampleNote, StateGlyph, StateView, Swap, sim, type GlyphState } from '../sim/sim-parts'
import s from './tool-call-inspector.module.css'

export interface ToolCall {
  id: string
  /** Name of the tool the agent called. */
  name: string
  /** Arguments sent to the tool. */
  request: unknown
  /** What the tool returns once it succeeds. */
  response: unknown
  /** Simulated time to the first byte, in milliseconds. */
  latency?: number
  /** Status codes returned by earlier attempts before the call succeeds, for example `[429]`. */
  failures?: number[]
}

export const sampleToolCalls: ToolCall[] = [
  { id: 'search', name: 'search_docs', latency: 700, request: { query: 'retry policy exponential backoff', limit: 3 }, response: { results: [{ title: 'Retries and backoff', url: '/docs/retries', score: 0.91 }, { title: 'Rate limits', url: '/docs/limits', score: 0.74 }], total: 2, truncated: false } },
  { id: 'read', name: 'read_file', latency: 500, failures: [503], request: { path: 'src/client.ts', range: [1, 40] }, response: { path: 'src/client.ts', lines: 40, content: 'export async function request(url) {\n  return fetch(url)\n}' } },
  { id: 'tests', name: 'run_tests', latency: 1100, failures: [429, 500], request: { command: 'vitest run', filter: 'retry' }, response: { passed: 4, failed: 1, durationMs: 1840, failures: [{ name: 'caps delay at 30s', expected: 30000, received: 64000 }] } },
  { id: 'schema', name: 'fetch_schema', latency: 400, request: { url: 'https://api.example.test/schema.json', accept: 'application/json' }, response: { version: '2024-06', types: 14, deprecated: ['legacyRetry'] } },
]

const reasons: Record<number, string> = { 429: 'Too many requests. Retry after the delay.', 500: 'The tool failed to run.', 503: 'The tool is unavailable.' }
const pretty = (v: unknown) => JSON.stringify(v, null, 2)

type Phase = 'idle' | 'waiting' | 'streaming' | 'error' | 'done' | 'cancelled'
export interface ToolRun { phase: Phase; attempts: { status: number; ms: number }[]; shown: number; elapsed: number }
type Runs = Record<string, ToolRun>
type Action = { type: 'send'; id: string } | { type: 'cancel'; id: string } | { type: 'tick'; calls: ToolCall[]; chars: number; ms: number } | { type: 'reset' }
const idle: ToolRun = { phase: 'idle', attempts: [], shown: 0, elapsed: 0 }
const inFlight = (r: ToolRun) => r.phase === 'waiting' || r.phase === 'streaming'
/** Later attempts are a little slower, so the attempt list has something to compare. */
const latencyOf = (call: ToolCall, attempt: number) => Math.round((call.latency ?? 400) * (1 + attempt * 0.15))

export function toolReducer(runs: Runs, a: Action): Runs {
  if (a.type === 'reset') return {}
  if (a.type === 'send') {
    const r = runs[a.id] ?? idle
    return inFlight(r) ? runs : { ...runs, [a.id]: { ...r, phase: 'waiting', shown: 0, elapsed: 0 } }
  }
  if (a.type === 'cancel') {
    const r = runs[a.id]
    return r && inFlight(r) ? { ...runs, [a.id]: { ...r, phase: 'cancelled' } } : runs
  }
  const next: Runs = { ...runs }
  for (const call of a.calls) {
    const r = runs[call.id]
    if (!r) continue
    if (r.phase === 'waiting') {
      const elapsed = r.elapsed + a.ms
      const ms = latencyOf(call, r.attempts.length)
      if (elapsed < ms) { next[call.id] = { ...r, elapsed }; continue }
      const status = call.failures?.[r.attempts.length] ?? 200
      next[call.id] = { ...r, phase: status === 200 ? 'streaming' : 'error', elapsed: ms, shown: 0, attempts: [...r.attempts, { status, ms }] }
    } else if (r.phase === 'streaming') {
      const size = pretty(call.response).length
      const shown = Math.min(size, r.shown + a.chars)
      next[call.id] = { ...r, shown, phase: shown >= size ? 'done' : 'streaming' }
    }
  }
  return next
}

/** Colours JSON text without changing it. Returns the text split into spans. */
function Json({ text }: { text: string }) {
  const parts = text.split(/("(?:\\.|[^"\\])*"\s*:?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?)/g)
  return <>{parts.map((p, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>
    const kind = p.endsWith(':') ? 'key' : p.startsWith('"') ? 'string' : /^(true|false|null)$/.test(p) ? 'word' : 'number'
    return <span key={i} className={s[kind]}>{p}</span>
  })}</>
}

export interface ToolCallInspectorProps {
  /** The calls to inspect. Leave out for the built in sample. */
  calls?: ToolCall[]
  /** Characters of the response revealed per 40 ms tick. */
  streamRate?: number
  /** Id of the call selected first. */
  initialId?: string
  /** Shows a loading or error view in place of the inspector. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
  /** Called each time a call is sent or retried. */
  onSend?: (call: ToolCall, attempt: number) => void
}

const tabs = ['request', 'response', 'attempts'] as const
type Tab = (typeof tabs)[number]
const stateWord: Record<Phase, string> = { idle: 'Not sent', waiting: 'Waiting', streaming: 'Streaming', error: 'Failed', done: 'Done', cancelled: 'Stopped' }
const glyphOf: Record<Phase, GlyphState> = { idle: 'pending', waiting: 'running', streaming: 'running', error: 'failed', done: 'done', cancelled: 'waiting' }

/** Inspect a tool call: the request, the response as it streams in, and every attempt. Stop a call in flight or retry a failed one. */
export function ToolCallInspector({ calls = sampleToolCalls, streamRate = 6, initialId, status = 'ready', onRetry, onSend }: ToolCallInspectorProps = {}) {
  const reduced = useReducedMotion()
  const [runs, dispatch] = useReducer(toolReducer, {})
  const [selected, setSelected] = useState(initialId ?? calls[0]?.id)
  const [view, setView] = useState<{ tab: Tab; direction: 1 | -1 }>({ tab: 'request', direction: 1 })
  const tab = view.tab
  const setTab = (next: Tab) => setView((v) => ({ tab: next, direction: tabs.indexOf(next) >= tabs.indexOf(v.tab) ? 1 : -1 }))
  const call = calls.find((c) => c.id === selected) ?? calls[0]
  const run = (call && runs[call.id]) || idle
  const live = Object.values(runs).some(inFlight)
  useInterval(() => dispatch({ type: 'tick', calls, chars: streamRate, ms: 40 }), live ? 40 : null)

  // Follow the response while it streams.
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (run.phase === 'streaming' && panel.current) panel.current.scrollTop = panel.current.scrollHeight
  }, [run.shown, run.phase])

  const send = () => {
    if (!call) return
    dispatch({ type: 'send', id: call.id })
    onSend?.(call, run.attempts.length + 1)
    setTab('response')
  }
  // Sends every call that is not already running, so the calls can be watched side by side.
  const waitingToSend = calls.filter((c) => !inFlight(runs[c.id] ?? idle) && runs[c.id]?.phase !== 'done')
  const sendAll = () => {
    for (const c of waitingToSend) {
      dispatch({ type: 'send', id: c.id })
      onSend?.(c, (runs[c.id] ?? idle).attempts.length + 1)
    }
  }
  const slowest = Math.max(1, ...run.attempts.map((a) => a.ms), run.phase === 'waiting' ? run.elapsed : 0)
  const rows = useRef<(HTMLButtonElement | null)[]>([])
  const key = (e: KeyboardEvent, i: number) => {
    const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? calls.length - 1 : null
    if (to === null) return
    e.preventDefault()
    const next = Math.max(0, Math.min(calls.length - 1, to))
    setSelected(calls[next].id)
    rows.current[next]?.focus()
  }

  const last = run.attempts[run.attempts.length - 1]
  const body = !call ? '' : run.phase === 'error' && last ? pretty({ error: { status: last.status, message: reasons[last.status] ?? 'Request failed.' } }) : pretty(call.response).slice(0, run.phase === 'done' ? undefined : run.shown)
  const flying = inFlight(run)
  const action = flying ? 'stop' : run.phase === 'error' || run.phase === 'cancelled' ? 'retry' : 'send'

  return (
    <section className={sim.root} aria-labelledby="tci-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="tci-title" className={sim.title}>Tool call inspector</h3>
          <p className={sim.sub}>Send a call and watch the response stream in. Stop it midway, or retry it when it fails.</p>
        </div>
        <div className={sim.btnRow}>
          <Button size="sm" variant="secondary" disabled={!waitingToSend.length} onClick={sendAll}><SendHorizontal size={iconSize.md} aria-hidden="true" />Send all</Button>
          <Button size="sm" variant="ghost" disabled={!Object.keys(runs).length} onClick={() => dispatch({ type: 'reset' })}><RotateCcw size={iconSize.md} aria-hidden="true" />Reset</Button>
        </div>
      </header>
      <StateView status={status} empty={!calls.length} emptyText="The agent has made no tool calls yet." error="The tool calls could not be loaded." onRetry={onRetry} rows={5}>
        {call && (
          <div className={s.split}>
            <ul className={s.calls} aria-label="Tool calls">
              <ElasticIndicator selector="li[data-selected]" className={s.pill} />
              {calls.map((c, i) => {
                const r = runs[c.id] ?? idle
                return (
                  <li key={c.id} data-selected={c.id === call.id ? '' : undefined}>
                    <button type="button" ref={(el) => { rows.current[i] = el }} className={s.call} aria-pressed={c.id === call.id} tabIndex={c.id === call.id ? 0 : -1} onClick={() => setSelected(c.id)} onKeyDown={(e) => key(e, i)}>
                      <StateGlyph state={glyphOf[r.phase]} />
                      <span className={s.callName}>{c.name}</span>
                      <span className={s.callState}>
                        {stateWord[r.phase]}
                        {r.phase === 'waiting' ? `, ${group(r.elapsed)} ms` : r.attempts.length ? `, ${r.attempts[r.attempts.length - 1].status}` : ''}
                      </span>
                      {/* How much of the response has arrived. */}
                      <span className={s.callMeter} data-phase={r.phase} style={{ transform: `scaleX(${r.phase === 'done' ? 1 : r.phase === 'waiting' ? 0.08 : r.shown / Math.max(1, pretty(c.response).length)})` }} aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ul>
            <div className={s.pane}>
              <div className={s.paneHead}>
                <SegmentedControl label="Call details" value={tab} onValueChange={(v) => setTab(v as Tab)} options={tabs.map((id) => ({ value: id, label: `${id[0].toUpperCase()}${id.slice(1)}${id === 'attempts' && run.attempts.length ? ` ${run.attempts.length}` : ''}` }))} />
                <Button className={s.send} variant={action === 'retry' ? 'primary' : 'secondary'} onClick={() => (action === 'stop' ? dispatch({ type: 'cancel', id: call.id }) : send())}>
                  <Swap id={action}>{action === 'stop' ? <Square size={iconSize.md} aria-hidden="true" /> : action === 'retry' ? <RefreshCw size={iconSize.md} aria-hidden="true" /> : <Send size={iconSize.md} aria-hidden="true" />}</Swap>
                  {action === 'stop' ? 'Stop' : action === 'retry' ? 'Retry' : run.phase === 'done' ? 'Send again' : 'Send'}
                </Button>
              </div>
              <div className={s.panel} ref={panel} tabIndex={0} role="region" aria-label={`${call.name} ${tab}`}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div key={`${call.id}-${tab}`} className={s.view} {...(reduced ? {} : page(view.direction))}>
                    {tab === 'request' && <pre className={sim.codeBlock}><Json text={pretty(call.request)} /></pre>}
                    {tab === 'response' && (
                      run.phase === 'idle'
                        ? <p className={s.hint}>Not sent yet. Press Send to call {call.name}.</p>
                        : run.phase === 'waiting'
                          ? <p className={s.hint}>Waiting for {call.name}{run.attempts.length ? `, attempt ${run.attempts.length + 1}` : ''}. <span className={s.ms}>{group(run.elapsed)} ms</span></p>
                          : <>
                            <pre className={sim.codeBlock}><Json text={body} />{run.phase === 'streaming' && <span className={s.caret} aria-hidden="true" />}</pre>
                            {run.phase === 'cancelled' && <p className={s.hint}>Stopped{body ? ' before the response was complete' : ' before a response arrived'}.</p>}
                          </>
                    )}
                    {tab === 'attempts' && (
                      run.attempts.length || run.phase === 'waiting'
                        ? <ol className={s.attempts}>
                          <AnimatePresence initial={false}>
                            {[...run.attempts, ...(run.phase === 'waiting' ? [{ status: 0, ms: run.elapsed }] : [])].map((a, i) => (
                              <motion.li key={i} {...(reduced ? {} : { initial: enter.initial, animate: enter.animate, transition: transitions.enter })}>
                                <StateGlyph state={a.status === 200 ? 'done' : a.status ? 'failed' : 'running'} />
                                <span className={s.attemptText}>
                                  <span>Attempt {i + 1}</span>
                                  <span className={s.hint}>{a.status === 200 ? '200 OK' : a.status ? `${a.status} ${reasons[a.status] ?? 'Request failed.'}` : 'In flight'}</span>
                                </span>
                                <span className={s.ms}>{group(a.ms)} ms</span>
                                <span className={s.wait} data-ok={a.status === 200 || undefined} data-bad={a.status >= 400 || undefined} style={{ transform: `scaleX(${a.ms / slowest})` }} aria-hidden="true" />
                              </motion.li>
                            ))}
                          </AnimatePresence>
                        </ol>
                        : <p className={s.hint}>No attempts yet.</p>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
              <p className={sim.srOnly} role="status">{run.phase === 'error' ? `Attempt ${run.attempts.length} failed with ${last?.status}. Retry is available.` : run.phase === 'done' ? 'Response complete.' : run.phase === 'cancelled' ? 'Call stopped.' : ''}</p>
            </div>
          </div>
        )}
      </StateView>
      <SampleNote>Simulated tools. Failures are scripted, so there is always something to retry.</SampleNote>
    </section>
  )
}
