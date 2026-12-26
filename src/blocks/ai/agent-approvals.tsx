'use client'
import * as Menu from '@radix-ui/react-dropdown-menu'
import * as Pop from '@radix-ui/react-popover'
import { AlertCircle, Check, ChevronDown, ChevronRight, RotateCcw, Shield, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Fragment, useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { BrandMark, ProviderMark, Roll, Shimmer, type Brand, type Provider } from './agent-approvals-marks'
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
  /** A short label for the queue row and the log. */
  summary: string
  /** The agent's one line reason. */
  reason: string
  args: ApprovalArgument[]
  risk: Risk
  /** Minutes since the agent asked, shown as a relative time. */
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
    id: 'req-deploy-web',
    agent: { id: 'deploy', name: 'Deploy agent', model: 'Claude Opus 5.5', provider: 'anthropic' },
    tool: { id: 'vercel.deploy', name: 'Vercel', action: 'Deploy to production', brand: 'vercel' },
    title: 'Run `vercel deploy --prod`',
    summary: 'Deploy northwind-web to production',
    reason: 'All 214 checks passed. The release window is open.',
    args: [
      { key: 'project', label: 'Project', value: 'northwind-web', mono: true },
      { key: 'commit', label: 'Commit', value: '8f3c2a1 Ship pricing v3', mono: true, editable: false },
      { key: 'target', label: 'Target', value: 'production', mono: true },
      { key: 'regions', label: 'Regions', value: 'fra1, iad1', mono: true },
    ],
    risk: 'high',
    askedMinutesAgo: 2,
  },
  {
    id: 'req-email-dana',
    agent: { id: 'support', name: 'Support agent', model: 'GPT-6 Luna', provider: 'openai' },
    tool: { id: 'gmail.send', name: 'Gmail', action: 'Send email', brand: 'gmail' },
    title: 'Send an email with Gmail',
    summary: 'Email Dana about her refund',
    reason: 'Dana asked for an update twice today, and the refund cleared in Stripe at 13:52.',
    args: [
      { key: 'to', label: 'To', value: 'dana@halcyon.studio' },
      { key: 'subject', label: 'Subject', value: 'Your refund for order #48213' },
      { key: 'body', label: 'Body', value: 'Hi Dana, I have refunded $129.00 to your Visa ending 4242. It usually arrives in 5 to 10 business days.', multiline: true },
    ],
    risk: 'medium',
    askedMinutesAgo: 5,
  },
  {
    id: 'req-move-plans',
    agent: { id: 'data', name: 'Data agent', model: 'Gemini 3.8 Flash', provider: 'google' },
    tool: { id: 'postgresql.write', name: 'PostgreSQL', action: 'Write rows', brand: 'postgresql' },
    title: '`UPDATE` 1,284 rows in PostgreSQL',
    summary: 'Move 1,284 legacy plans to team',
    reason: 'The legacy plan was retired on 1 October.',
    args: [
      { key: 'table', label: 'Table', value: 'subscriptions', mono: true },
      { key: 'set', label: 'Set', value: "plan = 'team'", mono: true },
      { key: 'where', label: 'Where', value: "plan = 'legacy'", mono: true },
    ],
    risk: 'high',
    askedMinutesAgo: 8,
  },
  {
    id: 'req-publish-docs',
    agent: { id: 'deploy', name: 'Deploy agent', model: 'Claude Opus 5.5', provider: 'anthropic' },
    tool: { id: 'vercel.deploy', name: 'Vercel', action: 'Deploy to production', brand: 'vercel' },
    title: 'Run `vercel deploy`',
    summary: 'Publish northwind-docs',
    reason: 'The docs build is green and two pages changed.',
    args: [
      { key: 'project', label: 'Project', value: 'northwind-docs', mono: true },
      { key: 'target', label: 'Target', value: 'preview', mono: true },
    ],
    risk: 'medium',
    askedMinutesAgo: 12,
  },
  {
    id: 'req-close-dupes',
    agent: { id: 'triage', name: 'Triage agent', model: 'Claude Sonnet 5.5', provider: 'anthropic' },
    tool: { id: 'linear.update', name: 'Linear', action: 'Update issues', brand: 'linear' },
    title: 'Close 6 issues in Linear',
    summary: 'Close 6 duplicates of WEB-398',
    reason: 'Six reports describe the same checkout error.',
    args: [
      { key: 'issues', label: 'Issues', value: 'WEB-401, WEB-405, WEB-410, WEB-412, WEB-417, WEB-420', mono: true },
      { key: 'reason', label: 'Reason', value: 'Duplicate of WEB-398' },
    ],
    risk: 'low',
    askedMinutesAgo: 20,
  },
]

export const sampleRules: ApprovalRule[] = [
  { id: 'rule-1', tool: 'files.read', label: 'Read files', scope: 'workspace' },
  { id: 'rule-2', tool: 'github.comment', label: 'Comment on pull requests', scope: 'agent', agent: { id: 'triage', name: 'Triage agent' } },
]

export const sampleResolved: ResolvedEntry[] = [
  { id: 'log-1', agentName: 'Triage agent', summary: 'Label 12 new issues', outcome: 'allowed', decidedBy: 'Emma Collins', when: '34 min ago' },
  { id: 'log-2', agentName: 'Support agent', summary: 'Email Priya about the invoice', outcome: 'approved', decidedBy: 'Emma Collins', when: '1 h ago' },
  { id: 'log-3', agentName: 'Data agent', summary: 'Delete 40 test accounts', outcome: 'denied', decidedBy: 'Emma Collins', when: '2 h ago' },
  { id: 'log-4', agentName: 'Deploy agent', summary: 'Deploy northwind-web to preview', outcome: 'approved', edited: true, decidedBy: 'Emma Collins', when: '3 h ago' },
  { id: 'log-5', agentName: 'Support agent', summary: 'Email Marcus about shipping', outcome: 'approved', decidedBy: 'Emma Collins', when: '5 h ago' },
  { id: 'log-6', agentName: 'Triage agent', summary: 'Close 2 stale issues', outcome: 'allowed', decidedBy: 'Emma Collins', when: 'Yesterday' },
]

const riskLabel: Record<Risk, string> = { low: 'Low', medium: 'Medium', high: 'High' }
const outcomeLabel: Record<Outcome, string> = { approved: 'Approved', denied: 'Denied', allowed: 'Allowed by rule' }

function RiskPill({ risk, long }: { risk: Risk; long?: boolean }) {
  const Icon = risk === 'high' ? ShieldAlert : risk === 'medium' ? Shield : ShieldCheck
  return (
    <span className={s.risk} data-risk={risk}>
      <Icon aria-hidden="true" />
      {riskLabel[risk]}
      {long && <span className={s.riskWord}> risk</span>}
      {!long && <span className={s.srOnly}> risk</span>}
    </span>
  )
}

/** Renders `code` spans in the mono face. */
function Rich({ text }: { text: string }) {
  return <>{text.split(/`([^`]+)`/).map((part, i) => (i % 2 ? <code key={i} className={s.code}>{part}</code> : <Fragment key={i}>{part}</Fragment>))}</>
}

function ago(minutes: number) {
  return minutes < 60 ? `${minutes} min ago` : `${Math.round(minutes / 60)} h ago`
}

function ArgRow({ arg, value, edited, onChange, onRestore }: { arg: ApprovalArgument; value: string; edited: boolean; onChange: (value: string) => void; onRestore: () => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const button = useRef<HTMLButtonElement>(null)
  const editable = arg.editable !== false
  const finish = (save: boolean) => {
    if (save) onChange(draft)
    setEditing(false)
    requestAnimationFrame(() => button.current?.focus())
  }
  const key = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); setDraft(value); finish(false) }
    if (e.key === 'Enter' && (!arg.multiline || e.metaKey || e.ctrlKey)) { e.preventDefault(); finish(true) }
  }
  return (
    <div className={s.arg}>
      <dt className={s.argLabel}>{arg.label}</dt>
      <dd className={s.argValue}>
        {editing ? (
          arg.multiline ? (
            <textarea className={s.field} aria-label={arg.label} rows={3} value={draft} autoFocus onChange={(e) => setDraft(e.target.value)} onKeyDown={key} onBlur={() => finish(true)} />
          ) : (
            <input className={cx(s.field, arg.mono && s.mono)} aria-label={arg.label} value={draft} autoFocus onChange={(e) => setDraft(e.target.value)} onKeyDown={key} onBlur={() => finish(true)} />
          )
        ) : editable ? (
          <button ref={button} type="button" className={cx(s.valueButton, arg.mono && s.mono)} aria-label={`${arg.label}: ${value}${edited ? ' (edited)' : ''}. Edit`} onClick={() => { setDraft(value); setEditing(true) }}>{value}</button>
        ) : (
          <span className={cx(s.valueStatic, arg.mono && s.mono)}>{value}</span>
        )}
        {edited && !editing && <button type="button" className={s.restore} aria-label={`Restore ${arg.label}`} onClick={onRestore}><RotateCcw aria-hidden="true" /></button>}
      </dd>
    </div>
  )
}

export interface AgentApprovalsProps {
  /** Pending tool calls in queue order. The first is in focus. */
  requests?: ApprovalRequest[]
  /** Always-allow rules that already skip the ask. */
  rules?: ApprovalRule[]
  /** Earlier decisions, newest first. */
  resolved?: ResolvedEntry[]
  /** The person deciding. Recorded in each decision. */
  reviewer?: string
  /** Workspace name for the workspace-wide Always allow option. */
  workspace?: string
  /** Heading of the card. */
  title?: string
  /** Called for every decision. Return a promise to keep the request sending. A rejection shows the error with Retry and Deny. */
  onDecision?: (decision: ApprovalDecision) => void | Promise<unknown>
  /** Called when a rule is added or removed. */
  onRuleChange?: (change: { type: 'added' | 'removed'; rule: ApprovalRule }) => void
  /** Class on the root element. */
  className?: string
}

/** One approval card for agents: review a tool call, edit its arguments, then approve, deny or always allow it. Simulated unless onDecision is set. */
export function AgentApprovals({ requests = sampleRequests, rules: initialRules = sampleRules, resolved: initialResolved = sampleResolved, reviewer = 'Emma Collins', workspace = 'Northwind', title = 'Approvals', onDecision, onRuleChange, className }: AgentApprovalsProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const root = useRef<HTMLDivElement>(null)
  const [pending, setPending] = useState(requests)
  const [rules, setRules] = useState(initialRules)
  const [log, setLog] = useState(initialResolved)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [edits, setEdits] = useState<Record<string, Record<string, string>>>({})
  const [sending, setSending] = useState<string | null>(null)
  const [failure, setFailure] = useState<{ id: string; message: string; outcome: Outcome } | null>(null)
  const [covered, setCovered] = useState<string[]>([])
  const [showLog, setShowLog] = useState(false)
  const [note, setNote] = useState('')
  const [slide, setSlide] = useState(3)
  const [wash, setWash] = useState(0)
  const ruleSeq = useRef(initialRules.length + 1)
  const timers = useRef<number[]>([])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), [])

  const current = pending.find((r) => r.id === focusId) ?? pending[0]
  const queue = pending.filter((r) => r !== current)
  const argsOf = (r: ApprovalRequest) => r.args.map((a) => ({ ...a, current: edits[r.id]?.[a.key] ?? a.value }))
  const editedOf = (r: ApprovalRequest) => r.args.some((a) => edits[r.id]?.[a.key] !== undefined && edits[r.id][a.key] !== a.value)

  const moveFocus = (delta: number) => {
    if (!pending.length) return
    const at = pending.findIndex((r) => r === current)
    setSlide(3)
    setFocusId(pending[(at + delta + pending.length) % pending.length].id)
  }

  const covers = (rule: ApprovalRule, r: ApprovalRequest) => rule.tool === r.tool.id && (rule.scope === 'workspace' || rule.agent?.id === r.agent.id)

  const finish = (r: ApprovalRequest, outcome: Outcome, extra: ResolvedEntry[] = []) => {
    setPending((p) => p.filter((x) => x.id !== r.id))
    setLog((l) => [{ id: `${r.id}-${l.length}`, agentName: r.agent.name, summary: r.summary, outcome, edited: editedOf(r), decidedBy: reviewer, when: 'Just now' }, ...extra, ...l])
    setSending(null)
    setFailure(null)
    setFocusId(null)
    setSlide(14)
    setNote(`${outcomeLabel[outcome]}: ${r.summary}. The preview does not reach a real agent.`)
    requestAnimationFrame(() => root.current?.focus())
  }

  const decide = async (r: ApprovalRequest, outcome: Outcome, rule?: ApprovalRule) => {
    if (sending) return
    setSending(r.id)
    setFailure(null)
    const decision: ApprovalDecision = {
      requestId: r.id,
      outcome,
      args: Object.fromEntries(argsOf(r).map((a) => [a.key, a.current])),
      edited: editedOf(r),
      ruleId: rule?.id,
      decidedBy: reviewer,
      decidedAt: new Date().toISOString(),
    }
    try {
      if (onDecision) await onDecision(decision)
      else await new Promise<void>((resolve) => later(resolve, 700))
    } catch (e) {
      setSending(null)
      setFailure({ id: r.id, outcome, message: e instanceof Error ? e.message : 'The agent did not get your decision. Nothing ran.' })
      setNote('Not sent. The agent did not get your decision.')
      return
    }
    finish(r, outcome)
    if (rule) {
      const hit = pending.filter((x) => x.id !== r.id && covers(rule, x))
      if (hit.length) {
        setCovered(hit.map((x) => x.id))
        later(() => {
          setPending((p) => p.filter((x) => !hit.some((h) => h.id === x.id)))
          setLog((l) => [...hit.map((h) => ({ id: `${h.id}-rule`, agentName: h.agent.name, summary: h.summary, outcome: 'allowed' as const, decidedBy: reviewer, when: 'Just now' })), ...l])
          setCovered([])
          hit.forEach((h) => void onDecision?.({ requestId: h.id, outcome: 'allowed', args: Object.fromEntries(h.args.map((a) => [a.key, a.value])), edited: false, ruleId: rule.id, decidedBy: reviewer, decidedAt: new Date().toISOString() }))
          setNote(`${hit.length} more request${hit.length === 1 ? '' : 's'} allowed by the new rule.`)
        }, 900)
      }
    }
  }

  const always = (r: ApprovalRequest, scope: 'agent' | 'workspace') => {
    const rule: ApprovalRule = { id: `rule-${ruleSeq.current++}`, tool: r.tool.id, label: r.tool.action, scope, agent: scope === 'agent' ? { id: r.agent.id, name: r.agent.name } : undefined }
    setRules((list) => [...list, rule])
    setWash((w) => w + 1)
    onRuleChange?.({ type: 'added', rule })
    void decide(r, 'approved', rule)
  }

  const removeRule = (rule: ApprovalRule) => {
    setRules((list) => list.filter((x) => x.id !== rule.id))
    onRuleChange?.({ type: 'removed', rule })
    setNote(`Removed rule: ${rule.label}`)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (!e.currentTarget.contains(target) || e.metaKey || e.ctrlKey || e.altKey) return
    if (target.closest('input, textarea, [role="menu"], [role="dialog"]')) return
    const key = e.key.toLowerCase()
    if (key === 'j') { e.preventDefault(); moveFocus(1) }
    else if (key === 'k') { e.preventDefault(); moveFocus(-1) }
    else if (current && key === 'a') { e.preventDefault(); void decide(current, 'approved') }
    else if (current && key === 'd') { e.preventDefault(); void decide(current, 'denied') }
    else if (current && key === 'enter' && target === e.currentTarget) { e.preventDefault(); void decide(current, 'approved') }
  }

  const busy = Boolean(sending)
  const logId = `${uid}-log`

  return (
    <div ref={root} className={cx(s.root, className)} tabIndex={-1} onKeyDown={onKeyDown} role="region" aria-label={title}>
      <header className={s.header}>
        <h3 className={s.heading}>{title}</h3>
        <span className={s.badge}><Roll value={pending.length} /> pending</span>
        <Pop.Root>
          <Pop.Trigger className={s.rules} aria-label={`Rules: ${rules.length}`}>
            <span className={cx(s.wash)} key={wash} data-wash={wash > 0} />
            Rules <span aria-hidden="true">·</span> <Roll value={rules.length} />
          </Pop.Trigger>
          <Pop.Portal>
            <Pop.Content className={s.popover} align="end" sideOffset={6}>
              <p className={s.popTitle}>Always allow</p>
              {rules.length ? (
                <ul className={s.ruleList}>
                  {rules.map((rule) => (
                    <li key={rule.id} className={s.ruleRow}>
                      <span className={s.ruleText}><span>{rule.label}</span><span className={s.muted}>{rule.scope === 'workspace' ? `Any agent in ${workspace}` : rule.agent?.name}</span></span>
                      <button type="button" className={s.iconButton} aria-label={`Remove rule: ${rule.label}`} onClick={() => removeRule(rule)}><X aria-hidden="true" /></button>
                    </li>
                  ))}
                </ul>
              ) : <p className={s.muted}>No rules yet. Choose Always allow on a request to add one.</p>}
            </Pop.Content>
          </Pop.Portal>
        </Pop.Root>
      </header>

      <div className={s.focusSlot}>
        <AnimatePresence mode="wait" initial={false}>
          {current ? (
            <motion.div key={current.id} role="group" aria-label={current.summary} className={s.request} initial={reduced ? false : { opacity: 0, y: slide }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : slide > 3 ? transitions.collapse : transitions.enter}>
              <div className={s.agentLine}>
                <ProviderMark provider={current.agent.provider ?? 'other'} />
                <span className={s.agentName}>{current.agent.name}</span>
                <span className={s.model}>{current.agent.model}</span>
                <span className={s.dot} aria-hidden="true">·</span>
                <span className={s.model}>{ago(current.askedMinutesAgo)}</span>
                <span className={s.spacer} />
                <RiskPill risk={current.risk} long />
              </div>
              <p className={s.callTitle}>
                {current.tool.brand && <BrandMark brand={current.tool.brand} size="lg" />}
                <span><Rich text={current.title} /></span>
              </p>
              <p className={s.reason}>{current.reason}</p>
              <dl className={s.args}>
                {argsOf(current).map((a) => (
                  <ArgRow
                    key={`${current.id}-${a.key}`}
                    arg={a}
                    value={a.current}
                    edited={a.current !== a.value}
                    onChange={(value) => setEdits((e) => ({ ...e, [current.id]: { ...e[current.id], [a.key]: value } }))}
                    onRestore={() => setEdits((e) => { const next = { ...e[current.id] }; delete next[a.key]; return { ...e, [current.id]: next } })}
                  />
                ))}
              </dl>
              {failure?.id === current.id && (
                <p className={s.failure} role="alert"><AlertCircle aria-hidden="true" />{failure.message} Not sent.</p>
              )}
              <div className={s.actions}>
                <button type="button" className={s.deny} disabled={busy} onClick={() => void decide(current, 'denied')}>Deny</button>
                <span className={s.spacer} />
                <Menu.Root>
                  <Menu.Trigger className={s.outline} disabled={busy}>Always allow <ChevronDown aria-hidden="true" /></Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Content className={s.menu} align="end" sideOffset={6}>
                      <Menu.Item className={s.menuItem} onSelect={() => always(current, 'agent')}>This agent: {current.agent.name}</Menu.Item>
                      <Menu.Item className={s.menuItem} onSelect={() => always(current, 'workspace')}>Any agent in {workspace}</Menu.Item>
                    </Menu.Content>
                  </Menu.Portal>
                </Menu.Root>
                <button type="button" className={s.primary} disabled={busy} onClick={() => void decide(current, 'approved')}>
                  {sending === current.id ? <Shimmer>Sending</Shimmer> : failure?.id === current.id ? 'Retry' : <>Approve <kbd className={s.kbd}>Enter</kbd></>}
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.p key="empty" className={s.empty} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}><Check aria-hidden="true" />Nothing is waiting for you.</motion.p>
          )}
        </AnimatePresence>
      </div>

      <ul className={s.queue} aria-label="Waiting requests">
        <AnimatePresence initial={false}>
          {queue.map((r) => (
            <motion.li key={r.id} className={s.queueItem} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
              <button type="button" className={s.row} onClick={() => { setSlide(3); setFocusId(r.id) }}>
                <ProviderMark provider={r.agent.provider ?? 'other'} />
                {r.tool.brand && <BrandMark brand={r.tool.brand} />}
                <span className={s.rowSummary}>{r.summary}</span>
                <span className={s.rowAgent}>{r.agent.name}</span>
                <span className={s.spacer} />
                {covered.includes(r.id) ? <span className={s.allowed}><ShieldCheck aria-hidden="true" />Allowed by rule</span> : <RiskPill risk={r.risk} />}
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <footer className={s.footer}>
        <button type="button" className={s.toggle} aria-expanded={showLog} aria-controls={logId} onClick={() => setShowLog((v) => !v)}>
          <ChevronRight className={s.toggleChev} data-open={showLog} aria-hidden="true" />
          Resolved <span aria-hidden="true">·</span> <Roll value={log.length} />
        </button>
        <span className={s.keys} aria-hidden="true">
          <span><kbd>J</kbd><kbd>K</kbd> Move</span>
          <span><kbd>A</kbd> Approve</span>
          <span><kbd>D</kbd> Deny</span>
        </span>
      </footer>
      <AnimatePresence initial={false}>
        {showLog && (
          <motion.div id={logId} className={s.logWrap} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
            <ul className={s.log}>
              {log.map((l) => (
                <li key={l.id} className={s.logRow}>
                  <span className={s.outcome} data-outcome={l.outcome}>{l.outcome === 'denied' ? <X aria-hidden="true" /> : <Check aria-hidden="true" />}{outcomeLabel[l.outcome]}</span>
                  <span className={s.logSummary} title={l.summary}>{l.summary}{l.edited ? ' (edited)' : ''}</span>
                  <span className={s.muted}>{l.agentName} · {l.decidedBy} · {l.when}</span>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </div>
  )
}
