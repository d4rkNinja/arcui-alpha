'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Clock, Code, Database, Download, Globe, Plus, TriangleAlert, Trash2, Users } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { Badge, type BadgeTone } from '../../components/data-display/badge/badge'
import { Switch } from '../../components/inputs/switch/switch'
import { Announce, Collapse, InlineCounter, Swap } from '../../components/kit/kit'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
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

const billingPeriod: BillingPeriod = { label: 'Sep 1 to Sep 30', start: 'Sep 1', days: 30, today: 23 }
const dailySpend = [34, 41, 39, 52, 48, 31, 29, 57, 61, 55, 63, 58, 36, 33, 66, 71, 64, 69, 62, 41, 38, 74, 72]
const sampleMeters: BillingMeter[] = [
  { id: 'api', name: 'API requests', unit: 'requests', used: 8_420_000, limit: 10_000_000, overage: '0.40 per 10K' },
  { id: 'bandwidth', name: 'Bandwidth', unit: 'gigabytes', used: 1840, limit: 2000, overage: '0.08 per GB' },
  { id: 'build', name: 'Build minutes', unit: 'minutes', used: 3120, limit: 6000, overage: '0.01 per minute' },
  { id: 'functions', name: 'Function invocations', unit: 'invocations', used: 21_400_000, limit: 50_000_000, overage: '0.60 per million' },
  { id: 'seats', name: 'Seats', unit: 'seats', used: 18, limit: 20, overage: '12 per seat' },
]
const currentPlan: BillingPlan = {
  id: 'pro', name: 'Pro', price: 249,
  limits: { api: 10_000_000, bandwidth: 2000, build: 6000, functions: 50_000_000, seats: 20 },
  perks: ['10M API requests', '2 TB bandwidth', '6,000 build minutes', 'Email support'],
}
const upgradePlan: BillingPlan = {
  id: 'scale', name: 'Scale', price: 599,
  limits: { api: 25_000_000, bandwidth: 5000, build: 12_000, functions: 150_000_000, seats: 50 },
  perks: ['25M API requests', '5 TB bandwidth', '12,000 build minutes', 'Priority support'],
}
const spendAlerts: SpendAlert[] = [
  { id: 'a1', amount: 1500, email: true, slack: false },
  { id: 'a2', amount: 1800, email: true, slack: true },
]
const invoices: BillingInvoice[] = [
  { id: 'i3', number: 'INV-2041', period: 'Aug 1 to Aug 31', issued: 'Sep 1', amount: 1412.6, status: 'open' },
  { id: 'i2', number: 'INV-1988', period: 'Jul 1 to Jul 31', issued: 'Aug 1', amount: 1306.15, status: 'paid' },
  { id: 'i1', number: 'INV-1934', period: 'Jun 1 to Jun 30', issued: 'Jul 1', amount: 1187.4, status: 'paid' },
]
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dateAt = (start: string, offset: number) => {
  const [m, d] = start.split(' ')
  const t = new Date(Date.UTC(2001, Math.max(0, months.indexOf(m)), Number(d) + offset))
  return `${months[t.getUTCMonth()]} ${t.getUTCDate()}`
}

export interface UsageBillingProps {
  /** The current billing period and which day it is. */
  period?: BillingPeriod
  /** Charges per day so far. Its length is the number of days elapsed. */
  daily?: number[]
  /** Monthly budget drawn on the chart. */
  budget?: number
  /** Metered resources with usage and limits. */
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
  /** Card shown with the plan and in the upgrade panel. */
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

const unitIcon = { requests: Globe, gigabytes: Database, minutes: Clock, invocations: Code, seats: Users } as const
const compact = (n: number) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(n)
function fmtValue(unit: MeterUnit, n: number) {
  if (unit === 'gigabytes') return n >= 1000 ? `${Number((n / 1000).toFixed(2))} TB` : `${Math.round(n)} GB`
  if (unit === 'minutes') return `${Math.round(n).toLocaleString('en-US')} min`
  if (unit === 'seats') return `${Math.round(n)} ${Math.round(n) === 1 ? 'seat' : 'seats'}`
  return compact(n)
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

/** Usage based billing: spend with a projected line, meters against limits, spend alerts, an upgrade that opens into a confirm step, and past invoices. Charges are simulated. */
export function UsageBilling({
  period = billingPeriod,
  daily = dailySpend,
  budget = 2000,
  meters = sampleMeters,
  plan: planProp = currentPlan,
  upgrade: upgradeProp = upgradePlan,
  defaultAlerts = spendAlerts,
  onAlertsChange,
  invoices: invoiceList = invoices,
  payment = { brand: 'Visa', last4: '4242', expires: '08/28' },
  onUpgrade,
  onDownloadInvoice,
  currency = 'USD',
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
  const [upgrading, setUpgrading] = useState<ButtonStatus>('idle')
  const [note, setNote] = useState('')
  const upTitle = useRef<HTMLHeadingElement>(null)
  const upButton = useRef<HTMLButtonElement>(null)
  const planHeading = useRef<HTMLHeadingElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const [fresh, setFresh] = useState('')
  const [declined, setDeclined] = useState('')

  const elapsed = Math.min(daily.length, period.days)
  const cumulative = useMemo(() => daily.slice(0, elapsed).reduce<number[]>((a, v) => [...a, (a[a.length - 1] ?? 0) + v], []), [daily, elapsed])
  const spent = Math.round((cumulative[cumulative.length - 1] ?? 0) * 100) / 100
  const last7 = daily.slice(Math.max(0, elapsed - 7), elapsed)
  const avg7 = last7.length ? last7.reduce((a, b) => a + b, 0) / last7.length : 0
  const projected = spent + avg7 * Math.max(0, period.days - elapsed)
  const ratio = period.days / Math.max(1, period.today)

  const rows = meters.map((m) => {
    const limit = plan.limits[m.id] ?? m.limit
    const proj = m.unit === 'seats' ? m.used : m.used * ratio
    const share = m.used / limit
    const level: 'ok' | 'warning' | 'danger' = share >= 0.9 ? 'danger' : proj > limit || share >= 0.8 ? 'warning' : 'ok'
    const caption = m.unit === 'seats'
      ? `${fmtValue(m.unit, Math.max(0, limit - m.used))} left`
      : proj > limit ? `Projected ${fmtValue(m.unit, proj)}, ${Math.round((proj / limit - 1) * 100)}% over` : `Projected ${fmtValue(m.unit, proj)}`
    return { m, limit, proj, share, level, caption }
  })

  const setAlertList = (next: SpendAlert[]) => { setAlerts(next); onAlertsChange?.(next) }
  const amountOf = (a: SpendAlert) => { const d = drafts[a.id]; const n = d === undefined ? a.amount : Number(d); return n > 0 ? n : a.amount }
  const invalidAmount = (a: SpendAlert) => drafts[a.id] !== undefined && !(Number(drafts[a.id]) > 0)
  const commitAmount = (a: SpendAlert) => {
    const d = drafts[a.id]
    // An empty or zero amount stays in the field with its message until it is fixed.
    if (d === undefined || invalidAmount(a)) return
    const n = Math.max(1, Math.round(Number(d)))
    setDrafts((cur) => { const rest = { ...cur }; delete rest[a.id]; return rest })
    setAlertList(alerts.map((x) => (x.id === a.id ? { ...x, amount: n } : x)).sort((x, y) => x.amount - y.amount))
  }
  // A new alert starts at a level nothing else watches: 90% of budget, then each step of 5% below it.
  const addAlert = () => {
    const taken = new Set(alerts.map(amountOf))
    const amount = [0.9, 0.95, 1, 0.85, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.25].map((share) => Math.round(budget * share)).find((n) => !taken.has(n)) ?? Math.round(budget * 1.1)
    const id = `n${alerts.length + 1}-${Date.now()}`
    setFresh(id)
    setAlertList([...alerts, { id, amount, email: true, slack: false }].sort((x, y) => x.amount - y.amount))
  }

  const removeAlert = (id: string) => {
    setAlertList(alerts.filter((x) => x.id !== id))
    addButton.current?.focus()
  }
  const openSheet = () => {
    setUpgrading('idle')
    setSheet(true)
    later(() => upTitle.current?.focus(), 30)
  }
  const closeSheet = () => {
    setSheet(false)
    later(() => upButton.current?.focus(), 30)
  }
  const confirm = async () => {
    if (!offer || upgrading === 'loading' || upgrading === 'success') return
    setUpgrading('loading')
    try {
      if (onUpgrade) await onUpgrade(offer)
      else await new Promise<void>((resolve) => later(resolve, 1000))
      if (!alive.current) return
      setUpgrading('success')
      setNote(`Now on ${offer.name}. The higher limits apply straight away.${onUpgrade ? '' : ' Simulated.'}`)
      later(() => {
        setPlan(offer)
        setOffer(null)
        setSheet(false)
        later(() => planHeading.current?.focus(), 30)
      }, 900)
    } catch (error) {
      if (!alive.current) return
      setDeclined(error instanceof Error && error.message ? error.message : 'The upgrade did not go through. Your plan has not changed.')
      setUpgrading('error')
    }
  }

  return (
    <div className={cx(s.root, className)}>
      <section className={s.block} aria-labelledby={`${uid}-spend`}>
        <div className={s.head}>
          <div>
            <h2 id={`${uid}-spend`} className={s.heading}>Spend this period</h2>
            <p className={s.muted}>{period.label}, day {period.today} of {period.days}. Sample data.</p>
          </div>
          <dl className={s.stats}>
            <div><dt>Projected</dt><dd>{money.full(projected)}</dd></div>
            <div><dt>Budget</dt><dd>{money.full(budget)}</dd></div>
          </dl>
        </div>
        <p className={s.headline}><InlineCounter value={spent} prefix={money.symbol} decimals={2} /></p>
        <SpendChart period={period} cumulative={cumulative} avg7={avg7} budget={budget} projected={projected} alerts={alerts.map((a) => ({ id: a.id, amount: amountOf(a) }))} money={money} reduced={reduced} />
      </section>

      <section className={s.block} aria-labelledby={`${uid}-usage`}>
        <div className={s.head}>
          <h2 id={`${uid}-usage`} className={s.heading}>Usage</h2>
          <p className={s.muted}>Resets {dateAt(period.start, period.days)}</p>
        </div>
        <ul className={s.meters}>
          {rows.map(({ m, limit, proj, share, level, caption }, i) => {
            const Icon = level === 'ok' ? unitIcon[m.unit] : TriangleAlert
            const move = reduced ? transitions.instant : { ...transitions.chart, delay: i * stagger.item }
            return (
              <li key={m.id} className={s.meter} data-level={level}>
                <span className={s.meterName}><Icon size={iconSize.md} aria-hidden="true" />{m.name}</span>
                <span className={s.meterValue}><strong>{fmtValue(m.unit, m.used)}</strong> <span className={s.muted}>of {fmtValue(m.unit, limit)}</span></span>
                <div className={s.track} role="meter" aria-label={m.name} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(m.used, limit)} aria-valuetext={`${fmtValue(m.unit, m.used)} of ${fmtValue(m.unit, limit)}. ${caption}`}>
                  <motion.span className={cx(s.fill, s.pace)} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: Math.min(1, proj / limit) }} transition={move} />
                  <motion.span className={s.fill} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: Math.min(1, share) }} transition={move} />
                </div>
                <p className={s.caption}>{level === 'danger' ? 'Near limit. ' : ''}{caption}</p>
              </li>
            )
          })}
        </ul>
      </section>

      <section className={s.plan} aria-labelledby={`${uid}-plan`}>
        <div className={s.head}>
          <div>
            <p className={s.muted}>Current plan</p>
            <h2 id={`${uid}-plan`} ref={planHeading} tabIndex={-1} className={s.planName}><Swap id={plan.id}>{plan.name}</Swap> <span className={s.muted}>{money.whole(plan.price)} a month</span></h2>
            <p className={s.muted}>Renews {dateAt(period.start, period.days)} on {payment.brand} ending {payment.last4}</p>
          </div>
          {offer && !sheet && <Button ref={upButton} aria-expanded={false} onClick={openSheet}>Upgrade to {offer.name}</Button>}
          {!offer && <Badge tone="success">Upgraded</Badge>}
        </div>
        <Collapse open={!sheet}>
          <ul className={s.perks}>{plan.perks.map((p) => <li key={p}><Check size={iconSize.sm} aria-hidden="true" />{p}</li>)}</ul>
        </Collapse>
        <Collapse open={sheet && !!offer}>
          {offer && (
            <div className={s.sheet} role="group" aria-labelledby={`${uid}-uptitle`} onKeyDown={(e) => { if (e.key === 'Escape' && upgrading !== 'loading') { e.stopPropagation(); closeSheet() } }}>
              <h3 id={`${uid}-uptitle`} ref={upTitle} tabIndex={-1} className={s.heading}>Move up to {offer.name}</h3>
              <p className={s.muted}>{money.whole(offer.price)} a month on {payment.brand} ending {payment.last4}. Nothing is charged in this preview.</p>
              <ul className={s.changes}>
                {meters.map((m) => (
                  <li key={m.id}><span>{m.name}</span><span><span className={s.muted}>{fmtValue(m.unit, plan.limits[m.id] ?? m.limit)} to </span><strong>{fmtValue(m.unit, offer.limits[m.id] ?? m.limit)}</strong></span></li>
                ))}
              </ul>
              <div role="alert"><Collapse open={upgrading === 'error'}><p className={s.error}>{declined}</p></Collapse></div>
              <div className={s.actions}>
                <Button variant="ghost" disabled={upgrading === 'loading' || upgrading === 'success'} onClick={closeSheet}>Cancel</Button>
                <Button status={upgrading} successLabel="Upgraded" errorLabel="Try again" onClick={() => void confirm()}>Confirm upgrade</Button>
              </div>
            </div>
          )}
        </Collapse>
      </section>

      <section className={s.block} aria-labelledby={`${uid}-alerts`}>
        <div className={s.head}>
          <h2 id={`${uid}-alerts`} className={s.heading}>Spend alerts</h2>
          <Button ref={addButton} size="sm" variant="secondary" onClick={addAlert}><Plus size={iconSize.sm} aria-hidden="true" />Add alert</Button>
        </div>
        <ul className={s.list}>
          <AnimatePresence initial={false}>
            {alerts.map((a) => (
              <motion.li key={a.id} layout={reduced ? false : 'position'} className={s.alert} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.layout}>
                <label className={s.amount}><span className={s.srOnly}>Alert amount</span><span aria-hidden="true">{money.symbol}</span>
                  {/* reuse-ok: compact amount cell inside the alert row; Input and MoneyInput add a visible label that breaks the row */}
                  <input inputMode="numeric" autoFocus={a.id === fresh} maxLength={9} aria-invalid={invalidAmount(a) || undefined} aria-describedby={invalidAmount(a) ? `${uid}-${a.id}-error` : undefined} onFocus={(e) => e.currentTarget.select()} value={drafts[a.id] ?? String(a.amount)} onChange={(e) => setDrafts((d) => ({ ...d, [a.id]: e.target.value.replace(/[^\d]/g, '') }))} onBlur={() => commitAmount(a)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitAmount(a) } }} />
                </label>
                <span className={s.channels}>
                  <Switch label="Email" checked={a.email} onCheckedChange={(v) => setAlertList(alerts.map((x) => (x.id === a.id ? { ...x, email: v } : x)))} />
                  <Switch label="Slack" checked={a.slack} onCheckedChange={(v) => setAlertList(alerts.map((x) => (x.id === a.id ? { ...x, slack: v } : x)))} />
                </span>
                <Button iconOnly size="sm" variant="ghost" className={s.remove} aria-label={`Remove alert at ${money.whole(a.amount)}`} onClick={() => removeAlert(a.id)}><Trash2 size={iconSize.sm} aria-hidden="true" /></Button>
                {invalidAmount(a) && <p id={`${uid}-${a.id}-error`} className={cx(s.error, s.alertError)} role="alert">Enter an amount above 0, or remove this alert.</p>}
              </motion.li>
            ))}
          </AnimatePresence>
          {!alerts.length && <li className={s.muted}>No alerts set. Add one to hear when spend crosses an amount.</li>}
        </ul>
      </section>

      <section className={s.block} aria-labelledby={`${uid}-inv`}>
        <h2 id={`${uid}-inv`} className={s.heading}>Invoices</h2>
        <ul className={s.list}>{invoiceList.map((inv) => <InvoiceRow key={inv.id} inv={inv} money={money.full} onDownload={onDownloadInvoice} />)}</ul>
      </section>
      <Announce>{note}</Announce>
    </div>
  )
}

const invoiceTone: Record<BillingInvoice['status'], BadgeTone> = { paid: 'success', open: 'warning', failed: 'danger' }
const invoiceLabel: Record<BillingInvoice['status'], string> = { paid: 'Paid', open: 'Open', failed: 'Failed' }

function InvoiceRow({ inv, money, onDownload }: { inv: BillingInvoice; money: (n: number) => string; onDownload?: (i: BillingInvoice) => Promise<void> | void }) {
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const later = useTimeout()
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  const go = async () => {
    if (status === 'loading') return
    setStatus('loading')
    try {
      if (onDownload) await onDownload(inv)
      else await new Promise<void>((resolve) => later(resolve, 900))
      if (!alive.current) return
      setStatus('success')
      later(() => setStatus('idle'), 1600)
    } catch {
      if (alive.current) setStatus('error')
    }
  }
  return (
    <li className={s.invoice}>
      <span className={s.invoiceName}>
        <span>{inv.number}</span>
        <span className={s.muted}>{inv.period}, issued {inv.issued}</span>
      </span>
      <span className={s.figure}>{money(inv.amount)}</span>
      <span className={s.state}><Badge tone={invoiceTone[inv.status]}>{invoiceLabel[inv.status]}</Badge></span>
      <Button iconOnly size="sm" variant="ghost" aria-label={`Download ${inv.number}`} status={status} successLabel="" errorLabel="" onClick={() => void go()}><Download size={iconSize.sm} aria-hidden="true" /></Button>
      <Announce>{status === 'success' ? `${inv.number} downloaded${onDownload ? '' : ', simulated'}` : ''}</Announce>
    </li>
  )
}

function SpendChart({ period, cumulative, avg7, budget, projected, alerts, money, reduced }: {
  period: BillingPeriod; cumulative: number[]; avg7: number; budget: number; projected: number
  alerts: { id: string; amount: number }[]; money: { full: (n: number) => string; whole: (n: number) => string }; reduced: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const w = useWidth(box)
  const h = 180
  const top = 20
  const [cursor, setCursor] = useState<number | null>(null)
  const n = cumulative.length
  const days = period.days
  const max = Math.max(budget, projected, ...alerts.map((a) => a.amount)) * 1.02
  const x = (i: number) => (i / Math.max(1, days - 1)) * w
  const y = (v: number) => top + (1 - v / max) * (h - top - 2)
  const line = cumulative.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
  const area = `${line} L${x(n - 1).toFixed(1)} ${h} L0 ${h} Z`
  const last = cumulative[n - 1] ?? 0
  const forecast = `M${x(n - 1).toFixed(1)} ${y(last).toFixed(1)} L${x(days - 1).toFixed(1)} ${y(last + avg7 * (days - n)).toFixed(1)}`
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
      onKeyDown={onKey} onPointerMove={fromPointer} onPointerDown={fromPointer} onPointerLeave={() => setCursor(null)} onBlur={() => setCursor(null)}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className={s.svg}>
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1={0} x2={w} y1={y(max * g)} y2={y(max * g)} className={s.grid} />)}
        <line x1={0} x2={w} y1={y(budget)} y2={y(budget)} className={s.budgetLine} />
        <text x={w} y={y(budget) - 6} textAnchor="end" className={s.axis}>{money.whole(budget)} budget</text>
        {alerts.map((a) => <motion.line key={a.id} x1={0} x2={w} y1={0} y2={0} className={s.alertLine} initial={false} animate={{ y: y(a.amount) }} transition={reduced ? transitions.instant : transitions.layout} />)}
        <motion.path d={area} className={s.area} {...fade} />
        <motion.path d={line} className={s.line} fill="none" {...draw} />
        <motion.path d={forecast} className={s.forecast} fill="none" {...fade} />
        <circle cx={x(n - 1)} cy={y(last)} r={4} className={s.today} />
        {cursor !== null && (
          <motion.g initial={false} animate={{ x: x(cursor) }} transition={reduced ? transitions.instant : transitions.glide}>
            <line x1={0} x2={0} y1={top} y2={h} className={s.cursor} />
            <circle cx={0} cy={y(valueAt(cursor))} r={4} className={s.cursorDot} />
          </motion.g>
        )}
      </svg>
      {cursor !== null && (
        <div className={s.tip} style={{ left: Math.min(Math.max(x(cursor), 72), w - 72) }}>
          {dateAt(period.start, cursor)}<strong>{money.full(valueAt(cursor))}</strong>{cursor >= n && <span>projected</span>}
        </div>
      )}
      <div className={s.ticks} aria-hidden="true">
        {ticks.map((t, i) => <span key={t} style={{ left: `${(t / (days - 1)) * 100}%` }} data-edge={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : undefined}>{dateAt(period.start, t)}</span>)}
      </div>
    </div>
  )
}
