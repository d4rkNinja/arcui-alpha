'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { money } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Slider } from '../../components/inputs/slider/slider'
import s from './pricing-calculator.module.css'

export interface PricingPlan {
  /** Stable id. */
  id: string
  /** Plan name. */
  name: string
  /** Monthly price per seat when billed monthly. Zero shows Free. */
  perSeat: number
  /** Largest team the plan covers. */
  maxSeats: number
  /** Features shown while the plan is selected. */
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
}

const samplePlans: PricingPlan[] = [
  { id: 'starter', name: 'Starter', perSeat: 0, maxSeats: 10, features: ['Three shared notebooks', '5 GB storage', 'Email support'] },
  { id: 'team', name: 'Team', perSeat: 20, maxSeats: 100, features: ['Everything in Starter', '400 GB shared storage', 'Google and Microsoft sign-in', 'Guided onboarding session'] },
  { id: 'business', name: 'Business', perSeat: 35, maxSeats: 1000, features: ['Everything in Team', 'SAML single sign-on', 'Audit log and exports', 'Priority support'] },
]

/** A seat slider and billing switch drive every plan price. The best fit is recommended and the selection, totals and savings move with it. Trial start is simulated. */
export function PricingCalculator({ plans = samplePlans, initialSeats = 20, seatRange = [1, 36], yearlyDiscount = 0.2, initialBilling = 'yearly', initialPlan = 'team' }: PricingCalculatorProps) {
  const reduced = useReducedMotion()
  const [seats, setSeats] = useState(initialSeats)
  const [billing, setBilling] = useState<'monthly' | 'yearly'>(initialBilling)
  const [chosen, setChosen] = useState(initialPlan)
  const [started, setStarted] = useState('')
  const yearly = billing === 'yearly'
  const best = (plans.find((p) => seats <= p.maxSeats) ?? plans[plans.length - 1]).id
  const fits = (p: PricingPlan) => seats <= p.maxSeats
  const selectedPlan = plans.find((p) => p.id === chosen)
  const activeId = selectedPlan && fits(selectedPlan) ? selectedPlan.id : best
  const active = plans.find((p) => p.id === activeId) ?? plans[0]
  const rate = (p: PricingPlan) => Math.round(p.perSeat * (yearly ? 1 - yearlyDiscount : 1) * 100) / 100
  const periodTotal = (p: PricingPlan) => rate(p) * seats * (yearly ? 12 : 1)
  const saved = active.perSeat * seats * 12 - rate(active) * seats * 12
  const trial = started === active.id

  return (
    <div className={s.root}>
      <div className={s.controls}>
        <div className={s.seats}>
          <Slider label="Seats" showValue min={seatRange[0]} max={seatRange[1]} value={seats} onValueChange={setSeats} />
        </div>
        <SegmentedControl
          label="Billing period"
          value={billing}
          onValueChange={(v) => setBilling(v as 'monthly' | 'yearly')}
          options={[
            { value: 'monthly', label: 'Monthly' },
            { value: 'yearly', label: 'Yearly', accessory: <span className={s.save}>Save {Math.round(yearlyDiscount * 100)}%</span> },
          ]}
        />
      </div>

      <LayoutGroup>
        <div className={s.plans}>
          {plans.map((p) => {
            const selected = p.id === activeId
            const free = p.perSeat === 0
            const fit = fits(p)
            return (
              <article key={p.id} className={s.plan} data-selected={selected ? '' : undefined} aria-label={`${p.name} plan`}>
                {selected && <motion.span layoutId="plan-ring" className={s.ring} aria-hidden="true" transition={reduced ? { duration: 0 } : transitions.layout} />}
                <header className={s.planHead}>
                  <h3 className={s.planName}>{p.name}</h3>
                  {best === p.id && <motion.span layoutId="plan-badge" className={s.badge} transition={reduced ? { duration: 0 } : transitions.layout}>Recommended</motion.span>}
                </header>
                {free ? (
                  <p className={s.cap}>Up to {p.maxSeats} seats</p>
                ) : (
                  <div className={s.priceBlock}>
                    <div className={s.priceRow}>
                      <span className={s.price}><AnimatedCounter value={rate(p)} prefix="$" decimals={Number.isInteger(rate(p)) ? 0 : 2} /></span>
                      <span className={s.per}>per seat<br />per month</span>
                    </div>
                    <p className={s.billed} aria-live="polite">
                      <strong className={s.billedTotal}><InlineCounter value={periodTotal(p)} prefix="$" /></strong>
                      <span>billed {yearly ? 'yearly' : 'monthly'} for {seats} seats</span>
                    </p>
                  </div>
                )}
                {fit ? (
                  <button type="button" className={s.choose} data-selected={selected ? '' : undefined} aria-pressed={selected} onClick={() => setChosen(p.id)}>
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span key={selected ? 'on' : 'off'} className={s.chooseLabel} {...fade}>
                        {selected && <Check size={14} aria-hidden="true" />}
                        {selected ? 'Selected' : `Choose ${p.name}`}
                      </motion.span>
                    </AnimatePresence>
                  </button>
                ) : (
                  <button type="button" className={s.choose} onClick={() => { setSeats(p.maxSeats); setChosen(p.id) }}>Use {p.maxSeats} seats</button>
                )}
                <AnimatePresence initial={false}>
                  {selected && (
                    <motion.div className={s.featureWrap} {...(reduced ? fade : collapse)}>
                      <ul className={s.features}>
                        {p.features.map((f) => <li key={f}><Check size={14} aria-hidden="true" />{f}</li>)}
                      </ul>
                    </motion.div>
                  )}
                </AnimatePresence>
              </article>
            )
          })}
        </div>
      </LayoutGroup>

      <footer className={s.summary}>
        <div className={s.summaryText}>
          <span className={s.summaryPlan}>{active.name}, {seats} seats</span>
          <span className={s.summaryTotal}>
            <AnimatedCounter value={periodTotal(active)} prefix="$" />
            <span className={s.per}>per {yearly ? 'year' : 'month'}</span>
          </span>
        </div>
        <AnimatePresence initial={false}>
          {yearly && saved > 0 && (
            <motion.p className={s.saved} role="status" {...fade}>
              <Check size={14} aria-hidden="true" />You save {money(saved)} a year
            </motion.p>
          )}
        </AnimatePresence>
        <Button className={s.cta} aria-live="polite" onClick={() => setStarted(trial ? '' : active.id)}>
          {trial ? `${active.name} trial started` : `Start ${active.name} trial`}
        </Button>
      </footer>
    </div>
  )
}

export default PricingCalculator
