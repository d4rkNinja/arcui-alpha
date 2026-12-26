'use client'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { Check, ChevronDown, CircleDollarSign, Lock, Minus, Plus, Smartphone, Tag, Wallet, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { collapse, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { Button } from '../../components/actions/button/button'
import { InlineCounter, Mark } from '../../components/kit/kit'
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
  { id: 'starter', name: 'Starter', seatCents: 1200 },
  { id: 'team', name: 'Team', seatCents: 2400 },
  { id: 'business', name: 'Business', seatCents: 4200 },
]
const sampleAddons: CheckoutAddon[] = [
  { id: 'support', name: 'Priority support', cents: 4900 },
  { id: 'sso', name: 'SSO and SCIM', cents: 9900 },
  { id: 'audit', name: 'Extended audit log', cents: 2900 },
]
const sampleCountries: CheckoutCountry[] = [
  { code: 'DE', name: 'Germany', rate: 0.19, taxLabel: 'VAT 19%', postal: '^\\d{5}$', postalHint: 'Use 5 digits, like 10119.' },
  { code: 'FR', name: 'France', rate: 0.2, taxLabel: 'VAT 20%', postal: '^\\d{5}$', postalHint: 'Use 5 digits, like 75001.' },
  { code: 'GB', name: 'United Kingdom', rate: 0.2, taxLabel: 'VAT 20%', postal: '^[A-Za-z]{1,2}\\d[A-Za-z\\d]? ?\\d[A-Za-z]{2}$', postalHint: 'Use a format like SW1A 1AA.' },
  { code: 'IN', name: 'India', rate: 0.18, taxLabel: 'GST 18%', postal: '^\\d{6}$', postalHint: 'Use 6 digits, like 560001.' },
  { code: 'US', name: 'United States', rate: 0, taxLabel: 'No sales tax', postal: '^\\d{5}(-\\d{4})?$', postalHint: 'Use 5 digits, like 94107.' },
]
const sampleCoupon = (code: string): CouponResult => {
  const rules: Record<string, number> = { LAUNCH20: 20, TEAM10: 10 }
  const percent = rules[code.trim().toUpperCase()]
  return percent ? { ok: true, code: code.trim().toUpperCase(), percent } : { ok: false, message: 'That code is not valid.' }
}

export interface SubscriptionCheckoutProps {
  /** Plans with a monthly seat price in cents. */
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
  /** Discount for yearly billing, from 0 to 1. */
  yearlyDiscount?: number
  /** ISO currency code used to format every amount. */
  currency?: string
  /** Checks a coupon. The sample accepts LAUNCH20 and TEAM10. */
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

function useCurrencySymbol(currency: string) {
  return useMemo(() => new Intl.NumberFormat('en-US', { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? '$', [currency])
}

function useWide(ref: RefObject<HTMLElement | null>) {
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const node = ref.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWide(entry.contentRect.width >= 760))
    observer.observe(node)
    return () => observer.disconnect()
  }, [ref])
  return wide
}

function Field({ label, error, hint, children, id, className }: { label: string; error?: string; hint?: string; children: (p: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode; id: string; className?: string }) {
  const msg = error ?? hint
  return (
    <div className={`${s.field} ${className ?? ''}`}>
      <label htmlFor={id} className={s.label}>{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': msg ? `${id}-msg` : undefined })}
      <AnimatePresence initial={false}>
        {msg && (
          <motion.p key={msg} id={`${id}-msg`} className={error ? s.error : s.hint} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
            {msg}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Radio group with roving focus and arrow keys. */
function useRoving(count: number, index: number, set: (i: number) => void) {
  return (e: KeyboardEvent<HTMLElement>) => {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    const next = (index + dir + count) % count
    set(next)
    const group = e.currentTarget.parentElement
    window.requestAnimationFrame(() => group?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus())
  }
}

function Money({ cents, symbol, negative }: { cents: number; symbol: string; negative?: boolean }) {
  return <span className={s.money}>{negative ? '\u2212' : ''}<InlineCounter value={cents / 100} prefix={symbol} decimals={2} /></span>
}

function Line({ show, label, children, tone }: { show: boolean; label: ReactNode; children: ReactNode; tone?: 'success' }) {
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div className={s.lineWrap} {...collapse}>
          <div className={s.line} data-tone={tone}><span>{label}</span><span>{children}</span></div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** A subscription checkout with a live order summary that turns into a receipt after payment. */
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
  const root = useRef<HTMLDivElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const receiptHeading = useRef<HTMLHeadingElement>(null)
  const wide = useWide(root)
  const later = useTimeout()
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  const symbol = useCurrencySymbol(currency)

  const [planId, setPlanId] = useState<PlanId>(defaultPlan)
  const [billing, setBilling] = useState<'monthly' | 'yearly'>(defaultBilling)
  const [seats, setSeats] = useState(Math.min(500, Math.max(1, defaultSeats)))
  const [picked, setPicked] = useState<string[]>(defaultAddons)
  const [email, setEmail] = useState('emma@northwind.studio')
  const [name, setName] = useState('Emma Collins')
  const [countryCode, setCountryCode] = useState(countries.find((c) => c.code === 'DE')?.code ?? countries[0].code)
  const [address, setAddress] = useState('Torstra\u00dfe 109')
  const [city, setCity] = useState('Berlin')
  const [postal, setPostal] = useState('10119')
  const [card, setCard] = useState('')
  const [expiry, setExpiry] = useState('')
  const [cvc, setCvc] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [open, setOpen] = useState(false)
  const [couponOpen, setCouponOpen] = useState(false)
  const [couponInput, setCouponInput] = useState('')
  const [couponError, setCouponError] = useState('')
  const [coupon, setCoupon] = useState<{ code: string; percent: number } | null>(null)
  const [status, setStatus] = useState<'idle' | 'pending' | 'done'>('idle')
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
  const couponOff = coupon ? Math.round((subtotal - yearlyOff) * (coupon.percent / 100)) : 0
  const taxable = subtotal - yearlyOff - couponOff
  const tax = Math.round(taxable * country.rate)
  const total = taxable + tax
  const done = status === 'done'
  const showBody = wide || open || done

  const validate = () => {
    const e: Record<string, string> = {}
    if (!emailOk(email)) e.email = 'Enter a valid email address.'
    if (method === 'card') {
      if (!name.trim()) e.name = 'Enter the name on the card.'
      if (!address.trim()) e.address = 'Enter your billing address.'
      if (!city.trim()) e.city = 'Enter your city.'
      if (!new RegExp(country.postal).test(postal.trim())) e.postal = country.postalHint
      if (digits(card).length !== 16) e.card = 'Enter the 16 digit card number.'
      const m = Number(expiry.slice(0, 2))
      if (!/^\d{2}\/\d{2}$/.test(expiry) || m < 1 || m > 12) e.expiry = 'Use MM/YY.'
      if (digits(cvc).length < 3) e.cvc = 'Enter 3 digits.'
    }
    return e
  }

  const pay = async (how: string) => {
    setMethod(how)
    const e = how === 'card' ? validate() : emailOk(email) ? {} : { email: 'Enter a valid email address.' }
    setErrors(e)
    setPayError('')
    const first = ['email', 'name', 'country', 'address', 'city', 'postal', 'card', 'expiry', 'cvc'].find((k) => e[k])
    if (first) {
      const el = formRef.current?.elements.namedItem(first)
      if (el instanceof HTMLElement) el.focus()
      return
    }
    setStatus('pending')
    const order: CheckoutOrder = { plan: plan.id, seats, billing, addons: picked, coupon: coupon?.code ?? null, country: country.code, email, totalCents: total, currency }
    try {
      if (onPay) await onPay(order)
      else {
        await new Promise<void>((resolve) => later(resolve, 900))
        if (how === 'card' && digits(card) === '4000000000000002') throw new Error('Your card was declined. Try another card.')
      }
      if (!alive.current) return
      setStatus('done')
      window.requestAnimationFrame(() => receiptHeading.current?.focus())
    } catch (err) {
      if (!alive.current) return
      setStatus('idle')
      setPayError(err instanceof Error ? err.message : 'Payment failed. Try again.')
    }
  }

  const applyCoupon = async () => {
    if (!couponInput.trim()) return
    const result = await validateCoupon(couponInput)
    if (!alive.current) return
    if (result.ok) {
      setCoupon({ code: result.code, percent: result.percent })
      setCouponError('')
      setCouponOpen(false)
      setCouponInput('')
    } else setCouponError(result.message)
  }

  const reset = () => {
    setStatus('idle')
    setCard('')
    setExpiry('')
    setCvc('')
    setPayError('')
    setErrors({})
    setMethod('card')
  }

  const planIndex = Math.max(0, plans.findIndex((p) => p.id === plan.id))
  const planKeys = useRoving(plans.length, planIndex, (i) => setPlanId(plans[i].id))
  const cycles = ['monthly', 'yearly'] as const
  const cycleKeys = useRoving(2, cycles.indexOf(billing), (i) => setBilling(cycles[i]))
  const orderNo = `ARC-${20000 + seats * 7 + total % 997}`

  const toggleAddon = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const setCount = (n: number) => setSeats(Math.min(500, Math.max(1, n)))

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <div ref={root} className={`${s.root} ${className ?? ''}`} data-wide={wide || undefined} data-done={done || undefined}>
        <motion.div layout={!reduced} className={s.frame} transition={transitions.layout}>
          <motion.aside layout={!reduced} className={s.summary} aria-label="Order summary" transition={transitions.layout}>
            {done ? (
              <div className={s.receiptHead}>
                <Mark />
                <h2 ref={receiptHeading} tabIndex={-1} className={s.receiptTitle}>Receipt</h2>
              </div>
            ) : (
              <button type="button" className={s.summaryToggle} aria-expanded={showBody} aria-controls={`${uid}-lines`} onClick={() => !wide && setOpen((o) => !o)} data-static={wide || undefined}>
                <span className={s.summaryTitle}>Order summary</span>
                <span className={s.summaryTotal}><Money cents={total} symbol={symbol} /></span>
                {!wide && <ChevronDown size={16} aria-hidden="true" className={s.chev} data-open={open || undefined} />}
              </button>
            )}
            <AnimatePresence initial={false}>
              {showBody && (
                <motion.div id={`${uid}-lines`} className={s.lines} {...collapse}>
                  <div className={s.line}><span>{plan.name} plan, {seats} {seats === 1 ? 'seat' : 'seats'}</span><span><Money cents={base} symbol={symbol} /></span></div>
                  {addons.map((a) => (
                    <Line key={a.id} show={picked.includes(a.id)} label={a.name}><Money cents={a.cents * period} symbol={symbol} /></Line>
                  ))}
                  <Line show={yearly} label={`Yearly billing, ${Math.round(yearlyDiscount * 100)}% off`} tone="success"><Money cents={yearlyOff} symbol={symbol} negative /></Line>
                  <Line show={!!coupon} label={coupon ? `Coupon ${coupon.code}` : ''} tone="success"><Money cents={couponOff} symbol={symbol} negative /></Line>
                  <div className={s.line}><span>{country.taxLabel}</span><span><Money cents={tax} symbol={symbol} /></span></div>
                  <div className={s.line} data-total><span>Total {yearly ? 'per year' : 'per month'}</span><span role="status"><Money cents={total} symbol={symbol} /></span></div>
                  {!done && (
                    <div className={s.coupon}>
                      {coupon ? (
                        <span className={s.chip}><Tag size={14} aria-hidden="true" />{coupon.code}
                          <button type="button" aria-label={`Remove coupon ${coupon.code}`} className={s.chipX} onClick={() => setCoupon(null)}><X size={12} aria-hidden="true" /></button>
                        </span>
                      ) : couponOpen ? (
                        <div className={s.couponRow} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setCouponOpen(false); setCouponError('') } }}>
                          <input className={s.input} aria-label="Coupon code" aria-invalid={couponError ? true : undefined} placeholder="LAUNCH20" value={couponInput} autoFocus
                            onChange={(e) => { setCouponInput(e.target.value); setCouponError('') }}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void applyCoupon() } }} />
                          <Button type="button" size="sm" variant="secondary" onClick={() => void applyCoupon()}>Apply</Button>
                          {couponError && <p className={s.error} role="alert">{couponError}</p>}
                        </div>
                      ) : (
                        <button type="button" className={s.linkBtn} onClick={() => setCouponOpen(true)}>Have a coupon?</button>
                      )}
                    </div>
                  )}
                  {done && (
                    <motion.div className={s.receipt} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}>
                      <div className={s.line}><span>Order</span><span>{orderNo}</span></div>
                      <div className={s.line}><span>Billing</span><span>{yearly ? 'Yearly' : 'Monthly'}</span></div>
                      <div className={s.line}><span>Paid with</span><span>{method === 'card' ? `Card ending ${digits(card).slice(-4)}` : method}</span></div>
                      <p className={s.hint}>Sent to {email}. Simulated payment: nothing was charged.</p>
                      <Button variant="secondary" onClick={reset}>Start over</Button>
                    </motion.div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.aside>

          <AnimatePresence initial={false}>
            {!done && (
              <motion.form
                key="form"
                ref={formRef}
                className={s.form}
                noValidate
                aria-label="Checkout"
                onSubmit={(e) => { e.preventDefault(); void pay('card') }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={transitions.enter}
              >
                <div className={s.express} role="group" aria-label="Express checkout">
                  {[['Apple Pay', Smartphone], ['Google Pay', Wallet], ['PayPal', CircleDollarSign]].map(([label, Icon]) => {
                    const I = Icon as typeof Smartphone
                    return <button key={label as string} type="button" className={s.expressBtn} disabled={status === 'pending'} onClick={() => void pay(label as string)}><I size={16} aria-hidden="true" />{label as string}</button>
                  })}
                </div>
                <div className={s.divider}><span>Or pay with card</span></div>

                <div className={s.planHead}>
                  <h3 className={s.sectionTitle} id={`${uid}-plan`}>Plan</h3>
                  <div className={s.cycle} role="radiogroup" aria-label="Billing period">
                    {cycles.map((c, i) => (
                      <button key={c} type="button" role="radio" aria-checked={billing === c} tabIndex={billing === c ? 0 : -1} className={s.cycleBtn} onClick={() => setBilling(c)} onKeyDown={cycleKeys} data-i={i}>
                        {billing === c && <motion.span layoutId={`${uid}-cycle`} className={s.cycleThumb} transition={transitions.layout} />}
                        <span className={s.cycleText}>{c === 'monthly' ? 'Monthly' : 'Yearly'}{c === 'yearly' && <span className={s.save}>{`\u2212${Math.round(yearlyDiscount * 100)}%`}</span>}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className={s.plans} role="radiogroup" aria-labelledby={`${uid}-plan`}>
                  {plans.map((p) => {
                    const on = p.id === plan.id
                    const price = Math.round(p.seatCents * (yearly ? 1 - yearlyDiscount : 1))
                    return (
                      <button key={p.id} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className={s.planCard} onClick={() => setPlanId(p.id)} onKeyDown={planKeys}>
                        {on && <motion.span layoutId={`${uid}-ring`} className={s.planRing} transition={transitions.layout} />}
                        <span className={s.planName}>{p.name}</span>
                        <span className={s.planPrice}><Money cents={price} symbol={symbol} /> <span className={s.per}>per seat / mo</span></span>
                      </button>
                    )
                  })}
                </div>

                <div className={s.seats}>
                  <span id={`${uid}-seats`}>Seats</span>
                  <div className={s.stepper} role="group" aria-labelledby={`${uid}-seats`}>
                    <button type="button" className={s.stepBtn} aria-label="Decrease seats" aria-disabled={seats <= 1 || undefined} onClick={() => setCount(seats - 1)}><Minus size={14} aria-hidden="true" /></button>
                    <span className={s.stepValue} role="status" aria-label={`${seats} seats`}><InlineCounter value={seats} /></span>
                    <button type="button" className={s.stepBtn} aria-label="Increase seats" aria-disabled={seats >= 500 || undefined} onClick={() => setCount(seats + 1)}><Plus size={14} aria-hidden="true" /></button>
                  </div>
                </div>

                <fieldset className={s.addons}>
                  <legend className={s.sectionTitle}>Add-ons</legend>
                  <div className={s.addonBox}>
                    {addons.map((a) => {
                      const on = picked.includes(a.id)
                      return (
                        <label key={a.id} className={s.addon} data-on={on || undefined}>
                          <span className={s.addonName}>{a.name}</span>
                          <span className={s.addonPrice}><span className={s.addonAmount}>{symbol}{((a.cents) / 100).toFixed(2)}</span> <span className={s.per}>/ mo</span></span>
                          <input type="checkbox" className={s.checkInput} checked={on} onChange={() => toggleAddon(a.id)} />
                          <span className={s.checkBox} aria-hidden="true">
                            <AnimatePresence initial={false}>{on && <motion.span key="c" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={transitions.press} className={s.tick}><Check size={12} strokeWidth={3} /></motion.span>}</AnimatePresence>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </fieldset>

                <h3 className={s.sectionTitle}>Billing details</h3>
                <Field label="Email" id={`${uid}-email`} error={errors.email}>
                  {(p) => <input {...p} name="email" type="email" autoComplete="email" className={s.input} value={email} onChange={(e) => setEmail(e.target.value)} />}
                </Field>
                <Field label="Name on card" id={`${uid}-name`} error={errors.name}>
                  {(p) => <input {...p} name="name" autoComplete="cc-name" className={s.input} value={name} onChange={(e) => setName(e.target.value)} />}
                </Field>
                <Field label="Country" id={`${uid}-country`}>
                  {(p) => (
                    <div className={s.selectWrap}>
                      <select {...p} name="country" autoComplete="country" className={s.input} value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
                        {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                      </select>
                      <ChevronDown size={16} aria-hidden="true" className={s.selectChev} />
                    </div>
                  )}
                </Field>
                <Field label="Address" id={`${uid}-address`} error={errors.address}>
                  {(p) => <input {...p} name="address" autoComplete="street-address" className={s.input} value={address} onChange={(e) => setAddress(e.target.value)} />}
                </Field>
                <div className={s.two}>
                  <Field label="City" id={`${uid}-city`} error={errors.city}>
                    {(p) => <input {...p} name="city" autoComplete="address-level2" className={s.input} value={city} onChange={(e) => setCity(e.target.value)} />}
                  </Field>
                  <Field label="Postal code" id={`${uid}-postal`} error={errors.postal}>
                    {(p) => <input {...p} name="postal" autoComplete="postal-code" className={s.input} value={postal} onChange={(e) => setPostal(e.target.value)} />}
                  </Field>
                </div>

                <div className={s.cardHead}>
                  <h3 className={s.sectionTitle}>Card</h3>
                  <button type="button" className={s.linkBtn} onClick={() => { setCard('4242 4242 4242 4242'); setExpiry('12/34'); setCvc('123'); setErrors((e) => ({ ...e, card: '', expiry: '', cvc: '' })) }}>Use test card</button>
                </div>
                <Field label="Card number" id={`${uid}-card`} error={errors.card}>
                  {(p) => <input {...p} name="card" inputMode="numeric" autoComplete="cc-number" placeholder="1234 1234 1234 1234" className={s.input} value={card} onChange={(e) => setCard(formatCard(e.target.value))} />}
                </Field>
                <div className={s.two}>
                  <Field label="Expiry" id={`${uid}-exp`} error={errors.expiry}>
                    {(p) => <input {...p} name="expiry" inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY" className={s.input} value={expiry} onChange={(e) => setExpiry(formatExpiry(e.target.value))} />}
                  </Field>
                  <Field label="CVC" id={`${uid}-cvc`} error={errors.cvc}>
                    {(p) => <input {...p} name="cvc" inputMode="numeric" autoComplete="cc-csc" placeholder="123" className={s.input} value={cvc} onChange={(e) => setCvc(digits(e.target.value).slice(0, 4))} />}
                  </Field>
                </div>

                <AnimatePresence initial={false}>
                  {payError && <motion.p key="err" className={s.payError} role="alert" {...collapse}>{payError}</motion.p>}
                </AnimatePresence>
                <Button type="submit" size="lg" loading={status === 'pending'} className={s.pay}>
                  Pay <Money cents={total} symbol={symbol} />
                </Button>
                <p className={s.note}><Lock size={14} aria-hidden="true" />Simulated payment. No card is charged.</p>
              </motion.form>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </MotionConfig>
  )
}
