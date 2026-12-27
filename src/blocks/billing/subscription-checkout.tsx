'use client'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { Anchor, Check, ChevronDown, Lock, Tag, Ticket, Waves, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { collapse, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { Button } from '../../components/actions/button/button'
import { InlineCounter, Mark } from '../../components/kit/kit'
import { laneArt } from './subscription-checkout-art'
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
  { id: 'starter', name: 'Starter', seatCents: 3100, blurb: 'Single shells on weekday mornings' },
  { id: 'club', name: 'Club', seatCents: 5200, blurb: 'Fours and eights, any day before nine' },
  { id: 'season', name: 'Season', seatCents: 8400, blurb: 'Any boat, any hour, and a coached session each week' },
]
const sampleAddons: CheckoutAddon[] = [
  { id: 'rack', name: 'Boat rack space', cents: 1500 },
  { id: 'tow', name: 'Trailer to away regattas', cents: 3500 },
  { id: 'gym', name: 'Winter gym pass', cents: 2200 },
]
const sampleCountries: CheckoutCountry[] = [
  { code: 'NL', name: 'Netherlands', rate: 0.21, taxLabel: 'BTW 21%', postal: '^\\d{4} ?[A-Za-z]{2}$', postalHint: 'Use a format like 1017 AB.' },
  { code: 'FR', name: 'France', rate: 0.2, taxLabel: 'VAT 20%', postal: '^\\d{5}$', postalHint: 'Use 5 digits, like 75001.' },
  { code: 'IE', name: 'Ireland', rate: 0.23, taxLabel: 'VAT 23%', postal: '^[A-Za-z]\\d{2} ?[A-Za-z\\d]{4}$', postalHint: 'Use a format like V94 T2X8.' },
  { code: 'IN', name: 'India', rate: 0.18, taxLabel: 'GST 18%', postal: '^\\d{6}$', postalHint: 'Use 6 digits, like 560001.' },
  { code: 'NO', name: 'Norway', rate: 0.25, taxLabel: 'MVA 25%', postal: '^\\d{4}$', postalHint: 'Use 4 digits, like 0150.' },
]
const sampleCoupon = (code: string): CouponResult => {
  const rules: Record<string, number> = { DAWN15: 15, SEASON8: 8 }
  const percent = rules[code.trim().toUpperCase()]
  return percent ? { ok: true, code: code.trim().toUpperCase(), percent } : { ok: false, message: 'That code is not valid for this club.' }
}
const wallets = ['Lockpay', 'Keelcash', 'House account'] as const

export interface SubscriptionCheckoutProps {
  /** Membership tiers with a monthly price per rower in cents. */
  plans?: CheckoutPlan[]
  /** Optional extras with a flat monthly price in cents. */
  addons?: CheckoutAddon[]
  /** Billing countries with their tax rate and postal code pattern. */
  countries?: CheckoutCountry[]
  /** Tier selected on mount. */
  defaultPlan?: PlanId
  /** Rowers covered on mount, from 1 to 500. */
  defaultSeats?: number
  /** Billing period on mount. */
  defaultBilling?: 'monthly' | 'yearly'
  /** Extra ids selected on mount. */
  defaultAddons?: string[]
  /** Discount for paying a whole season up front, from 0 to 1. */
  yearlyDiscount?: number
  /** ISO currency code used to format every amount. */
  currency?: string
  /** Checks a discount code. The sample accepts DAWN15 and SEASON8. */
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
const SLIDER_MAX = 60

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

/** A membership checkout for a rowing club as two side-by-side panels. The order panel holds the tier, the rowers slider, the billing choice, extras and the running total. The payment panel holds wallets, card, contact and address, and the order panel becomes a receipt after payment. */
export function SubscriptionCheckout({
  plans = samplePlans,
  addons = sampleAddons,
  countries = sampleCountries,
  defaultPlan = 'club',
  defaultSeats = 6,
  defaultBilling = 'yearly',
  defaultAddons = ['gym'],
  yearlyDiscount = 0.12,
  currency = 'EUR',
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
  const [seatDraft, setSeatDraft] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>(defaultAddons)
  const [email, setEmail] = useState('maren@millrace.club')
  const [name, setName] = useState('Maren Okafor')
  const [countryCode, setCountryCode] = useState(countries.find((c) => c.code === 'IE')?.code ?? countries[0].code)
  const [address, setAddress] = useState('4 Boathouse Row')
  const [city, setCity] = useState('Ennis')
  const [postal, setPostal] = useState('V95 K3D2')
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
  const percentOff = Math.round(yearlyDiscount * 100)

  const validate = () => {
    const e: Record<string, string> = {}
    if (!emailOk(email)) e.email = 'Enter an address that can receive the receipt.'
    if (method === 'card') {
      if (!name.trim()) e.name = 'Enter the name on the card.'
      if (!address.trim()) e.address = 'Enter the street and number.'
      if (!city.trim()) e.city = 'Enter the town or city.'
      if (!new RegExp(country.postal).test(postal.trim())) e.postal = country.postalHint
      if (digits(card).length !== 16) e.card = 'Enter all 16 digits.'
      const m = Number(expiry.slice(0, 2))
      if (!/^\d{2}\/\d{2}$/.test(expiry) || m < 1 || m > 12) e.expiry = 'Write the date as MM/YY.'
      if (digits(cvc).length < 3) e.cvc = 'The security code has 3 digits.'
    }
    return e
  }

  const pay = async (how: string) => {
    setMethod(how)
    const e = how === 'card' ? validate() : emailOk(email) ? {} : { email: 'Enter an address that can receive the receipt.' }
    setErrors(e)
    setPayError('')
    const first = ['name', 'card', 'expiry', 'cvc', 'email', 'country', 'postal', 'address', 'city'].find((k) => e[k])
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
        if (how === 'card' && digits(card) === '4000000000000002') throw new Error('The card was declined. Try another card.')
      }
      if (!alive.current) return
      setStatus('done')
      window.requestAnimationFrame(() => receiptHeading.current?.focus())
    } catch (err) {
      if (!alive.current) return
      setStatus('idle')
      setPayError(err instanceof Error ? err.message : 'The payment did not go through. Try again.')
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
  const orderNo = `MRC-${6100 + seats * 11 + total % 887}`

  const toggleAddon = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const setCount = (n: number) => setSeats(Math.min(500, Math.max(1, n)))
  const sliderPct = Math.round(((Math.min(seats, SLIDER_MAX) - 1) / (SLIDER_MAX - 1)) * 100)

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <div ref={root} data-house className={`${s.root} ${className ?? ''}`} data-wide={wide || undefined} data-done={done || undefined}>
        <motion.div layout={!reduced} className={s.frame} transition={transitions.layout}>
          <motion.section layout={!reduced} className={s.order} aria-label={done ? 'Receipt' : 'Your order'} transition={transitions.layout}>
            <header className={s.panelHead}>
              {done ? (
                <>
                  <Mark />
                  <h2 ref={receiptHeading} tabIndex={-1} className={s.receiptTitle}>Membership confirmed</h2>
                </>
              ) : (
                <h3 className={s.panelTitle}>Your order</h3>
              )}
            </header>

            <AnimatePresence initial={false}>
              {!done && (
                <motion.div key="config" className={s.config} {...collapse}>
                  <img className={s.art} src={laneArt} alt="" />

                  <div className={s.group}>
                    <span className={s.label} id={`${uid}-tier`}>Membership tier</span>
                    <div className={s.tiers} role="radiogroup" aria-labelledby={`${uid}-tier`}>
                      {plans.map((p) => {
                        const on = p.id === plan.id
                        const price = Math.round(p.seatCents * (yearly ? 1 - yearlyDiscount : 1))
                        return (
                          <button key={p.id} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className={s.tier} onClick={() => setPlanId(p.id)} onKeyDown={planKeys}>
                            {on && <motion.span layoutId={`${uid}-tier-mark`} className={s.tierMark} transition={transitions.layout} />}
                            <span className={s.tierName}>{p.name}</span>
                            <span className={s.tierPrice}><Money cents={price} symbol={symbol} /></span>
                            <span className={s.per}>per rower, month</span>
                          </button>
                        )
                      })}
                    </div>
                    {plan.blurb && <p className={s.hint}>{plan.blurb}</p>}
                  </div>

                  <div className={s.group}>
                    <span className={s.label} id={`${uid}-rowers`}>Rowers covered</span>
                    <div className={s.rowers}>
                      <input
                        type="range"
                        className={s.range}
                        style={{ '--fill': `${sliderPct}%` } as CSSProperties}
                        min={1}
                        max={SLIDER_MAX}
                        step={1}
                        value={Math.min(seats, SLIDER_MAX)}
                        aria-labelledby={`${uid}-rowers`}
                        aria-valuetext={`${seats} ${seats === 1 ? 'rower' : 'rowers'}`}
                        onChange={(e) => { setSeatDraft(null); setCount(Number(e.target.value)) }}
                      />
                      <input
                        className={s.count}
                        inputMode="numeric"
                        aria-label="Number of rowers"
                        value={seatDraft ?? String(seats)}
                        onChange={(e) => {
                          const t = digits(e.target.value).slice(0, 3)
                          setSeatDraft(t)
                          if (t) setCount(Number(t))
                        }}
                        onBlur={() => setSeatDraft(null)}
                      />
                    </div>
                    <p className={s.srOnly} role="status">{seats} {seats === 1 ? 'rower' : 'rowers'} covered</p>
                  </div>

                  <div className={s.group}>
                    <span className={s.label} id={`${uid}-cycle`}>Payment schedule</span>
                    <div className={s.cycles} role="radiogroup" aria-labelledby={`${uid}-cycle`}>
                      {cycles.map((c) => (
                        <button key={c} type="button" role="radio" aria-checked={billing === c} tabIndex={billing === c ? 0 : -1} className={s.cycleTile} onClick={() => setBilling(c)} onKeyDown={cycleKeys}>
                          {billing === c && <motion.span layoutId={`${uid}-cycle-mark`} className={s.cycleMark} transition={transitions.layout} />}
                          <span className={s.cycleName}>{c === 'monthly' ? 'Month by month' : 'Whole season'}</span>
                          <span className={s.per}>{c === 'monthly' ? 'Cancel at any month end' : `Twelve months up front, save ${percentOff}%`}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={s.group}>
                    <span className={s.label} id={`${uid}-extras`}>Extras</span>
                    <div className={s.chips} role="group" aria-labelledby={`${uid}-extras`}>
                      {addons.map((a) => {
                        const on = picked.includes(a.id)
                        return (
                          <button key={a.id} type="button" className={s.extra} aria-pressed={on} onClick={() => toggleAddon(a.id)}>
                            <AnimatePresence initial={false}>
                              {on && <motion.span key="c" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={transitions.press} className={s.tick}><Check size={12} strokeWidth={3} aria-hidden="true" /></motion.span>}
                            </AnimatePresence>
                            <span>{a.name}</span>
                            <span className={s.per}>{symbol}{(a.cents / 100).toFixed(2)} a month</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className={s.summary}>
              {!done && (
                <button type="button" className={s.summaryHead} aria-expanded={showBody} aria-controls={`${uid}-lines`} onClick={() => !wide && setOpen((o) => !o)} data-static={wide || undefined}>
                  <span className={s.summaryTitle}>Order total</span>
                  <span className={s.summaryTotal}><Money cents={total} symbol={symbol} /></span>
                  {!wide && <ChevronDown size={16} aria-hidden="true" className={s.chev} data-open={open || undefined} />}
                </button>
              )}
              <AnimatePresence initial={false}>
                {showBody && (
                  <motion.div id={`${uid}-lines`} className={s.lines} {...collapse}>
                    <div className={s.line}><span>{plan.name} tier, {seats} {seats === 1 ? 'rower' : 'rowers'}</span><span><Money cents={base} symbol={symbol} /></span></div>
                    {addons.map((a) => (
                      <Line key={a.id} show={picked.includes(a.id)} label={a.name}><Money cents={a.cents * period} symbol={symbol} /></Line>
                    ))}
                    <Line show={yearly} label={`Whole season, ${percentOff}% off`} tone="success"><Money cents={yearlyOff} symbol={symbol} negative /></Line>
                    <Line show={!!coupon} label={coupon ? `Code ${coupon.code}` : ''} tone="success"><Money cents={couponOff} symbol={symbol} negative /></Line>
                    <div className={s.line}><span>{country.taxLabel}</span><span><Money cents={tax} symbol={symbol} /></span></div>
                    <div className={s.line} data-total><span>Due {yearly ? 'for the season' : 'each month'}</span><span role="status"><Money cents={total} symbol={symbol} /></span></div>
                    {!done && (
                      <div className={s.coupon}>
                        {coupon ? (
                          <span className={s.chip}><Tag size={14} aria-hidden="true" />{coupon.code}
                            <button type="button" aria-label={`Remove code ${coupon.code}`} className={s.chipX} onClick={() => setCoupon(null)}><X size={12} aria-hidden="true" /></button>
                          </span>
                        ) : couponOpen ? (
                          <div className={s.couponRow} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setCouponOpen(false); setCouponError('') } }}>
                            <input className={s.input} aria-label="Discount code" aria-invalid={couponError ? true : undefined} placeholder="DAWN15" value={couponInput} autoFocus
                              onChange={(e) => { setCouponInput(e.target.value); setCouponError('') }}
                              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void applyCoupon() } }} />
                            <Button type="button" size="sm" variant="secondary" onClick={() => void applyCoupon()}>Apply</Button>
                            {couponError && <p className={s.error} role="alert">{couponError}</p>}
                          </div>
                        ) : (
                          <button type="button" className={s.linkBtn} onClick={() => setCouponOpen(true)}><Ticket size={14} aria-hidden="true" />Have a code?</button>
                        )}
                      </div>
                    )}
                    {done && (
                      <motion.div className={s.receipt} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}>
                        <div className={s.line}><span>Order</span><span>{orderNo}</span></div>
                        <div className={s.line}><span>Schedule</span><span>{yearly ? 'Whole season' : 'Month by month'}</span></div>
                        <div className={s.line}><span>Paid with</span><span>{method === 'card' ? `Card ending ${digits(card).slice(-4)}` : method}</span></div>
                        <p className={s.hint}>A receipt went to {email}. This was a simulated payment and nothing was charged.</p>
                        <Button variant="secondary" onClick={reset}>Start another order</Button>
                      </motion.div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.section>

          <AnimatePresence initial={false}>
            {!done && (
              <motion.form
                key="form"
                ref={formRef}
                className={s.form}
                noValidate
                aria-label="Membership checkout"
                onSubmit={(e) => { e.preventDefault(); void pay('card') }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={transitions.enter}
              >
                <header className={s.panelHead}><h3 className={s.panelTitle}>Payment</h3></header>
                <div className={s.formBody}>
                  <div className={s.wallets} role="group" aria-label="Pay with a wallet">
                    <span className={s.label}>Pay with a wallet</span>
                    <div className={s.walletRow}>
                      {wallets.map((label, i) => (
                        <button key={label} type="button" className={s.walletBtn} disabled={status === 'pending'} onClick={() => void pay(label)}>
                          {i === 0 ? <Anchor size={16} aria-hidden="true" /> : i === 1 ? <Waves size={16} aria-hidden="true" /> : <Tag size={16} aria-hidden="true" />}{label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <fieldset className={s.set}>
                    <legend className={s.legend}>Or use a card</legend>
                    <button type="button" className={`${s.linkBtn} ${s.sample}`} onClick={() => { setCard('4242 4242 4242 4242'); setExpiry('12/34'); setCvc('123'); setErrors((e) => ({ ...e, card: '', expiry: '', cvc: '' })) }}>Fill a sample card</button>
                    <Field label="Name on card" id={`${uid}-name`} error={errors.name}>
                      {(p) => <input {...p} name="name" autoComplete="cc-name" className={s.input} value={name} onChange={(e) => setName(e.target.value)} />}
                    </Field>
                    <div className={s.cardRow}>
                      <Field label="Card number" id={`${uid}-card`} error={errors.card} className={s.cardNo}>
                        {(p) => <input {...p} name="card" inputMode="numeric" autoComplete="cc-number" placeholder="1234 1234 1234 1234" className={s.input} value={card} onChange={(e) => setCard(formatCard(e.target.value))} />}
                      </Field>
                      <Field label="Valid until" id={`${uid}-exp`} error={errors.expiry}>
                        {(p) => <input {...p} name="expiry" inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY" className={s.input} value={expiry} onChange={(e) => setExpiry(formatExpiry(e.target.value))} />}
                      </Field>
                      <Field label="CVC" id={`${uid}-cvc`} error={errors.cvc}>
                        {(p) => <input {...p} name="cvc" inputMode="numeric" autoComplete="cc-csc" placeholder="123" className={s.input} value={cvc} onChange={(e) => setCvc(digits(e.target.value).slice(0, 4))} />}
                      </Field>
                    </div>
                  </fieldset>

                  <fieldset className={s.set}>
                    <legend className={s.legend}>Receipt and billing address</legend>
                    <Field label="Email" id={`${uid}-email`} error={errors.email}>
                      {(p) => <input {...p} name="email" type="email" autoComplete="email" className={s.input} value={email} onChange={(e) => setEmail(e.target.value)} />}
                    </Field>
                    <div className={s.two}>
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
                      <Field label="Postcode" id={`${uid}-postal`} error={errors.postal}>
                        {(p) => <input {...p} name="postal" autoComplete="postal-code" className={s.input} value={postal} onChange={(e) => setPostal(e.target.value)} />}
                      </Field>
                    </div>
                    <Field label="Street and number" id={`${uid}-address`} error={errors.address}>
                      {(p) => <input {...p} name="address" autoComplete="street-address" className={s.input} value={address} onChange={(e) => setAddress(e.target.value)} />}
                    </Field>
                    <Field label="Town or city" id={`${uid}-city`} error={errors.city}>
                      {(p) => <input {...p} name="city" autoComplete="address-level2" className={s.input} value={city} onChange={(e) => setCity(e.target.value)} />}
                    </Field>
                  </fieldset>

                  <AnimatePresence initial={false}>
                    {payError && <motion.p key="err" className={s.payError} role="alert" {...collapse}>{payError}</motion.p>}
                  </AnimatePresence>
                  <Button type="submit" size="lg" loading={status === 'pending'} className={s.pay}>
                    Pay <Money cents={total} symbol={symbol} />
                  </Button>
                  <p className={s.note}><Lock size={14} aria-hidden="true" />Practice payment only. No card is charged.</p>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </MotionConfig>
  )
}
