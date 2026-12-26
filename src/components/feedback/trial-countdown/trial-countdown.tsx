'use client'
import * as Menu from '@radix-ui/react-dropdown-menu'
import * as PopoverPrimitive from '@radix-ui/react-popover'
import { motion } from 'motion/react'
import { AlarmClock, Bell, Check, KeyRound, Link2, Loader2, Lock, Users, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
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
  /** banner: a slim row. card: a sidebar card with the feature list. pill: a header pill that opens the card. */
  variant?: TrialVariant
  /** The plan being trialed, used in every line of copy. */
  plan?: string
  /** Whole days left. 0 or less shows the expired state. */
  daysLeft?: number
  /** Trial length in days. The ring shows daysLeft / trialDays. */
  trialDays?: number
  /** When the trial ends, for the date copy. Defaults to a sample date plus daysLeft. */
  endsAt?: Date | number | string
  /** The last N days switch to the warning tone. */
  warnAt?: number
  /** The workspace name, used in the expired card copy. */
  workspace?: string
  /** What the customer loses without paying, listed in the card. */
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
  /** Shows the snooze menu. */
  snoozable?: boolean
  /** Class on the root. */
  className?: string
}

const defaultFeatures: TrialFeature[] = [
  { id: 'sso', label: 'Okta SSO', detail: 'Single sign-on for your team', icon: KeyRound },
  { id: 'slack', label: 'Slack alerts', detail: 'Alerts in your channels', icon: Bell },
  { id: 'linear', label: 'Linear sync', detail: 'Two-way issue sync', icon: Link2 },
  { id: 'seats', label: 'Team seats', detail: '12 seats on this plan', icon: Users },
]
const sampleStart = Date.UTC(2026, 9, 27)
const day = 86_400_000
const snoozeOptions: Array<{ id: TrialSnooze; label: string }> = [
  { id: 'tomorrow', label: 'Remind me tomorrow' },
  { id: 'three-days', label: 'Remind me in 3 days' },
  { id: 'warning', label: 'When the warning starts' },
]

const plural = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
const formatDate = (ms: number) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(ms))

function Ring({ fraction, tone, children, size = 'md' }: { fraction: number; tone: string; children: ReactNode; size?: 'md' | 'sm' }) {
  const reduced = useReducedMotion()
  return (
    <span className={cx(styles.ring, size === 'sm' && styles.ringSm, styles[tone])} aria-hidden="true">
      <svg viewBox="0 0 36 36" className={styles.ringSvg}>
        <circle cx="18" cy="18" r="15" className={styles.ringTrack} />
        <motion.circle cx="18" cy="18" r="15" className={styles.ringArc} initial={false} animate={{ pathLength: Math.max(0.02, Math.min(1, fraction)) }} transition={reduced ? { duration: 0 } : transitions.layout} />
      </svg>
      <span className={styles.ringLabel}>{children}</span>
    </span>
  )
}

function Fade({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  const reduced = useReducedMotion()
  return (
    <motion.span key={id} className={cx(styles.fade, className)} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}>
      {children}
    </motion.span>
  )
}

/** A trial status banner with a countdown ring, what the workspace loses, and a one click upgrade. Banner, card and pill share one state model. */
export function TrialCountdown({
  variant = 'banner',
  plan = 'Pro',
  daysLeft = 9,
  trialDays = 14,
  endsAt,
  warnAt = 3,
  workspace = 'Northwind',
  features = defaultFeatures,
  lossSummary = 'Okta SSO and 12 seats',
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
  const [collapsed, setCollapsed] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'pending' | 'error' | 'upgraded'>('idle')
  const [status, setStatus] = useState('')
  const [open, setOpen] = useState(false)
  const note = useTimeout()
  const abort = useRef<AbortController | null>(null)
  const alive = useRef(true)
  const pillRef = useRef<HTMLButtonElement>(null)
  const primaryRef = useRef<HTMLButtonElement>(null)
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

  let title = `${plan} trial · ${plural(left)} left`
  let sub = `Keep ${lossSummary} after ${endDate}.`
  if (upgraded) {
    title = `${plan} is active`
    sub = 'Your card is on file. Thanks for upgrading.'
  } else if (expired) {
    title = `${plan} trial ended`
    sub = `${workspace} is back on the free plan. Add a card to restore ${lossSummary}.`
  } else if (warning) {
    title = `${plan} trial ends ${left === 1 ? 'tomorrow' : `in ${left} days`}`
    sub = `Ends ${endDate}. Add a card to keep ${lossSummary}.`
  }
  if (phase === 'error') sub = 'Checkout did not go through. Nothing was charged.'
  const pillText = upgraded ? `${plan} active` : expired ? 'Trial ended' : `${plural(left)} left`
  const ringContent = upgraded ? <Check size={14} /> : expired ? <Lock size={13} /> : left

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
      setStatus(onAddPayment ? `${plan} plan is active` : 'Simulated, no card was charged')
    } catch {
      if (alive.current) {
        setPhase('error')
        setStatus('Checkout failed')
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
    setStatus('Snoozed')
    collapse()
  }
  const reopen = () => {
    focusNext.current = 'primary'
    setCollapsed(false)
  }

  const primaryLabel = phase === 'pending' ? 'Adding card' : phase === 'error' ? 'Try again' : expired ? 'Add card to restore' : 'Add card'
  const primary = upgraded ? (
    <button type="button" className={styles.secondary} onClick={onManageBilling}>Manage billing</button>
  ) : (
    <button ref={primaryRef} type="button" className={styles.primary} onClick={() => void addPayment()} aria-busy={phase === 'pending'}>
      <Fade id={primaryLabel}>
        {phase === 'pending' ? <Loader2 size={14} className={styles.spin} aria-hidden="true" /> : null}
        {primaryLabel}
      </Fade>
    </button>
  )
  const compareButton = upgraded ? null : <button type="button" className={styles.ghost} onClick={compare}>Compare plans</button>

  const snoozeMenu =
    snoozable && !upgraded ? (
      <Menu.Root>
        <Menu.Trigger className={styles.iconButton} aria-label="Snooze trial reminder">
          <AlarmClock size={16} aria-hidden="true" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content className={styles.menu} align="end" sideOffset={6} collisionPadding={12}>
            {snoozeOptions.map((o) => (
              <Menu.Item key={o.id} className={styles.menuItem} onSelect={() => snooze(o.id)}>{o.label}</Menu.Item>
            ))}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    ) : null
  const dismissButton = dismissible ? (
    <button type="button" className={styles.iconButton} aria-label="Dismiss trial banner" onClick={dismiss}>
      <X size={16} aria-hidden="true" />
    </button>
  ) : null

  const pill = (asTrigger: boolean) => (
    <button ref={pillRef} type="button" className={cx(styles.pill, styles[tone])} onClick={asTrigger ? undefined : reopen} aria-label={`${plan} trial: ${pillText}${asTrigger ? '' : '. Show banner'}`}>
      <Ring fraction={fraction} tone={tone} size="sm">{upgraded ? <Check size={11} /> : expired ? <Lock size={10} /> : left}</Ring>
      <Fade id={pillText}>{pillText}</Fade>
    </button>
  )

  const live = <span className={styles.srOnly} role="status" aria-live="polite">{status}</span>

  const cardBody = (
    <div className={cx(styles.card, className)} role="region" aria-label={`${plan} trial`}>
      <div className={styles.cardHead}>
        <Ring fraction={fraction} tone={tone}>{ringContent}</Ring>
        <div className={styles.copy}>
          <Fade id={title} className={styles.title}>{title}</Fade>
          <Fade id={sub} className={styles.subline}>{sub}</Fade>
        </div>
        <div className={styles.tools}>{snoozeMenu}{dismissButton}</div>
      </div>
      {!upgraded ? (
        <ul className={styles.features} aria-label={`What you lose without ${plan}`}>
          {features.map((f) => {
            const Icon = f.icon ?? Check
            return (
              <li key={f.id} className={cx(styles.feature, expired && styles.featureLost)}>
                <Icon size={14} aria-hidden="true" />
                <span className={styles.featureLabel}>{f.label}</span>
                {f.detail ? <span className={styles.featureDetail}>{f.detail}</span> : null}
              </li>
            )
          })}
        </ul>
      ) : null}
      <div className={styles.cardActions}>{primary}{compareButton}</div>
      {live}
    </div>
  )

  if (collapsed) {
    return collapseTo === 'none' ? <>{live}</> : <div className={cx(styles.pillWrap, className)}>{pill(false)}{live}</div>
  }

  if (variant === 'pill') {
    return (
      <div className={cx(styles.pillWrap, className)}>
        <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
          <PopoverPrimitive.Trigger asChild>{pill(true)}</PopoverPrimitive.Trigger>
          <PopoverPrimitive.Portal>
            <PopoverPrimitive.Content className={styles.popover} align="start" sideOffset={8} collisionPadding={12}>
              {cardBody}
            </PopoverPrimitive.Content>
          </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>
        {live}
      </div>
    )
  }

  if (variant === 'card') return <div className={styles.cardWrap}>{cardBody}</div>

  return (
    <div className={cx(styles.bannerWrap, className)}>
      <div className={styles.banner} role="region" aria-label={`${plan} trial`}>
        <Ring fraction={fraction} tone={tone}>{ringContent}</Ring>
        <div className={styles.copy}>
          <Fade id={title} className={styles.title}>{title}</Fade>
          <Fade id={sub} className={styles.subline}>{sub}</Fade>
        </div>
        <div className={styles.actions}>{compareButton}{primary}</div>
        {snoozeMenu || dismissButton ? <div className={styles.tools}>{snoozeMenu}{dismissButton}</div> : null}
        {live}
      </div>
    </div>
  )
}

/** The trial banner with preview controls for the variant and the days left. */
export function TrialCountdownDemo(props: TrialCountdownProps) {
  const [variant, setVariant] = useState<string>(props.variant ?? 'banner')
  const [scenario, setScenario] = useState<string>(props.daysLeft === undefined ? '9' : String(props.daysLeft))
  return (
    <div className={styles.demo}>
      <div className={styles.controls}>
        <SegmentedControl label="Variant" value={variant} onValueChange={setVariant} options={[{ value: 'banner', label: 'Banner' }, { value: 'card', label: 'Card' }, { value: 'pill', label: 'Pill' }]} />
        <SegmentedControl label="Days left" value={scenario} onValueChange={setScenario} options={[{ value: '9', label: '9 days' }, { value: '2', label: '2 days' }, { value: '0', label: 'Expired' }]} />
      </div>
      <TrialCountdown key={`${variant}-${scenario}`} {...props} variant={variant as TrialVariant} daysLeft={Number(scenario)} />
    </div>
  )
}
