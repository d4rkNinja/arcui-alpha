'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Check } from 'lucide-react'
import { useId, useState } from 'react'
import { fade, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { money } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Slider } from '../../components/inputs/slider/slider'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { puppetArt, type PuppetKind } from './pricing-calculator-art'
import s from './pricing-calculator.module.css'

export interface PricingPlan {
  /** Stable id. */
  id: string
  /** Pass name. */
  name: string
  /** Monthly price per seat when billed monthly. Zero shows Free. */
  perSeat: number
  /** Largest crew the pass covers. */
  maxSeats: number
  /** Inclusions listed while the pass is selected. */
  features: string[]
}

export interface PricingCalculatorProps {
  /** Passes from smallest to largest. */
  plans?: PricingPlan[]
  /** Starting number of seats. */
  initialSeats?: number
  /** Smallest and largest seat count on the slider. */
  seatRange?: [number, number]
  /** Share taken off monthly prices when billed yearly, from 0 to 1. */
  yearlyDiscount?: number
  /** Starting billing period. */
  initialBilling?: 'monthly' | 'yearly'
  /** Id of the pass selected at the start. */
  initialPlan?: string
}

const samplePlans: PricingPlan[] = [
  { id: 'starter', name: 'Mitten', perSeat: 0, maxSeats: 5, features: ['A shared rack of hand puppets', '3 GB for rehearsal clips', 'Questions answered by email'] },
  { id: 'team', name: 'Marionette', perSeat: 15, maxSeats: 30, features: ['All that Mitten covers', '250 GB for rehearsal clips', 'Sewing room booking sheet', 'A tuning visit from a stage hand each quarter'] },
  { id: 'business', name: 'Proscenium', perSeat: 29, maxSeats: 300, features: ['All that Marionette covers', 'Crate tracking on tour', 'Prop audit with a yearly export', 'A reply on the same working day'] },
]

const KINDS: PuppetKind[] = ['hand', 'strings', 'stage']

/** A crew size slider and a payment switch drive the price of every workshop pass. Passes are a radio list with a fit gauge on each row, the best fit is flagged, and what the chosen pass covers sits below the list while the running total and the yearly saving follow. Starting a trial is simulated. */
export function PricingCalculator({ plans = samplePlans, initialSeats = 14, seatRange = [1, 48], yearlyDiscount = 0.18, initialBilling = 'yearly', initialPlan = 'team' }: PricingCalculatorProps) {
  const reduced = useReducedMotion()
  const uid = useId()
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
  const spring = reduced ? transitions.instant : transitions.layout

  return (
    <section className={s.root} data-house="" aria-label="Workshop passes">
      <div className={s.panel}>
        <header className={s.head}>
          <h3 className={s.title}>Workshop passes</h3>
          <SegmentedControl
            label="Payment rhythm"
            value={billing}
            onValueChange={(v) => setBilling(v as 'monthly' | 'yearly')}
            options={[
              { value: 'monthly', label: 'Monthly' },
              { value: 'yearly', label: 'Yearly', accessory: <span className={s.save}>{Math.round(yearlyDiscount * 100)}% less</span> },
            ]}
          />
        </header>

        <div className={s.body}>
          <div className={s.main}>
            <LayoutGroup id={uid}>
              <div className={s.ledger} role="radiogroup" aria-label="Passes">
                {plans.map((p, index) => {
                  const selected = p.id === activeId
                  const free = p.perSeat === 0
                  const fit = fits(p)
                  const share = Math.min(1, seats / p.maxSeats)
                  return (
                    <div key={p.id} className={s.row} data-selected={selected ? '' : undefined} data-off={fit ? undefined : ''}>
                      <label className={s.pick}>
                        {/* reuse-ok: the whole row, with its art, gauge and price, is one radio hit area; RadioCards cannot lay that out */}
                        <input
                          className={s.radio}
                          type="radio"
                          name={`${uid}-pass`}
                          checked={selected}
                          disabled={!fit}
                          onChange={() => setChosen(p.id)}
                        />
                        <span className={s.dot} aria-hidden="true">{selected && <Check size={iconSize.xs} />}</span>
                        <img className={s.art} src={puppetArt(KINDS[index % KINDS.length])} alt="" width={32} height={32} />
                        <span className={s.ident}>
                          <span className={s.planName}>{p.name}</span>
                          {/* reuse-ok: a text badge that follows the recommended pass, not a selection marker */}
                          {best === p.id && <motion.span layoutId="pass-flag" className={s.badge} transition={spring}>Best fit</motion.span>}
                        </span>
                        <span className={s.total}>
                          {free ? 'No charge' : <><InlineCounter value={periodTotal(p)} prefix="$" /><span className={s.per}> a {yearly ? 'year' : 'month'}</span></>}
                        </span>
                        <span className={s.gauge} aria-hidden="true">
                          <motion.span className={s.gaugeFill} data-over={fit ? undefined : ''} initial={false} animate={{ scaleX: share }} transition={reduced ? transitions.instant : transitions.spring} />
                        </span>
                        <span className={s.gaugeText}>{fit ? `${seats} of ${p.maxSeats} places used` : `Crew is ${seats - p.maxSeats} over this pass`}</span>
                        <span className={s.unit}>{free ? 'Free for small crews' : `$${Number.isInteger(rate(p)) ? rate(p) : rate(p).toFixed(2)} a head, each month`}</span>
                      </label>
                      {!fit && <Button variant="soft" size="xs" className={s.trim} onClick={() => { setSeats(p.maxSeats); setChosen(p.id) }}>Trim crew to {p.maxSeats}</Button>}
                    </div>
                  )
                })}
                <GlideHighlight selector="[data-selected]" className={s.mark} />
              </div>
            </LayoutGroup>

            <section className={s.covers} aria-labelledby={`${uid}-covers`}>
              <h4 id={`${uid}-covers`} className={s.coversHead}>Included with {active.name}</h4>
              <AnimatePresence mode="wait" initial={false}>
                <motion.ul key={active.id} className={s.features} aria-label={`${active.name} inclusions`} {...fade}>
                  {active.features.map((f) => <li key={f}><Check size={iconSize.sm} aria-hidden="true" />{f}</li>)}
                </motion.ul>
              </AnimatePresence>
            </section>
          </div>

          <aside className={s.margin} aria-label="Crew size and running total">
            <div className={s.seats}>
              <Slider label="Crew size" showValue min={seatRange[0]} max={seatRange[1]} value={seats} onValueChange={setSeats} />
            </div>
            <dl className={s.sum}>
              <dt className={s.summaryPlan}>{active.name}, crew of {seats}</dt>
              <dd className={s.summaryTotal}>
                <AnimatedCounter value={periodTotal(active)} prefix="$" />
                <span className={s.per}>per {yearly ? 'year' : 'month'}</span>
              </dd>
            </dl>
            <AnimatePresence initial={false}>
              {yearly && saved > 0 && (
                <motion.p className={s.saved} role="status" {...fade}>
                  <Check size={iconSize.sm} aria-hidden="true" />Yearly billing takes {money(saved)} off the year
                </motion.p>
              )}
            </AnimatePresence>
            <Button className={s.cta} aria-live="polite" onClick={() => setStarted(trial ? '' : active.id)}>
              {trial ? `${active.name} trial is running` : `Try ${active.name} for 14 days`}
            </Button>
          </aside>
        </div>
      </div>
    </section>
  )
}

export default PricingCalculator
