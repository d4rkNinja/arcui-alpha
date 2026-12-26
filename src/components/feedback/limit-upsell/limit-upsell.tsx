'use client'
import { AnimatePresence, motion, useInView } from 'motion/react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, CircleAlert } from 'lucide-react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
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
  /** What is counted, plural, such as exports or seats. */
  unit?: string
  /** When the current limit resets. */
  resetsOn?: string
  /** The next plan. */
  plan?: UpgradePlan
  /** Billing interval, controlled. */
  interval?: UpgradeInterval
  /** Billing interval on mount when interval is left out. */
  defaultInterval?: UpgradeInterval
  /** Called when the billing toggle changes. */
  onIntervalChange?: (interval: UpgradeInterval) => void
  /** Starts the upgrade. Resolve when the plan is active, reject with an Error to show its message. Leave it out to simulate a 1.1s upgrade. */
  onUpgrade?: (selection: UpgradeSelection, signal: AbortSignal) => Promise<void>
  /** Called once the upgrade succeeded. */
  onUpgraded?: (selection: UpgradeSelection) => void
  /** Called by Maybe later. Record the snooze here. */
  onDismiss?: () => void
  /** Called by Continue on the success state. Without it Continue resets the demo. */
  onContinue?: () => void
  /** Replaces the limit title. */
  title?: ReactNode
  /** Replaces the line under the title. */
  description?: ReactNode
  /** Extra class on the card. */
  className?: string
}

const defaultPlan: UpgradePlan = {
  name: 'Pro',
  price: { monthly: 20, yearly: 16 },
  currency: 'USD',
  limit: 2000,
  features: [
    { id: 'exports', label: '2,000 exports a month' },
    { id: 'domains', label: 'Custom domains with SSL' },
    { id: 'support', label: 'Priority support from the team' },
  ],
  limits: [
    { label: 'Exports', value: '2,000 a month' },
    { label: 'Domains', value: 'Custom with SSL' },
    { label: 'Support', value: 'Priority' },
  ],
}

const symbol = (currency: string) => (currency === 'USD' ? '$' : currency === 'EUR' ? '\u20ac' : currency === 'GBP' ? '\u00a3' : `${currency} `)
const fmt = (n: number) => n.toLocaleString('en-US')

/** One digit that rolls to its value on the roll spring. */
function Digit({ value, reduced }: { value: number; reduced: boolean }) {
  return (
    <span className={s.digit}>
      <motion.span className={s.col} initial={false} animate={{ y: `${-value * 10}%` }} transition={reduced ? { duration: 0 } : transitions.number}>
        {Array.from({ length: 10 }, (_, d) => <span key={d}>{d}</span>)}
      </motion.span>
    </span>
  )
}
function RollingPrice({ value, prefix, reduced }: { value: number; prefix: string; reduced: boolean }) {
  const chars = String(value).split('')
  return (
    <span>
      <span className={s.sr}>{`${prefix}${value}`}</span>
      <span className={s.digits} aria-hidden="true">
        {prefix}
        {chars.map((c, i) => <Digit key={chars.length - i} value={Number(c)} reduced={reduced} />)}
      </span>
    </span>
  )
}

/** Crossfade for short text that changes in place. */
function Fade({ id, children }: { id: string | number; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.cell}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={id} className={s.cellIn} initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0, transition: { duration: reduced ? 0 : duration.standard, ease: [...easing.enter] } }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }}>
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Usage bar that fills once when it scrolls into view, then settles to a new value. Moves with transform only. */
function UsageMeter({ value, max, label }: { value: number; max: number; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const seen = useInView(ref, { once: true, amount: 0.5 })
  const reduced = useReducedMotion()
  const ratio = Math.max(0, Math.min(1, max ? value / max : 0))
  return (
    <div ref={ref} className={s.meter} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={label}>
      <motion.div className={s.fill} initial={{ scaleX: reduced ? ratio : 0 }} animate={{ scaleX: seen || reduced ? ratio : 0 }} transition={reduced ? { duration: 0 } : { type: 'spring', visualDuration: duration.considered * 1.8, bounce: 0 }} />
    </div>
  )
}

/** The upgrade nudge for the moment someone hits a limit: usage, price with a billing toggle, what the next plan unlocks, then success. */
export function LimitUpsell({
  used = 50, limit = 50, unit = 'exports', resetsOn = 'Nov 1', plan = defaultPlan, interval, defaultInterval = 'yearly', onIntervalChange, onUpgrade, onUpgraded, onDismiss, onContinue, title, description, className,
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
  useEffect(() => () => { ctl.current?.abort(); window.clearTimeout(timer.current) }, [])

  const currency = plan.currency ?? 'USD'
  const sym = symbol(currency)
  const perMonth = plan.price[current]
  const amount = current === 'yearly' ? plan.price.yearly * 12 : plan.price.monthly
  const saving = Math.round((1 - plan.price.yearly / plan.price.monthly) * 100)
  const left = Math.max(0, limit - used)
  const atLimit = left === 0
  const selection: UpgradeSelection = { plan: plan.name, interval: current, amount, currency }

  const choose = (next: UpgradeInterval) => {
    if (interval === undefined) setInner(next)
    onIntervalChange?.(next)
  }
  const onToggleKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const next: UpgradeInterval = current === 'monthly' ? 'yearly' : 'monthly'
    choose(next)
    document.getElementById(`${uid}-${next}`)?.focus()
  }

  const upgrade = async () => {
    if (busy) return
    ctl.current?.abort()
    const c = new AbortController()
    ctl.current = c
    setBusy(true)
    setError(null)
    setLive(`Upgrading to ${plan.name}${onUpgrade ? '' : '. Simulated, nothing was charged.'}`)
    try {
      if (onUpgrade) await onUpgrade(selection, c.signal)
      else await new Promise<void>((resolve, reject) => {
        timer.current = window.setTimeout(resolve, reduced ? 300 : 1100)
        c.signal.addEventListener('abort', () => { window.clearTimeout(timer.current); reject(new DOMException('Aborted', 'AbortError')) }, { once: true })
      })
      if (c.signal.aborted) return
      setBusy(false)
      setView('done')
      setLive(`You're on ${plan.name}. Your new limit is ${fmt(plan.limit)} ${unit}.${onUpgrade ? '' : ' Simulated, nothing was charged.'}`)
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
    animate: { opacity: view === key ? 1 : 0, y: view === key ? 0 : reduced ? 0 : 4 },
    transition: reduced ? { duration: 0 } : { duration: duration.standard, ease: [...easing.enter] as [number, number, number, number] },
  })
  const heading = `${uid}-h`
  const usageLabel = `${used} of ${limit} ${unit} used`

  return (
    <div className={s.shell}>
      <section className={cx(s.card, className)} aria-labelledby={heading}>
        <div className={s.stack}>
          <motion.div {...panel('offer')}>
            <div className={s.titleBlock}>
              <h3 id={heading} className={s.title}>{title ?? (atLimit ? `You've used all ${limit} ${unit}` : `${left} ${unit} left`)}</h3>
              <p className={s.desc}>{description ?? `Free ${unit} reset ${resetsOn}.`}</p>
            </div>
            <div className={s.usage}>
              <span className={s.badge} data-tone={atLimit ? 'warning' : 'neutral'}>
                {atLimit && <CircleAlert size={13} aria-hidden="true" />}
                {atLimit ? 'Limit reached' : `${fmt(left)} ${unit} left`}
              </span>
              <span className={s.count}>{used} of {limit}</span>
            </div>
            <UsageMeter value={used} max={limit} label={usageLabel} />
            <hr className={s.rule} />
            <div className={s.pricing}>
              <div>
                <div className={s.price}>
                  <RollingPrice value={perMonth} prefix={sym} reduced={reduced} />
                  <span className={s.per}>/ month</span>
                </div>
                <p className={s.billed}><Fade id={current}>{current === 'yearly' ? `${sym}${fmt(amount)} billed yearly.` : 'Billed monthly.'}</Fade></p>
              </div>
              <div className={s.toggle} role="radiogroup" aria-label="Billing interval">
                {(['monthly', 'yearly'] as const).map((value) => (
                  <button key={value} id={`${uid}-${value}`} type="button" role="radio" aria-checked={current === value} tabIndex={current === value ? 0 : -1} className={s.opt} onClick={() => choose(value)} onKeyDown={onToggleKey}>
                    {current === value && <motion.span layoutId={`${uid}-thumb`} className={s.thumb} transition={reduced ? { duration: 0 } : transitions.layout} aria-hidden="true" />}
                    <span style={{ position: 'relative' }}>{value === 'monthly' ? 'Monthly' : 'Yearly'}</span>
                    {value === 'yearly' && saving > 0 && <span className={s.save} style={{ position: 'relative' }}>{`\u2212${saving}%`}</span>}
                  </button>
                ))}
              </div>
            </div>
            {error && <p className={s.errorLine} role="alert"><CircleAlert size={14} aria-hidden="true" />{error}</p>}
            <ul className={s.features}>
              {plan.features.map((f) => <li key={f.id}><span className={s.tick}><Check size={15} aria-hidden="true" /></span>{f.label}</li>)}
            </ul>
            <div className={s.actions}>
              <Button variant="secondary" size="lg" onClick={() => { setView('later'); setLive(`Okay. Your ${unit} reset ${resetsOn}.`); onDismiss?.() }}>Maybe later</Button>
              <Button size="lg" aria-busy={busy} loading={busy} onClick={() => void upgrade()}>{error ? 'Try again' : `Upgrade to ${plan.name}`}</Button>
            </div>
          </motion.div>

          <motion.div {...panel('done')}>
            <div className={s.titleBlock}>
              <h3 className={s.title}>{`You're on ${plan.name}`}</h3>
              <p className={s.desc}>Your new limits are active.</p>
            </div>
            <div className={s.usage}>
              <span className={s.badge} data-tone="neutral">{`${fmt(plan.limit - used)} ${unit} left`}</span>
              <span className={s.count}>{used} of {fmt(plan.limit)}</span>
            </div>
            <UsageMeter value={view === 'done' ? used : limit} max={view === 'done' ? plan.limit : limit} label={`${used} of ${fmt(plan.limit)} ${unit} used`} />
            <hr className={s.rule} />
            <ul className={s.limits}>{plan.limits.map((l) => <li key={l.label}><span>{l.label}</span><span>{l.value}</span></li>)}</ul>
            <div className={s.actions}>
              <Button size="lg" className={s.grow} onClick={() => { if (onContinue) onContinue(); else { setView('offer'); setError(null) } }}>Continue</Button>
            </div>
          </motion.div>

          <motion.div {...panel('later')}>
            <div className={s.titleBlock}>
              <h3 className={s.title}>No problem</h3>
              <p className={s.desc}>{`Your ${unit} reset ${resetsOn}. You can upgrade any time from billing.`}</p>
            </div>
            <div className={s.actions}>
              <Button variant="secondary" size="lg" className={s.grow} onClick={() => setView('offer')}>{`See ${plan.name} again`}</Button>
            </div>
          </motion.div>
        </div>
        <div className={s.sr} role="status" aria-live="polite">{live}</div>
      </section>
    </div>
  )
}

export { LimitUpsell as UpgradePrompt }
