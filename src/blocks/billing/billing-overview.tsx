'use client'
import { AnimatePresence, LayoutGroup, motion, useInView } from 'motion/react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { AlertTriangle, Check, Clock, Download, RotateCcw, Undo2 } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { enter, fade, transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import s from './billing-overview.module.css'

type Period = 'monthly' | 'yearly'
type InvoiceStatus = 'settled' | 'refused' | 'open' | 'credited'
type TabId = 'charges' | 'allowance'
interface Plan { id: string; name: string; price: number; volunteers: number; lots: number; frame: number; lotsLabel: string }
interface Invoice { id: string; date: string; name: string; sub: string; amount: number; status: InvoiceStatus }

const plans: Plan[] = [
  { id: 'seedling', name: 'Seedling', price: 19, volunteers: 4, lots: 120, frame: 6, lotsLabel: '120' },
  { id: 'sapling', name: 'Sapling', price: 68, volunteers: 12, lots: 480, frame: 30, lotsLabel: '480' },
  { id: 'canopy', name: 'Canopy', price: 190, volunteers: 36, lots: 2400, frame: 150, lotsLabel: '2,400' },
]
const usage = { volunteers: 9, lots: 452, frame: 12.5 }
const DAYS_LEFT = 11
const DAYS_IN_PERIOD = 30
const SEGMENTS = 20
const invoiceSeed: Invoice[] = [
  { id: 'a', date: '2 Nov 2026', name: 'Sapling plan', sub: 'Covers 2 Nov to 1 Dec', amount: 68, status: 'settled' },
  { id: 'b', date: '27 Oct 2026', name: 'Second propagation bench', sub: 'The card issuer declined this charge', amount: 14, status: 'refused' },
  { id: 'c', date: '18 Oct 2026', name: 'Hedge laying course, five places', sub: 'Waiting for a bank transfer by 17 Nov', amount: 180, status: 'open' },
  { id: 'd', date: '2 Oct 2026', name: 'Sapling plan', sub: 'Covers 2 Oct to 1 Nov', amount: 68, status: 'settled' },
  { id: 'e', date: '19 Sep 2026', name: 'Returned seed trays', sub: 'Sent back to the card', amount: -22, status: 'credited' },
]
const periodOptions = [{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly, 20% off' }]

const monthly = (plan: Plan, period: Period) => (period === 'yearly' ? Math.round(plan.price * 0.8) : plan.price)
const fmt = (n: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)
const num = (n: number) => new Intl.NumberFormat('en-GB').format(n)

/** Prorated quote for moving from the current plan and period to a new one. Replace with the figures from your own billing service. */
function quote(from: Plan, fromPeriod: Period, to: Plan, toPeriod: Period) {
  if (from.id === to.id && fromPeriod === toPeriod) return { amount: 0, note: 'You are already on this plan.' }
  if (fromPeriod === toPeriod) {
    const delta = (monthly(to, toPeriod) - monthly(from, fromPeriod)) * (DAYS_LEFT / DAYS_IN_PERIOD)
    return delta >= 0
      ? { amount: delta, note: `Covers the ${DAYS_LEFT} days that remain in this period.` }
      : { amount: 0, note: `Takes effect at the next renewal. ${fmt(-delta)} stays on the account as credit.` }
  }
  const credit = monthly(from, fromPeriod) * (DAYS_LEFT / DAYS_IN_PERIOD)
  const total = toPeriod === 'yearly' ? monthly(to, 'yearly') * 12 : monthly(to, 'monthly')
  return { amount: Math.max(0, total - credit), note: `A fresh ${toPeriod} period begins today, minus ${fmt(credit)} for the days already paid for.` }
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
    <motion.div className={s.clip} initial={false} animate={{ height }} transition={reduced ? transitions.instant : transitions.collapse}>
      <div ref={inner}>{children}</div>
    </motion.div>
  )
}

/** Card digits that turn one column at a time. */
function Digits({ value }: { value: string }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.digits}>
      <span className={s.sr}>{value}</span>
      {[...value].map((ch, i) => (
        <span key={i} className={s.digit} aria-hidden="true">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={ch}
              initial={reduced ? { opacity: 0 } : { y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduced ? { opacity: 0 } : { y: '-100%', opacity: 0 }}
              transition={reduced ? transitions.instant : { ...transitions.number, delay: i * stagger.item }}
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  )
}

/** One row of the allowance table. The scale is a strip of twenty cells that rise in turn when the row scrolls into view. */
function AllowanceRow({ label, value, max, figure, left }: { label: string; value: number; max: number; figure: ReactNode; left: string }) {
  const ref = useRef<HTMLTableRowElement>(null)
  const seen = useInView(ref, { once: true, amount: 0.3 })
  const reduced = useReducedMotion()
  const ratio = value / max
  const pct = Math.round(ratio * 100)
  const lit = Math.min(SEGMENTS, Math.round(ratio * SEGMENTS))
  const tone = ratio > 1 ? 'danger' : ratio >= 0.9 ? 'warning' : undefined
  return (
    <tr ref={ref} className={s.arow}>
      <th scope="row" className={s.aname}>
        <span>{label}</span>
        {tone && <span className={s.badge} data-tone={tone}><AlertTriangle size={iconSize.xs} aria-hidden="true" />{tone === 'danger' ? 'Over the limit' : 'Nearly used up'}</span>}
      </th>
      <td className={s.afigure}>{figure}</td>
      <td className={s.ascale}>
        <div className={s.strip} role="meter" aria-label={`${label} used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pct)}>
          {Array.from({ length: SEGMENTS }, (_, i) => (
            <motion.i
              key={i}
              className={s.cell}
              data-on={i < lit || undefined}
              data-tone={tone}
              initial={false}
              animate={{ scaleY: seen || reduced ? 1 : 0.25, opacity: seen || reduced ? 1 : 0.4 }}
              transition={reduced ? transitions.instant : { ...transitions.number, delay: i * stagger.item }}
            />
          ))}
        </div>
      </td>
      <td className={s.aleft}>{pct}% used, {left}</td>
    </tr>
  )
}

const statusIcon = { settled: <Check size={iconSize.xs} aria-hidden="true" />, refused: <RotateCcw size={iconSize.xs} aria-hidden="true" />, open: <Clock size={iconSize.xs} aria-hidden="true" />, credited: <Undo2 size={iconSize.xs} aria-hidden="true" /> }
const statusText = { settled: 'Settled', refused: 'Declined', open: 'Awaiting transfer', credited: 'Credited' }
const statusTone = { settled: 'success', refused: 'danger', open: 'warning', credited: 'neutral' } as const

/** A billing page for a plant nursery account. Account facts sit in a left margin column. The main area opens on charges as a dated ledger and switches to the allowance table. Changing the plan and the card both open in place. Every charge is simulated. */
export function BillingOverview() {
  const reduced = useReducedMotion()
  const groupId = useId()
  const later = useTimeout()
  const [tab, setTab] = useState<TabId>('charges')
  const [planId, setPlanId] = useState('sapling')
  const [period, setPeriod] = useState<Period>('monthly')
  const [picking, setPicking] = useState(false)
  const [choice, setChoice] = useState('sapling')
  const [choicePeriod, setChoicePeriod] = useState<Period>('monthly')
  const [card, setCard] = useState({ last4: '3068', exp: '08/28' })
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
  const tabs = useRef<Array<HTMLButtonElement | null>>([])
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
    setStatus(`You are now on ${target.name}, billed ${choicePeriod}. Simulated, nothing was charged.`)
  }
  const pickKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') { e.stopPropagation(); closePicker(); return }
    const enabled = plans.map((p, i) => ({ p, i })).filter(({ p }) => usage.volunteers <= p.volunteers)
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
  const tabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const order: TabId[] = ['charges', 'allowance']
    const at = order.indexOf(tab)
    let next = -1
    if (e.key === 'ArrowRight') next = (at + 1) % order.length
    else if (e.key === 'ArrowLeft') next = (at - 1 + order.length) % order.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = order.length - 1
    if (next < 0) return
    e.preventDefault()
    setTab(order[next])
    tabs.current[next]?.focus()
  }

  const saveCard = () => {
    const digits = number.replace(/\D/g, '')
    if (digits.length < 12) { setCardError('Type the whole card number.'); return }
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) { setCardError('Type the expiry as MM/YY.'); return }
    setCard({ last4: digits.slice(-4), exp: expiry })
    setEditing(false)
    setNumber('')
    setExpiry('')
    setCardError('')
    setStatus(`Card ending ${digits.slice(-4)} is now the one on file. Simulated, nothing was stored.`)
  }

  const pay = (inv: Invoice) => {
    setPaying(inv.id)
    later(() => {
      setInvoices((list) => list.map((x) => (x.id === inv.id ? { ...x, status: 'settled', sub: `Paid with the card ending ${card.last4}` } : x)))
      setPaying(null)
      setStatus(`${inv.name} is settled. Simulated.`)
    }, 900)
  }

  const owing = invoices.filter((x) => x.status === 'refused' || x.status === 'open')
  const owed = owing.reduce((sum, x) => sum + x.amount, 0)
  const lotsLeft = Math.max(0, plan.lots - usage.lots)
  const volunteersLeft = Math.max(0, plan.volunteers - usage.volunteers)
  const frameLeft = Math.max(0, plan.frame - usage.frame)
  const shownFrame = (p: Plan) => `${p.frame} m²`
  const swap = reduced ? fade : enter

  return (
    <section className={s.root} data-house="" aria-labelledby={`${groupId}-t`}>
      <header className={s.head}>
        <h3 id={`${groupId}-t`} className={s.title}>Marrowgate billing</h3>
        <span className={s.headNote}>Sample account, billed {period}.</span>
      </header>

      <div className={s.body}>
        <aside className={s.aside} aria-label="Account">
          <div className={s.band}><h4 className={s.bandTitle}>Plan</h4></div>
          <div className={s.asideBlock}>
            <p className={s.planName}>
              <AnimatePresence mode="popLayout" initial={false}><motion.span key={plan.name} className={s.swap} {...swap}>{plan.name}</motion.span></AnimatePresence>
            </p>
            <p className={s.priceLine}>
              <InlineCounter value={monthly(plan, period)} prefix="£" />
              <span className={s.priceUnit}>a month</span>
            </p>
            <dl className={s.facts}>
              <div><dt>Renews</dt><dd>2 Dec 2026</dd></div>
              <div><dt>Volunteers</dt><dd>{plan.volunteers}</dd></div>
              <div><dt>Plant lots</dt><dd>{plan.lotsLabel}</dd></div>
              <div><dt>Cold frame</dt><dd>{shownFrame(plan)}</dd></div>
            </dl>
            <Button ref={upgradeRef} size="sm" variant="secondary" aria-expanded={picking} onClick={() => (picking ? closePicker() : openPicker())}>Change plan</Button>
          </div>

          <div className={s.band}><h4 className={s.bandTitle}>Card</h4></div>
          <AutoHeight>
            <AnimatePresence mode="wait" initial={false}>
              {editing ? (
                <motion.form key="edit" className={s.cardForm} {...swap} onSubmit={(e) => { e.preventDefault(); saveCard() }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setEditing(false); setCardError('') } }}>
                  <input className={s.input} aria-label="Card number" inputMode="numeric" autoComplete="off" placeholder="Card number" maxLength={23} value={number} aria-invalid={!!cardError || undefined} onChange={(e) => { setNumber(e.target.value.replace(/[^\d ]/g, '')); setCardError('') }} autoFocus />
                  <input className={s.input} aria-label="Expiry" inputMode="numeric" autoComplete="off" placeholder="MM/YY" maxLength={5} value={expiry} aria-invalid={!!cardError || undefined} onChange={(e) => { setExpiry(e.target.value.replace(/[^\d/]/g, '')); setCardError('') }} />
                  <p className={s.err} role="alert">{cardError}</p>
                  <div className={s.formActions}>
                    <Button size="sm" type="submit">Save card</Button>
                    <Button size="sm" variant="secondary" type="button" onClick={() => { setEditing(false); setCardError('') }}>Cancel</Button>
                  </div>
                </motion.form>
              ) : (
                <motion.div key="view" className={s.asideBlock} {...swap}>
                  <p className={s.cardLine}>Ends in <span className={s.dots} aria-hidden="true">••••</span><Digits value={card.last4} /></p>
                  <p className={s.cardMeta}>Expires {card.exp}</p>
                  <Button ref={updateRef} size="sm" variant="secondary" onClick={() => setEditing(true)}>Update</Button>
                </motion.div>
              )}
            </AnimatePresence>
          </AutoHeight>

          <div className={s.band}><h4 className={s.bandTitle}>Billing contact</h4></div>
          <div className={s.who}>
            <img className={s.avatar} src={v2Avatar('Orla Vandermeer')} alt="" width={32} height={32} />
            <span>Orla Vandermeer</span>
          </div>
        </aside>

        <div className={s.main}>
          <AutoHeight>
            <AnimatePresence initial={false}>
              {picking && (
                <motion.section key="picker" className={s.picker} aria-label="Choose a plan" {...swap}>
                  <SegmentedControl label="Billing period" value={choicePeriod} onValueChange={(v) => setChoicePeriod(v as Period)} options={periodOptions} />
                  <LayoutGroup id={groupId}>
                    <div className={s.plans} role="radiogroup" aria-label="Plans" onKeyDown={pickKey}>
                      {plans.map((p, i) => {
                        const blocked = usage.volunteers > p.volunteers
                        const on = p.id === choice
                        return (
                          <button key={p.id} ref={(n) => { radios.current[i] = n }} type="button" role="radio" aria-checked={on} disabled={blocked} tabIndex={on ? 0 : -1} className={s.plan} onClick={() => setChoice(p.id)}>
                            {on && <motion.span layoutId="plan-pick" className={s.planPick} transition={reduced ? transitions.instant : transitions.layout} />}
                            <span className={s.planTitle}>{p.name}</span>
                            <span className={s.planPrice}>£{monthly(p, choicePeriod)} a month</span>
                            <span className={s.planFacts}>{blocked ? `Seats ${p.volunteers} volunteers, you have ${usage.volunteers}` : `${p.volunteers} volunteers, ${p.lotsLabel} plant lots, ${shownFrame(p)} of cold frame`}</span>
                          </button>
                        )
                      })}
                    </div>
                  </LayoutGroup>
                  <div className={s.quote}>
                    <div className={s.quoteText} aria-live="polite">
                      <span className={s.quoteLabel}>To pay today</span>
                      <span className={s.quoteAmount}><InlineCounter value={q.amount} prefix="£" decimals={2} /></span>
                      <span className={s.quoteLabel}>{q.note}</span>
                    </div>
                    <div className={s.quoteActions}>
                      <Button variant="secondary" size="sm" onClick={closePicker}>Cancel</Button>
                      <Button size="sm" disabled={unchanged} onClick={confirm}>Confirm change</Button>
                    </div>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>
          </AutoHeight>

          <LayoutGroup id={`${groupId}-tabs`}>
            <div className={s.tabbar} role="tablist" aria-label="Billing sections" onKeyDown={tabKey}>
              <button ref={(n) => { tabs.current[0] = n }} type="button" role="tab" id={`${groupId}-tab-charges`} aria-selected={tab === 'charges'} aria-controls={`${groupId}-panel`} tabIndex={tab === 'charges' ? 0 : -1} className={s.tab} onClick={() => setTab('charges')}>
                Charges{owing.length > 0 && <span className={s.tabCount}>{owing.length} unpaid</span>}
                {tab === 'charges' && <motion.span layoutId="billing-tab" className={s.tabLine} transition={reduced ? transitions.instant : transitions.layout} />}
              </button>
              <button ref={(n) => { tabs.current[1] = n }} type="button" role="tab" id={`${groupId}-tab-allowance`} aria-selected={tab === 'allowance'} aria-controls={`${groupId}-panel`} tabIndex={tab === 'allowance' ? 0 : -1} className={s.tab} onClick={() => setTab('allowance')}>
                Allowance
                {tab === 'allowance' && <motion.span layoutId="billing-tab" className={s.tabLine} transition={reduced ? transitions.instant : transitions.layout} />}
              </button>
            </div>
          </LayoutGroup>

          <div id={`${groupId}-panel`} role="tabpanel" aria-labelledby={`${groupId}-tab-${tab}`}>
            <AnimatePresence mode="wait" initial={false}>
              {tab === 'charges' ? (
                <motion.div key="charges" {...swap}>
                  <p className={s.balance}>
                    {owing.length ? <>Open balance <strong>{fmt(owed)}</strong> across {owing.length} {owing.length === 1 ? 'charge' : 'charges'}.</> : 'Nothing is waiting to be paid.'}
                  </p>
                  <ul className={s.ledger} aria-label="Charges">
                    <AnimatePresence initial={false}>
                      {invoices.map((inv) => {
                        const [day, mon] = inv.date.split(' ')
                        const payable = inv.status === 'refused' || inv.status === 'open'
                        return (
                          <motion.li key={inv.id} className={s.entry} layout="position" transition={reduced ? transitions.instant : transitions.layout}>
                            <span className={s.stamp} aria-hidden="true"><span className={s.stampDay}>{day}</span><span className={s.stampMon}>{mon}</span></span>
                            <span className={s.entryMain}>
                              <span className={s.entryName}>{inv.name}</span>
                              <AnimatePresence mode="popLayout" initial={false}><motion.span key={inv.sub} className={s.entrySub} {...swap}>{inv.date}. {inv.sub}</motion.span></AnimatePresence>
                            </span>
                            <span className={s.amount}>{fmt(inv.amount)}</span>
                            <AnimatePresence mode="popLayout" initial={false}>
                              <motion.span key={inv.status} className={s.pill} data-tone={statusTone[inv.status]} {...swap}>{statusIcon[inv.status]}{statusText[inv.status]}</motion.span>
                            </AnimatePresence>
                            <span className={s.entryActions}>
                              {payable && <Button size="sm" variant="secondary" loading={paying === inv.id} aria-label={`Settle now: ${inv.name}`} onClick={() => pay(inv)}>Settle now</Button>}
                              <Button size="sm" variant="ghost" iconOnly aria-label={`Download receipt for ${inv.name}, ${inv.date}`} onClick={() => setStatus(`Receipt for ${inv.name}, ${inv.date} downloaded. Simulated.`)}><Download size={iconSize.md} aria-hidden="true" /></Button>
                            </span>
                          </motion.li>
                        )
                      })}
                    </AnimatePresence>
                  </ul>
                </motion.div>
              ) : (
                <motion.div key="allowance" {...swap}>
                  <p className={s.balance}>Period from 2 Nov to 1 Dec. Cells fill as the allowance is used.</p>
                  <div className={s.tableWrap}>
                    <table className={s.table}>
                      <caption className={s.sr}>Allowance used in this billing period</caption>
                      <thead><tr><th scope="col">Allowance</th><th scope="col">Used of limit</th><th scope="col">Scale</th><th scope="col">Remaining</th></tr></thead>
                      <tbody>
                        <AllowanceRow label="Volunteers" value={usage.volunteers} max={plan.volunteers} left={`${volunteersLeft} places free`} figure={<><strong>{usage.volunteers}</strong> of <InlineCounter value={plan.volunteers} /></>} />
                        <AllowanceRow label="Plant lots posted" value={usage.lots} max={plan.lots} left={`${num(lotsLeft)} lots free`} figure={<><strong><InlineCounter value={usage.lots} animateOnView /></strong> of {plan.lotsLabel}</>} />
                        <AllowanceRow label="Cold frame space" value={usage.frame} max={plan.frame} left={`${frameLeft.toFixed(1)} m² free`} figure={<><strong><InlineCounter value={usage.frame} decimals={1} animateOnView /></strong> of {plan.frame} m²</>} />
                      </tbody>
                    </table>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{status}</p>
    </section>
  )
}
