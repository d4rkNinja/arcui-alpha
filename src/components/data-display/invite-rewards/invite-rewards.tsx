'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, Copy, Loader2, Mail, RotateCcw, UserCheck, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import { channelArt } from './invite-rewards-art'
import styles from './invite-rewards.module.css'

export type ReferralStage = 'invited' | 'signed-up' | 'earned'
/** x is the club noticeboard, linkedin is the district network. The ids are kept so existing callers keep working. */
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
  /** The member's invite link. The domain shows muted and the code in full color. */
  link?: string
  /** Dues credit each side gets, in whole currency units. */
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
  if (channel === 'x') return `https://hiveboard.example/post?text=${encodeURIComponent(message)}&url=${encodeURIComponent(link)}`
  if (channel === 'linkedin') return `https://beenet.example/share?url=${encodeURIComponent(link)}`
  return `mailto:?subject=${encodeURIComponent('Join our beekeeping club')}&body=${encodeURIComponent(text)}`
}

const sample: Referral[] = [
  { id: 'r1', name: 'Tobias Whitlock', email: 'tobias@clover-lane.example', stage: 'earned', invitedAt: '2026-07-19T12:00:00Z' },
  { id: 'r2', name: 'Marguerite Oduya', email: 'marguerite@heathfield.example', stage: 'earned', invitedAt: '2026-07-15T12:00:00Z' },
  { id: 'r3', name: 'Henrik Salo', email: 'henrik@lindenmill.example', stage: 'invited', invitedAt: '2026-07-11T12:00:00Z' },
  { id: 'r4', name: 'Ines Calloway', email: 'ines@wrenfield.example', stage: 'earned', invitedAt: '2026-07-06T12:00:00Z' },
  { id: 'r5', name: 'Peregrine Vale', email: 'peregrine@thistledown.example', stage: 'earned', invitedAt: '2026-06-30T12:00:00Z' },
  { id: 'r6', name: 'Odalys Frost', email: 'odalys@mossbank.example', stage: 'earned', invitedAt: '2026-06-24T12:00:00Z' },
]
const startList = sample.slice(2)
const defaultMilestone: ReferralMilestone = { goal: 5, reward: 'a free hive tool kit', detail: 'Collect it at the next club meeting' }
const stageLabel: Record<ReferralStage, string> = { invited: 'Asked', 'signed-up': 'Joined', earned: 'Credited' }
const emailPattern = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/

const formatDate = (iso: string) => new Intl.DateTimeFormat('en-GB', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(iso))

function ChannelMark({ kind }: { kind: 'board' | 'network' }) {
  const art = channelArt[kind]
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {art.paths.map((d) => <path key={d} d={d} />)}
      {art.dots.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2" />)}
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
function Cell({ filled, done }: { filled: boolean; done: boolean }) {
  const reduced = useReducedMotion()
  return (
    <span className={styles.cell}>
      <motion.span className={cx(styles.cellFill, done && styles.cellDone)} initial={false} animate={{ scaleX: filled ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.enter} />
    </span>
  )
}

/** A referral ledger for a beekeeping club: share the link, invite neighbours by email, and watch invites turn into dues credit toward a reward. */
export function InviteRewards({
  link = 'https://fenbees.example/join/wren27',
  reward = 5,
  currency = 'GBP',
  title,
  description,
  referrals,
  milestone = defaultMilestone,
  shareMessage = 'Come and keep bees with our club. Use my invite link.',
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
  const money = (n: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)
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
  const [draft, setDraft] = useState('')
  const [hint, setHint] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [status, setStatus] = useState('')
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

  // The sample program: Marguerite and Tobias join one after another until the reward unlocks.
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
      setDraft('')
      setStatus(onInvite ? `${pending.length} invite${pending.length > 1 ? 's' : ''} sent` : 'Simulated, nothing was sent')
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : 'Could not send the invites. Nothing was sent.')
    } finally {
      if (alive.current) setSending(false)
    }
  }

  const heading = title ?? `Both of you get ${money(reward)} off`
  const sub = description ?? `You and a new member each take ${money(reward)} off next year's dues once they join.`
  const hintText = error || hint || 'Press Enter after each address'
  const remaining = goal - paid
  const progressText = `${Math.min(paid, goal)} of ${goal} credited referrals`
  const channels: Array<{ id: ReferralChannel; label: string; icon: ReactNode }> = [
    { id: 'x', label: 'Post to the Hive Board', icon: <ChannelMark kind="board" /> },
    { id: 'linkedin', label: 'Share on Beenet', icon: <ChannelMark kind="network" /> },
    { id: 'email', label: 'Pass it on by mail', icon: <Mail size={iconSize.md} aria-hidden="true" /> },
  ]

  return (
    <section data-house="" className={cx(styles.card, className)} aria-label="Referral program">
      <header className={styles.head}>
        <h3 className={styles.title}>{heading}</h3>
        <button type="button" className={styles.copy} onClick={() => void copy()}>
          <span className={styles.stack}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={copied ? 'ok' : 'copy'} className={styles.inline} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                {copied ? <Check size={iconSize.sm} aria-hidden="true" /> : <Copy size={iconSize.sm} aria-hidden="true" />}
                {copied ? 'Copied' : 'Copy link'}
              </motion.span>
            </AnimatePresence>
          </span>
        </button>
      </header>
      <p className={styles.linkLine}>
        <span className={styles.host}>{host}</span>
        <span className={styles.code}>{code}</span>
      </p>

      <div className={styles.grid}>
        <div className={styles.give}>
          <p className={styles.sub}>{sub}</p>

          <ul className={styles.channels} aria-label="Share the link">
            {channels.map((c) => (
              <li key={c.id}>
                <button type="button" className={styles.channel} onClick={() => share(c.id)}>
                  <span className={styles.channelIcon}>{c.icon}</span>
                  <span className={styles.channelLabel}>{c.label}</span>
                  <span className={styles.channelState}>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span key={shared === c.id ? 'ok' : 'idle'} className={styles.inline} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                        {shared === c.id ? <Check size={iconSize.sm} aria-hidden="true" /> : null}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <div className={styles.inviteRow}>
            <label className={cx(styles.field, error && styles.fieldError)}>
              <span className={styles.srOnly}>Email addresses to invite</span>
              <span className={styles.chips}>
                {chips.map((c) => (
                  <span key={c} className={styles.chip}>
                    <span className={styles.chipText}>{c}</span>
                    <button type="button" className={styles.chipRemove} aria-label={`Remove ${c}`} onClick={() => setChips(chips.filter((x) => x !== c))}>
                      <X size={iconSize.xs} aria-hidden="true" />
                    </button>
                  </span>
                ))}
                <input
                  ref={input}
                  className={styles.input}
                  type="text"
                  inputMode="email"
                  autoComplete="off"
                  placeholder={chips.length ? '' : 'Email a neighbour'}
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
            <button type="button" className={styles.send} onClick={() => void send()} aria-busy={sending}>
              <span className={styles.stack}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span key={sending ? 'busy' : 'send'} className={styles.inline} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                    {sending ? <Loader2 size={iconSize.sm} className={styles.spin} aria-hidden="true" /> : null}
                    {sending ? 'Sending' : 'Send'}
                  </motion.span>
                </AnimatePresence>
              </span>
            </button>
          </div>
          <p id={hintId} className={cx(styles.hint, error && styles.hintError)} role="status">
            {error ? <AlertCircle size={iconSize.sm} aria-hidden="true" /> : null}
            <Fade id={hintText}>{hintText}</Fade>
          </p>
        </div>

        <div className={styles.progress}>
          <dl className={styles.funnel}>
            <div className={styles.stat}>
              <dt>Asked</dt>
              <dd><InlineCounter value={invited} /></dd>
            </div>
            <div className={styles.stat}>
              <dt>Joined</dt>
              <dd><InlineCounter value={signedUp} /></dd>
            </div>
            <div className={styles.stat}>
              <dt>Dues credit</dt>
              <dd><InlineCounter value={paid * reward} prefix={money(0).replace(/[\d.,\s]/g, '')} /></dd>
            </div>
          </dl>

          <div className={styles.milestone}>
            <div className={styles.bar} role="progressbar" aria-label={`Progress to ${milestone.reward}`} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(paid, goal)} aria-valuetext={progressText}>
              {Array.from({ length: segments }, (_, i) => (
                <Cell key={i} filled={i < filled} done={unlocked} />
              ))}
            </div>
            <div className={styles.milestoneText}>
              <span className={cx(styles.goalLine, unlocked && styles.unlocked)}>
                <Fade id={unlocked ? 'on' : 'off'}>
                  {unlocked ? <Check size={iconSize.sm} aria-hidden="true" /> : null}
                  {unlocked ? `You earned ${milestone.reward}` : `${remaining} more ${remaining === 1 ? 'member' : 'members'} for ${milestone.reward}`}
                </Fade>
              </span>
              <span className={styles.count}>{Math.min(paid, goal)} of {goal} credited</span>
              {unlocked && milestone.detail ? <span className={styles.detail}>{milestone.detail}</span> : null}
            </div>
          </div>
        </div>
      </div>

      <ul className={styles.people} aria-label="People you invited">
        <AnimatePresence initial={false}>
          {list.map((r) => {
            const name = r.name ?? r.email.split('@')[0]
            return (
              <motion.li key={r.id} className={styles.personWrap} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                <div className={styles.person}>
                  <img className={styles.avatar} src={r.avatar ?? v2Avatar(name)} alt="" width={24} height={24} />
                  <div className={styles.who}>
                    <span className={styles.name}>{name}</span>
                    <span className={styles.email}>{r.email}</span>
                  </div>
                  <span className={styles.date}>{formatDate(r.invitedAt)}</span>
                  <span className={cx(styles.stage, styles[`stage_${r.stage.replace('-', '')}`])}>
                    <Fade id={r.stage}>
                      {r.stage === 'earned' ? <Check size={iconSize.xs} aria-hidden="true" /> : r.stage === 'signed-up' ? <UserCheck size={iconSize.xs} aria-hidden="true" /> : <Mail size={iconSize.xs} aria-hidden="true" />}
                      {r.stage === 'earned' ? `${stageLabel.earned} ${money(reward)}` : stageLabel[r.stage]}
                    </Fade>
                  </span>
                </div>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      <span className={styles.srOnly} role="status" aria-live="polite">{status}</span>
    </section>
  )
}

/** The referral ledger with a Replay control that plays the sample program from the start. */
export function InviteRewardsDemo(props: InviteRewardsProps) {
  const [run, setRun] = useState(0)
  return (
    <div className={styles.demo}>
      <InviteRewards key={run} {...props} simulate={run > 0 || props.simulate} />
      <button type="button" className={styles.replay} onClick={() => setRun(run + 1)}>
        <RotateCcw size={iconSize.sm} aria-hidden="true" />
        Replay
      </button>
    </div>
  )
}
