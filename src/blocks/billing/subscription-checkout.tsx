'use client'
import { Landmark, Lock, Wallet } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { BillingToggle } from '../../components/inputs/billing-toggle/billing-toggle'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { Input } from '../../components/inputs/input/input'
import { PromoCode, type PromoDiscount } from '../../components/inputs/promo-code/promo-code'
import { QuantityStepper } from '../../components/inputs/quantity-stepper/quantity-stepper'
import { RadioCards } from '../../components/inputs/radio-cards/radio-cards'
import { Select } from '../../components/inputs/select/select'
import { Collapse, InlineCounter, Mark } from '../../components/kit/kit'
import { transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx, money } from '../../utilities/cx'
import s from './subscription-checkout.module.css'

export type PlanId = string
export interface CheckoutPlan {
  id: PlanId
  name: string
  /** Monthly price per seat in cents, before any yearly discount. */
  seatCents: number
  blurb?: string
}
export interface CheckoutAddon {
  id: string
  name: string
  /** Flat monthly price in cents. */
  cents: number
}
export interface CheckoutCountry {
  code: string
  name: string
  /** Tax rate from 0 to 1. */
  rate: number
  taxLabel: string
  /** Postal code pattern source. */
  postal: string
  postalHint: string
}
export type CouponResult = { ok: true; code: string; percent: number } | { ok: false; message: string }
export interface CheckoutOrder {
  plan: PlanId
  seats: number
  billing: 'monthly' | 'yearly'
  addons: string[]
  coupon: string | null
  country: string
  email: string
  totalCents: number
  currency: string
}

const samplePlans: CheckoutPlan[] = [
  { id: 'starter', name: 'Starter', seatCents: 1000, blurb: 'For small teams getting set up' },
  { id: 'team', name: 'Team', seatCents: 2200, blurb: 'Shared projects and permissions' },
  { id: 'business', name: 'Business', seatCents: 4000, blurb: 'Advanced controls and longer history' },
]
const sampleAddons: CheckoutAddon[] = [
  { id: 'support', name: 'Priority support', cents: 4500 },
  { id: 'sso', name: 'Single sign-on', cents: 7500 },
  { id: 'audit', name: 'Extended audit log', cents: 2500 },
]
const sampleCountries: CheckoutCountry[] = [
  { code: 'DE', name: 'Germany', rate: 0.19, taxLabel: 'VAT 19%', postal: '^\\d{5}$', postalHint: 'Use 5 digits, like 10115.' },
  { code: 'NL', name: 'Netherlands', rate: 0.21, taxLabel: 'VAT 21%', postal: '^\\d{4} ?[A-Za-z]{2}$', postalHint: 'Use a format like 1017 AB.' },
  { code: 'IE', name: 'Ireland', rate: 0.23, taxLabel: 'VAT 23%', postal: '^[A-Za-z]\\d{2} ?[A-Za-z\\d]{4}$', postalHint: 'Use a format like H91 K3D2.' },
  { code: 'IN', name: 'India', rate: 0.18, taxLabel: 'GST 18%', postal: '^\\d{6}$', postalHint: 'Use 6 digits, like 560001.' },
  { code: 'NO', name: 'Norway', rate: 0.25, taxLabel: 'VAT 25%', postal: '^\\d{4}$', postalHint: 'Use 4 digits, like 0150.' },
]
const sampleCoupon = (code: string): CouponResult => {
  const rules: Record<string, number> = { TEAM15: 15, LAUNCH10: 10 }
  const percent = rules[code.trim().toUpperCase()]
  return percent ? { ok: true, code: code.trim().toUpperCase(), percent } : { ok: false, message: 'That code is not valid.' }
}

export interface SubscriptionCheckoutProps {
  /** Plans with a monthly price per seat in cents. */
  plans?: CheckoutPlan[]
  /** Optional add-ons with a flat monthly price in cents. */
  addons?: CheckoutAddon[]
  /** Billing countries with their tax rate and postal code pattern. */
  countries?: CheckoutCountry[]
  /** Plan selected on mount. */
  defaultPlan?: PlanId
  /** Seats on mount, from 1 to 500. */
  defaultSeats?: number
  /** Billing period on mount. */
  defaultBilling?: 'monthly' | 'yearly'
  /** Add-on ids selected on mount. */
  defaultAddons?: string[]
  /** Discount for paying yearly, from 0 to 1. */
  yearlyDiscount?: number
  /** ISO currency code used to format every amount. */
  currency?: string
  /** Checks a discount code. The sample accepts TEAM15 and LAUNCH10. */
  validateCoupon?: (code: string) => CouponResult | Promise<CouponResult>
  /** Charges the order. Throw an Error to show its message above the pay button. Without it the preview simulates payment. */
  onPay?: (order: CheckoutOrder) => void | Promise<void>
  /** Extra class on the root. */
  className?: string
}

const digits = (v: string) => v.replace(/\D/g, '')
const formatCard = (v: string) => digits(v).slice(0, 16).replace(/(.{4})(?=.)/g, '$1 ')
const formatExpiry = (v: string) => {
  const d = digits(v).slice(0, 4)
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d
}
const emailOk = (v: string) => /^\S+@\S+\.\S+$/.test(v)
const ORDER = ['email', 'name', 'country', 'address', 'city', 'postal', 'card', 'expiry', 'cvc']

/** A subscription checkout: plan, seats, add-ons, billing details and card beside a summary that recomputes as you edit, then moves to the centre and unfolds into a receipt. Payment is simulated unless onPay is given. */
export function SubscriptionCheckout({
  plans = samplePlans,
  addons = sampleAddons,
  countries = sampleCountries,
  defaultPlan = 'team',
  defaultSeats = 8,
  defaultBilling = 'yearly',
  defaultAddons = ['support'],
  yearlyDiscount = 0.2,
  currency = 'USD',
  validateCoupon = sampleCoupon,
  onPay,
  className,
}: SubscriptionCheckoutProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const receiptHeading = useRef<HTMLHeadingElement>(null)
  const later = useTimeout()
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  const [planId, setPlanId] = useState<PlanId>(defaultPlan)
  const [billing, setBilling] = useState<'monthly' | 'yearly'>(defaultBilling)
  const [seats, setSeats] = useState(Math.min(500, Math.max(1, defaultSeats)))
  const [picked, setPicked] = useState<string[]>(defaultAddons)
  const [fields, setFields] = useState({ email: 'maren@northwind.example', name: 'Maren Okafor', address: '14 Harbour Street', city: 'Galway', postal: 'H91 K3D2', card: '', expiry: '', cvc: '' })
  const [countryCode, setCountryCode] = useState(countries.find((c) => c.code === 'IE')?.code ?? countries[0].code)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [discount, setDiscount] = useState<PromoDiscount | null>(null)
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const [done, setDone] = useState(false)
  const [payError, setPayError] = useState('')
  const [method, setMethod] = useState('card')

  const plan = plans.find((p) => p.id === planId) ?? plans[0]
  const country = countries.find((c) => c.code === countryCode) ?? countries[0]
  const yearly = billing === 'yearly'
  const period = yearly ? 12 : 1
  const chosen = addons.filter((a) => picked.includes(a.id))
  const base = plan.seatCents * seats * period
  const addonBase = chosen.reduce((sum, a) => sum + a.cents, 0) * period
  const subtotal = base + addonBase
  const yearlyOff = yearly ? Math.round(subtotal * yearlyDiscount) : 0
  const couponOff = discount ? Math.round((subtotal - yearlyOff) * (discount.value / 100)) : 0
  const taxable = subtotal - yearlyOff - couponOff
  const tax = Math.round(taxable * country.rate)
  const total = taxable + tax
  const percentOff = Math.round(yearlyDiscount * 100)
  const symbol = money(0, currency, 2).replace(/[\d.,\s]/g, '')
  const show = (cents: number) => money(cents / 100, currency, 2)
  const amount = (cents: number) => <InlineCounter value={cents / 100} prefix={symbol} decimals={2} />
  const orderNo = `ORD-${6100 + seats * 11 + (total % 887)}`
  const busy = status === 'loading'

  const edit = (key: keyof typeof fields, value: string) => {
    setFields((f) => ({ ...f, [key]: value }))
    setErrors((e) => (e[key] ? { ...e, [key]: '' } : e))
    if (status === 'error') { setStatus('idle'); setPayError('') }
  }

  const validate = (how: string) => {
    const e: Record<string, string> = {}
    if (!emailOk(fields.email)) e.email = 'Enter an address that can receive the receipt.'
    if (how !== 'card') return e
    if (!fields.name.trim()) e.name = 'Enter the name on the card.'
    if (!fields.address.trim()) e.address = 'Enter the street and number.'
    if (!fields.city.trim()) e.city = 'Enter the town or city.'
    if (!new RegExp(country.postal).test(fields.postal.trim())) e.postal = country.postalHint
    if (digits(fields.card).length !== 16) e.card = 'Enter all 16 digits.'
    const month = Number(fields.expiry.slice(0, 2))
    if (!/^\d{2}\/\d{2}$/.test(fields.expiry) || month < 1 || month > 12) e.expiry = 'Use MM/YY.'
    if (digits(fields.cvc).length < 3) e.cvc = 'Enter 3 digits.'
    return e
  }

  const pay = async (how: string) => {
    if (busy) return
    setMethod(how)
    setPayError('')
    const found = validate(how)
    setErrors(found)
    const first = ORDER.find((key) => found[key])
    if (first) {
      const node = formRef.current?.elements.namedItem(first)
      if (node instanceof HTMLElement) node.focus()
      return
    }
    setStatus('loading')
    const order: CheckoutOrder = { plan: plan.id, seats, billing, addons: picked, coupon: discount?.code ?? null, country: country.code, email: fields.email, totalCents: total, currency }
    try {
      if (onPay) await onPay(order)
      else {
        await new Promise<void>((resolve) => later(resolve, 1100))
        if (how === 'card' && digits(fields.card) === '4000000000000002') throw new Error('The card was declined. Try another card.')
      }
      if (!alive.current) return
      setStatus('success')
      later(() => {
        setDone(true)
        later(() => receiptHeading.current?.focus(), 60)
      }, 600)
    } catch (error) {
      if (!alive.current) return
      setStatus('error')
      setPayError(error instanceof Error ? error.message : 'The payment did not go through. Try again.')
    }
  }

  const reset = () => {
    setDone(false)
    setStatus('idle')
    setMethod('card')
    setFields((f) => ({ ...f, card: '', expiry: '', cvc: '' }))
  }

  return (
    <div className={cx(s.root, className)} data-done={done || undefined}>
      <div className={s.layout}>
        {!done && (
          <form ref={formRef} id={`${uid}-form`} className={s.form} inert={busy || status === 'success'} noValidate aria-label="Subscription checkout" onSubmit={(event: FormEvent) => { event.preventDefault(); void pay('card') }}>
            <div className={s.group} role="group" aria-label="Express payment">
              <div className={s.express}>
                <Button type="button" variant="secondary" disabled={busy} onClick={() => void pay('Wallet')}><Wallet size={iconSize.md} aria-hidden="true" />Pay with wallet</Button>
                <Button type="button" variant="secondary" disabled={busy} onClick={() => void pay('Bank transfer')}><Landmark size={iconSize.md} aria-hidden="true" />Pay by bank</Button>
              </div>
              <p className={s.or}>Or pay by card</p>
            </div>

            <div className={s.group}>
              <div className={s.row}>
                <div><h3 className={s.heading}>Plan</h3><p className={s.muted}>Price per seat a month</p></div>
                <BillingToggle value={billing} onValueChange={(v) => setBilling(v as 'monthly' | 'yearly')} options={[{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly', badge: `Save ${percentOff}%` }]} />
              </div>
              <RadioCards
                aria-label="Plan"
                layout="list"
                value={plan.id}
                onValueChange={setPlanId}
                options={plans.map((p) => ({ value: p.id, label: p.name, description: p.blurb, meta: `${show(Math.round(p.seatCents * (yearly ? 1 - yearlyDiscount : 1)))}/seat` }))}
              />
              <div className={s.row}>
                <span>Seats</span>
                <QuantityStepper label="seats" value={seats} min={1} max={500} removable={false} onValueChange={setSeats} />
              </div>
            </div>

            <fieldset className={s.group}>
              <legend className={s.heading}>Add-ons</legend>
              {addons.map((a) => (
                <div key={a.id} className={s.addon}>
                  <Checkbox label={a.name} checked={picked.includes(a.id)} onCheckedChange={(on) => setPicked((p) => (on === true ? [...p, a.id] : p.filter((x) => x !== a.id)))} />
                  <span className={s.muted}>{show(a.cents)}/mo</span>
                </div>
              ))}
            </fieldset>

            <fieldset className={s.group}>
              <legend className={s.heading}>Billing details</legend>
              <Input label="Email" name="email" type="email" autoComplete="email" error={errors.email || undefined} value={fields.email} onChange={(e) => edit('email', e.target.value)} />
              <Input label="Name on card" name="name" autoComplete="cc-name" error={errors.name || undefined} value={fields.name} onChange={(e) => edit('name', e.target.value)} />
              <Select label="Country" name="country" autoComplete="country" value={countryCode} onValueChange={setCountryCode} options={countries.map((c) => ({ value: c.code, label: c.name }))} />
              <Input label="Street and number" name="address" autoComplete="street-address" error={errors.address || undefined} value={fields.address} onChange={(e) => edit('address', e.target.value)} />
              <div className={s.two}>
                <Input label="City" name="city" autoComplete="address-level2" error={errors.city || undefined} value={fields.city} onChange={(e) => edit('city', e.target.value)} />
                <Input label="Postal code" name="postal" autoComplete="postal-code" error={errors.postal || undefined} value={fields.postal} onChange={(e) => edit('postal', e.target.value)} />
              </div>
            </fieldset>

            <fieldset className={s.group}>
              <legend className={s.heading}>Card</legend>
              <Button type="button" size="sm" variant="ghost" className={s.sample} onClick={() => { setFields((f) => ({ ...f, card: '4242 4242 4242 4242', expiry: '12/34', cvc: '123' })); setErrors({}) }}>Use test card</Button>
              <Input label="Card number" name="card" inputMode="numeric" autoComplete="cc-number" placeholder="1234 1234 1234 1234" error={errors.card || undefined} value={fields.card} onChange={(e) => edit('card', formatCard(e.target.value))} />
              <div className={s.two}>
                <Input label="Expiry" name="expiry" inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY" error={errors.expiry || undefined} value={fields.expiry} onChange={(e) => edit('expiry', formatExpiry(e.target.value))} />
                <Input label="CVC" name="cvc" inputMode="numeric" autoComplete="cc-csc" placeholder="123" error={errors.cvc || undefined} value={fields.cvc} onChange={(e) => edit('cvc', digits(e.target.value).slice(0, 4))} />
              </div>
            </fieldset>
          </form>
        )}

        <motion.section layout={reduced ? false : 'position'} transition={transitions.layout} className={s.summary} aria-label={done ? 'Receipt' : 'Order summary'}>
          {done ? (
            <div className={s.receiptHead}>
              <Mark />
              <h2 ref={receiptHeading} tabIndex={-1} className={s.receiptTitle}>Subscription active</h2>
            </div>
          ) : (
            <h3 className={s.heading}>Order summary</h3>
          )}
          <div className={s.lines}>
            <p><span>{plan.name}, {seats} {seats === 1 ? 'seat' : 'seats'}</span><span>{amount(base)}</span></p>
            {addons.map((a) => (
              <Collapse key={a.id} open={picked.includes(a.id)}>
                <p><span>{a.name}</span><span>{amount(a.cents * period)}</span></p>
              </Collapse>
            ))}
            <Collapse open={yearly}><p data-tone="success"><span>Yearly, {percentOff}% off</span><span>−{amount(yearlyOff)}</span></p></Collapse>
            <Collapse open={!!discount}><p data-tone="success"><span>Code {discount?.code}</span><span>−{amount(couponOff)}</span></p></Collapse>
            <p><span>{country.taxLabel}</span><span>{amount(tax)}</span></p>
          </div>
          <div className={s.total}>
            <span>{done ? 'Paid' : yearly ? 'Due today, yearly' : 'Due today, monthly'}</span>
            <span className={s.amount} role="status">{amount(total)}</span>
          </div>

          <Collapse open={!done}>
            <div className={s.payBlock}>
              <PromoCode
                showSummary={false}
                subtotal={(subtotal - yearlyOff) / 100}
                currency={currency}
                placeholder="TEAM15"
                applied={discount}
                onAppliedChange={setDiscount}
                validate={async (code) => {
                  const result = await validateCoupon(code)
                  return result.ok ? { code: result.code, kind: 'percent', value: result.percent } : { error: result.message }
                }}
              />
              <p className={s.error} role="alert">{payError}</p>
              <Button type="submit" form={`${uid}-form`} size="lg" className={s.pay} status={status} successLabel="Paid" errorLabel="Try again">
                Pay {show(total)}
              </Button>
              <p className={s.note}><Lock size={iconSize.sm} aria-hidden="true" />Simulated payment. No card is charged.</p>
            </div>
          </Collapse>

          <Collapse open={done}>
            <div className={s.payBlock}>
              <div className={s.lines}>
                <p><span>Order</span><span>{orderNo}</span></p>
                <p><span>Billing</span><span>{yearly ? 'Yearly' : 'Monthly'}</span></p>
                <p><span>Paid with</span><span>{method === 'card' ? `Card ending ${digits(fields.card).slice(-4)}` : method}</span></p>
              </div>
              <p className={s.muted}>This was a simulated payment to {fields.email}. Nothing was charged.</p>
              <Button variant="secondary" onClick={reset}>Start another order</Button>
            </div>
          </Collapse>
        </motion.section>
      </div>
    </div>
  )
}
