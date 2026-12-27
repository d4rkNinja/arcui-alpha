'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { AlarmClock, Bell, BookOpen, Check, ChevronDown, Loader2, Lock, Map as MapIcon, Users, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import styles from './trial-countdown.module.css'

export type TrialVariant = 'banner' | 'card' | 'pill'
export type TrialSnooze = 'tomorrow' | 'three-days' | 'warning'

export interface TrialFeature {
  id: string
  label: string
  detail?: string
  icon?: LucideIcon
}

export interface TrialCountdownProps {
  /** banner: a framed row with the day count in a margin cell. card: the same content as a ledger. pill: a header toggle that opens the card below it. */
  variant?: TrialVariant
  /** The plan being trialed, used in every line of copy. */
  plan?: string
  /** Whole days left. 0 or less shows the expired state. */
  daysLeft?: number
  /** Trial length in days. The track shows daysLeft / trialDays. */
  trialDays?: number
  /** When the trial ends, for the date copy. Defaults to a sample date plus daysLeft. */
  endsAt?: Date | number | string
  /** The last N days switch to the warning tone. */
  warnAt?: number
  /** The club name, used in the expired copy. */
  workspace?: string
  /** What the club loses without paying, listed in the card. */
  features?: TrialFeature[]
  /** One short phrase for the banner copy. */
  lossSummary?: string
  /** Opens checkout. Resolve to show the upgraded state; throw to show the error state. Simulated when left out. */
  onAddPayment?: (signal: AbortSignal) => Promise<void> | void
  /** Opens your plans page. Without it a short simulated note shows. */
  onComparePlans?: () => void
  /** The secondary action in the upgraded state. */
  onManageBilling?: () => void
  /** Called when the person dismisses the banner. Persist it. */
  onDismiss?: () => void
  /** Called with the chosen snooze and the date it lasts until. */
  onSnooze?: (snooze: { id: TrialSnooze; until: Date }) => void
  /** After dismiss or snooze: collapse to the trial pill, or render nothing. */
  collapseTo?: 'pill' | 'none'
  /** Shows the dismiss button. */
  dismissible?: boolean
  /** Shows the snooze choices. */
  snoozable?: boolean
  /** Class on the root. */
  className?: string
}

const defaultFeatures: TrialFeature[] = [
  { id: 'map', label: 'Swarm map', detail: 'Reports from 40 nearby apiaries', icon: MapIcon },
  { id: 'alerts', label: 'Disease alerts', detail: 'Texts from the regional inspector', icon: Bell },
  { id: 'logs', label: 'Shared hive logs', detail: 'Co-keepers edit one record', icon: BookOpen },
  { id: 'seats', label: 'Club seats', detail: '12 members on this plan', icon: Users },
]
const sampleStart = Date.UTC(2026, 2, 6)
const day = 86_400_000
const snoozeOptions: Array<{ id: TrialSnooze; label: string }> = [
  { id: 'tomorrow', label: 'Remind me tomorrow' },
  { id: 'three-days', label: 'Remind me in 3 days' },
  { id: 'warning', label: 'When the warning starts' },
]

const plural = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
const formatDate = (ms: number) => new Intl.DateTimeFormat('en-GB', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(ms))

/** A straight track that shows how much of the trial is left. Moves with transform only. */
function DayTrack({ fraction }: { fraction: number }) {
  const reduced = useReducedMotion()
  return (
    <span className={styles.track} aria-hidden="true">
      <motion.span className={styles.trackFill} initial={false} animate={{ scaleX: Math.max(0.02, Math.min(1, fraction)) }} transition={reduced ? transitions.instant : transitions.layout} />
    </span>
  )
}

function Fade({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  const reduced = useReducedMotion()
  return (
    <motion.span key={id} className={cx(styles.fade, className)} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
      {children}
    </motion.span>
  )
}

/** Height-only disclosure used for the snooze choices and the pill's card. */
function Disclosure({ id, children }: { id?: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <motion.div id={id} className={styles.disclosure} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
      {children}
    </motion.div>
  )
}

/** A trial status block for a beekeeping club: day count, a linear track, what the club loses, and a one step upgrade. Banner, card and pill share one state model. */
export function TrialCountdown({
  variant = 'banner',
  plan = 'Records Plus',
  daysLeft = 9,
  trialDays = 14,
  endsAt,
  warnAt = 3,
  workspace = 'Marsh Valley Beekeepers',
  features = defaultFeatures,
  lossSummary = 'the swarm map and disease alerts',
  onAddPayment,
  onComparePlans,
  onManageBilling,
  onDismiss,
  onSnooze,
  collapseTo = 'pill',
  dismissible = true,
  snoozable = true,
  className,
}: TrialCountdownProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [collapsed, setCollapsed] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'pending' | 'error' | 'upgraded'>('idle')
  const [status, setStatus] = useState('')
  const [open, setOpen] = useState(false)
  const [snoozing, setSnoozing] = useState(false)
  const note = useTimeout()
  const abort = useRef<AbortController | null>(null)
  const alive = useRef(true)
  const pillRef = useRef<HTMLButtonElement>(null)
  const primaryRef = useRef<HTMLButtonElement>(null)
  const snoozeRef = useRef<HTMLButtonElement>(null)
  const focusNext = useRef<'pill' | 'primary' | null>(null)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      abort.current?.abort()
    }
  }, [])
  useEffect(() => {
    if (focusNext.current === 'pill') pillRef.current?.focus()
    if (focusNext.current === 'primary') primaryRef.current?.focus()
    focusNext.current = null
  }, [collapsed])

  const left = Math.max(0, Math.round(daysLeft))
  const end = endsAt === undefined ? sampleStart + left * day : new Date(endsAt).getTime()
  const endDate = formatDate(end)
  const expired = left <= 0
  const warning = !expired && left <= warnAt
  const upgraded = phase === 'upgraded'
  const tone = upgraded ? 'toneSuccess' : expired ? 'toneDanger' : warning ? 'toneWarning' : 'toneAccent'
  const fraction = upgraded ? 1 : left / Math.max(1, trialDays)

  let title = `${plan} trial, ${plural(left)} left`
  let sub = `Keep ${lossSummary} after ${endDate}.`
  if (upgraded) {
    title = `${plan} is active`
    sub = 'Your card is saved. Thank you for upgrading.'
  } else if (expired) {
    title = `${plan} trial ended`
    sub = `${workspace} is back on free membership. Save a card to bring back ${lossSummary}.`
  } else if (warning) {
    title = `${plan} trial ends ${left === 1 ? 'tomorrow' : `in ${left} days`}`
    sub = `Ends ${endDate}. Save a card to keep ${lossSummary}.`
  }
  if (phase === 'error') sub = 'The card step did not finish. Nothing was charged.'
  const pillText = upgraded ? `${plan} active` : expired ? 'Trial ended' : `${plural(left)} left`
  const unitText = upgraded ? 'active' : expired ? 'ended' : left === 1 ? 'day' : 'days'
  const countContent: ReactNode = upgraded ? <Check size={iconSize.lg} aria-hidden="true" /> : expired ? <Lock size={iconSize.lg} aria-hidden="true" /> : left

  const addPayment = useCallback(async () => {
    if (phase === 'pending') return
    setPhase('pending')
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    try {
      if (onAddPayment) await onAddPayment(ctl.signal)
      else await new Promise<void>((resolve) => window.setTimeout(resolve, 900))
      if (!alive.current) return
      setPhase('upgraded')
      setStatus(onAddPayment ? `${plan} is active` : 'Simulated, no card was charged')
    } catch {
      if (alive.current) {
        setPhase('error')
        setStatus('The card step failed')
      }
    }
  }, [phase, onAddPayment, plan])
  const compare = () => {
    if (onComparePlans) onComparePlans()
    else {
      setStatus('Simulated, the plans page did not open')
      note(() => setStatus(''), 3000)
    }
  }
  const collapse = () => {
    focusNext.current = 'pill'
    setOpen(false)
    setSnoozing(false)
    setCollapsed(true)
  }
  const dismiss = () => {
    onDismiss?.()
    setStatus('Trial banner dismissed')
    collapse()
  }
  const snooze = (id: TrialSnooze) => {
    const days = id === 'tomorrow' ? 1 : id === 'three-days' ? 3 : Math.max(1, left - warnAt)
    onSnooze?.({ id, until: new Date(sampleStart + days * day) })
    setStatus('Reminder snoozed')
    collapse()
  }
  const reopen = () => {
    focusNext.current = 'primary'
    setCollapsed(false)
  }
  const onEscape = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Escape') return
    if (snoozing) {
      e.stopPropagation()
      setSnoozing(false)
      snoozeRef.current?.focus()
    } else if (open) {
      setOpen(false)
      pillRef.current?.focus()
    }
  }

  const primaryLabel = phase === 'pending' ? 'Saving card' : phase === 'error' ? 'Try again' : expired ? 'Save a card to restore' : 'Save a card'
  const primary = upgraded ? (
    <button type="button" className={styles.secondary} onClick={onManageBilling}>Manage billing</button>
  ) : (
    <button ref={primaryRef} type="button" className={styles.primary} onClick={() => void addPayment()} aria-busy={phase === 'pending'}>
      <Fade id={primaryLabel}>
        {phase === 'pending' ? <Loader2 size={iconSize.sm} className={styles.spin} aria-hidden="true" /> : null}
        {primaryLabel}
      </Fade>
    </button>
  )
  const compareButton = upgraded ? null : <button type="button" className={styles.ghost} onClick={compare}>See the tiers</button>

  const snoozeId = `${uid}-snooze`
  const snoozeToggle = (text: boolean) =>
    snoozable && !upgraded ? (
      <button ref={snoozeRef} type="button" className={text ? styles.textTool : styles.iconButton} aria-label="Snooze trial reminder" aria-expanded={snoozing} aria-controls={snoozeId} onClick={() => setSnoozing((v) => !v)}>
        <AlarmClock size={iconSize.md} aria-hidden="true" />
        {text ? 'Snooze' : null}
      </button>
    ) : null
  const dismissButton = (text: boolean) =>
    dismissible ? (
      <button type="button" className={text ? styles.textTool : styles.iconButton} aria-label="Dismiss trial banner" onClick={dismiss}>
        <X size={iconSize.md} aria-hidden="true" />
        {text ? 'Dismiss' : null}
      </button>
    ) : null
  const snoozePanel = (
    <AnimatePresence initial={false}>
      {snoozing && snoozable && !upgraded ? (
        <Disclosure id={snoozeId}>
          <div className={styles.snoozeRow} role="group" aria-label="Snooze choices">
            {snoozeOptions.map((o) => (
              <button key={o.id} type="button" className={styles.snoozeOption} onClick={() => snooze(o.id)}>{o.label}</button>
            ))}
          </div>
        </Disclosure>
      ) : null}
    </AnimatePresence>
  )

  const pillId = `${uid}-card`
  const pill = (asToggle: boolean) => (
    <button ref={pillRef} type="button" className={cx(styles.pill, styles[tone])} onClick={asToggle ? () => setOpen((v) => !v) : reopen} aria-expanded={asToggle ? open : undefined} aria-controls={asToggle ? pillId : undefined} aria-label={`${plan} trial: ${pillText}${asToggle ? '' : '. Show banner'}`}>
      <span className={styles.pillCount} aria-hidden="true">{upgraded ? <Check size={iconSize.xs} /> : expired ? <Lock size={iconSize.xs} /> : left}</span>
      <Fade id={pillText}>{pillText}</Fade>
      {asToggle ? (
        <motion.span className={styles.chevron} initial={false} animate={{ rotate: open ? 180 : 0 }} transition={reduced ? transitions.instant : transitions.press} aria-hidden="true">
          <ChevronDown size={iconSize.sm} />
        </motion.span>
      ) : null}
    </button>
  )

  const live = <span className={styles.srOnly} role="status" aria-live="polite">{status}</span>

  const copy = (
    <div className={styles.copy}>
      <Fade id={title} className={styles.title}>{title}</Fade>
      <Fade id={sub} className={styles.subline}>{sub}</Fade>
    </div>
  )

  const cardBody = (
    <div className={cx(styles.card, styles[tone])} role="region" aria-label={`${plan} trial`} onKeyDown={onEscape}>
      <div className={styles.cardHead}>
        <span className={styles.cardCount}>{countContent}<span className={styles.unit}>{unitText}</span></span>
        {copy}
        <div className={styles.tools}>{snoozeToggle(false)}{dismissButton(false)}</div>
      </div>
      {snoozePanel}
      <div className={styles.cardBody}>
        <DayTrack fraction={fraction} />
        {!upgraded ? (
          <ul className={styles.features} aria-label={`What you lose without ${plan}`}>
            {features.map((f) => {
              const Icon = f.icon ?? Check
              return (
                <li key={f.id} className={cx(styles.feature, expired && styles.featureLost)}>
                  <Icon size={iconSize.sm} aria-hidden="true" />
                  <span className={styles.featureLabel}>{f.label}</span>
                  {f.detail ? <span className={styles.featureDetail}>{f.detail}</span> : null}
                </li>
              )
            })}
          </ul>
        ) : null}
        <div className={styles.cardActions}>{primary}{compareButton}</div>
      </div>
      {live}
    </div>
  )

  if (collapsed) {
    return collapseTo === 'none' ? <div data-house="">{live}</div> : <div data-house="" className={cx(styles.pillWrap, className)}>{pill(false)}{live}</div>
  }

  if (variant === 'pill') {
    return (
      <div data-house="" className={cx(styles.pillStack, className)} onKeyDown={onEscape}>
        <div className={styles.pillWrap}>{pill(true)}</div>
        <AnimatePresence initial={false}>
          {open ? <Disclosure id={pillId}>{cardBody}</Disclosure> : null}
        </AnimatePresence>
        {open ? null : live}
      </div>
    )
  }

  if (variant === 'card') return <div data-house="" className={cx(styles.cardWrap, className)}>{cardBody}</div>

  return (
    <div data-house="" className={cx(styles.bannerWrap, className)}>
      <div className={cx(styles.banner, styles[tone])} role="region" aria-label={`${plan} trial`} onKeyDown={onEscape}>
        <div className={styles.bannerTop}>
          <div className={styles.mid}>{copy}</div>
          <div className={styles.countCell}>{countContent}<span className={styles.unit}>{unitText}</span></div>
        </div>
        <div className={styles.trackRow}><DayTrack fraction={fraction} /></div>
        <div className={styles.bannerActions}>
          <div className={styles.actions}>{primary}{compareButton}</div>
          {(snoozable && !upgraded) || dismissible ? <div className={styles.textTools}>{snoozeToggle(true)}{dismissButton(true)}</div> : null}
        </div>
        <div className={styles.bannerExtra}>{snoozePanel}</div>
        {live}
      </div>
    </div>
  )
}

/** The trial block with preview controls for the variant and the days left. */
export function TrialCountdownDemo(props: TrialCountdownProps) {
  const [variant, setVariant] = useState<string>(props.variant ?? 'banner')
  const [scenario, setScenario] = useState<string>(props.daysLeft === undefined ? '9' : String(props.daysLeft))
  return (
    <div className={styles.demo}>
      <div className={styles.controls}>
        <SegmentedControl label="Layout" value={variant} onValueChange={setVariant} options={[{ value: 'banner', label: 'Strip' }, { value: 'card', label: 'Ledger' }, { value: 'pill', label: 'Chip' }]} />
        <SegmentedControl label="Days left" value={scenario} onValueChange={setScenario} options={[{ value: '9', label: '9 days' }, { value: '2', label: '2 days' }, { value: '0', label: 'Ended' }]} />
      </div>
      <TrialCountdown key={`${variant}-${scenario}`} {...props} variant={variant as TrialVariant} daysLeft={Number(scenario)} />
    </div>
  )
}
