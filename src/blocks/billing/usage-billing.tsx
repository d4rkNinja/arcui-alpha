'use client'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { CalendarCheck, Check, Clock, Download, Fuel, Loader, Plus, Ship, Trash2, Users } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { collapse, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { InlineCounter } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Switch } from '../../components/inputs/switch/switch'
import s from './usage-billing.module.css'

export type MeterUnit = 'requests' | 'gigabytes' | 'minutes' | 'invocations' | 'seats'
export interface BillingMeter {
  id: string
  name: string
  unit: MeterUnit
  used: number
  limit: number
  /** Price label for usage past the limit. */
  overage?: string
}
export interface BillingPlan {
  id: string
  name: string
  /** Monthly price in the billing currency. */
  price: number
  /** Limits keyed by meter id. */
  limits: Record<string, number>
  perks: string[]
}
export interface SpendAlert {
  id: string
  amount: number
  email: boolean
  slack: boolean
}
export interface BillingInvoice {
  id: string
  number: string
  period: string
  issued: string
  amount: number
  status: 'paid' | 'open' | 'failed'
}
export interface BillingPeriod {
  label: string
  /** First day, like "Mar 1". */
  start: string
  days: number
  /** Which day of the period it is. */
  today: number
}

const billingPeriod: BillingPeriod = { label: 'Sep 1 to Sep 30', start: 'Sep 1', days: 30, today: 17 }
const dailySpend = [14, 19, 23, 17, 28, 31, 22, 18, 26, 33, 29, 24, 36, 31, 27, 38, 34.5]
const sampleMeters: BillingMeter[] = [
  { id: 'launch', name: 'Coached launch outings', unit: 'requests', used: 96, limit: 120, overage: '7.50 per outing' },
  { id: 'fuel', name: 'Launch fuel', unit: 'gigabytes', used: 133, limit: 250, overage: '1.75 per litre' },
  { id: 'erg', name: 'Erg room time', unit: 'minutes', used: 4210, limit: 5400, overage: '0.18 per minute' },
  { id: 'bookings', name: 'Boat bookings', unit: 'invocations', used: 361, limit: 450, overage: '0.95 per booking' },
  { id: 'rowers', name: 'Rowers on the roll', unit: 'seats', used: 13, limit: 14, overage: '15 per rower' },
]
const currentPlan: BillingPlan = {
  id: 'squad', name: 'Club crew', price: 385,
  limits: { launch: 120, fuel: 250, erg: 5400, bookings: 450, rowers: 14 },
  perks: ['120 coached outings', '250 litres of fuel', '5,400 erg room minutes', 'Evening coach cover'],
}
const upgradePlan: BillingPlan = {
  id: 'performance', name: 'Regatta crew', price: 640,
  limits: { launch: 260, fuel: 500, erg: 10_000, bookings: 900, rowers: 30 },
  perks: ['260 coached outings', '500 litres of fuel', '10,000 erg room minutes', 'Dawn and evening coach cover'],
}
const spendAlerts: SpendAlert[] = [
  { id: 'a1', amount: 600, email: true, slack: false },
  { id: 'a2', amount: 850, email: true, slack: true },
]
const invoices: BillingInvoice[] = [
  { id: 'i3', number: 'HL-0342', period: 'Aug 1 to Aug 31', issued: 'Sep 1', amount: 731.4, status: 'open' },
  { id: 'i2', number: 'HL-0309', period: 'Jul 1 to Jul 31', issued: 'Aug 1', amount: 668.85, status: 'paid' },
  { id: 'i1', number: 'HL-0274', period: 'Jun 1 to Jun 30', issued: 'Jul 1', amount: 590.2, status: 'failed' },
]
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dateAt = (start: string, offset: number) => {
  const [m, d] = start.split(' ')
  const t = new Date(Date.UTC(2000, Math.max(0, months.indexOf(m)), Number(d) + offset))
  return `${months[t.getUTCMonth()]} ${t.getUTCDate()}`
}

export interface UsageBillingProps {
  /** The current billing period and which day it is. */
  period?: BillingPeriod
  /** Charges per day so far. Its length is the number of days elapsed. */
  daily?: number[]
  /** Monthly budget drawn on the chart. */
  budget?: number
  /** Metered shed resources with usage and limits. */
  meters?: BillingMeter[]
  /** The current plan. */
  plan?: BillingPlan
  /** The plan offered in the upgrade panel. Pass null to hide the offer. */
  upgrade?: BillingPlan | null
  /** Initial spend alerts. */
  defaultAlerts?: SpendAlert[]
  /** Called whenever alerts are added, edited or removed. */
  onAlertsChange?: (alerts: SpendAlert[]) => void
  /** Past invoices. */
  invoices?: BillingInvoice[]
  /** Card shown in the plan strip and in the upgrade panel. */
  payment?: { brand: string; last4: string; expires: string }
  /** Runs the upgrade. Reject to show a declined message. Without it the upgrade is simulated. */
  onUpgrade?: (plan: BillingPlan) => Promise<void> | void
  /** Fetches an invoice PDF. Without it the download is simulated. */
  onDownloadInvoice?: (invoice: BillingInvoice) => Promise<void> | void
  /** ISO currency code for every amount. */
  currency?: string
  /** Extra class on the root. */
  className?: string
}

const unitIcon = { requests: Ship, gigabytes: Fuel, minutes: Clock, invocations: CalendarCheck, seats: Users } as const
const SEGMENTS = 20
const trim = (n: number) => String(Number(n.toFixed(2)))
function fmtValue(unit: MeterUnit, n: number) {
  if (unit === 'requests') return `${Math.round(n)} outings`
  if (unit === 'gigabytes') return `${trim(n)} L`
  if (unit === 'minutes') return `${Math.round(n).toLocaleString('en-US')} min`
  if (unit === 'invocations') return `${Math.round(n).toLocaleString('en-US')} bookings`
  return `${Math.round(n)} ${Math.round(n) === 1 ? 'rower' : 'rowers'}`
}

function useWidth(ref: RefObject<HTMLElement | null>, fallback = 320) {
  const [w, setW] = useState(fallback)
  useEffect(() => {
    const node = ref.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setW(Math.max(120, Math.round(e.contentRect.width))))
    ro.observe(node)
    return () => ro.disconnect()
  }, [ref])
  return w
}

function Section({ title, aside, id, children }: { title: string; aside?: ReactNode; id: string; children: ReactNode }) {
  return (
    <section className={s.sec} aria-labelledby={id}>
      <div className={s.secMargin}>
        <h3 className={s.h3} id={id}>{title}</h3>
        {aside}
      </div>
      <div className={s.secBody}>{children}</div>
    </section>
  )
}

/** Running costs for a rowing club: allowances drawn as segmented gauges in a two column grid, a spend chart with a pace forecast, budget alerts, an inline plan change and past invoices. */
export function UsageBilling({
  period = billingPeriod,
  daily = dailySpend,
  budget = 900,
  meters = sampleMeters,
  plan: planProp = currentPlan,
  upgrade: upgradeProp = upgradePlan,
  defaultAlerts = spendAlerts,
  onAlertsChange,
  invoices: invoiceList = invoices,
  payment = { brand: 'Quay Card', last4: '7314', expires: '08/28' },
  onUpgrade,
  onDownloadInvoice,
  currency = 'GBP',
  className,
}: UsageBillingProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  const money = useMemo(() => {
    const f = new Intl.NumberFormat('en-US', { style: 'currency', currency })
    const g = new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 })
    return { full: (n: number) => f.format(n), whole: (n: number) => g.format(n), symbol: f.formatToParts(0).find((p) => p.type === 'currency')?.value ?? '' }
  }, [currency])

  const [plan, setPlan] = useState(planProp)
  const [offer, setOffer] = useState<BillingPlan | null>(upgradeProp)
  const [alerts, setAlerts] = useState(defaultAlerts)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [sheet, setSheet] = useState(false)
  const [upState, setUpState] = useState<'idle' | 'pending' | 'error'>('idle')
  const [note, setNote] = useState('')
  const [alertFocus, setAlertFocus] = useState(false)
  const upTitle = useRef<HTMLHeadingElement>(null)
  const upButton = useRef<HTMLButtonElement>(null)
  const planHeading = useRef<HTMLParagraphElement>(null)

  const elapsed = Math.min(daily.length, period.days)
  const cumulative = useMemo(() => daily.slice(0, elapsed).reduce<number[]>((a, v) => [...a, (a[a.length - 1] ?? 0) + v], []), [daily, elapsed])
  const spent = cumulative[cumulative.length - 1] ?? 0
  const last7 = daily.slice(Math.max(0, elapsed - 7), elapsed)
  const avg7 = last7.length ? last7.reduce((a, b) => a + b, 0) / last7.length : 0
  const projected = spent + avg7 * Math.max(0, period.days - elapsed)
  const ratio = period.days / Math.max(1, period.today)

  const rows = meters.map((m) => {
    const limit = plan.limits[m.id] ?? m.limit
    const proj = m.unit === 'seats' ? m.used : m.used * ratio
    const share = m.used / limit
    const level: 'ok' | 'warning' | 'danger' = share >= 0.9 ? 'danger' : proj > limit || share >= 0.8 ? 'warning' : 'ok'
    const over = Math.round((proj / limit - 1) * 100)
    const left = limit - m.used
    const caption = proj > limit ? `At this pace the club reaches ${fmtValue(m.unit, proj)}, ${over}% past the allowance` : share >= 0.9 ? `Only ${fmtValue(m.unit, left)} still unused` : `Pace points to ${fmtValue(m.unit, proj)} by the end`
    return { m, limit, proj, level, caption }
  })

  const setAlertList = (next: SpendAlert[]) => { setAlerts(next); onAlertsChange?.(next) }
  const amountOf = (a: SpendAlert) => { const d = drafts[a.id]; const n = d === undefined ? a.amount : Number(d); return Number.isFinite(n) ? n : a.amount }
  const commitAmount = (a: SpendAlert) => {
    const d = drafts[a.id]
    if (d === undefined) return
    const n = Math.max(0, Math.round(Number(d) || 0))
    setDrafts((cur) => {
      const rest = { ...cur }
      delete rest[a.id]
      return rest
    })
    setAlertList([...alerts.map((x) => (x.id === a.id ? { ...x, amount: n } : x))].sort((x, y) => x.amount - y.amount))
  }

  useEffect(() => {
    if (!sheet) return
    const t = window.requestAnimationFrame(() => upTitle.current?.focus())
    return () => window.cancelAnimationFrame(t)
  }, [sheet])
  const closeSheet = () => {
    setSheet(false)
    window.requestAnimationFrame(() => upButton.current?.focus())
  }
  const confirm = async () => {
    if (!offer) return
    setUpState('pending')
    try {
      if (onUpgrade) await onUpgrade(offer)
      else await new Promise<void>((resolve) => later(resolve, 1000))
      if (!alive.current) return
      setPlan(offer)
      setOffer(null)
      setSheet(false)
      setNote(`Now on ${offer.name}. The larger allowances apply straight away.`)
      window.requestAnimationFrame(() => planHeading.current?.focus())
    } catch {
      if (alive.current) setUpState('error')
    }
  }

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <div data-house className={`${s.root} ${className ?? ''}`}>
        <header className={s.head}>
          <h2 className={s.h2}>Boathouse running costs</h2>
          <p className={s.sub}>{period.label}. {period.today} days in, {Math.max(0, period.days - period.today)} to go.</p>
        </header>

        <section className={s.planStrip} aria-label="Plan">
          <div className={s.planMain}>
            <p className={s.planName} ref={planHeading} tabIndex={-1}><span className={s.big}>{plan.name}</span> <span className={s.sub}>{money.whole(plan.price)} a month</span></p>
            <p className={s.sub}>Next charge {dateAt(period.start, period.days)} to {payment.brand} ending {payment.last4}</p>
          </div>
          <ul className={s.perks}>{plan.perks.map((p) => <li key={p}><Check size={iconSize.sm} aria-hidden="true" />{p}</li>)}</ul>
          {offer
            ? <Button ref={upButton} onClick={() => { setUpState('idle'); setSheet((o) => !o) }} aria-expanded={sheet} aria-controls={`${uid}-up`} className={s.upgradeBtn}>Move up to {offer.name}</Button>
            : <p className={s.sub}>No larger plan is on offer.</p>}
        </section>

        <AnimatePresence initial={false}>
          {sheet && offer && (
            <motion.section id={`${uid}-up`} className={s.upgrade} aria-labelledby={`${uid}-uptitle`} {...collapse}
              onKeyDown={(e) => { if (e.key === 'Escape' && upState !== 'pending') { e.stopPropagation(); closeSheet() } }}>
              <div className={s.upInner}>
                <h3 id={`${uid}-uptitle`} ref={upTitle} tabIndex={-1} className={s.upTitle}>Move up to {offer.name}</h3>
                <p className={s.sub}>{money.whole(offer.price)} a month, billed to {payment.brand} ending {payment.last4}. Nothing is charged in this preview.</p>
                <ul className={s.limits}>
                  {meters.map((m) => (
                    <li key={m.id}><span>{m.name}</span><span className={s.limitVals}>{fmtValue(m.unit, plan.limits[m.id] ?? m.limit)} to <strong className={s.used}>{fmtValue(m.unit, offer.limits[m.id] ?? m.limit)}</strong>{m.overage && <span className={`${s.hideNarrow} ${s.sub}`}>, then {money.symbol}{m.overage}</span>}</span></li>
                  ))}
                </ul>
                <p className={s.srOnly} role="status">{upState === 'pending' ? 'Processing the upgrade' : ''}</p>
                {upState === 'error' && <p className={s.error} role="alert">The bank declined that card. Try another card.</p>}
                <div className={s.upActions}>
                  <Button variant="secondary" disabled={upState === 'pending'} onClick={closeSheet}>Cancel</Button>
                  <Button loading={upState === 'pending'} onClick={() => void confirm()}>Confirm upgrade</Button>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        <Section id={`${uid}-usage`} title="Allowances" aside={<span className={s.sub}>Reset on {dateAt(period.start, period.days)}</span>}>
          <ul className={s.meters}>
            {rows.map(({ m, limit, proj, level, caption }, i) => {
              const Icon = unitIcon[m.unit]
              const filled = Math.min(SEGMENTS, Math.round((m.used / limit) * SEGMENTS))
              const reach = Math.min(SEGMENTS, Math.max(filled, Math.round((proj / limit) * SEGMENTS)))
              return (
                <li key={m.id} className={s.meter} data-level={level}>
                  <span className={s.meterName}><Icon size={iconSize.sm} aria-hidden="true" />{m.name}</span>
                  <span className={s.meterValue}><span className={s.used}>{fmtValue(m.unit, m.used)}</span> <span className={s.of}>of {fmtValue(m.unit, limit)}</span></span>
                  <div className={s.track} role="meter" aria-label={m.name} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={m.used}
                    aria-valuetext={`${fmtValue(m.unit, m.used)} of ${fmtValue(m.unit, limit)}. ${caption}${level !== 'ok' ? '. Near the limit' : ''}`}>
                    {Array.from({ length: SEGMENTS }, (_, k) => (
                      <motion.span
                        key={k}
                        className={s.cell}
                        data-state={k < filled ? 'used' : k < reach ? 'pace' : 'free'}
                        initial={{ scaleY: 0.2, opacity: 0 }}
                        animate={{ scaleY: 1, opacity: 1 }}
                        transition={{ ...transitions.spring, delay: i * stagger.item + k * (stagger.item / 4) }}
                      />
                    ))}
                  </div>
                  <p className={s.caption} data-level={level}>{level === 'ok' ? '' : <span className={s.flag}>{level === 'danger' ? 'Almost used' : 'Running high'}</span>}{caption}</p>
                </li>
              )
            })}
          </ul>
        </Section>

        <Section id={`${uid}-spend`} title="Spend this period">
          <dl className={s.stats}>
            <div><dt className={s.label}>Spent</dt><dd className={s.big}><InlineCounter value={Math.round(spent * 100) / 100} prefix={money.symbol} decimals={2} /></dd></div>
            <div><dt className={s.label}>Forecast at this pace</dt><dd>{money.full(projected)}</dd></div>
            <div><dt className={s.label}>Spending cap</dt><dd>{money.full(budget)}</dd></div>
          </dl>
          <SpendChart period={period} cumulative={cumulative} avg7={avg7} budget={budget} projected={projected}
            alerts={alerts.map((a) => ({ id: a.id, amount: amountOf(a) }))} money={money} reduced={reduced} showAlerts={alertFocus} />
        </Section>

        <Section id={`${uid}-alerts`} title="Budget alerts" aside={
          <Button size="sm" variant="secondary" onClick={() => setAlertList([...alerts, { id: `n${alerts.length + 1}${Math.round(budget)}`, amount: Math.round(budget * 0.9), email: true, slack: false }].sort((x, y) => x.amount - y.amount))}><Plus size={iconSize.sm} aria-hidden="true" />Add alert</Button>
        }>
          <ul className={s.alerts} onFocus={() => setAlertFocus(true)} onBlur={() => setAlertFocus(false)} onPointerEnter={() => setAlertFocus(true)} onPointerLeave={() => setAlertFocus(false)}>
            <AnimatePresence initial={false}>
              {alerts.map((a) => (
                <motion.li key={a.id} layout={!reduced ? 'position' : false} className={s.alert} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.layout}>
                  <label className={s.amount}><span className={s.srOnly}>Alert amount</span>{money.symbol}
                    {/* reuse-ok: compact amount cell inside the alert row; Input and MoneyInput add a visible label that breaks the row */}
                    <input inputMode="numeric" value={drafts[a.id] ?? String(a.amount)} onChange={(e) => setDrafts((d) => ({ ...d, [a.id]: e.target.value.replace(/[^\d]/g, '') }))}
                      onBlur={() => commitAmount(a)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitAmount(a) } }} />
                  </label>
                  <Switch label="Email" checked={a.email} onCheckedChange={(v) => setAlertList(alerts.map((x) => (x.id === a.id ? { ...x, email: v } : x)))} />
                  <Switch label="Crew chat" checked={a.slack} onCheckedChange={(v) => setAlertList(alerts.map((x) => (x.id === a.id ? { ...x, slack: v } : x)))} />
                  <Button iconOnly size="sm" variant="ghost" className={s.iconBtn} aria-label={`Remove alert at ${money.whole(a.amount)}`} onClick={() => setAlertList(alerts.filter((x) => x.id !== a.id))}><Trash2 size={iconSize.sm} aria-hidden="true" /></Button>
                </motion.li>
              ))}
            </AnimatePresence>
            {!alerts.length && <li className={s.sub}>No alerts set. Add one to be told when spend crosses an amount.</li>}
          </ul>
        </Section>

        <Section id={`${uid}-inv`} title="Invoices" aside={<span className={s.sub}>{payment.brand} ending {payment.last4}</span>}>
          {/* reuse-ok: static invoice list with row headers, a column hidden on narrow screens and a per-row download; SortableDataTable has no per-column hiding */}
          <table className={s.table}>
            <thead><tr><th scope="col">Invoice</th><th scope="col" className={s.hideNarrow}>Issued</th><th scope="col" className={s.right}>Amount</th><th scope="col">Status</th><th scope="col"><span className={s.srOnly}>Download</span></th></tr></thead>
            <tbody>{invoiceList.map((inv) => <InvoiceRow key={inv.id} inv={inv} money={money.full} onDownload={onDownloadInvoice} />)}</tbody>
          </table>
        </Section>
        <p className={s.srOnly} role="status">{note}</p>
      </div>
    </MotionConfig>
  )
}

function InvoiceRow({ inv, money, onDownload }: { inv: BillingInvoice; money: (n: number) => string; onDownload?: (i: BillingInvoice) => Promise<void> | void }) {
  const [st, setSt] = useState<'idle' | 'busy' | 'done'>('idle')
  const later = useTimeout()
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  const go = async () => {
    if (st === 'busy') return
    setSt('busy')
    try {
      if (onDownload) await onDownload(inv)
      else await new Promise<void>((r) => later(r, 900))
      if (!alive.current) return
      setSt('done')
      later(() => setSt('idle'), 1600)
    } catch {
      if (alive.current) setSt('idle')
    }
  }
  const icon: ReactNode = st === 'busy' ? <Loader size={iconSize.sm} className={s.spin} /> : st === 'done' ? <Check size={iconSize.sm} /> : <Download size={iconSize.sm} />
  return (
    <tr>
      <th scope="row" className={s.invNo}>{inv.number}<span className={s.subBlock}>{inv.period}</span></th>
      <td className={s.hideNarrow}>{inv.issued}</td>
      <td className={s.right}>{money(inv.amount)}</td>
      <td><span className={s.status} data-s={inv.status}><span className={s.dot} aria-hidden="true" />{inv.status === 'paid' ? 'Paid' : inv.status === 'open' ? 'Open' : 'Failed'}</span></td>
      <td className={s.right}>
        <Button iconOnly size="sm" variant="ghost" aria-label={`Download ${inv.number}`} aria-busy={st === 'busy'} onClick={() => void go()}>{icon}</Button>
        <span className={s.srOnly} role="status">{st === 'done' ? `${inv.number} downloaded` : ''}</span>
      </td>
    </tr>
  )
}

function SpendChart({ period, cumulative, avg7, budget, projected, alerts, money, reduced, showAlerts }: {
  period: BillingPeriod; cumulative: number[]; avg7: number; budget: number; projected: number; showAlerts: boolean
  alerts: { id: string; amount: number }[]; money: { full: (n: number) => string; whole: (n: number) => string }; reduced: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const w = useWidth(box)
  const h = 150
  const top = 22
  const bottom = 4
  const [cursor, setCursor] = useState<number | null>(null)
  const n = cumulative.length
  const days = period.days
  const max = Math.max(budget, projected, ...alerts.map((a) => a.amount)) * 1.02
  const x = (i: number) => (i / Math.max(1, days - 1)) * w
  const y = (v: number) => top + (1 - v / max) * (h - top - bottom)
  const line = cumulative.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
  const area = `${line} L${x(n - 1).toFixed(1)} ${h} L0 ${h} Z`
  const last = cumulative[n - 1] ?? 0
  const proj = `M${x(n - 1).toFixed(1)} ${y(last).toFixed(1)} L${x(days - 1).toFixed(1)} ${y(last + avg7 * (days - n)).toFixed(1)}`
  const valueAt = (i: number) => (i < n ? cumulative[i] : last + avg7 * (i - n + 1))
  const ticks = [0, 7, 14, 21, days - 1]
  const summary = `Spend so far ${money.full(last)}, projected ${money.full(projected)} against a budget of ${money.full(budget)}.`

  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setCursor(Math.max(0, Math.min(days - 1, Math.round(((e.clientX - r.left) / r.width) * (days - 1)))))
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    setCursor((c) => Math.max(0, Math.min(days - 1, (c ?? n - 1) + (e.key === 'ArrowRight' ? 1 : -1))))
  }
  const draw = reduced ? {} : { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: transitions.page }
  const fade = reduced ? {} : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { ...transitions.enter, delay: stagger.item * 6 } }
  return (
    <div ref={box} className={s.chart} tabIndex={0} role="img" aria-label={`${summary}${cursor !== null ? ` ${dateAt(period.start, cursor)}: ${money.full(valueAt(cursor))}.` : ' Use the left and right arrow keys to read each day.'}`}
      onKeyDown={onKey} onPointerMove={fromPointer} onPointerLeave={() => setCursor(null)} onBlur={() => setCursor(null)}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className={s.svg}>
        {[0.33, 0.66].map((g) => <line key={g} x1={0} x2={w} y1={y(max * g)} y2={y(max * g)} className={s.grid} />)}
        <line x1={0} x2={w} y1={y(budget)} y2={y(budget)} className={s.budget} />
        <text x={w} y={y(budget) - 6} textAnchor="end" className={s.axis}>{money.whole(budget)}</text>
        {alerts.map((a) => (
          <motion.g key={a.id} initial={false} animate={{ y: y(a.amount), opacity: showAlerts ? 1 : 0 }} transition={transitions.layout}>
            <line x1={0} x2={w} y1={0} y2={0} className={s.alertLine} />
            <text x={0} y={-4} className={s.axisSmall}>{`Alert ${money.whole(a.amount)}`}</text>
          </motion.g>
        ))}
        <motion.path d={area} className={s.area} {...(reduced ? {} : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: transitions.enter })} />
        <motion.path d={line} className={s.line} fill="none" {...draw} />
        <motion.path d={proj} className={s.projLine} fill="none" {...fade} />
        <circle cx={x(n - 1)} cy={y(last)} r={3.5} className={s.today} />
        {cursor !== null && (
          <g>
            <line x1={x(cursor)} x2={x(cursor)} y1={top} y2={h} className={s.cursor} />
            <circle cx={x(cursor)} cy={y(valueAt(cursor))} r={4} className={s.cursorDot} />
          </g>
        )}
      </svg>
      {cursor !== null && (
        <div className={s.tip} style={{ left: Math.min(Math.max(x(cursor), 56), w - 56) }}>
          {dateAt(period.start, cursor)}<strong>{money.full(valueAt(cursor))}</strong>{cursor >= n && <span> projected</span>}
        </div>
      )}
      <div className={s.ticks} aria-hidden="true">
        {ticks.map((t, i) => <span key={t} style={{ left: `${(t / (days - 1)) * 100}%` }} data-edge={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : undefined}>{dateAt(period.start, t)}</span>)}
      </div>
    </div>
  )
}
