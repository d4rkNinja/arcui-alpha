'use client'
import { Check } from 'lucide-react'
import { LayoutGroup, motion } from 'motion/react'
import { useId, useState } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Badge } from '../../components/data-display/badge/badge'
import { BillingToggle } from '../../components/inputs/billing-toggle/billing-toggle'
import { Slider } from '../../components/inputs/slider/slider'
import { Collapse, InlineCounter, Mark } from '../../components/kit/kit'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { money } from '../../utilities/cx'
import s from './pricing-calculator.module.css'

export interface PricingPlan {
  /** Stable id. */
  id: string
  /** Plan name. */
  name: string
  /** Monthly price per seat when billed monthly. Zero shows as free. */
  perSeat: number
  /** Largest team the plan covers. */
  maxSeats: number
  /** Inclusions listed on the plan card. */
  features: string[]
}

export interface PricingCalculatorProps {
  /** Plans from smallest to largest. */
  plans?: PricingPlan[]
  /** Starting number of seats. */
  initialSeats?: number
  /** Smallest and largest seat count on the slider. */
  seatRange?: [number, number]
  /** Share taken off monthly prices when billed yearly, from 0 to 1. */
  yearlyDiscount?: number
  /** Starting billing period. */
  initialBilling?: 'monthly' | 'yearly'
  /** Id of the plan selected at the start. */
  initialPlan?: string
  /** Called when a trial is started. Resolve to show success, reject to show an error. Without it the start is simulated. */
  onStart?: (planId: string, seats: number, billing: 'monthly' | 'yearly') => void | Promise<void>
}

const samplePlans: PricingPlan[] = [
  { id: 'starter', name: 'Starter', perSeat: 0, maxSeats: 5, features: ['3 projects', '1 GB of file storage', 'Community support'] },
  { id: 'team', name: 'Team', perSeat: 15, maxSeats: 30, features: ['Unlimited projects', '250 GB of file storage', 'Single sign-on', 'Email support'] },
  { id: 'business', name: 'Business', perSeat: 30, maxSeats: 200, features: ['Everything in Team', 'Audit log export', 'Custom roles', 'Priority support'] },
]

/** A seat slider and billing toggle drive the plan cards: prices roll, the recommended badge moves to the best fit and the total follows. Starting a trial is simulated. */
export function PricingCalculator({ plans = samplePlans, initialSeats = 14, seatRange = [1, 60], yearlyDiscount = 0.2, initialBilling = 'yearly', initialPlan = 'team', onStart }: PricingCalculatorProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const [seats, setSeats] = useState(initialSeats)
  const [billing, setBilling] = useState<'monthly' | 'yearly'>(initialBilling)
  const [chosen, setChosen] = useState(initialPlan)
  const [trial, setTrial] = useState<{ id: string; status: ButtonStatus } | null>(null)
  const yearly = billing === 'yearly'
  const best = plans.find((p) => seats <= p.maxSeats) ?? plans[plans.length - 1]
  const picked = plans.find((p) => p.id === chosen)
  const active = picked && seats <= picked.maxSeats ? picked : best
  const rate = (p: PricingPlan) => Math.round(p.perSeat * (yearly ? 1 - yearlyDiscount : 1) * 100) / 100
  const periodTotal = (p: PricingPlan) => Math.round(rate(p) * seats * (yearly ? 12 : 1) * 100) / 100
  const saved = Math.round((active.perSeat - rate(active)) * seats * 12)
  const status = trial?.id === active.id ? trial.status : 'idle'
  const percent = Math.round(yearlyDiscount * 100)

  const start = async () => {
    if (status === 'loading' || status === 'success') return
    const id = active.id
    setTrial({ id, status: 'loading' })
    try {
      await Promise.all([onStart?.(id, seats, billing), new Promise<void>((resolve) => later(resolve, 900))])
      setTrial({ id, status: 'success' })
    } catch {
      setTrial({ id, status: 'error' })
    }
  }

  return (
    <section className={s.root} aria-labelledby={`${uid}-title`}>
      <header className={s.head}>
        <div>
          <h3 id={`${uid}-title`} className={s.title}>Plans</h3>
          <p className={s.muted}>Sample pricing. Set your team size to see the total.</p>
        </div>
        <BillingToggle value={billing} onValueChange={(v) => setBilling(v as 'monthly' | 'yearly')} options={[{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly', badge: `Save ${percent}%` }]} />
      </header>

      <Slider label="Seats" size="lg" min={seatRange[0]} max={seatRange[1]} value={seats} onValueChange={setSeats} />

      <LayoutGroup id={uid}>
        <div className={s.plans}>
          <ElasticIndicator selector="[data-selected]" className={s.mark} />
          {plans.map((p) => {
            const selected = p.id === active.id
            const fits = seats <= p.maxSeats
            return (
              <article key={p.id} className={s.plan} data-selected={selected ? '' : undefined} data-off={fits ? undefined : ''} aria-labelledby={`${uid}-${p.id}`}>
                <div className={s.planHead}>
                  <h4 id={`${uid}-${p.id}`} className={s.planName}>{p.name}</h4>
                  {/* reuse-ok: a label that travels to the recommended plan, not a selection marker */}
                  {best.id === p.id && <motion.span className={s.flag} layoutId="recommended" transition={reduced ? transitions.instant : transitions.layout}><Badge tone="success">Recommended</Badge></motion.span>}
                </div>
                <p className={s.priceLine}>
                  <span className={s.price}><InlineCounter value={rate(p)} prefix="$" decimals={rate(p) % 1 ? 2 : 0} /></span>
                  <span className={s.muted}>per seat a month</span>
                </p>
                <p className={s.muted}>{!fits ? `Up to ${p.maxSeats} seats` : p.perSeat === 0 ? `Free for up to ${p.maxSeats} seats` : `${money(periodTotal(p))} billed ${billing} for ${seats}`}</p>
                {fits ? (
                  <Button className={s.choose} variant={selected ? 'soft' : 'secondary'} aria-pressed={selected} aria-describedby={`${uid}-${p.id}`} onClick={() => setChosen(p.id)}>
                    {selected && <Check size={iconSize.sm} aria-hidden="true" />}{selected ? 'Selected' : `Choose ${p.name}`}
                  </Button>
                ) : (
                  <Button className={s.choose} variant="secondary" aria-describedby={`${uid}-${p.id}`} onClick={() => { setSeats(p.maxSeats); setChosen(p.id) }}>Use {p.maxSeats} seats</Button>
                )}
                <ul className={s.features} aria-label={`${p.name} includes`}>
                  {p.features.map((f) => <li key={f}><Check size={iconSize.sm} aria-hidden="true" />{f}</li>)}
                </ul>
              </article>
            )
          })}
        </div>
      </LayoutGroup>

      <footer className={s.foot}>
        <div className={s.sum}>
          <p className={s.muted}>{active.name}, {seats} {seats === 1 ? 'seat' : 'seats'}</p>
          <p className={s.totalLine}>
            <AnimatedCounter value={periodTotal(active)} prefix="$" decimals={periodTotal(active) % 1 ? 2 : 0} size="lg" />
            <span className={s.muted}>per {yearly ? 'year' : 'month'}</span>
          </p>
          {yearly && saved > 0 && <p className={s.saved}>You save {money(saved)} a year</p>}
        </div>
        <Button className={s.cta} size="lg" status={status} successLabel="Trial started" errorLabel="Try again" onClick={() => void start()}>Start {active.name} trial</Button>
      </footer>
      <div role="status">
        <Collapse open={status === 'success' || status === 'error'}>
          <p className={s.outcome} data-error={status === 'error' || undefined}>
            <Mark ok={status !== 'error'} size="var(--icon-md)" />
            <span>{status === 'error' ? 'The trial did not start. Try again.' : onStart ? `${active.name} trial started for ${seats} ${seats === 1 ? 'seat' : 'seats'}.` : `${active.name} trial for ${seats} ${seats === 1 ? 'seat' : 'seats'} simulated. No account was created.`}</span>
          </p>
        </Collapse>
      </div>
    </section>
  )
}

export default PricingCalculator
