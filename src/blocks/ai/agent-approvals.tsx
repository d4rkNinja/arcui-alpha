'use client'
import { AlertCircle, Check, ChevronDown, Pencil, RotateCcw, Shield, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Fragment, useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Badge } from '../../components/data-display/badge/badge'
import { DropdownMenu } from '../../components/overlays/dropdown-menu/dropdown-menu'
import { Popover, PopoverContent, PopoverHeader, PopoverTrigger } from '../../components/overlays/popover/popover'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { StateGlyph } from '../../components/ai/sim/sim-parts'
import { cx } from '../../utilities/cx'
import { BrandMark, ProviderMark, type Brand, type Provider } from './agent-approvals-marks'
import s from './agent-approvals.module.css'

export type Risk = 'low' | 'medium' | 'high'
export type Outcome = 'approved' | 'denied' | 'allowed'

export interface ApprovalArgument {
  key: string
  label: string
  value: string
  /** Editable values turn into a field on click. Defaults to true. */
  editable?: boolean
  /** Set the value in the mono face. */
  mono?: boolean
  /** Edit in a growing textarea. */
  multiline?: boolean
}

export interface ApprovalRequest {
  id: string
  agent: { id: string; name: string; model: string; provider?: Provider }
  tool: { id: string; name: string; action: string; brand?: Brand }
  /** The call in plain words. Wrap code in backticks to set it in the mono face. */
  title: string
  /** A short label for the list row and the trail. */
  summary: string
  /** The assistant's one line reason. */
  reason: string
  args: ApprovalArgument[]
  risk: Risk
  /** Minutes since the assistant asked, shown as a queue time. */
  askedMinutesAgo: number
}

export interface ApprovalRule {
  id: string
  /** The permission id rules match on. */
  tool: string
  /** Plain name of the permission. */
  label: string
  scope: 'agent' | 'workspace'
  agent?: { id: string; name: string }
}

export interface ResolvedEntry {
  id: string
  agentName: string
  summary: string
  outcome: Outcome
  edited?: boolean
  decidedBy: string
  /** Relative time, for example "12 min ago". */
  when: string
}

export interface ApprovalDecision {
  requestId: string
  outcome: Outcome
  args: Record<string, string>
  edited: boolean
  ruleId?: string
  decidedBy: string
  decidedAt: string
}

export const sampleRequests: ApprovalRequest[] = [
  {
    id: 'req-deploy',
    agent: { id: 'release', name: 'Release agent', model: 'Atlas Large', provider: 'anthropic' },
    tool: { id: 'deploy.production', name: 'Deploys', action: 'Deploy to production', brand: 'github' },
    title: 'Run `deploy web-app --prod`',
    summary: 'Deploy web app to production',
    reason: 'All 186 checks passed and the release window is open.',
    args: [
      { key: 'commit', label: 'Commit', value: '4e91c07 Add tax to checkout', mono: true, editable: false },
      { key: 'target', label: 'Target', value: 'production', mono: true },
      { key: 'regions', label: 'Regions', value: 'fra1, iad1', mono: true },
    ],
    risk: 'high',
    askedMinutesAgo: 2,
  },
  {
    id: 'req-refund',
    agent: { id: 'support', name: 'Support agent', model: 'Atlas Mini', provider: 'openai' },
    tool: { id: 'mail.send', name: 'Email', action: 'Send email', brand: 'gmail' },
    title: 'Send a refund confirmation to the customer',
    summary: 'Email Priya Raman about her refund',
    reason: 'The duplicate charge on invoice INV-2041 was refunded this morning.',
    args: [
      { key: 'to', label: 'To', value: 'priya.raman@northwind.example' },
      { key: 'subject', label: 'Subject', value: 'Your refund for INV-2041' },
      { key: 'body', label: 'Message', value: 'Hi Priya, we refunded the duplicate $48.00 charge. It should reach your card in 3 to 5 business days.', multiline: true },
    ],
    risk: 'medium',
    askedMinutesAgo: 9,
  },
  {
    id: 'req-plans',
    agent: { id: 'data', name: 'Data agent', model: 'Atlas Large', provider: 'google' },
    tool: { id: 'database.write', name: 'Database', action: 'Write to database', brand: 'postgresql' },
    title: "Run `UPDATE accounts SET plan = 'team'`",
    summary: 'Move 1,240 legacy accounts to Team',
    reason: 'The legacy plan closes on Friday and these accounts have not chosen a new one.',
    args: [
      { key: 'where', label: 'Where', value: "plan = 'legacy'", mono: true },
      { key: 'rows', label: 'Rows', value: '1,240', mono: true, editable: false },
    ],
    risk: 'high',
    askedMinutesAgo: 14,
  },
  {
    id: 'req-duplicates',
    agent: { id: 'triage', name: 'Triage agent', model: 'Atlas Mini', provider: 'anthropic' },
    tool: { id: 'tickets.update', name: 'Issue tracker', action: 'Update tickets', brand: 'linear' },
    title: 'Close 6 tickets as duplicates of WEB-398',
    summary: 'Close 6 duplicates of WEB-398',
    reason: 'All six report the same checkout timeout with the same stack trace.',
    args: [{ key: 'tickets', label: 'Tickets', value: 'WEB-401, 402, 407, 411, 415, 420', mono: true }],
    risk: 'low',
    askedMinutesAgo: 31,
  },
]

export const sampleRules: ApprovalRule[] = [
  { id: 'rule-1', tool: 'tickets.read', label: 'Read tickets', scope: 'workspace' },
  { id: 'rule-2', tool: 'deploy.preview', label: 'Deploy previews', scope: 'agent', agent: { id: 'release', name: 'Release agent' } },
]

export const sampleResolved: ResolvedEntry[] = [
  { id: 'log-1', agentName: 'Triage agent', summary: 'Label 12 new tickets', outcome: 'allowed', decidedBy: 'Maya Chen', when: '27 min ago' },
  { id: 'log-2', agentName: 'Support agent', summary: 'Reply to Jonas Weber about seats', outcome: 'approved', decidedBy: 'Maya Chen', when: '1 h ago' },
  { id: 'log-3', agentName: 'Data agent', summary: 'Delete 11 test accounts', outcome: 'denied', decidedBy: 'Maya Chen', when: 'Yesterday' },
]

const riskLabel: Record<Risk, string> = { low: 'Low risk', medium: 'Medium risk', high: 'High risk' }
const riskShort: Record<Risk, string> = { low: 'Low', medium: 'Medium', high: 'High' }
const riskTone = { low: 'success', medium: 'warning', high: 'danger' } as const
const riskIcon = { low: ShieldCheck, medium: Shield, high: ShieldAlert }
const riskRank: Record<Risk, number> = { high: 0, medium: 1, low: 2 }
const outcomeLabel: Record<Outcome, string> = { approved: 'Approved', denied: 'Denied', allowed: 'Allowed by rule' }

interface Run { id: string; outcome: Outcome; status: ButtonStatus; message?: string }
/** An approved call playing out. Only simulated, when no `onDecision` takes over. */
interface Job { id: string; summary: string; progress: number; state: 'running' | 'done' | 'stopped' }
const jobWord = { running: 'Running', done: 'Finished', stopped: 'Stopped' }

/** Renders `code` spans in the mono face. */
function Rich({ text }: { text: string }) {
  return <>{text.split(/`([^`]+)`/).map((part, i) => (i % 2 ? <code key={i} className={s.code}>{part}</code> : <Fragment key={i}>{part}</Fragment>))}</>
}

function asked(minutes: number) {
  return minutes < 60 ? `${minutes} min ago` : `${Math.round(minutes / 60)} h ago`
}

function Reveal({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} className={s.reveal} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function ArgRow({ arg, value, edited, onChange, onRestore }: { arg: ApprovalArgument; value: string; edited: boolean; onChange: (value: string) => void; onRestore: () => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const button = useRef<HTMLButtonElement>(null)
  const editable = arg.editable !== false
  const finish = (save: boolean, refocus: boolean) => {
    if (save) onChange(draft)
    setEditing(false)
    if (refocus) requestAnimationFrame(() => button.current?.focus())
  }
  const key = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); setDraft(value); finish(false, true) }
    if (e.key === 'Enter' && (!arg.multiline || e.metaKey || e.ctrlKey)) { e.preventDefault(); finish(true, true) }
  }
  return (
    <div className={s.arg}>
      <dt className={s.argLabel}>{arg.label}</dt>
      <dd className={s.argValue}>
        {editing ? (
          arg.multiline ? (
            // reuse-ok: in-place editor beside its dt label; Textarea always draws a second label of its own
            <textarea className={s.field} aria-label={arg.label} rows={3} value={draft} autoFocus onChange={(e) => setDraft(e.target.value)} onKeyDown={key} onBlur={() => finish(true, false)} />
          ) : (
            // reuse-ok: in-place editor beside its dt label; Input always draws a second label of its own
            <input className={cx(s.field, arg.mono && s.mono)} aria-label={arg.label} value={draft} autoFocus onChange={(e) => setDraft(e.target.value)} onKeyDown={key} onBlur={() => finish(true, false)} />
          )
        ) : editable ? (
          // reuse-ok: the value text is the edit trigger and must wrap; Button is single line and centred
          <button ref={button} type="button" className={cx(s.valueButton, arg.mono && s.mono)} aria-label={`${arg.label}: ${value}${edited ? ' (edited)' : ''}. Edit`} onClick={() => { setDraft(value); setEditing(true) }}><span>{value}</span><Pencil className={s.pencil} aria-hidden="true" /></button>
        ) : (
          <span className={cx(s.valueStatic, arg.mono && s.mono)}>{value}</span>
        )}
        {edited && !editing && <Button type="button" variant="ghost" size="xs" iconOnly aria-label={`Restore ${arg.label}`} onClick={onRestore}><RotateCcw aria-hidden="true" /></Button>}
      </dd>
    </div>
  )
}

export interface AgentApprovalsProps {
  /** Waiting requests. The most sensitive one is open first. */
  requests?: ApprovalRequest[]
  /** Standing rules that already skip the question. */
  rules?: ApprovalRule[]
  /** Earlier decisions, newest first. */
  resolved?: ResolvedEntry[]
  /** The person deciding. Recorded in each decision. */
  reviewer?: string
  /** Workspace name for the workspace-wide rule option. */
  workspace?: string
  /** Heading of the block. */
  title?: string
  /** Called for every decision. Return a promise to keep the request sending. A rejection shows the error with Retry. */
  onDecision?: (decision: ApprovalDecision) => void | Promise<unknown>
  /** Called when a rule is added or removed. */
  onRuleChange?: (change: { type: 'added' | 'removed'; rule: ApprovalRule }) => void
  /** Class on the root element. */
  className?: string
}

/** One approval card for agents: the riskiest waiting call is open with its reason and editable arguments, the rest wait as rows. Approve, deny or always allow. Simulated unless onDecision is set. */
export function AgentApprovals({ requests = sampleRequests, rules: initialRules = sampleRules, resolved: initialResolved = sampleResolved, reviewer = 'Maya Chen', workspace = 'Northwind', title = 'Approvals', onDecision, onRuleChange, className }: AgentApprovalsProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const root = useRef<HTMLDivElement>(null)
  const [pending, setPending] = useState(requests)
  const [rules, setRules] = useState(initialRules)
  const [log, setLog] = useState(initialResolved)
  const [openId, setOpenId] = useState<string | null | undefined>(undefined)
  const [edits, setEdits] = useState<Record<string, Record<string, string>>>({})
  const [run, setRun] = useState<Run | null>(null)
  const [covered, setCovered] = useState<string[]>([])
  const [history, setHistory] = useState(false)
  const [note, setNote] = useState('')
  const [jobs, setJobs] = useState<Job[]>([])
  const ruleSeq = useRef(initialRules.length + 1)
  const timers = useRef<number[]>([])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), [])

  const executing = jobs.some((j) => j.state === 'running')
  useInterval(() => {
    setJobs((list) => list.map((j) => (j.state !== 'running' ? j : { ...j, progress: Math.min(100, j.progress + 4), state: j.progress >= 96 ? 'done' : 'running' })))
  }, executing ? 160 : null)
  const spoken = useRef(new Set<string>())
  useEffect(() => {
    const finished = jobs.find((j) => j.state === 'done' && !spoken.current.has(j.id))
    if (!finished) return
    spoken.current.add(finished.id)
    setNote(`Finished: ${finished.summary}.`)
  }, [jobs])
  const start = (r: ApprovalRequest) => {
    if (!onDecision) setJobs((list) => [{ id: r.id, summary: r.summary, progress: 0, state: 'running' as const }, ...list].slice(0, 3))
  }
  const halt = (job: Job) => {
    setJobs((list) => list.map((j) => (j.id === job.id ? { ...j, state: 'stopped' } : j)))
    setNote(`Stopped: ${job.summary}.`)
    root.current?.focus({ preventScroll: true })
  }
  const rerun = (job: Job) => {
    spoken.current.delete(job.id)
    setJobs((list) => list.map((j) => (j.id === job.id ? { ...j, progress: 0, state: 'running' } : j)))
    setNote(`Running again: ${job.summary}.`)
    root.current?.focus({ preventScroll: true })
  }
  const reset = () => {
    timers.current.forEach((id) => window.clearTimeout(id))
    spoken.current.clear()
    setPending(requests)
    setRules(initialRules)
    setLog(initialResolved)
    setEdits({})
    setJobs([])
    setRun(null)
    setCovered([])
    setOpenId(undefined)
    setNote('Sample requests restored.')
    root.current?.focus({ preventScroll: true })
  }

  const ordered = [...pending].sort((a, b) => riskRank[a.risk] - riskRank[b.risk])
  const current = openId === null ? undefined : ordered.find((r) => r.id === openId) ?? ordered[0]
  const busy = run?.status === 'loading' || run?.status === 'success'
  const argsOf = (r: ApprovalRequest) => r.args.map((a) => ({ ...a, current: edits[r.id]?.[a.key] ?? a.value }))
  const editedOf = (r: ApprovalRequest) => r.args.some((a) => edits[r.id]?.[a.key] !== undefined && edits[r.id][a.key] !== a.value)
  const covers = (rule: ApprovalRule, r: ApprovalRequest) => rule.tool === r.tool.id && (rule.scope === 'workspace' || rule.agent?.id === r.agent.id)

  const decisionFor = (r: ApprovalRequest, outcome: Outcome, ruleId?: string): ApprovalDecision => ({
    requestId: r.id,
    outcome,
    args: Object.fromEntries(argsOf(r).map((a) => [a.key, a.current])),
    edited: editedOf(r),
    ruleId,
    decidedBy: reviewer,
    decidedAt: new Date().toISOString(),
  })

  const settle = (r: ApprovalRequest, outcome: Outcome) => {
    setPending((p) => p.filter((x) => x.id !== r.id))
    setLog((l) => [{ id: `${r.id}-${l.length}`, agentName: r.agent.name, summary: r.summary, outcome, edited: editedOf(r), decidedBy: reviewer, when: 'Just now' }, ...l])
    setRun(null)
    setOpenId(undefined)
    requestAnimationFrame(() => root.current?.focus({ preventScroll: true }))
  }

  const decide = async (r: ApprovalRequest, outcome: Outcome, rule?: ApprovalRule) => {
    if (busy) return
    setRun({ id: r.id, outcome, status: 'loading' })
    setNote('Sending your decision.')
    try {
      const decision = decisionFor(r, outcome, rule?.id)
      if (onDecision) await onDecision(decision)
      else await new Promise<void>((resolve) => later(resolve, 700))
    } catch (e) {
      setRun({ id: r.id, outcome, status: 'error', message: e instanceof Error ? e.message : 'The agent did not get your decision.' })
      setNote('Not sent. Nothing ran.')
      return
    }
    setRun({ id: r.id, outcome, status: 'success' })
    setNote(`${outcomeLabel[outcome]}: ${r.summary}.`)
    const hit = rule ? pending.filter((x) => x.id !== r.id && covers(rule, x)) : []
    setCovered(hit.map((x) => x.id))
    later(() => { settle(r, outcome); if (outcome !== 'denied') start(r) }, 650)
    if (rule && hit.length) {
      later(() => {
        setPending((p) => p.filter((x) => !hit.some((h) => h.id === x.id)))
        setLog((l) => [...hit.map((h) => ({ id: `${h.id}-rule`, agentName: h.agent.name, summary: h.summary, outcome: 'allowed' as const, decidedBy: reviewer, when: 'Just now' })), ...l])
        setCovered([])
        hit.forEach((h) => { void onDecision?.(decisionFor(h, 'allowed', rule.id)); start(h) })
        setNote(`${hit.length} more covered by the new rule.`)
      }, 1600)
    }
  }

  const always = (r: ApprovalRequest, scope: 'agent' | 'workspace') => {
    if (busy) return
    const rule: ApprovalRule = { id: `rule-${ruleSeq.current++}`, tool: r.tool.id, label: r.tool.action, scope, agent: scope === 'agent' ? { id: r.agent.id, name: r.agent.name } : undefined }
    setRules((list) => [...list, rule])
    onRuleChange?.({ type: 'added', rule })
    void decide(r, 'approved', rule)
  }

  const removeRule = (rule: ApprovalRule) => {
    setRules((list) => list.filter((x) => x.id !== rule.id))
    onRuleChange?.({ type: 'removed', rule })
    setNote(`Removed rule: ${rule.label}.`)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (!e.currentTarget.contains(target) || e.metaKey || e.ctrlKey || e.altKey) return
    if (target.closest('input, textarea, select')) return
    const key = e.key.toLowerCase()
    if ((key === 'j' || key === 'k' || key === '.' || key === ',') && ordered.length) {
      e.preventDefault()
      const delta = key === 'j' || key === '.' ? 1 : -1
      const at = current ? ordered.indexOf(current) : delta > 0 ? -1 : 0
      setOpenId(ordered[(at + delta + ordered.length) % ordered.length].id)
    } else if (current && key === 'd') { e.preventDefault(); void decide(current, 'denied') }
    else if (current && key === 'enter' && target === e.currentTarget) { e.preventDefault(); void decide(current, 'approved') }
  }

  const statusOf = (r: ApprovalRequest, deny: boolean): ButtonStatus => (run?.id === r.id && (run.outcome === 'denied') === deny ? run.status : 'idle')

  return (
    <div ref={root} className={cx(s.root, className)} data-house tabIndex={-1} onKeyDown={onKeyDown} role="region" aria-label={title}>
      <header className={s.head}>
        <h3 className={s.heading}>{title}</h3>
        <Badge tone={pending.length ? 'warning' : 'success'}><span className={s.pending}><AnimatedCounter value={pending.length} /></span>pending</Badge>
        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" size="sm" className={s.rulesButton}>Rules <span className={s.count}><AnimatedCounter value={rules.length} /></span></Button>
          </PopoverTrigger>
          <PopoverContent align="end" className={s.popover}>
            <PopoverHeader title="Always allowed" description={rules.length ? 'These run without asking.' : 'No rules yet. Use Always allow on a request.'} />
            <ul className={s.ruleList}>
              {rules.map((rule) => (
                <li key={rule.id} className={s.ruleRow}>
                  <span className={s.ruleName}>{rule.label}<span className={s.meta}>{rule.scope === 'workspace' ? `Any agent in ${workspace}` : rule.agent?.name}</span></span>
                  <Button type="button" variant="ghost" size="sm" iconOnly aria-label={`Remove rule: ${rule.label}`} onClick={() => removeRule(rule)}><X aria-hidden="true" /></Button>
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      </header>

      {pending.length > 0 && (
        <ul className={s.queue} aria-label="Waiting requests">
          <GlideHighlight hover="[data-glide-row]" className={s.glide} />
          <AnimatePresence initial={false}>
            {ordered.map((r) => {
              const open = r === current
              const Icon = riskIcon[r.risk]
              const panel = `${uid}-${r.id}`
              return (
                <motion.li key={r.id} className={s.item} data-open={open} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                  {/* reuse-ok: the whole row is one disclosure target with marks, summary and risk */}
                  <button type="button" data-glide-row="" className={s.row} aria-expanded={open} aria-controls={panel} onClick={() => setOpenId(open ? null : r.id)}>
                    <span className={s.marks}>
                      <BrandMark brand={r.tool.brand ?? 'mcp'} size="sm" />
                    </span>
                    <span className={s.summary}>{r.summary}</span>
                    {covered.includes(r.id)
                      ? <Badge tone="success" icon={<ShieldCheck />}>Covered</Badge>
                      : <Badge tone={riskTone[r.risk]} icon={<Icon />}><span className={s.riskWord}>{riskLabel[r.risk]}</span><span className={s.riskShort}>{riskShort[r.risk]}</span></Badge>}
                  </button>
                  <Reveal open={open} id={panel}>
                    <div className={s.panel} role="group" aria-label={r.summary}>
                      <p className={cx(s.meta, s.by)}><ProviderMark provider={r.agent.provider ?? 'other'} size="sm" />{r.agent.name} · {r.agent.model} · {asked(r.askedMinutesAgo)}</p>
                      <p className={s.reason}>{r.reason}</p>
                      {/* What will run and what it will run with, as one object, so approving is approving exactly this. */}
                      <div className={s.command}>
                      <p className={s.call}><Rich text={r.title} /></p>
                      <dl className={s.args}>
                        {argsOf(r).map((a) => (
                          <ArgRow
                            key={a.key}
                            arg={a}
                            value={a.current}
                            edited={a.current !== a.value}
                            onChange={(value) => setEdits((e) => ({ ...e, [r.id]: { ...e[r.id], [a.key]: value } }))}
                            onRestore={() => setEdits((e) => { const next = { ...e[r.id] }; delete next[a.key]; return { ...e, [r.id]: next } })}
                          />
                        ))}
                      </dl>
                      </div>
                      {run?.id === r.id && run.status === 'error' && (
                        <p className={s.failure} role="alert"><AlertCircle aria-hidden="true" />{run.message} Nothing ran.</p>
                      )}
                      <div className={s.actions}>
                        <Button type="button" variant="secondary" className={s.deny} disabled={busy && run?.outcome !== 'denied'} status={statusOf(r, true)} successLabel="Denied" errorLabel="Retry deny" onClick={() => void decide(r, 'denied')}>Deny</Button>
                        <span className={s.spacer} />
                        <span className={s.always}>
                          <DropdownMenu
                            label="Always allow"
                            items={[
                              { label: `For ${r.agent.name}`, description: r.tool.action, onSelect: () => always(r, 'agent') },
                              { label: `For any agent in ${workspace}`, description: r.tool.action, onSelect: () => always(r, 'workspace') },
                            ]}
                          />
                        </span>
                        <Button type="button" variant="primary" className={s.approve} disabled={busy && run?.outcome === 'denied'} status={statusOf(r, false)} successLabel="Approved" errorLabel="Retry" shortcut={run?.id === r.id ? undefined : 'Enter'} onClick={() => void decide(r, 'approved')}>Approve</Button>
                      </div>
                    </div>
                  </Reveal>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      )}

      <Reveal open={pending.length === 0} id={`${uid}-empty`}>
        <div className={s.empty}>
          <ShieldCheck aria-hidden="true" />
          <p className={s.emptyTitle}>All caught up</p>
          <p className={s.meta}>New requests from your agents appear here.</p>
          {!onDecision && <Button type="button" variant="soft" size="sm" className={s.reset} onClick={reset}>Restore sample requests</Button>}
        </div>
      </Reveal>

      <Reveal open={jobs.length > 0} id={`-jobs`}>
        <ul className={s.jobs} aria-label="Approved calls">
          {jobs.map((j) => (
            <li key={j.id} className={s.job} data-state={j.state}>
              <StateGlyph state={j.state === 'stopped' ? 'failed' : j.state} />
              <span className={s.jobText}>
                <span>{j.summary}</span>
                <span className={s.meta}>{jobWord[j.state]}{j.state === 'done' ? '' : ` at ${j.progress}%`}</span>
                <span className={s.track} aria-hidden="true"><i style={{ transform: `scaleX(${j.progress / 100})` }} /></span>
              </span>
              {j.state === 'running' && <Button type="button" variant="ghost" size="sm" aria-label={`Stop: ${j.summary}`} onClick={() => halt(j)}>Stop</Button>}
              {j.state === 'stopped' && <Button type="button" variant="ghost" size="sm" aria-label={`Run again: ${j.summary}`} onClick={() => rerun(j)}>Run again</Button>}
            </li>
          ))}
        </ul>
      </Reveal>

      <div className={s.foot}>
        {/* reuse-ok: a quiet full row disclosure for the history list */}
        <button type="button" className={s.historyButton} aria-expanded={history} aria-controls={`${uid}-history`} onClick={() => setHistory((v) => !v)}>
          <ChevronDown className={s.chevron} data-open={history} aria-hidden="true" />
          Resolved <span className={s.count}><AnimatedCounter value={log.length} /></span>
        </button>
        {!onDecision && <span className={s.meta}>Sample data. Runs are simulated.</span>}
      </div>
      <Reveal open={history} id={`${uid}-history`}>
        <ul className={s.log} aria-label="Resolved requests">
          {log.map((l) => (
            <li key={l.id} className={s.logRow}>
              <span className={s.outcome} data-outcome={l.outcome}>{l.outcome === 'denied' ? <X aria-hidden="true" /> : <Check aria-hidden="true" />}</span>
              <span className={s.logText}>
                <span>{l.summary}{l.edited ? ' (edited)' : ''}</span>
                <span className={s.meta}>{outcomeLabel[l.outcome]} by {l.decidedBy} · {l.agentName} · {l.when}</span>
              </span>
            </li>
          ))}
        </ul>
      </Reveal>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </div>
  )
}
