'use client'
import { iconSize, stagger } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, ChevronDown, Copy, Mail, RotateCcw, UserCheck, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react'
import { collapse, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { InlineCounter } from '../../kit/kit'
import styles from './invite-rewards.module.css'

export type ReferralStage = 'invited' | 'signed-up' | 'earned'
/** Where the link can be shared. */
export type ReferralChannel = 'x' | 'linkedin' | 'email'

export interface Referral {
  id: string
  name?: string
  email: string
  avatar?: string
  stage: ReferralStage
  /** ISO date the invite was sent. */
  invitedAt: string
}

export interface ReferralMilestone {
  goal: number
  reward: string
  detail?: string
}

export interface InviteRewardsProps {
  /** The person's invite link. The domain shows muted and the code in full colour. */
  link?: string
  /** Credit each side gets, in whole currency units. */
  reward?: number
  /** ISO currency code used to format the reward and the total. */
  currency?: string
  /** Heading. Built from reward and currency when unset. */
  title?: string
  /** One line under the heading. */
  description?: string
  /** Everyone invited, newest first. Counts, the milestone and the list derive from it. */
  referrals?: Referral[]
  /** Credited referrals needed, the reward, and a line shown once unlocked. */
  milestone?: ReferralMilestone
  /** Text that goes with the link when sharing. */
  shareMessage?: string
  /** Most addresses one send can hold. */
  maxInvites?: number
  /** Plays the sample program once on mount (only without `referrals`). */
  simulate?: boolean
  /** Called after the link is copied. */
  onCopy?: (link: string) => void
  /** Called with the channel and a ready share URL. Without it sharing is simulated. */
  onShare?: (channel: ReferralChannel, url: string) => void
  /** Sends the invites. Return a promise to keep Send loading; a rejection shows the message. */
  onInvite?: (emails: string[], options: { signal: AbortSignal }) => void | Promise<unknown>
  /** Called once when credited referrals reach the goal. */
  onMilestone?: (milestone: ReferralMilestone) => void
  /** Class on the root element. */
  className?: string
}

/** Builds the share URL for a channel, the same one onShare receives. */
export function referralShareUrl(channel: ReferralChannel, link: string, message = ''): string {
  const text = message ? `${message} ${link}` : link
  if (channel === 'x') return `https://x.com/intent/post?text=${encodeURIComponent(message)}&url=${encodeURIComponent(link)}`
  if (channel === 'linkedin') return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}`
  return `mailto:?subject=${encodeURIComponent('Your invite')}&body=${encodeURIComponent(text)}`
}

const sample: Referral[] = [
  { id: 'r1', name: 'Nora Lindqvist', email: 'nora@fernhill.example', stage: 'earned', invitedAt: '2026-10-26T12:00:00Z' },
  { id: 'r2', name: 'Sam Okafor', email: 'sam@cobalt.example', stage: 'earned', invitedAt: '2026-10-23T12:00:00Z' },
  { id: 'r3', name: 'Priya Raman', email: 'priya@juniper.example', stage: 'invited', invitedAt: '2026-10-21T12:00:00Z' },
  { id: 'r4', name: 'Leo Martins', email: 'leo@marlow.example', stage: 'earned', invitedAt: '2026-10-14T12:00:00Z' },
  { id: 'r5', name: 'Hana Sato', email: 'hana@northwind.example', stage: 'earned', invitedAt: '2026-10-08T12:00:00Z' },
  { id: 'r6', name: 'Marcus Bell', email: 'marcus@parcel.example', stage: 'earned', invitedAt: '2026-10-02T12:00:00Z' },
]
const startList = sample.slice(2)
const defaultMilestone: ReferralMilestone = { goal: 5, reward: '3 months free', detail: 'Applied to your next invoice' }
const stageLabel: Record<ReferralStage, string> = { invited: 'Invited', 'signed-up': 'Signed up', earned: 'Earned' }
const emailPattern = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/
const formatDate = (iso: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(iso))

function ChannelMark({ kind }: { kind: 'x' | 'linkedin' }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={kind === 'x' ? 'M2.5 2.5h3l8 11h-3zM13 2.5 9.2 6.8M6.8 9.2 3 13.5' : 'M3.5 6.5v7M3.5 2.8v.1M7.500 13.5v-7M7.500 9.500c0-4 5-4 5 0v4'} />
    </svg>
  )
}
/** Fades the child in with a 2px rise whenever `id` changes. */
function Fade({ id, children }: { id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <motion.span key={id} className={styles.fade} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
      {children}
    </motion.span>
  )
}

/** One cell of the progress track. Fills from the left with transform only. */
function Cell({ filled, done, index }: { filled: boolean; done: boolean; index: number }) {
  const reduced = useReducedMotion()
  return (
    <span className={styles.cell}>
      <motion.span className={cx(styles.cellFill, done && styles.cellDone)} initial={false} animate={{ scaleX: filled ? 1 : 0 }} transition={reduced ? transitions.instant : { ...transitions.spring, delay: index * stagger.item }} />
    </span>
  )
}

/** A give and get referral card: copy or share the link, invite people by email, and watch invites move from invited to signed up to earned until a milestone unlocks. */export function InviteRewards({
  link = 'https://northwind.example/r/alex20',
  reward = 20,
  currency = 'USD',
  title,
  description,
  referrals,
  milestone = defaultMilestone,
  shareMessage = 'Try Northwind with my invite link.',
  maxInvites = 10,
  simulate = false,
  onCopy,
  onShare,
  onInvite,
  onMilestone,
  className,
}: InviteRewardsProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const hintId = `${uid}-hint`
  const money = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)
  const initial = referrals ?? (simulate ? startList : sample)
  const [list, setList] = useState<Referral[]>(initial)
  const [source, setSource] = useState(referrals)
  if (source !== referrals) {
    setSource(referrals)
    if (referrals) setList(referrals)
  }
  const [copied, setCopied] = useState(false)
  const [shared, setShared] = useState<ReferralChannel | null>(null)
  const [chips, setChips] = useState<string[]>([])
  // Sent addresses leave at once. Fading them would cross the placeholder that takes their place.
  const [batch, setBatch] = useState(0)
  const [draft, setDraft] = useState('')
  const [hint, setHint] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [status, setStatus] = useState('')
  const [sent, setSent] = useState(false)
  const [all, setAll] = useState(false)
  const sentLater = useTimeout()
  const copyLater = useTimeout()
  const shareLater = useTimeout()
  const abort = useRef<AbortController | null>(null)
  const alive = useRef(true)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      abort.current?.abort()
    }
  }, [])

  // The sample program: two people join one after another until the reward unlocks.
  useEffect(() => {
    if (!simulate || referrals) return
    const speed = reduced ? 0.5 : 1
    const steps: Array<[number, () => void]> = [
      [900, () => setList((l) => [{ ...sample[1], stage: 'invited' }, ...l])],
      [1900, () => setList((l) => l.map((r) => (r.id === 'r2' ? { ...r, stage: 'signed-up' } : r)))],
      [2900, () => setList((l) => l.map((r) => (r.id === 'r2' ? { ...r, stage: 'earned' } : r)))],
      [3900, () => setList((l) => [{ ...sample[0], stage: 'signed-up' }, ...l])],
      [4900, () => setList((l) => l.map((r) => (r.id === 'r1' ? { ...r, stage: 'earned' } : r)))],
    ]
    const ids = steps.map(([ms, fn]) => window.setTimeout(fn, ms * speed))
    return () => ids.forEach((id) => window.clearTimeout(id))
  }, [simulate, referrals, reduced])

  const invited = list.length
  const signedUp = list.filter((r) => r.stage !== 'invited').length
  const paid = list.filter((r) => r.stage === 'earned').length
  const goal = Math.max(1, milestone.goal)
  const unlocked = paid >= goal
  const segments = Math.min(goal, 12)
  const filled = Math.min(segments, Math.round((paid / goal) * segments))
  const fired = useRef(unlocked)
  useEffect(() => {
    if (unlocked && !fired.current) onMilestone?.(milestone)
    fired.current = unlocked
  }, [unlocked, milestone, onMilestone])

  const cut = link.replace(/^https?:\/\//, '')
  const slash = cut.lastIndexOf('/') + 1
  const host = cut.slice(0, slash)
  const code = cut.slice(slash)

  const copy = async () => {
    try {
      await navigator.clipboard?.writeText(link)
    } catch {
      /* clipboard may be blocked; still confirm so the flow is testable */
    }
    setCopied(true)
    setStatus('Link copied')
    onCopy?.(link)
    copyLater(() => setCopied(false), 1600)
  }
  const share = (channel: ReferralChannel) => {
    const url = referralShareUrl(channel, link, shareMessage)
    if (onShare) {
      onShare(channel, url)
      setStatus('Share window opened')
    } else setStatus('Simulated, nothing was posted')
    setShared(channel)
    shareLater(() => setShared(null), 1400)
  }

  const commit = (raw: string): boolean => {
    const parts = raw.split(/[\s,;]+/).filter(Boolean)
    if (!parts.length) return false
    const next = [...chips]
    let bad = ''
    let over = false
    for (const p of parts) {
      const email = p.toLowerCase()
      if (!emailPattern.test(email)) bad = p
      else if (next.includes(email) || list.some((r) => r.email === email)) setHint(`${email} is already on the list`)
      else if (next.length >= maxInvites) over = true
      else next.push(email)
    }
    setChips(next)
    if (bad) {
      setError(`${bad} is not a valid email`)
      setDraft(bad)
      return false
    }
    if (over) setError(`Up to ${maxInvites} addresses at a time`)
    else setError('')
    setDraft('')
    return true
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ' ' || (e.key === 'Tab' && draft.trim())) {
      if (draft.trim()) {
        e.preventDefault()
        commit(draft)
      } else if (e.key === 'Enter') {
        e.preventDefault()
        void send()
      }
    } else if (e.key === 'Backspace' && !draft && chips.length) setChips(chips.slice(0, -1))
  }
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text')
    if (/[\s,;]/.test(text.trim())) {
      e.preventDefault()
      commit(draft + text)
    }
  }

  const send = async () => {
    let pending = chips
    if (draft.trim()) {
      if (!commit(draft)) return
      pending = [...chips, ...draft.split(/[\s,;]+/).filter(Boolean).map((s) => s.toLowerCase())].filter((v, i, a) => a.indexOf(v) === i).slice(0, maxInvites)
    }
    if (!pending.length) {
      setError('Add at least one email address')
      input.current?.focus()
      return
    }
    setError('')
    setSending(true)
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    try {
      if (onInvite) await onInvite(pending, { signal: ctl.signal })
      else await new Promise<void>((resolve) => window.setTimeout(resolve, 900))
      if (!alive.current) return
      const now = new Date().toISOString()
      setList((l) => [...pending.map((email, i) => ({ id: `n-${now}-${i}`, email, stage: 'invited' as const, invitedAt: now })), ...l])
      setChips([])
      setBatch((n) => n + 1)
      setDraft('')
      setSent(true)
      sentLater(() => setSent(false), 1600)
      setStatus(onInvite ? `${pending.length} invite${pending.length > 1 ? 's' : ''} sent` : 'Simulated, nothing was sent')
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : 'Could not send the invites. Nothing was sent.')
    } finally {
      if (alive.current) setSending(false)
    }
  }

  const heading = title ?? `Give ${money(reward)}, get ${money(reward)}`
  const sub = description ?? `You both earn ${money(reward)} when someone you invite subscribes.`
  const hintText = error || hint || 'Press Enter after each address'
  const remaining = goal - paid
  const progressText = `${Math.min(paid, goal)} of ${goal} earned referrals`
  const symbol = money(0).replace(/[\d.,\s]/g, '')
  const channels: Array<{ id: ReferralChannel; label: string; icon: ReactNode }> = [
    { id: 'x', label: 'Post on X', icon: <ChannelMark kind="x" /> },
    { id: 'linkedin', label: 'Share on LinkedIn', icon: <ChannelMark kind="linkedin" /> },
    { id: 'email', label: 'Share by email', icon: <Mail size={iconSize.md} aria-hidden="true" /> },
  ]
  const person = (r: Referral) => {
    const name = r.name ?? r.email.split('@')[0]
    return (
      <div className={styles.person}>
        <img className={styles.avatar} src={r.avatar ?? v2Avatar(name)} alt="" width={32} height={32} />
        <div className={styles.who}>
          <span className={styles.name}>{name}</span>
          <span className={styles.email}><span className={styles.address}>{r.email}</span><span className={styles.date}> · {formatDate(r.invitedAt)}</span></span>
        </div>
        <span className={styles.stage} data-stage={r.stage}>
          <Fade id={r.stage}>
            {r.stage === 'earned' ? <Check size={iconSize.xs} aria-hidden="true" /> : r.stage === 'signed-up' ? <UserCheck size={iconSize.xs} aria-hidden="true" /> : <Mail size={iconSize.xs} aria-hidden="true" />}
            {r.stage === 'earned' ? `${stageLabel.earned} ${money(reward)}` : stageLabel[r.stage]}
          </Fade>
        </span>
      </div>
    )
  }
  const shown = all ? list : list.slice(0, 3)

  return (
    <section data-house="" className={cx(styles.card, className)} aria-label="Referral program">
      <header>
        <h3 className={styles.title}>{heading}</h3>
        <p className={styles.sub}>{sub}</p>
      </header>

      <div className={styles.share}>
        <div className={styles.link}>
          <span className={styles.url} title={link}>
            <span className={styles.host}>{host}</span>
            <span>{code}</span>
          </span>
          <Button variant="secondary" size="sm" status={copied ? 'success' : 'idle'} successLabel="Copied" aria-label={copied ? 'Copied' : 'Copy link'} onClick={() => void copy()}>
            <Copy size={iconSize.sm} aria-hidden="true" />Copy
          </Button>
        </div>
        <div className={styles.channels} role="group" aria-label="Share your link">
          {channels.map((c) => (
            <Button key={c.id} variant="secondary" iconOnly aria-label={c.label} title={c.label} onClick={() => share(c.id)}>
              {shared === c.id ? <Check size={iconSize.md} aria-hidden="true" className={styles.ok} /> : c.icon}
            </Button>
          ))}
        </div>
      </div>

      <div>
        <div className={styles.inviteRow}>
          <label className={cx(styles.field, error && styles.fieldError)}>
            <span className={styles.srOnly}>Email addresses to invite</span>
            <span className={styles.chips}>
              <AnimatePresence key={batch} initial={false} mode="popLayout">
                {chips.map((c) => (
                  <motion.span key={c} layout={reduced ? false : 'position'} className={styles.chip} initial={reduced ? false : { opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.press}>
                    <span className={styles.chipText}>{c}</span>
                    <button type="button" className={styles.chipRemove} aria-label={`Remove ${c}`} onClick={() => setChips(chips.filter((x) => x !== c))}>
                      <X size={iconSize.xs} aria-hidden="true" />
                    </button>
                  </motion.span>
                ))}
              </AnimatePresence>
              <input
                ref={input}
                className={styles.input}
                type="text"
                inputMode="email"
                autoComplete="off"
                placeholder={chips.length ? '' : 'Invite by email'}
                value={draft}
                readOnly={sending}
                aria-invalid={error ? true : undefined}
                aria-describedby={hintId}
                onChange={(e) => {
                  setDraft(e.target.value)
                  if (error) setError('')
                  if (hint) setHint('')
                }}
                onKeyDown={onKey}
                onPaste={onPaste}
              />
            </span>
          </label>
          <Button status={sending ? 'loading' : sent ? 'success' : 'idle'} successLabel="Sent" onClick={() => void send()}>Send</Button>
        </div>
        <p id={hintId} className={cx(styles.hint, error && styles.hintError)} role="status">
          {error ? <AlertCircle size={iconSize.sm} aria-hidden="true" /> : null}
          <Fade id={hintText}>{hintText}</Fade>
        </p>
      </div>

      <div className={styles.progress}>
        <dl className={styles.funnel}>
          <div><dt>Invited</dt><dd><InlineCounter value={invited} /></dd></div>
          <div><dt>Signed up</dt><dd><InlineCounter value={signedUp} /></dd></div>
          <div><dt>Credit earned</dt><dd><InlineCounter value={paid * reward} prefix={symbol} /></dd></div>
        </dl>
        <div className={styles.milestoneText}>
          <span className={cx(styles.goalLine, unlocked && styles.unlocked)}>
            <Fade id={unlocked ? 'on' : 'off'}>
              {unlocked ? <Check size={iconSize.sm} aria-hidden="true" /> : null}
              {unlocked ? `${milestone.reward} unlocked` : `${remaining} more for ${milestone.reward}`}
            </Fade>
          </span>
          <span className={styles.count}>{Math.min(paid, goal)} of {goal}</span>
        </div>
        <div className={styles.bar} role="progressbar" aria-label={`Progress to ${milestone.reward}`} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(paid, goal)} aria-valuetext={progressText}>
          {Array.from({ length: segments }, (_, i) => (
            <Cell key={i} index={i} filled={i < filled} done={unlocked} />
          ))}
        </div>
        <AnimatePresence initial={false}>
          {unlocked && milestone.detail ? (
            <motion.div className={styles.clip} {...(reduced ? {} : collapse)}><p className={styles.detail}>{milestone.detail}</p></motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <div className={styles.roster}>
        <ul className={styles.people} aria-label="People you invited">
          <AnimatePresence initial={false}>
            {shown.map((r) => (
              <motion.li key={r.id} className={styles.personWrap} {...(reduced ? {} : collapse)}>{person(r)}</motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {list.length === 0 && <p className={styles.detail}>No invites yet. Share your link to start.</p>}
        {list.length > 3 && (
          <Button variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `Show all ${list.length}`}
            <ChevronDown size={iconSize.sm} aria-hidden="true" className={styles.chevron} data-open={all || undefined} />
          </Button>
        )}
      </div>
      <span className={styles.srOnly} role="status" aria-live="polite">{status}</span>
    </section>
  )
}
/** The referral card with a Replay control that plays the sample program from the start. */
export function InviteRewardsDemo(props: InviteRewardsProps) {
  const [run, setRun] = useState(0)
  return (
    <div className={styles.demo}>
      <InviteRewards key={run} {...props} simulate={run > 0 || props.simulate} />
      <Button variant="ghost" size="sm" onClick={() => setRun(run + 1)}>
        <RotateCcw size={iconSize.sm} aria-hidden="true" />
        Replay sample
      </Button>
      <p className={styles.note}>Sending and sharing are simulated.</p>
    </div>
  )
}
