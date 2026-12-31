'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { AlarmClock, Check, ChevronDown, FileClock, FolderKanban, KeyRound, Lock, Users, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { collapse, fade, press, swap, transitions } from '../../../design-system/motion/presets'
import { duration, iconSize, stagger } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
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
  /** banner: a slim strip for the top of a page. card: a sidebar card listing what the plan adds. pill: a header toggle that opens the card below it. */
  variant?: TrialVariant
  /** The plan being trialed, used in every line of copy. */
  plan?: string
  /** Whole days left. 0 or less shows the expired state. */
  daysLeft?: number
  /** Trial length in days. The strip draws one tick per day, up to 31. */
  trialDays?: number
  /** When the trial ends, for the date copy. Defaults to a sample date plus daysLeft. */
  endsAt?: Date | number | string
  /** The last N days switch to the warning tone. */
  warnAt?: number
  /** The workspace name, used in the expired copy. */
  workspace?: string
  /** What the workspace loses without paying, listed in the card. */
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
  { id: 'projects', label: 'Unlimited projects', detail: '14 in use', icon: FolderKanban },
  { id: 'audit', label: 'Audit log', detail: '90 days', icon: FileClock },
  { id: 'sso', label: 'Single sign-on', detail: 'SAML', icon: KeyRound },
  { id: 'members', label: 'Members', detail: '12 seats', icon: Users },
]
const sampleStart = Date.UTC(2026, 2, 6)
const day = 86_400_000
const snoozeOptions: Array<{ id: TrialSnooze; label: string }> = [
  { id: 'tomorrow', label: 'Tomorrow' },
  { id: 'three-days', label: 'In 3 days' },
  { id: 'warning', label: 'Near the end' },
]

const plural = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
const formatDate = (ms: number) => new Intl.DateTimeFormat('en-GB', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(ms))

/** One tick per trial day. The days still ahead carry the tone, so the strip drains as the end gets closer. */
function DayStrip({ left, total, upgraded }: { left: number; total: number; upgraded: boolean }) {
  const reduced = useReducedMotion()
  const ticks = Math.max(1, Math.min(31, Math.round(total)))
  const lit = upgraded ? ticks : Math.round(Math.min(1, left / Math.max(1, total)) * ticks)
  return (
    <span className={styles.strip} aria-hidden="true">
      {Array.from({ length: ticks }, (_, i) => (
        <motion.span
          key={i}
          className={styles.tick}
          data-lit={i < lit || undefined}
          initial={reduced ? false : { opacity: 0, scaleY: 0.4 }}
          animate={{ opacity: 1, scaleY: 1 }}
          transition={reduced ? transitions.instant : { ...transitions.spring, delay: i * (stagger.item / 2) }}
        />
      ))}
    </span>
  )
}

/** A trial status block: days left, what the workspace keeps by paying, and a one step upgrade. Banner, card and pill share one state model. */
/** The old words leave before the new ones arrive, so two lines are never printed on top of each other. */
const textSwap = () => {
  const base = swap()
  return { ...base, exit: { ...base.exit, transition: { duration: duration.instant } }, transition: { ...base.transition, delay: duration.instant } }
}

export function TrialCountdown({
  variant = 'banner',
  plan = 'Pro',
  daysLeft = 9,
  trialDays = 14,
  endsAt,
  warnAt = 3,
  workspace = 'Northwind',
  features = defaultFeatures,
  lossSummary = 'unlimited projects and the audit log',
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
  const tone = upgraded ? 'success' : expired ? 'danger' : warning ? 'warning' : 'accent'

  let title = `${plan} trial, ${plural(left)} left`
  let sub = `Keep ${lossSummary} after ${endDate}.`
  if (upgraded) {
    title = `${plan} is active`
    sub = `Your card is saved and ${workspace} keeps every ${plan} feature.`
  } else if (expired) {
    title = `Your ${plan} trial ended`
    sub = `${workspace} is on the free plan. Add a card to restore ${lossSummary}.`
  } else if (warning) {
    title = left === 1 ? `${plan} trial ends tomorrow` : `${plan} trial ends in ${left} days`
    sub = `Add a card before ${endDate} to keep ${lossSummary}.`
  }
  if (phase === 'error') sub = 'The card was not saved and nothing was charged.'
  const pillText = upgraded ? `${plan} active` : expired ? 'Trial ended' : `${plural(left)} left`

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
      setSnoozing(false)
      setPhase('upgraded')
      setStatus(onAddPayment ? `${plan} is active` : `${plan} is active. Simulated, no card was charged.`)
    } catch {
      if (alive.current) {
        setPhase('error')
        setStatus('The card was not saved')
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
  const fold = () => {
    focusNext.current = 'pill'
    setOpen(false)
    setSnoozing(false)
    setCollapsed(true)
  }
  const dismiss = () => {
    onDismiss?.()
    setStatus('Trial banner dismissed')
    fold()
  }
  const snooze = (id: TrialSnooze) => {
    const days = id === 'tomorrow' ? 1 : id === 'three-days' ? 3 : Math.max(1, left - warnAt)
    onSnooze?.({ id, until: new Date(sampleStart + days * day) })
    setStatus('Reminder snoozed')
    fold()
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

  const count = (size?: 'md') => upgraded ? <Check size={size ? iconSize.lg : iconSize.xs} aria-hidden="true" />
    : expired ? <Lock size={size ? iconSize.lg : iconSize.xs} aria-hidden="true" />
    : size ? <AnimatedCounter value={left} size={size} /> : left
  const tile = (
    <motion.span layoutId={reduced ? undefined : `${uid}-count`} className={styles.tile} transition={transitions.layout}>
      {count('md')}
      {!upgraded && !expired && <span className={styles.unit} aria-hidden="true">{left === 1 ? 'day' : 'days'}</span>}
    </motion.span>
  )

  const copy = (
    <div className={styles.copy}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={title} className={styles.title} {...(reduced ? fade : textSwap())}>{title}</motion.span>
      </AnimatePresence>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={sub} className={styles.subline} data-error={phase === 'error' || undefined} {...(reduced ? fade : textSwap())}>{sub}</motion.span>
      </AnimatePresence>
    </div>
  )

  const primaryLabel = phase === 'error' ? 'Try again' : expired ? 'Add card to restore' : 'Add card'
  const actions = (
    <div className={styles.actions}>
      {upgraded ? (
        <Button variant="secondary" size="sm" onClick={onManageBilling}>Manage billing</Button>
      ) : (
        <>
          <Button variant="ghost" size="sm" onClick={compare}>View plans</Button>
          <Button ref={primaryRef} size="sm" status={phase === 'pending' ? 'loading' : 'idle'} onClick={() => void addPayment()}>{primaryLabel}</Button>
        </>
      )}
    </div>
  )

  const snoozeId = `${uid}-snooze`
  const tools = (
    <div className={styles.tools}>
      {snoozable && !upgraded && !expired && (
        <Button ref={snoozeRef} variant="ghost" size="sm" iconOnly aria-label="Snooze trial reminder" aria-expanded={snoozing} aria-controls={snoozeId} onClick={() => setSnoozing((v) => !v)}>
          <AlarmClock size={iconSize.md} aria-hidden="true" />
        </Button>
      )}
      {dismissible && (
        <Button variant="ghost" size="sm" iconOnly aria-label="Dismiss trial banner" onClick={dismiss}>
          <X size={iconSize.md} aria-hidden="true" />
        </Button>
      )}
    </div>
  )
  const snoozePanel = (
    <AnimatePresence initial={false}>
      {snoozing && snoozable && !upgraded && (
        <motion.div key="snooze" id={snoozeId} className={styles.disclosure} {...(reduced ? fade : collapse)}>
          <div className={styles.snoozeRow} role="group" aria-label="Snooze choices">
            <span className={styles.snoozeLabel}>Remind me</span>
            {snoozeOptions.map((o) => (
              <motion.button key={o.id} type="button" className={styles.chip} {...(reduced ? {} : press)} onClick={() => snooze(o.id)}>{o.label}</motion.button>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  const pillId = `${uid}-card`
  const pill = (asToggle: boolean) => (
    <motion.button ref={pillRef} type="button" className={styles.pill} data-tone={tone} {...(reduced ? {} : press)} onClick={asToggle ? () => setOpen((v) => !v) : reopen} aria-expanded={asToggle ? open : undefined} aria-controls={asToggle && open ? pillId : undefined} aria-label={`${plan} trial: ${pillText}${asToggle ? '' : '. Show banner'}`}>
      <motion.span layoutId={reduced ? undefined : `${uid}-count`} className={styles.pillCount} transition={transitions.layout} aria-hidden="true">{count()}</motion.span>
      <span>{pillText}</span>
      {asToggle && (
        <motion.span className={styles.chevron} initial={false} animate={{ rotate: open ? 180 : 0 }} transition={reduced ? transitions.instant : transitions.press} aria-hidden="true">
          <ChevronDown size={iconSize.sm} />
        </motion.span>
      )}
    </motion.button>
  )

  const live = <span className={styles.srOnly} role="status" aria-live="polite">{status}</span>

  const card = (
    <div className={styles.card} data-tone={tone} role="region" aria-label={`${plan} trial`} onKeyDown={onEscape}>
      <div className={styles.cardHead}>
        {tile}
        {variant === 'card' && tools}
      </div>
      {copy}
      {snoozePanel}
      <DayStrip left={left} total={trialDays} upgraded={upgraded} />
      <ul className={styles.features} aria-label={upgraded ? `Included in ${plan}` : `What ${plan} adds`}>
        {features.map((f) => {
          const Icon = f.icon ?? Check
          return (
            <li key={f.id} className={styles.feature} data-lost={(expired && !upgraded) || undefined}>
              <Icon size={iconSize.md} aria-hidden="true" />
              <span className={styles.featureLabel}>{f.label}</span>
              {f.detail && <span className={styles.featureDetail}>{f.detail}</span>}
            </li>
          )
        })}
      </ul>
      {actions}
    </div>
  )

  if (collapsed && collapseTo === 'none') return <div data-house="">{live}</div>

  if (variant === 'pill' && !collapsed) {
    return (
      <div data-house="" className={cx(styles.pillStack, className)} onKeyDown={onEscape}>
        {pill(true)}
        <AnimatePresence initial={false}>
          {open && <motion.div key="card" id={pillId} className={styles.drop} {...(reduced ? fade : collapse)}><div className={styles.dropPad}>{card}</div></motion.div>}
        </AnimatePresence>
        {live}
      </div>
    )
  }

  return (
    <div data-house="" className={cx(styles.shell, variant === 'card' && !collapsed && styles.narrow, className)}>
      <LayoutGroup id={uid}>
        <AnimatePresence mode="popLayout" initial={false}>
          {collapsed ? (
            <motion.div key="pill" className={styles.folded} {...fade}>{pill(false)}</motion.div>
          ) : variant === 'card' ? (
            <motion.div key="card" className={styles.full} {...fade} exit={{ opacity: 0, transition: transitions.instant }}>{card}</motion.div>
          ) : (
            <motion.div key="banner" className={styles.full} {...fade} exit={{ opacity: 0, transition: transitions.instant }}>
              <div className={styles.banner} data-tone={tone} role="region" aria-label={`${plan} trial`} onKeyDown={onEscape}>
                <div className={styles.bannerGrid}>
                  <div className={styles.areaTile}>{tile}</div>
                  <div className={styles.areaCopy}>{copy}</div>
                  <div className={styles.areaActions}>{actions}</div>
                  <div className={styles.areaTools}>{tools}</div>
                </div>
                {snoozePanel}
                <DayStrip left={left} total={trialDays} upgraded={upgraded} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </LayoutGroup>
      {live}
    </div>
  )
}

/** The trial block with preview controls for the layout and the days left. */
export function TrialCountdownDemo(props: TrialCountdownProps) {
  const [variant, setVariant] = useState<string>(props.variant ?? 'banner')
  const [scenario, setScenario] = useState<string>(props.daysLeft === undefined ? '9' : String(props.daysLeft))
  return (
    <div className={styles.demo} data-house="">
      <div className={styles.stage}>
        <TrialCountdown key={`${variant}-${scenario}`} {...props} variant={variant as TrialVariant} daysLeft={Number(scenario)} />
      </div>
      <div className={styles.controls}>
        <SegmentedControl label="Layout" value={variant} onValueChange={setVariant} options={[{ value: 'banner', label: 'Banner' }, { value: 'card', label: 'Card' }, { value: 'pill', label: 'Pill' }]} />
        <SegmentedControl label="Days left" value={scenario} onValueChange={setScenario} options={[{ value: '9', label: '9 days' }, { value: '2', label: '2 days' }, { value: '0', label: 'Ended' }]} />
      </div>
      <p className={styles.note}>Sample workspace. No card is charged.</p>
    </div>
  )
}