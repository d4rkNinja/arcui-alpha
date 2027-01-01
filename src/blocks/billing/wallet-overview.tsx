'use client'
import { useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  Check,
  CreditCard,
  Eye,
  EyeOff,
  Plus,
  Receipt,
  Search,
  Server,
} from 'lucide-react'
import { cx, money } from '../../utilities/cx'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { Sparkline } from '../../components/charts/sparkline/sparkline'
import { Input } from '../../components/inputs/input/input'
import { MoneyInput } from '../../components/inputs/money-input/money-input'
import { SearchField } from '../../components/inputs/search-field/search-field'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { AnimatedList, Collapse, Swap } from '../../components/kit/kit'
import { iconSize } from '../../design-system/tokens/tokens'
import { useTimeout } from '../../hooks/use-timers'
import styles from './wallet-overview.module.css'

type WalletId = 'main' | 'reserve'
type Range = '1w' | '1m' | '1y'
type PanelId = 'send' | 'deposit' | 'swap' | 'buy'
type Kind = 'receipt' | 'tools' | 'type' | PanelId | 'topup'

/** One line of activity. Amounts are in cents, negative when money leaves. */
export interface WalletEntry {
  /** Stable key. */
  id: number
  /** Main line. */
  title: string
  /** Date and counterparty, separated by a comma. */
  meta: string
  /** Signed amount in cents. */
  amount: number
  /** Icon family. */
  kind: Kind
}

export interface WalletOverviewProps {
  /** Starting balance of the main account in cents. The reserve starts at 512,000 cents. */
  initialBalanceCents?: number
  /** Amount in cents added by the credit button in the footer. */
  demoTopUpCents?: number
}

const wallets: { id: WalletId; name: string }[] = [
  { id: 'main', name: 'Main' },
  { id: 'reserve', name: 'Reserve' },
]

const seedEntries: Record<WalletId, WalletEntry[]> = {
  main: [
    { id: 1, title: 'Invoice 1042 paid', meta: '14 Sep, Northwind', amount: 418000, kind: 'receipt' },
    { id: 2, title: 'Cloud hosting', meta: '12 Sep, Subscription', amount: -18640, kind: 'tools' },
    { id: 3, title: 'Design software', meta: '10 Sep, Purchase', amount: -4800, kind: 'type' },
    { id: 4, title: 'Team laptops', meta: '6 Sep, Purchase', amount: -219800, kind: 'buy' },
    { id: 5, title: 'Invoice 1038 paid', meta: '2 Sep, Harbor Labs', amount: 162500, kind: 'receipt' },
  ],
  reserve: [
    { id: 11, title: 'Monthly transfer', meta: '9 Sep, From Main', amount: 90000, kind: 'receipt' },
    { id: 12, title: 'Tax payment', meta: '3 Sep, Revenue office', amount: -22500, kind: 'type' },
  ],
}

const deltas: Record<WalletId, Record<Range, number>> = {
  main: { '1w': 96000, '1m': 438000, '1y': 961000 },
  reserve: { '1w': 8000, '1m': 41000, '1y': 236000 },
}

const shapes: Record<Range, number[]> = {
  '1w': [0, 0.14, 0.09, 0.3, 0.42, 0.38, 0.55, 0.62, 0.58, 0.74, 0.86, 1],
  '1m': [0, 0.12, 0.04, 0.24, 0.2, 0.42, 0.36, 0.58, 0.54, 0.76, 0.72, 1],
  '1y': [0, 0.08, 0.18, 0.26, 0.34, 0.46, 0.52, 0.6, 0.7, 0.8, 0.9, 1],
}

const rangeInfo: Record<Range, { period: string; unit: string; steps: number }> = {
  '1w': { period: 'this week', unit: 'Day', steps: 7 },
  '1m': { period: 'this month', unit: 'Day', steps: 30 },
  '1y': { period: 'this year', unit: 'Month', steps: 12 },
}

const rangeOptions = [
  { value: '1w', label: '1W' },
  { value: '1m', label: '1M' },
  { value: '1y', label: '1Y' },
]

const panels: { id: PanelId; label: string; icon: ReactNode; field: string; action: string; title: string; done: string }[] = [
  { id: 'send', label: 'Send', icon: <ArrowUpRight size={iconSize.lg} />, field: 'Amount to send', action: 'Send money', title: 'Payment sent', done: 'Sent' },
  { id: 'deposit', label: 'Deposit', icon: <Plus size={iconSize.lg} />, field: 'Amount to deposit', action: 'Add deposit', title: 'Deposit', done: 'Deposited' },
  { id: 'swap', label: 'Swap', icon: <ArrowLeftRight size={iconSize.lg} />, field: 'Amount to move', action: 'Move money', title: 'Transfer', done: 'Moved' },
  { id: 'buy', label: 'Buy', icon: <CreditCard size={iconSize.lg} />, field: 'Purchase total', action: 'Pay now', title: 'Card purchase', done: 'Paid' },
]

const iconFor: Record<Kind, ReactNode> = {
  receipt: <ArrowDownLeft size={iconSize.md} />,
  tools: <Server size={iconSize.md} />,
  type: <Receipt size={iconSize.md} />,
  send: <ArrowUpRight size={iconSize.md} />,
  deposit: <Plus size={iconSize.md} />,
  swap: <ArrowLeftRight size={iconSize.md} />,
  buy: <CreditCard size={iconSize.md} />,
  topup: <Plus size={iconSize.md} />,
}

const usd = (cents: number) => money(cents / 100, 'USD', 2)
/** Signed currency with a true minus sign, such as +$3,850.00 or −$2,148.00. */
const signed = (cents: number) => `${cents < 0 ? '−' : '+'}${usd(Math.abs(cents))}`

/** A compact account view: main and reserve balances with a scrubbable history, send, deposit, swap and buy, and recent activity. All data is local sample state. */
export function WalletOverview({ initialBalanceCents = 1_386_450, demoTopUpCents = 8275 }: WalletOverviewProps) {
  const uid = useId()
  const [active, setActive] = useState<WalletId>('main')
  const [range, setRange] = useState<Range>('1m')
  const [hidden, setHidden] = useState(false)
  const [entries, setEntries] = useState(seedEntries)
  const [adjust, setAdjust] = useState<Record<WalletId, number>>({ main: 0, reserve: 0 })
  const [panel, setPanel] = useState<PanelId | null>(null)
  const [amount, setAmount] = useState<number | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [noticesOpen, setNoticesOpen] = useState(false)
  const [seen, setSeen] = useState(false)
  const [notice, setNotice] = useState('')
  const [sending, setSending] = useState<ButtonStatus>('idle')
  const [recipient, setRecipient] = useState('')
  const later = useTimeout()
  const busy = sending !== 'idle'
  const nextId = useRef(100)
  const actionRefs = useRef<Partial<Record<PanelId, HTMLButtonElement | null>>>({})

  const balance = (active === 'main' ? initialBalanceCents : 512_000) + adjust[active]
  const other: WalletId = active === 'main' ? 'reserve' : 'main'
  const name = (id: WalletId) => wallets.find((w) => w.id === id)?.name ?? ''
  const delta = deltas[active][range]
  const info = rangeInfo[range]
  const shape = shapes[range]
  const series = shape.map((level) => (balance - delta * (1 - level)) / 100)

  const matching = entries[active].filter((e) => `${e.title} ${e.meta}`.toLowerCase().includes(query.trim().toLowerCase()))
  const visible = expanded || query ? matching : matching.slice(0, 3)

  const current = panels.find((p) => p.id === panel)
  const tooMuch = panel !== null && panel !== 'deposit' && amount !== null && amount > balance
  const invalid = amount === null || amount <= 0 || tooMuch || (panel === 'send' && !recipient.trim())

  const record = (list: { wallet: WalletId; entry: Omit<WalletEntry, 'id'> }[]) => {
    const rows = list.map(({ wallet, entry }) => ({ wallet, entry: { ...entry, id: (nextId.current += 1) } }))
    setEntries((prev) => rows.reduce((next, { wallet, entry }) => ({ ...next, [wallet]: [entry, ...next[wallet]] }), prev))
    setAdjust((prev) => rows.reduce((next, { wallet, entry }) => ({ ...next, [wallet]: next[wallet] + entry.amount }), prev))
  }

  const closePanel = (focus: PanelId | null) => {
    // Scheduling on the submit timer first cancels a request that is still in flight.
    later(() => {}, 0)
    setSending('idle')
    setPanel(null)
    setAmount(null)
    setRecipient('')
    if (focus) window.requestAnimationFrame(() => actionRefs.current[focus]?.focus())
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!current || invalid || busy || amount === null) return
    const cents = amount
    setSending('loading')
    later(() => {
      setSending('success')
      apply(current, cents)
      later(() => closePanel(current.id), 700)
    }, 700)
  }

  const apply = (current: (typeof panels)[number], cents: number) => {
    if (current.id === 'deposit') record([{ wallet: active, entry: { title: current.title, meta: 'Just now, Bank transfer', amount: cents, kind: 'deposit' } }])
    else if (current.id === 'swap') {
      record([
        { wallet: active, entry: { title: current.title, meta: `Just now, To ${name(other)}`, amount: -cents, kind: 'swap' } },
        { wallet: other, entry: { title: current.title, meta: `Just now, From ${name(active)}`, amount: cents, kind: 'swap' } },
      ])
    } else record([{ wallet: active, entry: { title: current.title, meta: current.id === 'send' ? `Just now, To ${recipient.trim()}` : `Just now, ${name(active)}`, amount: -cents, kind: current.id } }])
    setNotice(`${current.done} ${usd(cents)}. Simulated.`)
  }

  const topUp = () => {
    record([{ wallet: active, entry: { title: 'Sample credit', meta: 'Just now, Demo', amount: demoTopUpCents, kind: 'topup' } }])
    setNotice(`Added ${usd(demoTopUpCents)} to ${name(active)}. Simulated.`)
  }

  const mask = '$••••••'

  return (
    <section className={styles.card} aria-label="Wallet">
      <header className={styles.head}>
        <SegmentedControl label="Account" options={wallets.map((w) => ({ value: w.id, label: w.name }))} value={active} onValueChange={(v) => { if (busy) return; setActive(v as WalletId); setNotice(''); closePanel(null) }} />
        <div className={styles.tools}>
          <Button iconOnly variant="ghost" aria-label={hidden ? 'Show balance' : 'Hide balance'} aria-pressed={hidden} onClick={() => setHidden((h) => !h)}>
            {hidden ? <EyeOff size={iconSize.md} aria-hidden="true" /> : <Eye size={iconSize.md} aria-hidden="true" />}
          </Button>
          <Button iconOnly variant="ghost" aria-label="Search activity" aria-expanded={searching} onClick={() => { setSearching((v) => !v); setQuery('') }}>
            <Search size={iconSize.md} aria-hidden="true" />
          </Button>
          <Button iconOnly variant="ghost" aria-label={seen ? 'Notices' : 'Notices, 1 new'} aria-expanded={noticesOpen} aria-controls={`${uid}-notices`} onClick={() => { setNoticesOpen((o) => !o); setSeen(true) }}>
            <span className={styles.bell}>
              <Bell size={iconSize.md} aria-hidden="true" />
              {!seen && <span className={styles.dot} aria-hidden="true" />}
            </span>
          </Button>
        </div>
      </header>

      <Collapse open={noticesOpen} id={`${uid}-notices`}>
        <p className={styles.notices}>Invoice 1042 was paid on 14 Sep. This is a sample notice.</p>
      </Collapse>

      <div className={styles.balance}>
        <Sparkline
          key={active}
          label="Available balance"
          size="lg"
          data={series}
          value={hidden ? mask : usd(balance)}
          change={hidden ? mask : `${delta < 0 ? '?' : '+'}${money(Math.abs(delta) / 100, 'USD', 0)}`}
          tone="accent"
          area
          interactive
          width={400}
          height={96}
          labels={shape.map((_, i) => `${info.unit} ${Math.round((i / (shape.length - 1)) * (info.steps - 1)) + 1} of ${info.steps}`)}
          formatValue={(v) => (hidden ? mask : money(v, 'USD', 2))}
        />
        <div className={styles.rangeRow}>
          <span className={styles.meta}><Swap id={range}>Change {info.period}</Swap></span>
          <SegmentedControl label="Range" options={rangeOptions} value={range} onValueChange={(v) => setRange(v as Range)} />
        </div>
      </div>

      <div className={styles.actions} role="group" aria-label="Money actions">
        {panels.map((p) => (
          <Button
            key={p.id}
            ref={(node) => { actionRefs.current[p.id] = node }}
            variant={panel === p.id ? 'soft' : 'secondary'}
            className={styles.action}
            aria-pressed={panel === p.id}
            aria-disabled={busy || undefined}
            onClick={() => { if (busy) return; setNotice(''); setAmount(null); setRecipient(''); setPanel(panel === p.id ? null : p.id) }}
          >
            <span className={styles.stack}>
              <span className={styles.actionIcon} aria-hidden="true">{p.icon}</span>
              {p.label}
            </span>
          </Button>
        ))}
      </div>

      <Collapse open={!!current}>
        {current && (
          <form key={current.id} className={styles.panel} onSubmit={submit} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closePanel(current.id) } }}>
            {current.id === 'send' && <Input label="Recipient" placeholder="Name or account email" autoComplete="off" maxLength={60} readOnly={busy} value={recipient} onChange={(event) => setRecipient(event.target.value)} />}
            <MoneyInput label={current.field} currency="USD" currencies={['USD']} quickAdd={[]} value={amount} onValueChange={setAmount} />
            <div role="alert"><Collapse open={tooMuch}><p className={styles.error}>That is more than the {usd(balance)} in this account.</p></Collapse></div>
            <div className={styles.panelActions}>
              <Button type="button" variant="ghost" onClick={() => closePanel(current.id)}>Cancel</Button>
              <Button type="submit" disabled={invalid && !busy} status={sending} successLabel={current.done}>{current.action}</Button>
            </div>
          </form>
        )}
      </Collapse>
      <p className={styles.done} role="status">
        {notice && <><Check size={iconSize.sm} aria-hidden="true" /><Swap id={notice}>{notice}</Swap></>}
      </p>

      <div className={styles.activity}>
        <div className={styles.activityHead}>
          <h3 className={styles.title}>Recent activity</h3>
          <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={() => setExpanded((e) => !e)}>{expanded ? 'Show fewer' : 'View all'}</Button>
        </div>
        <Collapse open={searching}>
          <div className={styles.search}><SearchField label="Search activity" placeholder="Search by name" value={query} onValueChange={setQuery} autoFocus /></div>
        </Collapse>
        <AnimatedList key={active} items={visible} getKey={(e) => e.id} label="Recent activity" className={styles.list}>
          {(e) => (
            <div className={styles.entry}>
              <span className={cx(styles.entryIcon, e.amount > 0 && styles.incoming)} aria-hidden="true">{iconFor[e.kind]}</span>
              <span className={styles.entryText}>
                <span>{e.title}</span>
                <span className={styles.meta}>{e.meta}</span>
              </span>
              <span className={cx(styles.amount, e.amount > 0 && styles.incoming)}>{hidden ? mask : signed(e.amount)}</span>
            </div>
          )}
        </AnimatedList>
        {visible.length === 0 && <p className={styles.meta}>Nothing matches that search.</p>}
      </div>

      <footer className={styles.foot}>
        <span className={styles.meta}>Demo wallet. No money moves.</span>
        <Button size="sm" variant="ghost" onClick={topUp}><Plus size={iconSize.sm} aria-hidden="true" />Add {usd(demoTopUpCents)}</Button>
      </footer>
    </section>
  )
}
