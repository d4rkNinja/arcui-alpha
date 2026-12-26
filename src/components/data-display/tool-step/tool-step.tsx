'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Ban, Check, ChevronDown, CircleAlert, Copy, Database, GitBranch, Globe, Hash, Loader, Mail, ShieldAlert, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { collapse, item, list } from '../../../design-system/motion/presets'
import { duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import s from './tool-step.module.css'

export type ToolCallStatus = 'running' | 'success' | 'error' | 'approval' | 'denied'
export type ToolCallValue = string | number | boolean | null
export type ToolCallOutput =
  | { type: 'list'; items: { lead?: string; title: string; tag?: string }[] }
  | { type: 'table'; columns: string[]; rows: ToolCallValue[][] }
  | { type: 'json'; value: unknown }
  | { type: 'text'; text: string }
export type ToolName = 'github' | 'linear' | 'postgres' | 'slack' | 'gmail' | 'web'
export type ToolCallData = {
  /** Stable id for the call. */
  id: string
  /** Which tool ran, or a custom name and 16px mark. */
  tool: ToolName | { name: string; mark: ReactNode }
  /** The settled verb phrase, such as "Searched web issues". */
  title: string
  /** Phrasing per status. Falls back to title. */
  titles?: Partial<Record<ToolCallStatus, string>>
  /** The call's state. */
  status: ToolCallStatus
  /** The arguments the model passed. */
  input?: Record<string, ToolCallValue>
  /** What came back. */
  output?: ToolCallOutput
  /** Quiet meta before the duration, such as "4 results". */
  summary?: string
  /** One line under the title: the error reason, or what allowing the call will do. */
  message?: string
  /** How long the call took. */
  durationMs?: number
}

const brandNames: Record<ToolName, string> = { github: 'GitHub', linear: 'Linear', postgres: 'Postgres', slack: 'Slack', gmail: 'Gmail', web: 'Web search' }
const glyph = (Icon: LucideIcon, tone: string) => <Icon size={16} aria-hidden="true" style={{ color: `var(--${tone})` }} />
const linearMark = (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" style={{ color: 'var(--tone-violet)' }}>
    <circle cx="8" cy="8" r="7" fill="currentColor" />
    <path d="M3 9.5 6.5 13M3 7l6 6M4.5 4.5 11.5 11.5M7 3l6 6" stroke="var(--surface)" strokeWidth="1" fill="none" />
  </svg>
)
function markFor(tool: ToolCallData['tool']): { name: string; mark: ReactNode } {
  if (typeof tool !== 'string') return tool
  const marks: Record<ToolName, ReactNode> = {
    github: glyph(GitBranch, 'foreground'),
    linear: linearMark,
    postgres: glyph(Database, 'tone-sky'),
    slack: glyph(Hash, 'tone-orchid'),
    gmail: glyph(Mail, 'tone-rose'),
    web: glyph(Globe, 'tone-teal'),
  }
  return { name: brandNames[tool], mark: marks[tool] }
}

const fmtMs = (ms: number) => (ms < 1000 ? `${ms}ms` : `${+(ms / 1000).toFixed(1)}s`)
function derivedSummary(o?: ToolCallOutput) {
  if (!o) return ''
  if (o.type === 'list') return `${o.items.length} results`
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
  const icon = status === 'running' ? <Loader className={s.spin} size={16} aria-hidden="true" />
    : status === 'success' ? <CheckDraw reduced={reduced} />
    : status === 'error' ? <CircleAlert className={s.errIcon} size={16} aria-hidden="true" />
    : status === 'approval' ? <ShieldAlert className={s.askIcon} size={16} aria-hidden="true" />
    : <Ban className={s.mutedIcon} size={16} aria-hidden="true" />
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
      {done ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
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
  title: 'Searched issues in arc-ui/web',
  titles: { running: 'Searching issues in arc-ui/web' },
  status: 'success',
  input: { repo: 'arc-ui/web', query: 'is:open label:release-blocker' },
  output: { type: 'list', items: [{ lead: '#1284', title: 'Checkout button stays disabled after a coupon is removed', tag: 'checkout' }, { lead: '#1291', title: 'Invoice PDF shows the old tax rate', tag: 'billing' }, { lead: '#1297', title: 'Webhook retries stop after three failures', tag: 'api' }, { lead: '#1302', title: 'Dark theme loses focus rings in the menu', tag: 'a11y' }] },
  durationMs: 1180,
}

/** One tool call in a transcript: the tool mark, a verb phrase, a live state, and input and output on demand, with approval and retry. Sample data. */
export function ToolCall(props: ToolCallProps) {
  const call: ToolCallData = { ...sampleCall, ...stripUndefined(props), id: props.id ?? sampleCall.id }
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
  const meta = [status === 'success' ? summary : '', call.durationMs && status === 'success' ? fmtMs(call.durationMs) : ''].filter(Boolean).join(' · ')
  const message = status === 'error' || status === 'approval' ? call.message : status === 'denied' ? 'Denied. This call never ran.' : undefined
  const setStatus = (v: ToolCallStatus) => { setLocal(v); props.onStatusChange?.(v) }
  const toggle = () => { setInner(!open); props.onOpenChange?.(!open) }
  const simulate = (text: string) => { setStatus('running'); setNote(`${text} This is a simulation.`); later(() => setStatus('success'), 1300) }
  const approve = () => (props.onApprove ? props.onApprove() : simulate('Allowed.'))
  const retry = () => (props.onRetry ? props.onRetry() : simulate('Retrying.'))
  const deny = () => (props.onDeny ? props.onDeny() : (setStatus('denied'), setNote('Denied the call.')))
  const custom = status === 'success' && props.renderOutput ? props.renderOutput({ ...call, status }) : undefined
  const hasPanel = !!call.input || (status === 'success' && !!call.output)
  const full = `${name}: ${title}. ${statusWord[status]}${meta ? `, ${meta}` : ''}`

  return (
    <div className={cx(s.call, props.className)} data-status={status}>
      <div className={s.row}>
        <button type="button" className={s.toggle} aria-expanded={open} aria-controls={`${uid}-panel`} aria-label={full} onClick={toggle} />
        <div className={s.content}>
          <span className={s.mark} aria-hidden="true">{mark}</span>
          <span className={s.text} aria-hidden="true">
            <span className={cx(s.title, status === 'running' && s.shimmer)}>{title}</span>
            {message && <span className={s.message}>{message}</span>}
          </span>
          <span className={s.meta} aria-hidden="true">{meta}</span>
          {status === 'approval' && (
            <span className={s.actions}>
              <button type="button" className={cx(s.btn, s.allow)} onClick={approve} aria-label={`Allow: ${title}`}>Allow</button>
              <button type="button" className={s.btn} onClick={deny} aria-label={`Deny: ${title}`}>Deny</button>
            </span>
          )}
          {status === 'error' && (
            <span className={s.actions}>
              <button type="button" className={s.btn} onClick={retry} aria-label={`Retry: ${title}`}><Loader size={14} aria-hidden="true" />Retry</button>
            </span>
          )}
          <StatusIcon status={status} reduced={reduced} />
          <ChevronDown className={s.chevron} data-open={open || undefined} size={16} aria-hidden="true" />
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && hasPanel && (
          <motion.div id={`${uid}-panel`} className={s.panelClip} {...(reduced ? { initial: false, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0, transition: { duration: 0 } }, transition: { duration: 0 } } : collapse)}>
            <div className={s.panel}>
              {call.input && (
                <section className={s.section}>
                  <header className={s.sectionHead}><h4>Input</h4><CopyButton label="Input" text={JSON.stringify(call.input, null, 2)} /></header>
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
  /** The agent is still working in this turn. */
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
  { ...sampleCall, title: 'Searched web issues', titles: { running: 'Searching web issues' }, input: { repo: 'acme/web', query: 'is:open label:release-blocker' } },
  { id: 'project', tool: 'linear', title: 'Read Web 2.8 project', titles: { running: 'Reading Web 2.8 project' }, status: 'success', summary: '2 blocked', durationMs: 760, input: { project: 'Web 2.8', state: 'blocked' }, output: { type: 'table', columns: ['Issue', 'State', 'Owner'], rows: [['WEB-412', 'Blocked', 'Dana'], ['WEB-418', 'Blocked', 'Priya']] } },
  { id: 'migration', tool: 'postgres', title: 'Migration query failed', titles: { running: 'Running the migration query', success: 'Ran the migration query' }, status: 'error', message: 'Connection to app_production timed out after 5s', durationMs: 5000, input: { sql: 'select count(*) from migrations where applied = false', timeout: '5s' }, output: { type: 'json', value: { pending: 2, last_applied: '2026_12_14_add_invoice_index' } } },
]

/** Several calls from one assistant turn under a quiet header with a stack of marks. Sample data. */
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
  const total = calls.reduce((a, c) => a + (c.durationMs ?? 0), 0)
  const set = (v: boolean, user: boolean) => { if (user) touched.current = true; setInner(v); onOpenChange?.(v) }

  useEffect(() => {
    if (open === undefined && needsDecision && !inner && !touched.current) setInner(true)
  }, [needsDecision, open, inner])
  const finished = !anyRunning && !needsDecision && !working
  useEffect(() => {
    if (autoCollapse && finished && isOpen && !touched.current && open === undefined) later(() => { setInner(false); onOpenChange?.(false) }, 450)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished])

  const uniqueTools = calls.map((c) => markFor(c.tool)).filter((m, i, a) => a.findIndex((x) => x.name === m.name) === i)
  const label = `${working ? 'Using' : 'Used'} ${calls.length} ${calls.length === 1 ? 'tool' : 'tools'}`
  return (
    <section className={cx(s.group, className)} aria-label="Tool calls">
      <button type="button" className={s.head} aria-expanded={isOpen} aria-controls={`${uid}-list`} onClick={() => set(!isOpen, true)}>
        <span className={s.stack} aria-hidden="true">{uniqueTools.slice(0, 4).map((m) => <span key={m.name} className={s.stackMark}>{m.mark}</span>)}</span>
        <span className={cx(s.headLabel, working && s.shimmer)}>{label}</span>
        <span className={s.grow} />
        {failed > 0 ? <span className={s.failed}>{failed} failed</span> : <span className={s.meta}>{fmtMs(total)}</span>}
        <ChevronDown className={s.chevron} data-open={isOpen || undefined} size={16} aria-hidden="true" />
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div id={`${uid}-list`} className={s.panelClip} {...(reduced ? { initial: false, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0, transition: { duration: 0 } }, transition: { duration: 0 } } : collapse)}>
            <motion.ul className={s.calls} variants={reduced ? undefined : list} initial={reduced ? false : 'hidden'} animate="shown">
              {calls.map((c) => (
                <motion.li key={c.id} variants={reduced ? undefined : item}>
                  <ToolCall
                    {...c}
                    onOpenChange={() => { touched.current = true }}
                    onStatusChange={(v) => setOverrides((p) => ({ ...p, [c.id]: v }))}
                    onApprove={onApprove ? () => onApprove(c) : undefined}
                    onDeny={onDeny ? () => onDeny(c) : undefined}
                    onRetry={onRetry ? () => onRetry(c) : undefined}
                    renderOutput={renderOutput}
                  />
                </motion.li>
              ))}
            </motion.ul>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

/** A short transcript around a group of tool calls, as in the preview. */
export function ToolStepDemo() {
  return (
    <div className={s.demo}>
      <p className={s.user}>What’s blocking 2.8?</p>
      <p className={s.assistant}>Checking issues and migrations.</p>
      <ToolCallGroup />
    </div>
  )
}
