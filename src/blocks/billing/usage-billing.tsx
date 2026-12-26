'use client'
import * as Dialog from '@radix-ui/react-dialog'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { Check, Clock, Code, Download, HardDrive, Loader, Plus, TriangleAlert, Trash2, Users, Zap } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { duration, stagger } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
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
  /** First day, like "Sep 1". */
  start: string
  days: number
  /** Which day of the period it is. */
  today: number
}

const billingPeriod: BillingPeriod = { label: 'Sep 1 to Sep 30', start: 'Sep 1', days: 30, today: 24 }
const dailySpend = [32, 38, 41, 47, 36, 52, 44, 40, 49, 46, 51, 43, 48, 50, 45, 53, 57.4, 55, 61, 58, 64, 57, 60, 57.4]
const sampleMeters: BillingMeter[] = [
  { id: 'api', name: 'API requests', unit: 'requests', used: 8_420_000, limit: 10_000_000, overage: '0.40 per 1k requests' },
  { id: 'bandwidth', name: 'Bandwidth', unit: 'gigabytes', used: 1840, limit: 2000, overage: '0.08 per GB' },
  { id: 'build', name: 'Build minutes', unit: 'minutes', used: 3120, limit: 6000, overage: '0.02 per minute' },
  { id: 'functions', name: 'Function invocations', unit: 'invocations', used: 21_400_000, limit: 50_000_000, overage: '0.60 per 1M invocations' },
  { id: 'seats', name: 'Seats', unit: 'seats', used: 18, limit: 20, overage: '12 per seat' },
]
const currentPlan: BillingPlan = {
  id: 'pro', name: 'Pro', price: 249,
  limits: { api: 10_000_000, bandwidth: 2000, build: 6000, functions: 50_000_000, seats: 20 },
  perks: ['25M API requests', '5 TB bandwidth', '12,000 build minutes', 'Priority support'],
}
const upgradePlan: BillingPlan = {
  id: 'scale', name: 'Scale', price: 699,
  limits: { api: 50_000_000, bandwidth: 10_000, build: 20_000, functions: 200_000_000, seats: 60 },
  perks: ['100M API requests', '20 TB bandwidth', '40,000 build minutes', 'Dedicated support'],
}
const spendAlerts: SpendAlert[] = [
  { id: 'a1', amount: 1500, email: true, slack: false },
  { id: 'a2', amount: 1800, email: true, slack: true },
]
const invoices: BillingInvoice[] = [
  { id: 'i3', number: 'INV-2041', period: 'Aug 1 to Aug 31', issued: 'Sep 1', amount: 1412.6, status: 'open' },
  { id: 'i2', number: 'INV-1987', period: 'Jul 1 to Jul 31', issued: 'Aug 1', amount: 1296.1, status: 'paid' },
  { id: 'i1', number: 'INV-1930', period: 'Jun 1 to Jun 30', issued: 'Jul 1', amount: 1104.35, status: 'paid' },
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
  /** Usage charges per day so far. Its length is the number of days elapsed. */
  daily?: number[]
  /** Monthly budget drawn on the chart. */
  budget?: number
  /** Metered resources with usage and limits. */
  meters?: BillingMeter[]
  /** The current plan. */
  plan?: BillingPlan
  /** The plan offered in the upgrade card. Pass null to hide the offer. */
  upgrade?: BillingPlan | null
  /** Initial spend alerts. */
  defaultAlerts?: SpendAlert[]
  /** Called whenever alerts are added, edited or removed. */
  onAlertsChange?: (alerts: SpendAlert[]) => void
  /** Past invoices. */
  invoices?: BillingInvoice[]
  /** Card shown on the plan card and in the confirm sheet. */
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

const unitIcon = { requests: Zap, gigabytes: HardDrive, minutes: Clock, invocations: Code, seats: Users } as const
const trim = (n: number) => String(Number(n.toFixed(2)))
function fmtValue(unit: MeterUnit, n: number) {
  if (unit === 'requests' || unit === 'invocations') return n >= 1e6 ? `${trim(n / 1e6)}M` : n >= 1e3 ? `${trim(n / 1e3)}k` : String(n)
  if (unit === 'gigabytes') return n >= 1000 ? `${trim(n / 1000)} TB` : `${trim(n)} GB`
  if (unit === 'minutes') return `${Math.round(n).toLocaleString('en-US')} min`
  return `${Math.round(n)} seats`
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

/** A usage billing dashboard: meters against limits, spend with a projection and alert rules, a plan upgrade sheet and invoices. */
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
  currency = 'EUR',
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
  const [slotH, setSlotH] = useState<number | undefined>()
  const [note, setNote] = useState('')
  const [alertFocus, setAlertFocus] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)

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
    const caption = proj > limit ? `Projected ${fmtValue(m.unit, proj)}, ${over}% over` : share >= 0.9 ? `Near limit. ${m.unit === 'seats' ? `${left} seats` : fmtValue(m.unit, left)} left` : `Projected ${fmtValue(m.unit, proj)}`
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

  const openSheet = () => {
    setSlotH(cardRef.current?.offsetHeight)
    setUpState('idle')
    setSheet(true)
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
      setNote(`Upgraded to ${offer.name}. Limits updated.`)
    } catch {
      if (alive.current) setUpState('error')
    }
  }

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <div className={`${s.root} ${className ?? ''}`}>
        <header className={s.head}>
          <h2 className={s.h2}>Usage and billing</h2>
          <p className={s.sub}>{period.label} · day {period.today} of {period.days}</p>
        </header>

        <section className={s.card} aria-label="Usage">
          <div className={s.cardHead}><h3 className={s.h3}>Usage</h3><span className={s.sub}>Resets {dateAt(period.start, period.days)}</span></div>
          <ul className={s.meters}>
            {rows.map(({ m, limit, proj, level, caption }, i) => {
              const Icon = level === 'ok' ? unitIcon[m.unit] : TriangleAlert
              const usedPct = Math.min(1, m.used / limit)
              const projPct = Math.min(1, Math.max(proj, m.used) / limit)
              return (
                <li key={m.id} className={s.meter} data-level={level}>
                  <div className={s.meterHead}>
                    <span className={s.meterName}><Icon size={14} aria-hidden="true" />{m.name}</span>
                    <span className={s.meterValue}><span className={s.used}>{fmtValue(m.unit, m.used)}</span> <span className={s.of}>of {fmtValue(m.unit, limit)}</span></span>
                  </div>
                  <div className={s.track} role="meter" aria-label={m.name} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={m.used}
                    aria-valuetext={`${fmtValue(m.unit, m.used)} of ${fmtValue(m.unit, limit)}. ${caption}${level !== 'ok' ? '. Near the limit' : ''}`}>
                    <motion.span className={s.proj} initial={{ scaleX: 0 }} animate={{ scaleX: projPct }} transition={{ ...transitions.spring, delay: i * stagger.item }} />
                    <motion.span className={s.fill} initial={{ scaleX: 0 }} animate={{ scaleX: usedPct }} transition={{ ...transitions.spring, delay: i * stagger.item }} />
                  </div>
                  <p className={s.caption} data-level={level}>{caption}</p>
                </li>
              )
            })}
          </ul>
        </section>

        <div className={s.row}>
          <section className={s.card} aria-label="Spend">
            <div className={s.spendHead}>
              <div>
                <p className={s.label}>Spend so far</p>
                <p className={s.big}><InlineCounter value={Math.round(spent * 100) / 100} prefix={money.symbol} decimals={2} /></p>
              </div>
              <dl className={s.stats}>
                <div><dt className={s.label}>Projected</dt><dd>{money.full(projected)}</dd></div>
                <div><dt className={s.label}>Budget</dt><dd>{money.full(budget)}</dd></div>
              </dl>
            </div>
            <SpendChart period={period} cumulative={cumulative} avg7={avg7} budget={budget} projected={projected}
              alerts={alerts.map((a) => ({ id: a.id, amount: amountOf(a) }))} money={money} reduced={reduced} showAlerts={alertFocus} />
          </section>

          <div className={s.slot} style={sheet && slotH ? { minHeight: slotH } : undefined}>
            {!sheet && (
              <motion.section ref={cardRef} layoutId={`${uid}-plan`} layout={!reduced} className={`${s.card} ${s.plan}`} aria-label="Plan" transition={transitions.layout}>
                <p className={s.label}>Plan</p>
                <p className={s.planName}><span className={s.big}>{plan.name}</span> <span className={s.sub}>{money.whole(plan.price)} a month</span></p>
                <p className={s.sub}>Renews {dateAt(period.start, period.days)} · {payment.brand} ending {payment.last4}</p>
                <ul className={s.perks}>{plan.perks.map((p) => <li key={p}><Check size={14} aria-hidden="true" />{p}</li>)}</ul>
                {offer ? <Button onClick={openSheet} className={s.upgradeBtn}>Upgrade to {offer.name}</Button> : <p className={s.sub}>You are on the highest plan.</p>}
              </motion.section>
            )}
          </div>
        </div>

        <div className={s.row2}>
          <section className={s.card} aria-label="Spend alerts">
            <div className={s.cardHead}><h3 className={s.h3}>Spend alerts</h3>
              <Button size="sm" variant="secondary" onClick={() => setAlertList([...alerts, { id: `n${alerts.length + 1}${Math.round(budget)}`, amount: Math.round(budget * 0.9), email: true, slack: false }].sort((x, y) => x.amount - y.amount))}><Plus size={14} aria-hidden="true" />Add alert</Button>
            </div>
            <ul className={s.alerts} onFocus={() => setAlertFocus(true)} onBlur={() => setAlertFocus(false)} onPointerEnter={() => setAlertFocus(true)} onPointerLeave={() => setAlertFocus(false)}>
              <AnimatePresence initial={false}>
                {alerts.map((a) => (
                  <motion.li key={a.id} layout={!reduced ? 'position' : false} className={s.alert} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.layout}>
                    <label className={s.amount}><span className={s.srOnly}>Alert amount</span>{money.symbol}
                      <input inputMode="numeric" value={drafts[a.id] ?? String(a.amount)} onChange={(e) => setDrafts((d) => ({ ...d, [a.id]: e.target.value.replace(/[^\d]/g, '') }))}
                        onBlur={() => commitAmount(a)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitAmount(a) } }} />
                    </label>
                    <Switch label="Email" checked={a.email} onCheckedChange={(v) => setAlertList(alerts.map((x) => (x.id === a.id ? { ...x, email: v } : x)))} />
                    <Switch label="Slack" checked={a.slack} onCheckedChange={(v) => setAlertList(alerts.map((x) => (x.id === a.id ? { ...x, slack: v } : x)))} />
                    <button type="button" className={s.iconBtn} aria-label={`Remove alert at ${money.whole(a.amount)}`} onClick={() => setAlertList(alerts.filter((x) => x.id !== a.id))}><Trash2 size={14} aria-hidden="true" /></button>
                  </motion.li>
                ))}
              </AnimatePresence>
              {!alerts.length && <li className={s.sub}>No alerts. Add one to hear when spend crosses an amount.</li>}
            </ul>
          </section>

          <section className={s.card} aria-label="Invoices">
            <div className={s.cardHead}><h3 className={s.h3}>Invoices</h3><span className={s.sub}>{payment.brand} ending {payment.last4}</span></div>
            <table className={s.table}>
              <thead><tr><th scope="col">Invoice</th><th scope="col" className={s.hideNarrow}>Issued</th><th scope="col" className={s.right}>Amount</th><th scope="col">Status</th><th scope="col"><span className={s.srOnly}>Download</span></th></tr></thead>
              <tbody>{invoiceList.map((inv) => <InvoiceRow key={inv.id} inv={inv} money={money.full} onDownload={onDownloadInvoice} />)}</tbody>
            </table>
          </section>
        </div>

        <Dialog.Root open={sheet} onOpenChange={(o) => { if (!o && upState !== 'pending') setSheet(false) }}>
          <Dialog.Portal forceMount>
            <AnimatePresence>
              {sheet && offer && (
                <>
                  <Dialog.Overlay asChild forceMount>
                    <motion.div className={s.scrim} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter} />
                  </Dialog.Overlay>
                  <div className={s.sheetWrap}>
                    <Dialog.Content asChild forceMount onEscapeKeyDown={(e) => { if (upState === 'pending') e.preventDefault() }} onOpenAutoFocus={(e) => { e.preventDefault(); document.getElementById(`${uid}-title`)?.focus() }}>
                      <motion.div layoutId={`${uid}-plan`} layout={!reduced} className={s.sheet} transition={transitions.layout} aria-describedby={`${uid}-desc`}>
                        <Dialog.Title id={`${uid}-title`} tabIndex={-1} className={s.sheetTitle}>Upgrade to {offer.name}</Dialog.Title>
                        <Dialog.Description id={`${uid}-desc`} className={s.sub}>{money.whole(offer.price)} a month, billed to {payment.brand} ending {payment.last4}. This preview takes no payment.</Dialog.Description>
                        <ul className={s.limits}>
                          {meters.map((m) => (
                            <li key={m.id}><span>{m.name}</span><span className={s.limitVals}>{fmtValue(m.unit, plan.limits[m.id] ?? m.limit)} to <strong className={s.used}>{fmtValue(m.unit, offer.limits[m.id] ?? m.limit)}</strong>{m.overage && <span className={`${s.hideNarrow} ${s.sub}`}> · {money.symbol}{m.overage} past limit</span>}</span></li>
                          ))}
                        </ul>
                        <p className={s.srOnly} role="status">{upState === 'pending' ? 'Processing upgrade' : ''}</p>
                        {upState === 'error' && <p className={s.error} role="alert">Your card was declined. Try another card.</p>}
                        <div className={s.sheetActions}>
                          <Button variant="secondary" disabled={upState === 'pending'} onClick={() => setSheet(false)}>Cancel</Button>
                          <Button loading={upState === 'pending'} onClick={() => void confirm()}>Confirm upgrade</Button>
                        </div>
                      </motion.div>
                    </Dialog.Content>
                  </div>
                </>
              )}
            </AnimatePresence>
          </Dialog.Portal>
        </Dialog.Root>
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
  const icon: ReactNode = st === 'busy' ? <Loader size={14} className={s.spin} /> : st === 'done' ? <Check size={14} /> : <Download size={14} />
  return (
    <tr>
      <th scope="row" className={s.invNo}>{inv.number}<span className={s.subBlock}>{inv.period}</span></th>
      <td className={s.hideNarrow}>{inv.issued}</td>
      <td className={s.right}>{money(inv.amount)}</td>
      <td><span className={s.status} data-s={inv.status}><span className={s.dot} aria-hidden="true" />{inv.status === 'paid' ? 'Paid' : inv.status === 'open' ? 'Open' : 'Failed'}</span></td>
      <td className={s.right}>
        <button type="button" className={s.iconBtn} aria-label={`Download ${inv.number}`} aria-busy={st === 'busy'} onClick={() => void go()}>
          <AnimatePresence mode="popLayout" initial={false}><motion.span key={st} className={s.iconSwap} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={transitions.press}>{icon}</motion.span></AnimatePresence>
        </button>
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
  const draw = reduced ? {} : { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { ...transitions.page, duration: duration.considered * 3 } }
  const fade = reduced ? {} : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { ...transitions.enter, delay: duration.considered * 2 } }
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
