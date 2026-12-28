'use client'
import { AnimatePresence, motion, useInView } from 'motion/react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, CircleAlert } from 'lucide-react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { combArt } from './limit-upsell-art'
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
  /** What is counted, plural, such as hive checks or swarm reports. */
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
  name: 'Apiary',
  price: { monthly: 12, yearly: 9 },
  currency: 'GBP',
  limit: 400,
  features: [
    { id: 'checks', label: '400 hive checks a season' },
    { id: 'map', label: 'Shared swarm map for your district' },
    { id: 'alerts', label: 'Disease alerts from the regional inspector' },
  ],
  limits: [
    { label: 'Hive checks', value: '400 a season' },
    { label: 'Swarm map', value: 'Whole district' },
    { label: 'Disease alerts', value: 'Regional inspector' },
  ],
}

const symbol = (currency: string) => (currency === 'USD' ? '$' : currency === 'EUR' ? '\u20ac' : currency === 'GBP' ? '\u00a3' : `${currency} `)
const fmt = (n: number) => n.toLocaleString('en-GB')

/** One digit that rolls to its value on the roll spring. */
function Digit({ value, reduced }: { value: number; reduced: boolean }) {
  return (
    <span className={s.digit}>
      <motion.span className={s.col} initial={false} animate={{ y: `${-value * 10}%` }} transition={reduced ? transitions.instant : transitions.number}>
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
        <motion.span key={id} className={s.cellIn} initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Upright usage gauge that fills from the bottom once when it scrolls into view, then settles to a new value. Moves with transform only. */
function UsageGauge({ value, max, label }: { value: number; max: number; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const seen = useInView(ref, { once: true, amount: 0.5 })
  const reduced = useReducedMotion()
  const ratio = Math.max(0, Math.min(1, max ? value / max : 0))
  return (
    <div ref={ref} className={s.meter} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={label}>
      <motion.div className={s.fill} initial={{ scaleY: reduced ? ratio : 0 }} animate={{ scaleY: seen || reduced ? ratio : 0 }} transition={reduced ? transitions.instant : { type: 'spring', visualDuration: duration.considered * 1.8, bounce: 0 }} />
    </div>
  )
}

function CombMark() {
  return (
    <svg className={s.mark} viewBox={combArt.viewBox} width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
      <path d={combArt.cell} />
      {combArt.walls.map((d) => <path key={d} d={d} />)}
    </svg>
  )
}

/** The upgrade prompt for the moment a member runs out of free hive checks: usage gauge in a margin column, a two row billing choice, what the next plan adds, then success. */
export function LimitUpsell({
  used = 40, limit = 40, unit = 'hive checks', resetsOn = '1 March', plan = defaultPlan, interval, defaultInterval = 'yearly', onIntervalChange, onUpgrade, onUpgraded, onDismiss, onContinue, title, description, className,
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

  const currency = plan.currency ?? 'GBP'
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
  const onRowKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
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
    setLive(`Upgrading to ${plan.name}${onUpgrade ? '' : '. Simulated, nobody was charged.'}`)
    try {
      if (onUpgrade) await onUpgrade(selection, c.signal)
      else await new Promise<void>((resolve, reject) => {
        timer.current = window.setTimeout(resolve, reduced ? 300 : 1100)
        c.signal.addEventListener('abort', () => { window.clearTimeout(timer.current); reject(new DOMException('Aborted', 'AbortError')) }, { once: true })
      })
      if (c.signal.aborted) return
      setBusy(false)
      setView('done')
      setLive(`${plan.name} is active. You can now log ${fmt(plan.limit)} ${unit}.${onUpgrade ? '' : ' Simulated, nobody was charged.'}`)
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
    transition: reduced ? transitions.instant : transitions.enter,
  })
  const heading = `${uid}-h`
  const usageLabel = `${used} of ${limit} ${unit} used`
  const billing: Array<{ value: UpgradeInterval; name: string; note: string; price: number }> = [
    { value: 'monthly', name: 'Pay monthly', note: 'Cancel whenever you like', price: plan.price.monthly },
    { value: 'yearly', name: 'Pay yearly', note: saving > 0 ? `${sym}${fmt(plan.price.yearly * 12)} once a year, ${saving}% less` : `${sym}${fmt(plan.price.yearly * 12)} once a year`, price: plan.price.yearly },
  ]

  return (
    <section data-house="" className={cx(s.card, className)} aria-labelledby={heading}>
      <div className={s.stack}>
        <motion.div {...panel('offer')}>
          <header className={s.head}>
            <CombMark />
            <h3 id={heading} className={s.title}>{title ?? (atLimit ? `All ${limit} ${unit} used` : `${left} ${unit} left`)}</h3>
            <Button variant="ghost" size="sm" onClick={() => { setView('later'); setLive(`Okay. Your ${unit} reset on ${resetsOn}.`); onDismiss?.() }}>Not now</Button>
          </header>
          <div className={s.body}>
            <div className={s.gauge}>
              <UsageGauge value={used} max={limit} label={usageLabel} />
              <div className={s.gaugeText}>
                <div className={s.gaugeMeta}>
                  <span>Season allowance</span>
                  <small>Resets {resetsOn}</small>
                </div>
                <div className={s.gaugeNumbers}>
                  <span className={s.big}>{used}</span>
                  <span className={s.small}>of {limit}</span>
                  <span className={s.badge} data-tone={atLimit ? 'warning' : 'neutral'}>
                    {atLimit && <CircleAlert size={iconSize.sm} aria-hidden="true" />}
                    {atLimit ? 'Allowance spent' : `${fmt(left)} left`}
                  </span>
                </div>
              </div>
            </div>
            <div className={s.offer}>
              <p className={s.desc}>{description ?? `Free membership resets on ${resetsOn}.`}</p>
              <div className={s.choices} role="radiogroup" aria-label="Payment schedule">
                {billing.map((b) => (
                  <button key={b.value} id={`${uid}-${b.value}`} type="button" role="radio" aria-checked={current === b.value} tabIndex={current === b.value ? 0 : -1} className={s.choice} onClick={() => choose(b.value)} onKeyDown={onRowKey}>
                    <span className={s.radio} aria-hidden="true">
                      {current === b.value && <motion.span layoutId={`${uid}-dot`} className={s.dot} transition={reduced ? transitions.instant : transitions.layout} />}
                    </span>
                    <span className={s.choiceText}>
                      <span className={s.choiceName}>{b.name}</span>
                      <span className={s.choiceNote}>{b.note}</span>
                    </span>
                    <span className={s.choicePrice}>{`${sym}${b.price} a month`}</span>
                  </button>
                ))}
              </div>
              <ul className={s.features}>
                {plan.features.map((f) => <li key={f.id}><span className={s.tick}><Check size={iconSize.md} aria-hidden="true" /></span>{f.label}</li>)}
              </ul>
              {error && <p className={s.errorLine} role="alert"><CircleAlert size={iconSize.sm} aria-hidden="true" />{error}</p>}
              <div className={s.summary}>
                <div>
                  <div className={s.price}>
                    <RollingPrice value={perMonth} prefix={sym} reduced={reduced} />
                    <span className={s.per}>a month</span>
                  </div>
                  <p className={s.billed}><Fade id={current}>{current === 'yearly' ? `${sym}${fmt(amount)} billed yearly.` : 'Billed monthly.'}</Fade></p>
                </div>
                <Button size="lg" aria-busy={busy} loading={busy} onClick={() => void upgrade()}>{error ? 'Try again' : `Upgrade to ${plan.name}`}</Button>
              </div>
            </div>
          </div>
        </motion.div>

        <motion.div {...panel('done')}>
          <header className={s.head}>
            <CombMark />
            <h3 className={s.title}>{`${plan.name} is active`}</h3>
          </header>
          <div className={s.body}>
            <div className={s.gauge}>
              <UsageGauge value={view === 'done' ? used : limit} max={view === 'done' ? plan.limit : limit} label={`${used} of ${fmt(plan.limit)} ${unit} used`} />
              <div className={s.gaugeText}>
                <div className={s.gaugeMeta}>
                  <span>Plan allowance</span>
                  <small>{plan.name}</small>
                </div>
                <div className={s.gaugeNumbers}>
                  <span className={s.big}>{used}</span>
                  <span className={s.small}>of {fmt(plan.limit)}</span>
                  <span className={s.badge} data-tone="neutral">{`${fmt(plan.limit - used)} left`}</span>
                </div>
              </div>
            </div>
            <div className={s.offer}>
              <p className={s.desc}>Your new allowance is ready to use.</p>
              <ul className={s.limits}>{plan.limits.map((l) => <li key={l.label}><span>{l.label}</span><span>{l.value}</span></li>)}</ul>
              <div className={s.summary}>
                <Button size="lg" className={s.grow} onClick={() => { if (onContinue) onContinue(); else { setView('offer'); setError(null) } }}>Continue</Button>
              </div>
            </div>
          </div>
        </motion.div>

        <motion.div {...panel('later')}>
          <header className={s.head}>
            <CombMark />
            <h3 className={s.title}>No problem</h3>
          </header>
          <div className={s.offerOnly}>
            <p className={s.desc}>{`Your ${unit} reset on ${resetsOn}. You can upgrade any time from your membership page.`}</p>
            <Button variant="secondary" size="lg" className={s.grow} onClick={() => setView('offer')}>{`See ${plan.name} again`}</Button>
          </div>
        </motion.div>
      </div>
      <div className={s.sr} role="status" aria-live="polite">{live}</div>
    </section>
  )
}

export { LimitUpsell as UpgradePrompt }

/** A membership settings page with the limit prompt as its main content. The upgrade is simulated unless a real handler is supplied. */
export function LimitUpsellDemo() {
  return (
    <section className={s.demo} data-house aria-label="Membership settings">
      <header className={s.demoHead}>
        <div className={s.demoTitle}>
          <h3>Membership</h3>
          <p>Sample account. No payment is taken.</p>
        </div>
        <span className={s.demoChip}>Free plan</span>
      </header>
      <div className={s.demoBody}>
        <nav className={s.demoNav} aria-label="Settings sections">
          <span aria-current="page">Membership</span>
          <span>Apiaries</span>
          <span>Club seats</span>
          <span>Billing</span>
        </nav>
        <div className={s.demoContent}>
          <LimitUpsell />
        </div>
      </div>
    </section>
  )
}
