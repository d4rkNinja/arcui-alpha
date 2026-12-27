'use client'
import { AlertCircle, Check, ChevronRight, RotateCcw, Shield, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Fragment, useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { Roll, Shimmer, type Brand, type Provider } from './agent-approvals-marks'
import { actionGlyph, emptyTray, pieceFor } from './agent-approvals-art'

import { Button } from '../../components/actions/button/button'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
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
    id: 'req-boards-r7',
    agent: { id: 'pairing', name: 'Pairing assistant', model: 'Tempo 3', provider: 'other' },
    tool: { id: 'bulletin.publish', name: 'Hall screen', action: 'Post boards' },
    title: 'Post the round 7 boards to the hall screen with `bulletin post --target hall-screen`',
    summary: 'Post round 7 boards, open section',
    reason: 'All 31 boards passed the pairing rules and play starts in 40 minutes.',
    args: [
      { key: 'event', label: 'Event', value: 'Harbour City Open', mono: true },
      { key: 'draw', label: 'Draw', value: 'Round 7, 31 boards', mono: true, editable: false },
      { key: 'target', label: 'Goes to', value: 'West hall screen and the entrant page', mono: true },
    ],
    risk: 'high',
    askedMinutesAgo: 3,
  },
  {
    id: 'req-bye-solvang',
    agent: { id: 'desk', name: 'Desk assistant', model: 'Castlewright 2', provider: 'other' },
    tool: { id: 'mail.send', name: 'Player mail', action: 'Send message' },
    title: 'Offer a player a half point bye for round 8',
    summary: 'Offer Ingrid Solvang a round 8 bye',
    reason: 'Her ferry leaves at 13:20 and she asked at the desk twice.',
    args: [
      { key: 'to', label: 'To', value: 'ingrid.solvang@larchvalley.example' },
      { key: 'subject', label: 'Subject', value: 'Your round 8 bye' },
      { key: 'body', label: 'Message', value: 'Hello Ingrid, you can take a half point bye in round 8 if you tell the desk before 12:00. Safe crossing.', multiline: true },
    ],
    risk: 'medium',
    askedMinutesAgo: 11,
  },
  {
    id: 'req-blitz-ratings',
    agent: { id: 'ratings', name: 'Ratings assistant', model: 'Zwischenzug S', provider: 'other' },
    tool: { id: 'ratings.write', name: 'Rating list', action: 'Write rating changes' },
    title: 'Apply 87 rating changes to the draft list',
    summary: 'Apply 87 changes from blitz night',
    reason: 'The tournament director signed the event report this morning.',
    args: [
      { key: 'list', label: 'List', value: 'draft-2027-01', mono: true },
      { key: 'set', label: 'Set', value: 'rating = rating + delta', mono: true },
      { key: 'where', label: 'Where', value: "event = 'Larch Valley Blitz Night'", mono: true },
    ],
    risk: 'high',
    askedMinutesAgo: 18,
  },
  {
    id: 'req-waitlist',
    agent: { id: 'roster', name: 'Roster assistant', model: 'Fianchetto Mini', provider: 'other' },
    tool: { id: 'roster.update', name: 'Player roster', action: 'Update players' },
    title: 'Move 5 late entrants to the waitlist',
    summary: 'Waitlist 5 players in under 1200',
    reason: 'The hall holds 72 boards and 77 entrants paid before the cap.',
    args: [
      { key: 'players', label: 'Players', value: 'HC-0412 to HC-0416', mono: true },
      { key: 'reason', label: 'Reason', value: 'Paid after the board cap' },
    ],
    risk: 'low',
    askedMinutesAgo: 32,
  },
]

export const sampleRules: ApprovalRule[] = [
  { id: 'rule-1', tool: 'roster.read', label: 'Look up a player record', scope: 'workspace' },
  { id: 'rule-2', tool: 'bulletin.draft', label: 'Stage a draft bulletin', scope: 'agent', agent: { id: 'pairing', name: 'Pairing assistant' } },
]

export const sampleResolved: ResolvedEntry[] = [
  { id: 'log-1', agentName: 'Roster assistant', summary: 'Tag 6 entries as juniors', outcome: 'allowed', decidedBy: 'Wanjiru Leclair', when: '27 min ago' },
  { id: 'log-2', agentName: 'Desk assistant', summary: 'Message Tobias Lindqvist about a seat change', outcome: 'approved', decidedBy: 'Wanjiru Leclair', when: '1 h ago' },
  { id: 'log-3', agentName: 'Ratings assistant', summary: 'Delete 11 duplicate players', outcome: 'denied', decidedBy: 'Wanjiru Leclair', when: '5 h ago' },
  { id: 'log-4', agentName: 'Pairing assistant', summary: 'Post round 6 boards', outcome: 'approved', edited: true, decidedBy: 'Wanjiru Leclair', when: 'Yesterday' },
]

const riskLabel: Record<Risk, string> = { low: 'Routine', medium: 'Needs care', high: 'Sensitive' }
const riskRank: Record<Risk, number> = { high: 0, medium: 1, low: 2 }
const riskOrder: Risk[] = ['high', 'medium', 'low']
const outcomeLabel: Record<Outcome, string> = { approved: 'Signed off', denied: 'Sent back', allowed: 'Under permit' }

type RailTab = 'waiting' | 'permits' | 'trail'
const railTabs: { id: RailTab; label: string }[] = [{ id: 'waiting', label: 'Waiting' }, { id: 'permits', label: 'Permits' }, { id: 'trail', label: 'Trail' }]

function Art({ svg, className }: { svg: string; className?: string }) {
  return <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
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

function RiskPill({ risk, long }: { risk: Risk; long?: boolean }) {
  const Icon = risk === 'high' ? ShieldAlert : risk === 'medium' ? Shield : ShieldCheck
  return (
    <span className={s.risk} data-risk={risk}>
      <Icon aria-hidden="true" />
      {riskLabel[risk]}
      {long && <span className={s.riskWord}> request</span>}
      {!long && <span className={s.srOnly}> request</span>}
    </span>
  )
}

/** Renders `code` spans in the mono face. */
function Rich({ text }: { text: string }) {
  return <>{text.split(/`([^`]+)`/).map((part, i) => (i % 2 ? <code key={i} className={s.code}>{part}</code> : <Fragment key={i}>{part}</Fragment>))}</>
}

function queued(minutes: number) {
  return minutes < 60 ? `queued ${minutes} min` : `queued ${Math.round(minutes / 60)} h`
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
        {edited && !editing && <Button type="button" variant="ghost" size="xs" iconOnly className={s.restore} aria-label={`Restore ${arg.label}`} onClick={onRestore}><RotateCcw aria-hidden="true" /></Button>}
      </dd>
    </div>
  )
}

export interface AgentApprovalsProps {
  /** Waiting requests. The most sensitive one is open first. */
  requests?: ApprovalRequest[]
  /** Standing permits that already skip the question. */
  rules?: ApprovalRule[]
  /** Earlier decisions, newest first. */
  resolved?: ResolvedEntry[]
  /** The person deciding. Recorded in each decision. */
  reviewer?: string
  /** Event name for the event-wide permit option. */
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

/** The chief arbiter's sign-off desk: waiting requests ranked by sensitivity in a side rail, the open request beside it with its sign-off controls in the header. Edit the details, then sign off, send it back or grant a standing permit. Simulated unless onDecision is set. */
export function AgentApprovals({ requests = sampleRequests, rules: initialRules = sampleRules, resolved: initialResolved = sampleResolved, reviewer = 'Wanjiru Leclair', workspace = 'Harbour City Open', title = 'Sign-off desk', onDecision, onRuleChange, className }: AgentApprovalsProps) {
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
  const [tab, setTab] = useState<RailTab>('waiting')
  const [allowFor, setAllowFor] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [slide, setSlide] = useState(3)
  const [wash, setWash] = useState(0)
  const ruleSeq = useRef(initialRules.length + 1)
  const timers = useRef<number[]>([])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), [])

  const ordered = [...pending].sort((a, b) => riskRank[a.risk] - riskRank[b.risk])
  const current = ordered.find((r) => r.id === focusId) ?? ordered[0]
  const position = current ? ordered.indexOf(current) + 1 : 0
  const argsOf = (r: ApprovalRequest) => r.args.map((a) => ({ ...a, current: edits[r.id]?.[a.key] ?? a.value }))
  const editedOf = (r: ApprovalRequest) => r.args.some((a) => edits[r.id]?.[a.key] !== undefined && edits[r.id][a.key] !== a.value)

  const moveFocus = (delta: number) => {
    if (!ordered.length) return
    const at = ordered.findIndex((r) => r === current)
    setSlide(3)
    setAllowFor(null)
    setFocusId(ordered[(at + delta + ordered.length) % ordered.length].id)
  }

  const covers = (rule: ApprovalRule, r: ApprovalRequest) => rule.tool === r.tool.id && (rule.scope === 'workspace' || rule.agent?.id === r.agent.id)

  const finish = (r: ApprovalRequest, outcome: Outcome, extra: ResolvedEntry[] = []) => {
    setPending((p) => p.filter((x) => x.id !== r.id))
    setLog((l) => [{ id: `${r.id}-${l.length}`, agentName: r.agent.name, summary: r.summary, outcome, edited: editedOf(r), decidedBy: reviewer, when: 'Just now' }, ...extra, ...l])
    setSending(null)
    setFailure(null)
    setFocusId(null)
    setAllowFor(null)
    setSlide(14)
    setNote(`${outcomeLabel[outcome]}: ${r.summary}. The preview does not reach a real assistant.`)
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
      setFailure({ id: r.id, outcome, message: e instanceof Error ? e.message : 'The assistant did not get your decision. Nothing ran.' })
      setNote('Not sent. The assistant did not get your decision.')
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
          setNote(`${hit.length} more request${hit.length === 1 ? '' : 's'} covered by the new permit.`)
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
    setNote(`Removed permit: ${rule.label}`)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (!e.currentTarget.contains(target) || e.metaKey || e.ctrlKey || e.altKey) return
    if (target.closest('input, textarea, select, [role="dialog"]')) return
    const key = e.key.toLowerCase()
    if (key === 'escape' && allowFor) { e.preventDefault(); setAllowFor(null) }
    else if (key === '.') { e.preventDefault(); moveFocus(1) }
    else if (key === ',') { e.preventDefault(); moveFocus(-1) }
    else if (current && key === 's') { e.preventDefault(); void decide(current, 'approved') }
    else if (current && key === 'r') { e.preventDefault(); void decide(current, 'denied') }
    else if (current && key === 'enter' && target === e.currentTarget) { e.preventDefault(); void decide(current, 'approved') }
  }

  const moveTab = (e: KeyboardEvent<HTMLButtonElement>) => {
    const at = railTabs.findIndex((t) => t.id === tab)
    const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (at + 1) % railTabs.length : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (at + railTabs.length - 1) % railTabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? railTabs.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    setTab(railTabs[to].id)
    e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[to]?.focus()
  }

  const busy = Boolean(sending)
  const allowId = `${uid}-allow`
  const tabCount: Record<RailTab, number> = { waiting: pending.length, permits: rules.length, trail: log.length }

  const rail = (
    <aside className={s.rail} aria-label="Queue and records">
      <div className={s.tabs} role="tablist" aria-label="Records">
        <ElasticIndicator selector='[aria-selected="true"]' className={s.tabMark} />
        {railTabs.map((t) => (
          <button key={t.id} type="button" role="tab" id={`${uid}-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`${uid}-panel`} tabIndex={tab === t.id ? 0 : -1} className={s.tab} onClick={() => setTab(t.id)} onKeyDown={moveTab}>
            <span className={s.tabText}>{t.label} <span className={s.tabCount}><Roll value={tabCount[t.id]} /></span></span>
            {t.id === 'permits' && <span className={s.wash} key={wash} data-wash={wash > 0} />}
          </button>
        ))}
      </div>
      <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${tab}`} className={s.railBody}>
        {tab === 'waiting' && (
          pending.length ? (
            <div className={s.ranks}>
              {riskOrder.map((risk) => {
                const group = ordered.filter((r) => r.risk === risk)
                if (!group.length) return null
                return (
                  <section key={risk} className={s.rank} aria-label={`${riskLabel[risk]} requests`}>
                    <h4 className={s.rankTitle} data-risk={risk}>{riskLabel[risk]} <span className={s.rankCount}>{group.length}</span></h4>
                    <ul className={s.rows}>
                      <GlideHighlight hover="[data-glide-row]" className={s.glide} />
                      <AnimatePresence initial={false}>
                        {group.map((r) => (
                          <motion.li key={r.id} className={s.rowItem} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                            <button type="button" data-glide-row="" className={s.rowButton} aria-current={r === current ? 'true' : undefined} data-current={r === current} onClick={() => { setSlide(3); setAllowFor(null); setFocusId(r.id) }}>
                              <Art svg={actionGlyph(r.tool.id)} className={s.glyph} />
                              <span className={s.rowText}>
                                <span className={s.rowSummary}>{r.summary}</span>
                                <span className={s.rowMeta}>{covered.includes(r.id) ? <span className={s.allowed}><ShieldCheck aria-hidden="true" />Covered by permit</span> : <>{r.agent.name}, {queued(r.askedMinutesAgo)}</>}</span>
                              </span>
                            </button>
                          </motion.li>
                        ))}
                      </AnimatePresence>
                    </ul>
                  </section>
                )
              })}
            </div>
          ) : <p className={s.muted}>Nothing is waiting.</p>
        )}
        {tab === 'permits' && (
          rules.length ? (
            <ul className={s.ruleList}>
              {rules.map((rule) => (
                <li key={rule.id} className={s.ruleRow}>
                  <span className={s.ruleName}>{rule.label}</span>
                  <span className={s.muted}>{rule.scope === 'workspace' ? `Any assistant at ${workspace}` : rule.agent?.name}</span>
                  <Button type="button" variant="ghost" size="sm" iconOnly className={s.iconButton} aria-label={`Remove permit: ${rule.label}`} onClick={() => removeRule(rule)}><X aria-hidden="true" /></Button>
                </li>
              ))}
            </ul>
          ) : <p className={s.muted}>No permits yet. Choose Standing permit on a request to add one.</p>
        )}
        {tab === 'trail' && (
          <ul className={s.log} aria-label="Decision trail">
            {log.map((l) => (
              <li key={l.id} className={s.logRow}>
                <span className={s.outcome} data-outcome={l.outcome}>{l.outcome === 'denied' ? <X aria-hidden="true" /> : <Check aria-hidden="true" />}{outcomeLabel[l.outcome]}</span>
                <span className={s.logSummary}>{l.summary}{l.edited ? ' (edited)' : ''}</span>
                <span className={s.muted}>{l.agentName}, {l.decidedBy}, {l.when}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className={s.keys} aria-hidden="true">
        <span><kbd>S</kbd> Sign off</span>
        <span><kbd>R</kbd> Send back</span>
        <span><kbd>,</kbd><kbd>.</kbd> Move</span>
      </p>
    </aside>
  )

  return (
    <div ref={root} className={cx(s.root, className)} data-house tabIndex={-1} onKeyDown={onKeyDown} role="region" aria-label={title}>
      <header className={s.head}>
        <h3 className={s.heading}>{title}</h3>
        <span className={s.badge}><Roll value={pending.length} /> to decide</span>
      </header>

      <div className={s.body}>
        {rail}

        <div className={s.focusSlot}>
          <AnimatePresence mode="wait" initial={false}>
            {current ? (
              <motion.div key={current.id} role="group" aria-label={current.summary} className={s.request} initial={reduced ? false : { opacity: 0, y: slide }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : slide > 3 ? transitions.collapse : transitions.enter}>
                <div className={s.reqHead}>
                  <div className={s.reqWho}>
                    <Art svg={pieceFor(current.agent.id)} className={s.glyph} />
                    <span className={s.agentName}>{current.agent.name}</span>
                    <span className={s.model}>{current.agent.model}</span>
                    <span className={s.model}>{queued(current.askedMinutesAgo)}</span>
                    <span className={s.place}>{position} of {ordered.length}</span>
                    <RiskPill risk={current.risk} long />
                  </div>
                  <div className={s.decide}>
                    <Button type="button" variant="danger" size="sm" className={s.block} disabled={busy} onClick={() => void decide(current, 'denied')}>Send back</Button>
                    <Button type="button" variant="secondary" size="sm" className={s.outline} disabled={busy} aria-expanded={allowFor === current.id} aria-controls={allowId} onClick={() => setAllowFor(allowFor === current.id ? null : current.id)}>Standing permit <ChevronRight className={s.allowChev} data-open={allowFor === current.id} aria-hidden="true" /></Button>
                    <Button type="button" variant="primary" size="sm" className={s.primary} disabled={busy} onClick={() => void decide(current, 'approved')}>
                      {sending === current.id ? <Shimmer>Sending</Shimmer> : failure?.id === current.id ? 'Retry' : <>Sign off <kbd className={s.kbd}>Return</kbd></>}
                    </Button>
                  </div>
                </div>
                <Reveal open={allowFor === current.id} id={allowId}>
                  <div className={s.allowPanel}>
                    <p className={s.panelTitle}>Stop asking about this kind of request</p>
                    <div className={s.allowChoices}>
                      <Button type="button" variant="ghost" size="sm" className={s.choice} disabled={busy} onClick={() => always(current, 'agent')}>Only {current.agent.name}</Button>
                      <Button type="button" variant="ghost" size="sm" className={s.choice} disabled={busy} onClick={() => always(current, 'workspace')}>Any assistant at {workspace}</Button>
                    </div>
                  </div>
                </Reveal>
                <div className={s.reqBody}>
                  <p className={s.callTitle}>
                    <Art svg={actionGlyph(current.tool.id)} className={s.callGlyph} />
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
                </div>
              </motion.div>
            ) : (
              <motion.div key="empty" className={s.empty} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? transitions.instant : transitions.enter}>
                <Art svg={emptyTray} className={s.emptyArt} />
                <p className={s.emptyText}><Check aria-hidden="true" />The desk is clear.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </div>
  )
}
