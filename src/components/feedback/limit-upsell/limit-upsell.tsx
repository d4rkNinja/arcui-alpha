'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Check, CircleAlert } from 'lucide-react'
import { fade, swap, transitions } from '../../../design-system/motion/presets'
import { duration, iconSize, stagger } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Switch } from '../../inputs/switch/switch'
import { Mark } from '../../kit/kit'
import { METER_SEGMENTS } from './limit-upsell-art'
import s from './limit-upsell.module.css'

export type UpgradeInterval = 'monthly' | 'yearly'
export type UpgradePlan = {
  name: string
  /** price.yearly is the per month price when billed yearly. */
  price: { monthly: number; yearly: number }
  currency?: string
  limit: number
  features: Array<{ id: string; label: ReactNode }>
  limits: Array<{ label: string; value: ReactNode }>
}
export type UpgradeSelection = { plan: string; interval: UpgradeInterval; amount: number; currency: string }

export type LimitUpsellProps = {
  /** How much of the limit is used. */
  used?: number
  /** The current plan's limit. */
  limit?: number
  /** What is counted, plural, such as report exports or seats. */
  unit?: string
  /** When the current limit resets. */
  resetsOn?: string
  /** The next plan. */
  plan?: UpgradePlan
  /** Billing interval, controlled. */
  interval?: UpgradeInterval
  /** Billing interval on mount when interval is left out. */
  defaultInterval?: UpgradeInterval
  /** Called when the billing choice changes. */
  onIntervalChange?: (interval: UpgradeInterval) => void
  /** Starts the upgrade. Resolve when the plan is active, reject with an Error to show its message. Leave it out to simulate a short upgrade. */
  onUpgrade?: (selection: UpgradeSelection, signal: AbortSignal) => Promise<void>
  /** Called once the upgrade succeeded. */
  onUpgraded?: (selection: UpgradeSelection) => void
  /** Called by Not now. Record the snooze here. */
  onDismiss?: () => void
  /** Called by Continue on the success state. Without it Continue resets the demo. */
  onContinue?: () => void
  /** Replaces the heading in the panel header. */
  title?: ReactNode
  /** Replaces the line under the header. */
  description?: ReactNode
  /** Extra class on the panel. */
  className?: string
}

const defaultPlan: UpgradePlan = {
  name: 'Team',
  price: { monthly: 24, yearly: 20 },
  currency: 'USD',
  limit: 500,
  features: [
    { id: 'exports', label: '500 report exports a month' },
    { id: 'schedule', label: 'Scheduled reports by email' },
    { id: 'folders', label: 'Shared folders for the workspace' },
  ],
  limits: [
    { label: 'Report exports', value: '500 a month' },
    { label: 'Scheduled reports', value: 'Daily or weekly' },
    { label: 'Shared folders', value: 'Whole workspace' },
  ],
}

/** The old words leave before the new ones arrive, so two lines are never printed on top of each other. */
const textSwap = () => {
  const base = swap()
  return { ...base, exit: { ...base.exit, transition: { duration: duration.instant } }, transition: { ...base.transition, delay: duration.instant } }
}

const symbol = (currency: string) => (currency === 'USD' ? '$' : currency === 'EUR' ? '\u20ac' : currency === 'GBP' ? '\u00a3' : `${currency} `)
const fmt = (n: number) => n.toLocaleString('en-GB')

/** A usage bar cut into ticks, so filling and draining read as units being counted. */
function UsageMeter({ value, max, label, full }: { value: number; max: number; label: string; full: boolean }) {
  const reduced = useReducedMotion()
  const ratio = Math.max(0, Math.min(1, max ? value / max : 0))
  const filled = value > 0 ? Math.max(1, Math.round(ratio * METER_SEGMENTS)) : 0
  return (
    <div className={s.meter} data-full={full || undefined} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={label}>
      {Array.from({ length: METER_SEGMENTS }, (_, i) => (
        <span key={i} className={s.tickTrack} aria-hidden="true">
          <motion.span
            className={s.tickFill}
            initial={reduced ? false : { scaleX: 0 }}
            animate={{ scaleX: i < filled ? 1 : 0 }}
            transition={reduced ? transitions.instant : { ...transitions.spring, delay: (i < filled ? i : METER_SEGMENTS - i) * (stagger.item / 2) }}
          />
        </span>
      ))}
    </div>
  )
}

/** The prompt for the moment someone reaches a plan limit: what ran out, what the next plan costs and adds, then the new limit once it is active. */
export function LimitUpsell({
  used = 25, limit = 25, unit = 'report exports', resetsOn = '1 March', plan = defaultPlan, interval, defaultInterval = 'yearly', onIntervalChange, onUpgrade, onUpgraded, onDismiss, onContinue, title, description, className,
}: LimitUpsellProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [inner, setInner] = useState<UpgradeInterval>(defaultInterval)
  const current = interval ?? inner
  const [view, setView] = useState<'offer' | 'done' | 'later'>('offer')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [live, setLive] = useState('')
  const ctl = useRef<AbortController | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const root = useRef<HTMLElement>(null)
  const seen = useRef(view)
  useEffect(() => () => { ctl.current?.abort(); window.clearTimeout(timer.current) }, [])
  // The card is only as tall as the view on show: measure it and spring the stack to that height.
  const stack = useRef<HTMLDivElement>(null)
  const [stackHeight, setStackHeight] = useState<number | null>(null)
  useLayoutEffect(() => {
    const node = stack.current?.querySelector<HTMLElement>(':scope > [data-active="true"]')
    if (!node || typeof ResizeObserver === 'undefined') return
    const measure = () => setStackHeight(node.offsetHeight || null)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [view])
  // The view that had focus goes inert, so hand focus to the next view's action.
  useEffect(() => {
    if (seen.current === view) return
    seen.current = view
    root.current?.querySelector<HTMLElement>('[data-active="true"] [data-primary]')?.focus({ preventScroll: true })
  }, [view])

  const currency = plan.currency ?? 'USD'
  const sym = symbol(currency)
  const perMonth = plan.price[current]
  const amount = current === 'yearly' ? plan.price.yearly * 12 : plan.price.monthly
  const saving = Math.round((1 - plan.price.yearly / plan.price.monthly) * 100)
  const left = Math.max(0, limit - used)
  const atLimit = left === 0
  const done = view === 'done'
  const max = done ? plan.limit : limit
  const selection: UpgradeSelection = { plan: plan.name, interval: current, amount, currency }

  const choose = (next: UpgradeInterval) => {
    if (interval === undefined) setInner(next)
    onIntervalChange?.(next)
  }

  const upgrade = async () => {
    if (busy) return
    ctl.current?.abort()
    const c = new AbortController()
    ctl.current = c
    setBusy(true)
    setError(null)
    setLive(`Upgrading to ${plan.name}${onUpgrade ? '' : '. Simulated, nobody is charged.'}`)
    try {
      if (onUpgrade) await onUpgrade(selection, c.signal)
      else await new Promise<void>((resolve, reject) => {
        timer.current = window.setTimeout(resolve, reduced ? 300 : 1100)
        c.signal.addEventListener('abort', () => { window.clearTimeout(timer.current); reject(new DOMException('Aborted', 'AbortError')) }, { once: true })
      })
      if (c.signal.aborted) return
      setBusy(false)
      setView('done')
      setLive(`${plan.name} is active. Your limit is now ${fmt(plan.limit)} ${unit}.${onUpgrade ? '' : ' Simulated, nobody was charged.'}`)
      onUpgraded?.(selection)
    } catch (err) {
      if (c.signal.aborted) return
      setBusy(false)
      const message = err instanceof Error && err.message ? err.message : 'The upgrade did not go through. Try again.'
      setError(message)
      setLive(`Upgrade failed. ${message}`)
    }
  }

  const panel = (key: typeof view) => ({
    className: s.panel,
    'data-active': view === key,
    'aria-hidden': view === key ? undefined : true,
    inert: view !== key,
    initial: false as const,
    animate: { opacity: view === key ? 1 : 0, y: view === key || reduced ? 0 : 8 },
    transition: reduced ? transitions.instant : view === key ? { ...transitions.enter, delay: duration.instant } : { duration: duration.instant },
  })
  const heading = view === 'done' ? `${plan.name} is active` : view === 'later' ? 'Staying on Free' : title ?? (atLimit ? `All ${fmt(limit)} ${unit} used` : `${fmt(left)} ${unit} left`)
  const lede = view === 'done' ? 'Your new limit is ready to use.' : view === 'later' ? `Your ${unit} reset on ${resetsOn}.` : description ?? `The free allowance resets on ${resetsOn}.`

  return (
    <section ref={root} data-house="" className={cx(s.card, className)} aria-labelledby={`${uid}-h`}>
      <header className={s.head}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={view} className={s.headText} {...(reduced ? fade : textSwap())}>
            <h3 id={`${uid}-h`} className={s.title}>
              {done && <Mark />}
              <span>{heading}</span>
            </h3>
            <p className={s.lede}>{lede}</p>
          </motion.div>
        </AnimatePresence>
      </header>

      <div className={s.usage}>
        <div className={s.usageRow}>
          <span className={s.count}>
            <strong><AnimatedCounter value={used} size="md" /></strong>
            <span>of <AnimatedCounter value={max} transition={reduced ? { duration: 0 } : transitions.number} /></span>
          </span>
          <span className={s.badge} data-tone={atLimit && !done ? 'warning' : 'success'}>
            {atLimit && !done ? <CircleAlert size={iconSize.sm} aria-hidden="true" /> : <Check size={iconSize.sm} aria-hidden="true" />}
            {done ? `${fmt(plan.limit - used)} left` : atLimit ? 'Limit reached' : `${fmt(left)} left`}
          </span>
        </div>
        <UsageMeter value={used} max={max} full={atLimit && !done} label={`${fmt(used)} of ${fmt(max)} ${unit} used`} />
      </div>

      <motion.div ref={stack} className={s.stack} initial={false} animate={stackHeight ? { height: stackHeight } : undefined} transition={reduced ? transitions.instant : transitions.layout}>
        <motion.div {...panel('offer')}>
          <div className={s.plan}>
            <div className={s.planTop}>
              <div className={s.price}>
                <span className={s.planName}>{plan.name}</span>
                <span className={s.amount}>
                  <AnimatedCounter value={perMonth} prefix={sym} size="lg" transition={reduced ? { duration: 0 } : transitions.number} />
                  <span>a month</span>
                </span>
                <span className={s.billed}>{current === 'yearly' ? `${sym}${fmt(amount)} billed yearly` : 'Billed every month'}</span>
              </div>
              <SegmentedControl
                label="Payment schedule"
                value={current}
                onValueChange={(value) => choose(value as UpgradeInterval)}
                options={[
                  { value: 'monthly', label: 'Monthly' },
                  { value: 'yearly', label: 'Yearly', accessory: saving > 0 ? <span className={s.saving}>{`\u2212${saving}%`}</span> : undefined },
                ]}
              />
            </div>
            <ul className={s.features}>
              {plan.features.map((f) => <li key={f.id}><Check size={iconSize.md} aria-hidden="true" />{f.label}</li>)}
            </ul>
          </div>
          {error && <p className={s.errorLine} role="alert"><CircleAlert size={iconSize.sm} aria-hidden="true" />{error}</p>}
          <div className={s.actions}>
            <Button variant="ghost" size="lg" disabled={busy} onClick={() => { setView('later'); setLive(`Your ${unit} reset on ${resetsOn}.`); onDismiss?.() }}>Not now</Button>
            <Button size="lg" className={s.grow} data-primary="" status={busy ? 'loading' : 'idle'} onClick={() => void upgrade()}>{error ? 'Try again' : `Upgrade to ${plan.name}`}</Button>
          </div>
        </motion.div>

        <motion.div {...panel('done')}>
          <ul className={cx(s.plan, s.limits)}>
            {plan.limits.map((l) => <li key={l.label}><span>{l.label}</span><span>{l.value}</span></li>)}
          </ul>
          <div className={s.actions}>
            <Button size="lg" className={s.grow} data-primary="" onClick={() => { if (onContinue) onContinue(); else { setView('offer'); setError(null) } }}>Continue</Button>
          </div>
        </motion.div>

        <motion.div {...panel('later')}>
          <p className={s.later}>You can upgrade whenever you need to. Your work and past exports stay where they are.</p>
          <div className={s.actions}>
            <Button variant="secondary" size="lg" className={s.grow} data-primary="" onClick={() => setView('offer')}>{`See the ${plan.name} plan`}</Button>
          </div>
        </motion.div>
      </motion.div>
      <div className={s.sr} role="status" aria-live="polite">{live}</div>
    </section>
  )
}

export { LimitUpsell as UpgradePrompt }

/** The prompt on its own, with a switch that makes the simulated payment fail. */
export function LimitUpsellDemo() {
  const [fail, setFail] = useState(false)
  const onUpgrade = (_: UpgradeSelection, signal: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      const id = window.setTimeout(() => (fail ? reject(new Error('The card was declined. Check the details and try again.')) : resolve()), 1100)
      signal.addEventListener('abort', () => window.clearTimeout(id), { once: true })
    })
  return (
    <div className={s.demo} data-house="">
      <LimitUpsell onUpgrade={onUpgrade} />
      <Switch label="Fail the payment" checked={fail} onCheckedChange={setFail} />
      <p className={s.note}>Sample account. No payment is taken.</p>
    </div>
  )
}