'use client'
import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { CreditCard, Download } from 'lucide-react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import AnimatedCounter from '../../components/data-display/animated-counter/animated-counter'
import { Badge, type BadgeTone } from '../../components/data-display/badge/badge'
import { Progress } from '../../components/feedback/progress/progress'
import { BillingToggle } from '../../components/inputs/billing-toggle/billing-toggle'
import { Input } from '../../components/inputs/input/input'
import { RadioCards } from '../../components/inputs/radio-cards/radio-cards'
import { AnimatedList, Announce, Collapse, Swap } from '../../components/kit/kit'
import { iconSize } from '../../design-system/tokens/tokens'
import { useTimeout } from '../../hooks/use-timers'
import s from './billing-overview.module.css'

type Period = 'monthly' | 'yearly'
type InvoiceStatus = 'paid' | 'failed' | 'due'
interface Plan { id: string; name: string; price: number; seats: number; requests: number; storage: number }
interface Invoice { id: string; name: string; date: string; amount: number; status: InvoiceStatus }

const plans: Plan[] = [
  { id: 'starter', name: 'Starter', price: 19, seats: 3, requests: 100_000, storage: 10 },
  { id: 'team', name: 'Team', price: 60, seats: 10, requests: 500_000, storage: 50 },
  { id: 'scale', name: 'Scale', price: 240, seats: 40, requests: 2_000_000, storage: 250 },
]
const usage = { seats: 8, requests: 431_200, storage: 31 }
const DAYS_LEFT = 18
const DAYS_IN_PERIOD = 30
const invoiceSeed: Invoice[] = [
  { id: 'INV-0142', name: 'Team plan, October', date: 'Oct 14, 2026', amount: 60, status: 'paid' },
  { id: 'INV-0139', name: 'Extra log retention', date: 'Oct 3, 2026', amount: 12, status: 'failed' },
  { id: 'INV-0131', name: 'Team plan, September', date: 'Sep 14, 2026', amount: 60, status: 'paid' },
  { id: 'INV-0124', name: 'Team plan, August', date: 'Aug 14, 2026', amount: 60, status: 'paid' },
]
const statusLabel: Record<InvoiceStatus, string> = { paid: 'Paid', failed: 'Failed', due: 'Due' }
const statusTone: Record<InvoiceStatus, BadgeTone> = { paid: 'success', failed: 'danger', due: 'warning' }

const money = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n)
const count = (n: number) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
const monthly = (plan: Plan, period: Period) => (period === 'yearly' ? plan.price * 0.8 : plan.price)

/** What moving from one plan and period to another costs today. Replace with figures from your billing service. */
function quote(from: Plan, fromPeriod: Period, to: Plan, toPeriod: Period) {
  const share = DAYS_LEFT / DAYS_IN_PERIOD
  if (from.id === to.id && fromPeriod === toPeriod) return { due: 0, note: 'This is your current plan.' }
  if (fromPeriod === toPeriod) {
    const delta = (monthly(to, toPeriod) - monthly(from, fromPeriod)) * share * (toPeriod === 'yearly' ? 12 : 1)
    return delta >= 0
      ? { due: delta, note: `Prorated for the ${DAYS_LEFT} days left in this period.` }
      : { due: 0, note: `Starts at renewal. ${money(-delta)} stays on the account as credit.` }
  }
  const credit = monthly(from, fromPeriod) * share
  const total = monthly(to, toPeriod) * (toPeriod === 'yearly' ? 12 : 1)
  return { due: Math.max(0, total - credit), note: `A new ${toPeriod} period starts today, less ${money(credit)} unused.` }
}

/** A billing settings page. The plan summary opens into a picker in place, followed by usage, the card on file and invoices. Charges are simulated. */
export function BillingOverview() {
  const later = useTimeout()
  const [planId, setPlanId] = useState('team')
  const [period, setPeriod] = useState<Period>('monthly')
  const [picking, setPicking] = useState(false)
  const [choice, setChoice] = useState('scale')
  const [choicePeriod, setChoicePeriod] = useState<Period>('monthly')
  const [confirm, setConfirm] = useState<ButtonStatus>('idle')
  const [card, setCard] = useState({ last4: '4242', expiry: '08/28' })
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({ number: '', expiry: '' })
  const [errors, setErrors] = useState<{ number?: string; expiry?: string }>({})
  const [invoices, setInvoices] = useState(invoiceSeed)
  const [paying, setPaying] = useState<{ id: string; status: ButtonStatus } | null>(null)
  const [downloaded, setDownloaded] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState<ButtonStatus>('idle')
  const cardTimer = useTimeout()
  const changeRef = useRef<HTMLButtonElement>(null)
  const updateRef = useRef<HTMLButtonElement>(null)

  const plan = plans.find((p) => p.id === planId) ?? plans[1]
  const target = plans.find((p) => p.id === choice) ?? plan
  const next = quote(plan, period, target, choicePeriod)
  const unchanged = target.id === plan.id && choicePeriod === period

  const togglePicker = () => {
    if (!picking) {
      setChoice(plans[Math.min(plans.indexOf(plan) + 1, plans.length - 1)].id)
      setChoicePeriod(period)
    }
    setPicking(!picking)
  }
  const closePicker = () => { setPicking(false); changeRef.current?.focus({ preventScroll: true }) }
  const applyPlan = () => {
    setConfirm('loading')
    later(() => {
      setConfirm('success')
      setPlanId(target.id)
      setPeriod(choicePeriod)
      setMessage(`You are on ${target.name}, billed ${choicePeriod}. Simulated, nothing was charged.`)
      later(() => { closePicker(); setConfirm('idle') }, 900)
    }, 900)
  }

  // Scheduling on the card timer first cancels a save that is still in flight.
  const closeCard = () => { cardTimer(() => {}, 0); setSaving('idle'); setEditing(false); setErrors({}); setDraft({ number: '', expiry: '' }); updateRef.current?.focus({ preventScroll: true }) }
  const saveCard = (event: FormEvent) => {
    event.preventDefault()
    if (saving !== 'idle') return
    const digits = draft.number.replace(/\D/g, '')
    const wellFormed = /^(0[1-9]|1[0-2])\/\d{2}$/.test(draft.expiry)
    // The sample account is in October 2026, so the comparison stays the same on every render and every day.
    const expired = wellFormed && Number(draft.expiry.slice(3) + draft.expiry.slice(0, 2)) < 2610
    const found = {
      number: digits.length < 12 ? 'Enter the full card number.' : undefined,
      expiry: !wellFormed ? 'Use MM/YY.' : expired ? 'This card has expired.' : undefined,
    }
    setErrors(found)
    if (found.number || found.expiry) return
    setSaving('loading')
    cardTimer(() => {
      setSaving('success')
      setCard({ last4: digits.slice(-4), expiry: draft.expiry })
      setMessage(`Card ending ${digits.slice(-4)} is on file. Simulated, nothing was stored.`)
      cardTimer(closeCard, 900)
    }, 800)
  }
  const escape = (close: () => void) => (event: KeyboardEvent) => {
    if (event.key === 'Escape') { event.stopPropagation(); close() }
  }

  const pay = (invoice: Invoice) => {
    setPaying({ id: invoice.id, status: 'loading' })
    later(() => {
      setPaying({ id: invoice.id, status: 'success' })
      setInvoices((all) => all.map((x) => (x.id === invoice.id ? { ...x, status: 'paid' } : x)))
      setMessage(`${invoice.name} is paid. Simulated, nothing was charged.`)
      later(() => setPaying(null), 1400)
    }, 900)
  }
  const download = (invoice: Invoice) => {
    const url = URL.createObjectURL(new Blob([`${invoice.id}\n${invoice.name}\n${invoice.date}\n${money(invoice.amount)}\nSample invoice\n`], { type: 'text/plain' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${invoice.id}.txt`
    link.click()
    URL.revokeObjectURL(url)
    setDownloaded(invoice.id)
    setMessage(`${invoice.id} downloaded as a sample text file.`)
  }

  const meters = [
    { label: 'Seats', used: usage.seats, max: plan.seats, detail: `${usage.seats} of ${plan.seats} seats` },
    { label: 'API requests', used: usage.requests, max: plan.requests, detail: `${count(usage.requests)} of ${count(plan.requests)}` },
    { label: 'Storage', used: usage.storage, max: plan.storage, detail: `${usage.storage} GB of ${plan.storage} GB` },
  ]

  return (
    <section className={s.root} aria-label="Billing">
      <header className={s.head}>
        <h3 className={s.title}>Billing</h3>
        <p className={s.muted}>Sample workspace. Charges are simulated.</p>
      </header>

      <div className={s.section} onKeyDown={picking ? escape(closePicker) : undefined}>
        <div className={s.planRow}>
          <div className={s.planText}>
            <p className={s.planName}><Swap id={plan.id}>{plan.name} plan</Swap></p>
            <p className={s.muted}>Renews Nov 14, 2026, billed {period}</p>
          </div>
          <p className={s.price}>
            <AnimatedCounter value={monthly(plan, period)} prefix="$" decimals={period === 'yearly' && monthly(plan, period) % 1 ? 2 : 0} size="lg" />
            <span className={s.muted}>/ month</span>
          </p>
          <Button ref={changeRef} className={s.planButton} variant={picking ? 'ghost' : 'primary'} aria-expanded={picking} onClick={togglePicker}>
            {picking ? 'Close' : 'Change plan'}
          </Button>
        </div>
        <Collapse open={picking}>
          <div className={s.picker}>
            <BillingToggle value={choicePeriod} onValueChange={(v) => setChoicePeriod(v as Period)} options={[{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly', badge: 'Save 20%' }]} />
            <RadioCards
              aria-label="Plan"
              layout="list"
              value={choice}
              onValueChange={setChoice}
              options={plans.map((p) => ({
                value: p.id,
                label: p.id === plan.id ? `${p.name}, current` : p.name,
                description: `${p.seats} seats, ${count(p.requests)} requests, ${p.storage} GB`,
                meta: `${money(monthly(p, choicePeriod)).replace('.00', '')}/mo`,
                disabled: p.seats < usage.seats,
                disabledReason: `You use ${usage.seats} seats. ${p.name} allows ${p.seats}.`,
              }))}
            />
            <div className={s.quote}>
              <div className={s.planText}>
                <p className={s.due}>
                  <span>Due today</span>
                  <AnimatedCounter value={next.due} prefix="$" decimals={2} size="md" />
                </p>
                <p className={s.muted}>{next.note}</p>
              </div>
              <Button className={s.confirm} disabled={unchanged && confirm === 'idle'} status={confirm} successLabel="Plan changed" onClick={applyPlan}>
                Switch to {target.name}
              </Button>
            </div>
          </div>
        </Collapse>
      </div>

      <div className={s.section}>
        <h4 className={s.heading}>Usage this period</h4>
        <div className={s.meters}>
          {meters.map((m) => {
            const share = m.used / m.max
            return (
              <div key={m.label} className={s.meter} data-near={share >= 0.8 || undefined}>
                <Progress value={m.used} max={m.max} label={m.label} showValue detail={<span className={s.detail}>{m.detail}{share >= 0.8 && <Badge tone="warning" size="sm">Near limit</Badge>}</span>} />
              </div>
            )
          })}
        </div>
      </div>

      <div className={s.section} onKeyDown={editing ? escape(closeCard) : undefined}>
        <h4 className={s.heading}>Payment method</h4>
        <div className={s.cardRow}>
          <span className={s.cardMark} aria-hidden="true"><CreditCard size={iconSize.md} /></span>
          <div className={s.planText}>
            <p><Swap id={card.last4}>Card ending {card.last4}</Swap></p>
            <p className={s.muted}>Expires {card.expiry}</p>
          </div>
          <Button ref={updateRef} variant="secondary" size="sm" aria-expanded={editing} onClick={() => (editing ? closeCard() : setEditing(true))}>{editing ? 'Cancel' : 'Update card'}</Button>
        </div>
        <Collapse open={editing}>
          <form className={s.cardForm} onSubmit={saveCard} noValidate>
            <Input label="Card number" readOnly={saving !== 'idle'} inputMode="numeric" autoComplete="off" maxLength={23} value={draft.number} error={errors.number} onChange={(e) => setDraft((d) => ({ ...d, number: e.target.value.replace(/[^\d ]/g, '') }))} autoFocus />
            <Input label="Expiry" readOnly={saving !== 'idle'} inputMode="numeric" autoComplete="off" placeholder="MM/YY" maxLength={5} value={draft.expiry} error={errors.expiry} onChange={(e) => setDraft((d) => ({ ...d, expiry: e.target.value.replace(/[^\d/]/g, '') }))} />
            <Button className={s.save} type="submit" variant="soft" status={saving} loadingLabel="Saving" successLabel="Saved">Save card</Button>
          </form>
        </Collapse>
      </div>

      <div className={s.section}>
        <h4 className={s.heading}>Invoices</h4>
        <AnimatedList items={invoices} getKey={(x) => x.id} label="Invoices" className={s.invoices}>
          {(invoice) => (
            <div className={s.invoice}>
              <div className={s.planText}>
                <p>{invoice.name}</p>
                <p className={s.meta}>{invoice.date}, {invoice.id}</p>
              </div>
              <p className={s.amount}>{money(invoice.amount)}</p>
              <div className={s.invoiceActions}>
                <Badge tone={statusTone[invoice.status]}><Swap id={invoice.status}>{statusLabel[invoice.status]}</Swap></Badge>
                {(invoice.status !== 'paid' || paying?.id === invoice.id) && (
                  <Button size="sm" variant="secondary" status={paying?.id === invoice.id ? paying.status : 'idle'} successLabel="Paid" aria-label={paying?.id === invoice.id ? undefined : `Pay now, ${money(invoice.amount)} for ${invoice.name}`} onClick={() => pay(invoice)}>Pay now</Button>
                )}
                <Button className={s.download} size="sm" variant="ghost" iconOnly aria-label={`Download ${invoice.id}`} status={downloaded === invoice.id ? 'success' : 'idle'} successLabel="" onClick={() => { download(invoice); later(() => setDownloaded(null), 1400) }}>
                  <Download size={iconSize.sm} aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </AnimatedList>
      </div>
      <Announce>{message}</Announce>
    </section>
  )
}
