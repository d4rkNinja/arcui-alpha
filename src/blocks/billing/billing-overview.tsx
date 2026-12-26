'use client'
import { AnimatePresence, LayoutGroup, motion, useInView } from 'motion/react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { AlertCircle, AlertTriangle, Check, Clock, Download } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { enter, fade, transitions } from '../../design-system/motion/presets'
import { duration, easing, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import s from './billing-overview.module.css'

type Period = 'monthly' | 'yearly'
type InvoiceStatus = 'paid' | 'failed' | 'due'
interface Plan { id: string; name: string; price: number; seats: number; calls: number; storage: number; callsLabel: string }
interface Invoice { id: string; date: string; name: string; sub: string; amount: number; status: InvoiceStatus }

const plans: Plan[] = [
  { id: 'starter', name: 'Starter', price: 49, seats: 5, calls: 100_000, storage: 10, callsLabel: '100K' },
  { id: 'growth', name: 'Growth', price: 199, seats: 15, calls: 1_000_000, storage: 100, callsLabel: '1M' },
  { id: 'scale', name: 'Scale', price: 499, seats: 50, calls: 10_000_000, storage: 1000, callsLabel: '10M' },
]
const usage = { seats: 12, calls: 912_480, storage: 38.4 }
const DAYS_LEFT = 14
const DAYS_IN_PERIOD = 30
const invoiceSeed: Invoice[] = [
  { id: 'a', date: 'Sep 14, 2026', name: 'Growth plan', sub: 'Sep 14 – Oct 13', amount: 199, status: 'paid' },
  { id: 'b', date: 'Sep 3, 2026', name: 'Log retention add-on', sub: 'Card declined by the bank', amount: 36, status: 'failed' },
  { id: 'c', date: 'Aug 28, 2026', name: 'Onboarding workshop', sub: 'Bank transfer, due Sep 27', amount: 600, status: 'due' },
  { id: 'd', date: 'Aug 14, 2026', name: 'Growth plan', sub: 'Aug 14 – Sep 13', amount: 199, status: 'paid' },
]
const periodOptions = [{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly, save 20%' }]

const monthly = (plan: Plan, period: Period) => (period === 'yearly' ? Math.round(plan.price * 0.8) : plan.price)
const fmt = (n: number, digits = 2) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n)
const num = (n: number) => new Intl.NumberFormat('en-US').format(n)

/** Prorated quote for moving from the current plan and period to a new one. Replace with your provider's preview invoice. */
function quote(from: Plan, fromPeriod: Period, to: Plan, toPeriod: Period) {
  if (from.id === to.id && fromPeriod === toPeriod) return { amount: 0, note: 'This is your current plan.' }
  if (fromPeriod === toPeriod) {
    const delta = (monthly(to, toPeriod) - monthly(from, fromPeriod)) * (DAYS_LEFT / DAYS_IN_PERIOD)
    return delta >= 0
      ? { amount: delta, note: `Prorated for ${DAYS_LEFT} days left in this period.` }
      : { amount: 0, note: `Takes effect at renewal. Credit of ${fmt(-delta)} stays on the account.` }
  }
  const credit = monthly(from, fromPeriod) * (DAYS_LEFT / DAYS_IN_PERIOD)
  const total = toPeriod === 'yearly' ? monthly(to, 'yearly') * 12 : monthly(to, 'monthly')
  return { amount: Math.max(0, total - credit), note: `New ${toPeriod} period starts today, with ${fmt(credit)} credited for unused time.` }
}

/** Animates height to the natural size of its content. */
function AutoHeight({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion()
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  useLayoutEffect(() => {
    const node = inner.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => setHeight(node.offsetHeight))
    watch.observe(node)
    return () => watch.disconnect()
  }, [])
  return (
    <motion.div style={{ overflow: 'hidden' }} initial={false} animate={{ height }} transition={reduced ? { duration: 0 } : transitions.collapse}>
      <div ref={inner}>{children}</div>
    </motion.div>
  )
}

/** Card digits that turn one column at a time. */
function Digits({ value }: { value: string }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.digits} aria-label={value}>
      {[...value].map((ch, i) => (
        <span key={i} className={s.digit} aria-hidden="true">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={ch}
              initial={reduced ? { opacity: 0 } : { y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduced ? { opacity: 0 } : { y: '-100%', opacity: 0 }}
              transition={reduced ? { duration: 0 } : { ...transitions.number, delay: i * stagger.item }}
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  )
}

function UsageMeter({ label, value, max, children, figure, left }: { label: string; value: number; max: number; figure: ReactNode; left: string; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const seen = useInView(ref, { once: true, amount: 0.3 })
  const reduced = useReducedMotion()
  const ratio = Math.min(1, value / max)
  const pct = Math.round(ratio * 100)
  const tone = ratio > 1 ? 'danger' : ratio >= 0.9 ? 'warning' : undefined
  return (
    <div className={s.meter} ref={ref}>
      <div className={s.meterHead}><span>{label}</span>{children}</div>
      <div className={s.figure}>{figure}</div>
      <div className={s.track} role="meter" aria-label={`${label} used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <motion.div className={s.fill} data-tone={tone} initial={false} animate={{ scaleX: seen || reduced ? ratio : 0 }} transition={reduced ? { duration: 0 } : { duration: duration.considered * 2, ease: easing.enter }} />
      </div>
      <p className={s.under}>{pct}% used · {left}</p>
    </div>
  )
}

const statusIcon = { paid: <Check size={12} aria-hidden="true" />, failed: <AlertCircle size={12} aria-hidden="true" />, due: <Clock size={12} aria-hidden="true" /> }
const statusText = { paid: 'Paid', failed: 'Failed', due: 'Due' }
const statusTone = { paid: 'success', failed: 'danger', due: 'warning' } as const

/** A billing page where the plan card morphs into a picker, and usage, card and invoices follow the choice. Every charge is simulated. */
export function BillingOverview() {
  const reduced = useReducedMotion()
  const groupId = useId()
  const later = useTimeout()
  const [planId, setPlanId] = useState('growth')
  const [period, setPeriod] = useState<Period>('monthly')
  const [picking, setPicking] = useState(false)
  const [choice, setChoice] = useState('growth')
  const [choicePeriod, setChoicePeriod] = useState<Period>('monthly')
  const [card, setCard] = useState({ last4: '7719', exp: '04/28' })
  const [editing, setEditing] = useState(false)
  const [number, setNumber] = useState('')
  const [expiry, setExpiry] = useState('')
  const [cardError, setCardError] = useState('')
  const [invoices, setInvoices] = useState(invoiceSeed)
  const [paying, setPaying] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const upgradeRef = useRef<HTMLButtonElement>(null)
  const updateRef = useRef<HTMLButtonElement>(null)
  const radios = useRef<Array<HTMLButtonElement | null>>([])
  const wasPicking = useRef(false)
  const wasEditing = useRef(false)

  const plan = plans.find((p) => p.id === planId) ?? plans[1]
  const target = plans.find((p) => p.id === choice) ?? plan
  const q = quote(plan, period, target, choicePeriod)
  const unchanged = target.id === plan.id && choicePeriod === period

  useEffect(() => {
    if (wasPicking.current && !picking) upgradeRef.current?.focus({ preventScroll: true })
    wasPicking.current = picking
  }, [picking])
  useEffect(() => {
    if (wasEditing.current && !editing) updateRef.current?.focus({ preventScroll: true })
    wasEditing.current = editing
  }, [editing])

  const openPicker = () => { setChoice(planId); setChoicePeriod(period); setPicking(true) }
  const closePicker = () => setPicking(false)
  const confirm = () => {
    setPlanId(target.id)
    setPeriod(choicePeriod)
    setPicking(false)
    setStatus(`Plan changed to ${target.name}, billed ${choicePeriod}. Simulated, nothing was charged.`)
  }
  const pickKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') { e.stopPropagation(); closePicker(); return }
    const enabled = plans.map((p, i) => ({ p, i })).filter(({ p }) => usage.seats <= p.seats)
    const at = enabled.findIndex(({ p }) => p.id === choice)
    let next = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (at + 1) % enabled.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (at - 1 + enabled.length) % enabled.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = enabled.length - 1
    if (next < 0) return
    e.preventDefault()
    setChoice(enabled[next].p.id)
    radios.current[enabled[next].i]?.focus()
  }

  const saveCard = () => {
    const digits = number.replace(/\D/g, '')
    if (digits.length < 12) { setCardError('Enter the full card number.'); return }
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) { setCardError('Use the expiry format MM/YY.'); return }
    setCard({ last4: digits.slice(-4), exp: expiry })
    setEditing(false)
    setNumber('')
    setExpiry('')
    setCardError('')
    setStatus(`Card ending ${digits.slice(-4)} saved. Simulated, nothing was stored.`)
  }

  const pay = (inv: Invoice) => {
    setPaying(inv.id)
    later(() => {
      setInvoices((list) => list.map((x) => (x.id === inv.id ? { ...x, status: 'paid', sub: 'Paid with card ending ' + card.last4 } : x)))
      setPaying(null)
      setStatus(`Invoice for ${inv.name} paid. Simulated.`)
    }, 900)
  }

  const callsLeft = Math.max(0, plan.calls - usage.calls)
  const seatsLeft = Math.max(0, plan.seats - usage.seats)
  const storageLeft = Math.max(0, plan.storage - usage.storage)
  const near = (v: number, max: number) => (v > max ? 'over' : v / max >= 0.9 ? 'near' : null)
  const flag = (v: number, max: number) => {
    const k = near(v, max)
    if (!k) return null
    return <span className={s.badge} data-tone={k === 'over' ? 'danger' : undefined}><AlertTriangle size={12} aria-hidden="true" />{k === 'over' ? 'Over limit' : 'Near limit'}</span>
  }
  const seatsFmt = (v: number) => num(v)

  return (
    <section className={s.root} aria-labelledby={`${groupId}-t`}>
      <header className={s.head}>
        <h3 id={`${groupId}-t`} className={s.title}>Billing</h3>
        <span className={`${s.muted} ${s.small}`}>Fieldnote Labs · Demo</span>
      </header>

      <div className={s.sec}>
        <div className={s.secHead}>
          <h4 className={s.label}>Current plan</h4>
          <span className={`${s.muted} ${s.small}`}>Billed {period}</span>
        </div>
        <AutoHeight>
          <AnimatePresence mode="wait" initial={false}>
            {picking ? (
              <motion.div key="picker" className={s.picker} {...(reduced ? fade : enter)}>
                <div className={s.pickerTop}>
                  <span className={s.label}>Choose a plan</span>
                  <SegmentedControl label="Billing period" value={choicePeriod} onValueChange={(v) => setChoicePeriod(v as Period)} options={periodOptions} />
                </div>
                <LayoutGroup id={groupId}>
                  <div className={s.plans} role="radiogroup" aria-label="Plans" onKeyDown={pickKey}>
                    {plans.map((p, i) => {
                      const blocked = usage.seats > p.seats
                      const on = p.id === choice
                      return (
                        <button key={p.id} ref={(n) => { radios.current[i] = n }} type="button" role="radio" aria-checked={on} disabled={blocked} tabIndex={on ? 0 : -1} className={s.plan} onClick={() => setChoice(p.id)}>
                          {on && <motion.span layoutId="plan-pick" className={s.planPick} transition={reduced ? { duration: 0 } : transitions.layout} />}
                          <span className={s.planTitle}>{p.name}</span>
                          <span className={s.planPrice}>${monthly(p, choicePeriod)} / month</span>
                          <span className={s.planFacts}>{blocked ? `Fits up to ${p.seats} seats, you use ${usage.seats}` : `${p.seats} seats · ${p.callsLabel} calls · ${p.storage >= 1000 ? '1 TB' : `${p.storage} GB`}`}</span>
                        </button>
                      )
                    })}
                  </div>
                </LayoutGroup>
                <div className={s.quote}>
                  <div className={s.quoteText} aria-live="polite">
                    <span className={`${s.muted} ${s.small}`}>Due today</span>
                    <span className={s.quoteAmount}><InlineCounter value={q.amount} prefix="$" decimals={2} /></span>
                    <span className={`${s.muted} ${s.small}`}>{q.note}</span>
                  </div>
                  <div className={s.quoteActions}>
                    <Button variant="secondary" size="sm" onClick={closePicker}>Cancel</Button>
                    <Button size="sm" disabled={unchanged} onClick={confirm}>Confirm change</Button>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div key="summary" className={s.rowSplit} {...(reduced ? fade : enter)}>
                <div style={{ minWidth: 0 }}>
                  <p className={s.planName}>
                    <AnimatePresence mode="popLayout" initial={false}><motion.span key={plan.name} style={{ display: 'inline-block' }} {...(reduced ? fade : enter)}>{plan.name}</motion.span></AnimatePresence>
                  </p>
                  <p className={s.meta}>Renews Oct 14, 2026</p>
                  <p className={`${s.meta} ${s.metaSmall}`}>{plan.seats} seats · {plan.callsLabel} API calls · {plan.storage >= 1000 ? '1 TB' : `${plan.storage} GB`}</p>
                </div>
                <div className={s.right}>
                  <div className={s.priceLine}>
                    <span><InlineCounter value={monthly(plan, period)} prefix="$" /></span>
                    <span className={s.muted}>/ month</span>
                  </div>
                  <Button ref={upgradeRef} size="sm" onClick={openPicker}>Upgrade</Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </AutoHeight>
      </div>

      <div className={s.sec}>
        <div className={s.secHead}><h4 className={s.label}>Payment method</h4></div>
        <AutoHeight>
          <div className={s.cardRow}>
            <div className={s.cardFace} aria-hidden="true">
              <div className={s.cardTop}>
                <svg className={s.chip} viewBox="0 0 24 18" fill="none" stroke="currentColor" strokeWidth="1.2"><rect x="1" y="1" width="22" height="16" rx="3" /><path d="M1 6h22M1 12h22M8 1v16M16 1v16" /></svg>
                <span>Business</span>
              </div>
              <div>
                <div className={s.cardHolder}>Fieldnote Labs</div>
                <div className={s.cardNum}>
                  <span><span className={s.dots}>••••</span><Digits value={card.last4} /></span>
                  <span>{card.exp}</span>
                </div>
              </div>
            </div>
            <div className={s.cardInfo}>
              <AnimatePresence mode="wait" initial={false}>
                {editing ? (
                  <motion.form key="edit" className={s.cardForm} {...(reduced ? fade : enter)} onSubmit={(e) => { e.preventDefault(); saveCard() }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setEditing(false); setCardError('') } }}>
                    <div className={s.fields}>
                      <input className={s.input} aria-label="Card number" inputMode="numeric" autoComplete="off" placeholder="Card number" maxLength={23} value={number} aria-invalid={!!cardError || undefined} onChange={(e) => { setNumber(e.target.value.replace(/[^\d ]/g, '')); setCardError('') }} autoFocus />
                      <input className={s.input} aria-label="Expiry" inputMode="numeric" autoComplete="off" placeholder="MM/YY" maxLength={5} value={expiry} aria-invalid={!!cardError || undefined} onChange={(e) => { setExpiry(e.target.value.replace(/[^\d/]/g, '')); setCardError('') }} />
                    </div>
                    <p className={s.err} role="alert">{cardError}</p>
                    <div className={s.formActions}>
                      <Button size="sm" type="submit">Save card</Button>
                      <Button size="sm" variant="secondary" type="button" onClick={() => { setEditing(false); setCardError('') }}>Cancel</Button>
                    </div>
                  </motion.form>
                ) : (
                  <motion.div key="view" className={s.cardInfo} {...(reduced ? fade : enter)}>
                    <p>Card ending {card.last4}</p>
                    <p className={`${s.muted} ${s.small}`}>Expires {card.exp}</p>
                    <Button ref={updateRef} className={s.btn} size="sm" variant="secondary" onClick={() => setEditing(true)}>Update</Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </AutoHeight>
      </div>

      <div className={s.sec}>
        <div className={s.secHead}>
          <h4 className={s.label}>Usage this period</h4>
          <span className={`${s.muted} ${s.small}`}>Sep 14 – Oct 13</span>
        </div>
        <div className={s.usage}>
          <UsageMeter label="Seats" value={usage.seats} max={plan.seats} left={`${seatsLeft} seats left`} figure={<><strong>{seatsFmt(usage.seats)}</strong><span className={s.muted}>of <InlineCounter value={plan.seats} /></span></>}>{flag(usage.seats, plan.seats)}</UsageMeter>
          <UsageMeter label="API calls" value={usage.calls} max={plan.calls} left={`${num(callsLeft)} calls left`} figure={<><strong><InlineCounter value={usage.calls} animateOnView /></strong><span className={s.muted}>of {plan.callsLabel}</span></>}>{flag(usage.calls, plan.calls)}</UsageMeter>
          <UsageMeter label="Storage" value={usage.storage} max={plan.storage} left={`${storageLeft.toFixed(1)} GB left`} figure={<><strong><InlineCounter value={usage.storage} decimals={1} animateOnView /></strong><span>GB</span><span className={s.muted}>of {plan.storage} GB</span></>}>{flag(usage.storage, plan.storage)}</UsageMeter>
        </div>
      </div>

      <div className={s.sec}>
        <div className={s.secHead}>
          <h4 className={s.label}>Invoices</h4>
          <span className={s.who}><img className={s.avatar} src={v2Avatar('Emma Collins')} alt="" width={24} height={24} />Emma Collins</span>
        </div>
        <ul className={s.invoices} aria-label="Invoices">
          <AnimatePresence initial={false}>
            {invoices.map((inv) => (
              <motion.li key={inv.id} className={s.inv} layout="position" transition={reduced ? { duration: 0 } : transitions.layout}>
                <span className={s.invDate}>{inv.date}</span>
                <span>
                  <span className={s.invName}>{inv.name}</span>
                  <AnimatePresence mode="popLayout" initial={false}><motion.span key={inv.sub} className={s.invSub} {...(reduced ? fade : enter)}>{inv.sub}</motion.span></AnimatePresence>
                </span>
                <span className={s.amount}>{fmt(inv.amount)}</span>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={inv.status} className={s.pill} data-tone={statusTone[inv.status]} {...(reduced ? fade : enter)}>{statusIcon[inv.status]}{statusText[inv.status]}</motion.span>
                </AnimatePresence>
                {inv.status === 'failed' ? <Button className={s.pay} size="sm" variant="secondary" loading={paying === inv.id} onClick={() => pay(inv)}>Pay now</Button> : <span />}
                <Button className={s.dl} size="sm" variant="ghost" iconOnly aria-label={`Download invoice ${inv.name}, ${inv.date}`} onClick={() => setStatus(`Invoice ${inv.name}, ${inv.date} downloaded. Simulated.`)}><Download size={16} aria-hidden="true" /></Button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{status}</p>
    </section>
  )
}
