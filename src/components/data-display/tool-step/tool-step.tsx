'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Ban, Check, ChevronDown, CircleAlert, Copy, Loader, RotateCcw, ShieldAlert } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { collapse, item, list } from '../../../design-system/motion/presets'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { Button } from '../../actions/button/button'
import { TextMorph } from '../../typography/text-morph/text-morph'
import { iconSize, duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { toolArt, toolMarkViewBox } from './tool-step-art'
import s from './tool-step.module.css'

export type ToolCallStatus = 'running' | 'success' | 'error' | 'approval' | 'denied'
export type ToolCallValue = string | number | boolean | null
export type ToolCallOutput =
  | { type: 'list'; items: { lead?: string; title: string; tag?: string }[] }
  | { type: 'table'; columns: string[]; rows: ToolCallValue[][] }
  | { type: 'json'; value: unknown }
  | { type: 'text'; text: string }
/** The six built in tool kinds. Each has a plain name and a line mark; pass your own name and mark for anything else. */
export type ToolName = 'github' | 'linear' | 'postgres' | 'slack' | 'gmail' | 'web'
export type ToolCallData = {
  /** Stable id for the call. */
  id: string
  /** Which tool ran, or a custom name and 16px mark. */
  tool: ToolName | { name: string; mark: ReactNode }
  /** The settled verb phrase, such as "Searched open issues". */
  title: string
  /** Phrasing per status. Falls back to title. */
  titles?: Partial<Record<ToolCallStatus, string>>
  /** The call's state. */
  status: ToolCallStatus
  /** The arguments the assistant passed. */
  input?: Record<string, ToolCallValue>
  /** What came back. */
  output?: ToolCallOutput
  /** Quiet meta before the time taken, such as "4 results". */
  summary?: string
  /** One line under the title: the error reason, or what allowing the call will do. */
  message?: string
  /** How long the call took, in milliseconds. */
  durationMs?: number
}

function markFor(tool: ToolCallData['tool']): { name: string; mark: ReactNode } {
  if (typeof tool !== 'string') return tool
  const art = toolArt[tool]
  return {
    name: art.name,
    mark: (
      <svg width="16" height="16" viewBox={toolMarkViewBox} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
        {art.paths.map((d) => <path key={d} d={d} />)}
      </svg>
    ),
  }
}

const fmtMs = (ms: number) => (ms < 1000 ? `${ms} ms` : `${+(ms / 1000).toFixed(1)} s`)
function derivedSummary(o?: ToolCallOutput) {
  if (!o) return ''
  if (o.type === 'list') return `${o.items.length} ${o.items.length === 1 ? 'result' : 'results'}`
  if (o.type === 'table') return `${o.rows.length} rows`
  if (o.type === 'json' && o.value && typeof o.value === 'object') return `${Object.keys(o.value).length} fields`
  return ''
}
const statusWord: Record<ToolCallStatus, string> = { running: 'Running', success: 'Done', error: 'Failed', approval: 'Needs approval', denied: 'Denied' }

function CheckDraw({ reduced }: { reduced: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className={s.okIcon}>
      <motion.path d="M3.5 8.5 6.5 11.5 12.5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={reduced ? { duration: 0 } : { duration: duration.considered }} />
    </svg>
  )
}
function StatusIcon({ status, reduced }: { status: ToolCallStatus; reduced: boolean }) {
  const icon = status === 'running' ? <Loader className={s.spin} size={iconSize.md} aria-hidden="true" />
    : status === 'success' ? <CheckDraw reduced={reduced} />
    : status === 'error' ? <CircleAlert className={s.errIcon} size={iconSize.md} aria-hidden="true" />
    : status === 'approval' ? <ShieldAlert className={s.askIcon} size={iconSize.md} aria-hidden="true" />
    : <Ban className={s.mutedIcon} size={iconSize.md} aria-hidden="true" />
  return (
    <span className={s.statusIcon}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={status} className={s.statusSwap} initial={reduced ? false : { opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 0.85 }} transition={reduced ? { duration: 0 } : { duration: duration.fast }}>{icon}</motion.span>
      </AnimatePresence>
    </span>
  )
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  const later = useTimeout()
  return (
    <button type="button" className={s.copy} aria-label={done ? `${label} copied` : `Copy ${label.toLowerCase()}`} onClick={() => { void navigator.clipboard?.writeText(text)?.catch(() => undefined); setDone(true); later(() => setDone(false), 1500) }}>
      {done ? <Check size={iconSize.sm} aria-hidden="true" /> : <Copy size={iconSize.sm} aria-hidden="true" />}
    </button>
  )
}

function Output({ output }: { output: ToolCallOutput }) {
  const [all, setAll] = useState(false)
  if (output.type === 'list') {
    return (
      <ol className={s.results}>
        {output.items.map((it, i) => (
          <li key={i} className={s.result}>
            <span className={s.num}>{it.lead ?? i + 1}</span>
            <span className={s.resultTitle}>{it.title}</span>
            {it.tag && <span className={s.tag}>{it.tag}</span>}
          </li>
        ))}
      </ol>
    )
  }
  if (output.type === 'table') {
    const rows = all ? output.rows : output.rows.slice(0, 5)
    return (
      <>
        <div className={s.tableWrap} tabIndex={0} role="region" aria-label="Output table">
          <table className={s.table}>
            <thead><tr>{output.columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{String(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>
        {output.rows.length > 5 && <button type="button" className={s.more} onClick={() => setAll(!all)}>{all ? 'Show fewer rows' : `Show ${output.rows.length - 5} more rows`}</button>}
      </>
    )
  }
  const text = output.type === 'json' ? JSON.stringify(output.value, null, 2) : output.text
  const lines = text.split('\n')
  const shown = all ? lines : lines.slice(0, 10)
  return (
    <>
      <pre className={s.code} tabIndex={0}>{shown.join('\n')}</pre>
      {lines.length > 10 && <button type="button" className={s.more} onClick={() => setAll(!all)}>{all ? 'Show fewer lines' : `Show ${lines.length - 10} more lines`}</button>}
    </>
  )
}
const outputText = (o: ToolCallOutput) => (o.type === 'json' ? JSON.stringify(o.value, null, 2) : o.type === 'text' ? o.text : o.type === 'list' ? o.items.map((i) => `${i.lead ?? ''} ${i.title}`.trim()).join('\n') : [o.columns.join('\t'), ...o.rows.map((r) => r.join('\t'))].join('\n'))

/** Props for one tool call. */
export type ToolCallProps = Partial<Omit<ToolCallData, 'id'>> & {
  /** Stable id for the call. */
  id?: string
  /** Opens the Input and Output panel on first render. */
  defaultOpen?: boolean
  /** Controls the panel. */
  open?: boolean
  /** Called when the row is opened or closed. */
  onOpenChange?: (open: boolean) => void
  /** Allow on a call awaiting approval. Without it the preview simulates the call. */
  onApprove?: () => void
  /** Deny on a call awaiting approval. */
  onDeny?: () => void
  /** Retry on a failed call. Without it the preview simulates a successful retry. */
  onRetry?: () => void
  /** Called when the preview changes the status locally. */
  onStatusChange?: (status: ToolCallStatus) => void
  /** Draws a custom result for a successful call. */
  renderOutput?: (call: ToolCallData) => ReactNode | undefined
  /** Class on the call's outer element. */
  className?: string
}

const sampleCall: ToolCallData = {
  id: 'issues',
  tool: 'github',
  title: 'Searched open issues',
  titles: { running: 'Searching open issues' },
  status: 'success',
  input: { query: 'invoice charged twice', state: 'open', since: '2026-12-01' },
  output: { type: 'list', items: [{ lead: 'API-412', title: 'Retried webhook creates a second charge', tag: 'bug' }, { lead: 'API-398', title: 'Receipt email sent twice after a timeout', tag: 'email' }, { lead: 'API-377', title: 'Add an idempotency key to checkout', tag: 'billing' }] },
  durationMs: 1180,
}

/** One tool call row: the tool’s mark and the call in plain words, a live state while it runs, approval and retry when needed, and input and output a click away. Sample data. */
export function ToolCall(props: ToolCallProps) {
  // Sample data fills in only when no call is described, so a real call never inherits sample input or timing.
  const base: ToolCallData = props.title === undefined && props.tool === undefined ? sampleCall : { id: 'call', tool: 'web', title: 'Tool call', status: 'success' }
  const call: ToolCallData = { ...base, ...stripUndefined(props), id: props.id ?? base.id }
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const [local, setLocal] = useState<ToolCallStatus | null>(null)
  const [inner, setInner] = useState(props.defaultOpen ?? false)
  const [note, setNote] = useState('')
  const open = props.open ?? inner
  const status = local ?? call.status
  const { name, mark } = markFor(call.tool)
  const title = call.titles?.[status] ?? call.title
  const summary = call.summary ?? derivedSummary(call.output)
  const meta = [status === 'success' ? summary : '', call.durationMs && status === 'success' ? fmtMs(call.durationMs) : ''].filter(Boolean).join(', ')
  const message = status === 'error' || status === 'approval' ? call.message : status === 'denied' ? 'You denied this call, so it did not run.' : undefined
  const setStatus = (v: ToolCallStatus) => { setLocal(v); props.onStatusChange?.(v) }
  const toggle = () => { setInner(!open); props.onOpenChange?.(!open) }
  const simulate = (text: string) => { setStatus('running'); setNote(`${text} This is a simulation.`); later(() => setStatus('success'), 1300) }
  const approve = () => (props.onApprove ? props.onApprove() : simulate('You allowed it.'))
  const retry = () => (props.onRetry ? props.onRetry() : simulate('Trying again.'))
  const deny = () => (props.onDeny ? props.onDeny() : (setStatus('denied'), setNote('Call denied.')))
  const custom = status === 'success' && props.renderOutput ? props.renderOutput({ ...call, status }) : undefined
  const hasPanel = !!call.input || (status === 'success' && !!call.output)
  const full = `${name}: ${title}. ${statusWord[status]}${meta ? `, ${meta}` : ''}`

  return (
    <div className={cx(s.call, props.className)} data-status={status}>
      <div className={s.row} data-row="">
        <button type="button" className={s.toggle} aria-expanded={hasPanel ? open : undefined} aria-controls={hasPanel && open ? `${uid}-panel` : undefined} aria-label={full} onClick={toggle} />
        <div className={s.content}>
          <span className={s.mark} title={name} aria-hidden="true">{mark}</span>
          <span className={s.text} aria-hidden="true">
            <span className={cx(s.title, status === 'running' && s.shimmer)}>{title}</span>
            {message && <span className={s.message}>{message}</span>}
          </span>
          {(status === 'approval' || status === 'error' || meta || status === 'running' || status === 'denied') && (
            <span className={s.aside}>
              {status === 'approval' && (
                <span className={s.actions}>
                  <Button size="sm" variant="ghost" onClick={deny} aria-label={`Deny: ${title}`}>Deny</Button>
                  <Button size="sm" onClick={approve} aria-label={`Allow: ${title}`}>Allow</Button>
                </span>
              )}
              {status === 'error' && (
                <span className={s.actions}>
                  <Button size="sm" variant="secondary" onClick={retry} aria-label={`Retry: ${title}`}><RotateCcw size={iconSize.sm} aria-hidden="true" />Retry</Button>
                </span>
              )}
              {status !== 'approval' && status !== 'error' && <span className={s.meta} aria-hidden="true">{status === 'success' ? meta : statusWord[status]}</span>}
            </span>
          )}
          <StatusIcon status={status} reduced={reduced} />
          <ChevronDown className={s.chevron} data-open={open || undefined} data-none={!hasPanel || undefined} size={iconSize.md} aria-hidden="true" />
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && hasPanel && (
          <motion.div id={`${uid}-panel`} className={s.panelClip} {...(reduced ? { initial: false, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0, transition: { duration: 0 } }, transition: { duration: 0 } } : collapse)}>
            <div className={s.panel}>
              {call.input && (
                <section className={s.section}>
                  <header className={s.sectionHead}><h4>Input to {name}</h4><CopyButton label="Input" text={JSON.stringify(call.input, null, 2)} /></header>
                  <dl className={s.dl}>{Object.entries(call.input).map(([k, v]) => <div key={k} className={s.kv}><dt>{k}</dt><dd>{String(v)}</dd></div>)}</dl>
                </section>
              )}
              {status === 'success' && call.output && (
                <section className={s.section}>
                  <header className={s.sectionHead}><h4>Output</h4><CopyButton label="Output" text={outputText(call.output)} /></header>
                  <div className={s.well}>{custom ?? <Output output={call.output} />}</div>
                </section>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <span className={s.sr} role="status" aria-live="polite">{note}</span>
    </div>
  )
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>
}

/** One tool call. Same as ToolCall. */
export function ToolStep(props: ToolCallProps) {
  return <ToolCall {...props} />
}

/* ------------------------------------------------------------------ group */

/** Props for a group of calls. */
export type ToolCallGroupProps = {
  /** The calls in order. */
  calls?: ToolCallData[]
  /** The assistant is still working in this turn. */
  active?: boolean
  /** Whether the list is open on first render. */
  defaultOpen?: boolean
  /** Controls the list. */
  open?: boolean
  /** Called when the header is toggled or the group folds itself. */
  onOpenChange?: (open: boolean) => void
  /** Folds the list shortly after every call has finished. */
  autoCollapse?: boolean
  /** Allow on a call awaiting approval. */
  onApprove?: (call: ToolCallData) => void
  /** Deny on a call awaiting approval. */
  onDeny?: (call: ToolCallData) => void
  /** Retry on a failed call. */
  onRetry?: (call: ToolCallData) => void
  /** Custom result renderer applied to every successful call. */
  renderOutput?: (call: ToolCallData) => ReactNode | undefined
  /** Class on the group's outer element. */
  className?: string
}

const sampleCalls: ToolCallData[] = [
  { ...sampleCall },
  { id: 'project', tool: 'linear', title: 'Read the billing project', titles: { running: 'Reading the billing project' }, status: 'success', summary: '2 blocked', durationMs: 640, input: { project: 'Billing', filter: 'blocked' }, output: { type: 'table', columns: ['Task', 'Owner', 'Waiting on'], rows: [['Refund tool', 'Priya', 'Finance review'], ['Invoice export', 'Jon', 'Schema change']] } },
  { id: 'query', tool: 'postgres', title: 'Query for duplicate charges failed', titles: { running: 'Querying for duplicate charges', success: 'Queried duplicate charges' }, status: 'error', message: 'The read replica did not answer within 5 s', durationMs: 5000, input: { table: 'charges', group_by: 'invoice_id', having: 'count > 1' }, output: { type: 'json', value: { invoices: 14, amount_usd: 1862.5 } } },
  { id: 'post', tool: 'slack', title: 'Post a summary to #support', titles: { running: 'Posting to #support', success: 'Posted a summary to #support', denied: 'Did not post to #support' }, status: 'approval', message: 'Sends a message that 24 people can read', input: { channel: '#support', text: '14 invoices were charged twice. A fix is in review.' }, output: { type: 'text', text: 'Message posted.' } },
]

/** Several calls from one assistant turn: a header with the tools used and what still needs attention, then one row per call. Sample data. */
export function ToolCallGroup({ calls = sampleCalls, active, defaultOpen, open, onOpenChange, autoCollapse = true, onApprove, onDeny, onRetry, renderOutput, className }: ToolCallGroupProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const [overrides, setOverrides] = useState<Record<string, ToolCallStatus>>({})
  const statuses = calls.map((c) => overrides[c.id] ?? c.status)
  const anyRunning = statuses.includes('running')
  const needsDecision = statuses.includes('approval') || statuses.includes('error')
  const [inner, setInner] = useState(defaultOpen ?? (anyRunning || needsDecision))
  const touched = useRef(false)
  const isOpen = open ?? inner
  const failed = statuses.filter((x) => x === 'error').length
  const working = active ?? anyRunning
  const set = (v: boolean, user: boolean) => { if (user) touched.current = true; setInner(v); onOpenChange?.(v) }

  useEffect(() => {
    if (open === undefined && needsDecision && !inner && !touched.current) setInner(true)
  }, [needsDecision, open, inner])
  const finished = !anyRunning && !needsDecision && !working
  useEffect(() => {
    if (autoCollapse && finished && isOpen && !touched.current && open === undefined) later(() => { setInner(false); onOpenChange?.(false) }, 450)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished])

  const asking = statuses.filter((x) => x === 'approval').length
  const noun = calls.length === 1 ? 'tool' : 'tools'
  const label = `${working ? 'Using' : 'Used'} ${calls.length} ${noun}`
  const attention = [failed ? `${failed} failed` : '', asking ? `${asking} to approve` : ''].filter(Boolean).join(', ')
  return (
    <section className={cx(s.group, className)} aria-label="Assistant tool calls">
      <button type="button" className={s.head} aria-expanded={isOpen} aria-controls={isOpen ? `${uid}-list` : undefined} onClick={() => set(!isOpen, true)}>
        <span className={s.stack} aria-hidden="true">{calls.slice(0, 4).map((c, i) => <span key={c.id} className={s.coin} data-status={statuses[i]}>{markFor(c.tool).mark}</span>)}</span>
        <span className={cx(s.headLabel, working && s.shimmer)}>{label}</span>
        <span className={s.attention} data-tone={failed ? 'danger' : asking ? 'ask' : undefined}>
          <TextMorph>{attention || (working ? 'Running' : 'All done')}</TextMorph>
        </span>
        <ChevronDown className={s.chevron} data-open={isOpen || undefined} size={iconSize.md} aria-hidden="true" />
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div id={`${uid}-list`} className={s.panelClip} {...(reduced ? { initial: false, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0, transition: { duration: 0 } }, transition: { duration: 0 } } : collapse)}>
            <div className={s.listBox}>
              <GlideHighlight hover="[data-row]" className={s.highlight} />
              <motion.ol className={s.calls} variants={reduced ? undefined : list} initial={reduced ? false : 'hidden'} animate="shown">
                {calls.map((c, i) => (
                  <motion.li key={c.id} className={s.callItem} data-status={statuses[i]} variants={reduced ? undefined : item}>
                    <ToolCall
                      {...c}
                      onOpenChange={() => { touched.current = true }}
                      onStatusChange={(v) => { touched.current = true; setOverrides((p) => ({ ...p, [c.id]: v })) }}
                      onApprove={onApprove ? () => onApprove(c) : undefined}
                      onDeny={onDeny ? () => onDeny(c) : undefined}
                      onRetry={onRetry ? () => onRetry(c) : undefined}
                      renderOutput={renderOutput}
                    />
                  </motion.li>
                ))}
              </motion.ol>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

/** A tool call group inside a short support conversation. */
export function ToolStepDemo() {
  return (
    <div className={s.demo}>
      <p className={s.ask}>Why were some customers charged twice?</p>
      <p className={s.reply}>Checking the issue tracker, the billing project and the charges table.</p>
      <ToolCallGroup />
    </div>
  )
}
