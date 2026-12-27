'use client'
import { useId, useMemo, useRef, useState } from 'react'
import type { FormEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  Eye,
  EyeOff,
  FileText,
  Package,
  Plus,
  Search,
  Truck,
  Wrench,
} from 'lucide-react'
import { money } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { MoneyInput } from '../../components/inputs/money-input/money-input'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { SearchField } from '../../components/inputs/search-field/search-field'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import styles from './wallet-overview.module.css'

type WalletId = 'main' | 'reserve'
type Range = '1w' | '1m' | '1y'
type PanelId = 'send' | 'deposit' | 'swap' | 'buy'
type Kind = 'receipt' | 'tools' | 'type' | PanelId | 'topup'

/** One line of the ledger. Amounts are in cents, negative when money leaves. */
export interface WalletEntry {
  /** Stable key. */
  id: number
  /** Main line. */
  title: string
  /** Date and counterparty, separated by a middle dot. */
  meta: string
  /** Signed amount in cents. */
  amount: number
  /** Icon family. */
  kind: Kind
}

export interface WalletOverviewProps {
  /** Starting balance of the job float in cents. The warranty reserve starts at 512,000 cents. */
  initialBalanceCents?: number
  /** Amount in cents added by the credit button in the footer. */
  demoTopUpCents?: number
}

const wallets: { id: WalletId; name: string; note: string }[] = [
  { id: 'main', name: 'Job float', note: 'Pays for stock, permits and fixings' },
  { id: 'reserve', name: 'Warranty reserve', note: 'Held back for return visits' },
]

const accountOptions = wallets.map((w) => ({ value: w.id, label: w.name }))

const seedEntries: Record<WalletId, WalletEntry[]> = {
  main: [
    { id: 1, title: 'Second stage, Harrow Barn', meta: '14 Nov · Harrow Estate', amount: 418000, kind: 'receipt' },
    { id: 2, title: 'Inverters, 3 units', meta: '12 Nov · Calder Supply', amount: -186400, kind: 'tools' },
    { id: 3, title: 'Connection fee', meta: '10 Nov · Grid operator', amount: -12500, kind: 'type' },
    { id: 4, title: 'Conduit and clips', meta: '06 Nov · Tolland Cable', amount: -19875, kind: 'tools' },
    { id: 5, title: 'Deposit, Ledbury Mill', meta: '02 Nov · Okafor family', amount: 462500, kind: 'receipt' },
  ],
  reserve: [
    { id: 11, title: 'Reserve top up', meta: '09 Nov · Transfer', amount: 90000, kind: 'receipt' },
    { id: 12, title: 'Roof return visit', meta: '03 Nov · Crew van', amount: -22500, kind: 'tools' },
  ],
}

const baseCents: Record<WalletId, (initial: number) => number> = {
  main: (initial) => initial,
  reserve: () => 512_000,
}

const deltas: Record<WalletId, Record<Range, number>> = {
  main: { '1w': 96000, '1m': 438000, '1y': 2610000 },
  reserve: { '1w': 8000, '1m': 41000, '1y': 236000 },
}

const shapes: Record<Range, number[]> = {
  '1w': [0.18, 0.26, 0.22, 0.4, 0.46, 0.43, 0.58, 0.64, 0.6, 0.74, 0.86, 1],
  '1m': [0.3, 0.2, 0.34, 0.28, 0.5, 0.44, 0.52, 0.7, 0.62, 0.8, 0.76, 1],
  '1y': [0.1, 0.16, 0.24, 0.3, 0.36, 0.46, 0.52, 0.6, 0.7, 0.8, 0.9, 1],
}

const rangeInfo: Record<Range, { label: string; period: string; unit: string; steps: number }> = {
  '1w': { label: 'Past 7 days', period: 'over 7 days', unit: 'Day', steps: 7 },
  '1m': { label: 'Past 30 days', period: 'over 30 days', unit: 'Day', steps: 30 },
  '1y': { label: 'Past 12 months', period: 'over 12 months', unit: 'Month', steps: 12 },
}

const rangeOptions = [
  { value: '1w', label: 'Week' },
  { value: '1m', label: 'Month' },
  { value: '1y', label: 'Year' },
]

const panels: { id: PanelId; label: string; icon: ReactNode; field: string; action: string; title: string; done: string }[] = [
  { id: 'send', label: 'Pay a bill', icon: <ArrowUpRight size={iconSize.md} />, field: 'Bill amount', action: 'Confirm payment', title: 'Supplier bill', done: 'Bill paid' },
  { id: 'deposit', label: 'Log a payment', icon: <Plus size={iconSize.md} />, field: 'Payment received', action: 'Save payment', title: 'Client payment', done: 'Payment logged' },
  { id: 'swap', label: 'Shift funds', icon: <ArrowLeftRight size={iconSize.md} />, field: 'Amount to shift', action: 'Confirm shift', title: 'Account shift', done: 'Funds shifted' },
  { id: 'buy', label: 'Order stock', icon: <Package size={iconSize.md} />, field: 'Order total', action: 'Place order', title: 'Stock order', done: 'Stock ordered' },
]

const iconFor: Record<Kind, ReactNode> = {
  receipt: <ArrowDownLeft size={iconSize.md} />,
  tools: <Wrench size={iconSize.md} />,
  type: <FileText size={iconSize.md} />,
  send: <ArrowUpRight size={iconSize.md} />,
  deposit: <Plus size={iconSize.md} />,
  swap: <ArrowLeftRight size={iconSize.md} />,
  buy: <Truck size={iconSize.md} />,
  topup: <Plus size={iconSize.md} />,
}

/** Signed currency with a true minus sign, such as +$3,850.00 or −$2,148.00. */
function signed(cents: number) {
  return `${cents < 0 ? '\u2212' : '+'}${money(Math.abs(cents) / 100, 'USD', 2)}`
}

/** Splits an entry's meta line into a date part and a counterparty part. */
function splitMeta(meta: string): [string, string] {
  const at = meta.indexOf(' · ')
  return at < 0 ? [meta, ''] : [meta.slice(0, at), meta.slice(at + 3)]
}

/** Text that drops in a few pixels and fades when its value changes. */
function Swap({ id, children }: { id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <span className={styles.swap}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={id}
          initial={reduced ? false : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, y: -5, transition: transitions.exit }}
          transition={reduced ? transitions.instant : transitions.enter}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Job float for a solar crew. The ledger leads, a single row of money actions sits above it and opens one inline form, and a margin column holds the account switch, the balance with its range switch and a bar history. All data is local sample state. */
export function WalletOverview({ initialBalanceCents = 1_386_450, demoTopUpCents = 8275 }: WalletOverviewProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [active, setActive] = useState<WalletId>('main')
  const [range, setRange] = useState<Range>('1m')
  const [hidden, setHidden] = useState(false)
  const [entries, setEntries] = useState(seedEntries)
  const [adjust, setAdjust] = useState<Record<WalletId, number>>({ main: 0, reserve: 0 })
  const [panel, setPanel] = useState<PanelId | null>(null)
  const [amount, setAmount] = useState<number | null>(null)
  const [fieldKey, setFieldKey] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [scrub, setScrub] = useState<number | null>(null)
  const [noticesOpen, setNoticesOpen] = useState(false)
  const [seen, setSeen] = useState(false)
  const [notice, setNotice] = useState('')
  const nextId = useRef(100)
  const actionRefs = useRef<Partial<Record<PanelId, HTMLButtonElement | null>>>({})

  const balanceOf = (id: WalletId) => baseCents[id](initialBalanceCents) + adjust[id]
  const balance = balanceOf(active)
  const other: WalletId = active === 'main' ? 'reserve' : 'main'
  const delta = deltas[active][range]
  const info = rangeInfo[range]
  const walletName = wallets.find((w) => w.id === active)?.name ?? ''
  const walletNote = wallets.find((w) => w.id === active)?.note ?? ''

  const series = useMemo(() => {
    const levels = shapes[range]
    const first = levels[0] ?? 0
    return levels.map((s) => Math.round(balance - delta * (1 - (s - first) / (1 - first))))
  }, [range, balance, delta])
  const shape = shapes[range]
  const last = shape.length - 1
  const scrubValue = scrub === null ? null : series[scrub]
  const scrubLabel = scrub === null ? '' : `${info.unit} ${Math.round((scrub / last) * (info.steps - 1)) + 1} of ${info.steps}`
  const lit = scrub ?? last

  const sample = entries[active]
  const filtered = sample.filter((e) => `${e.title} ${e.meta}`.toLowerCase().includes(query.trim().toLowerCase()))
  const visible = expanded || query ? filtered : filtered.slice(0, 4)

  const current = panels.find((p) => p.id === panel)
  const tooMuch = panel !== null && panel !== 'deposit' && amount !== null && amount > balance
  const invalid = amount === null || amount <= 0 || tooMuch

  const record = (list: { wallet: WalletId; entry: Omit<WalletEntry, 'id'> }[]) => {
    setEntries((prev) => {
      const next = { ...prev }
      for (const { wallet, entry } of list) {
        nextId.current += 1
        next[wallet] = [{ ...entry, id: nextId.current }, ...next[wallet]]
      }
      return next
    })
    setAdjust((prev) => {
      const next = { ...prev }
      for (const { wallet, entry } of list) next[wallet] += entry.amount
      return next
    })
  }

  const closePanel = (focus: PanelId | null) => {
    setPanel(null)
    setAmount(null)
    setFieldKey((k) => k + 1)
    if (focus) window.requestAnimationFrame(() => actionRefs.current[focus]?.focus())
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!current || invalid || amount === null) return
    const cents = amount
    const text = money(cents / 100, 'USD', 2)
    if (current.id === 'deposit') record([{ wallet: active, entry: { title: current.title, meta: 'Just now · Client payment', amount: cents, kind: 'deposit' } }])
    else if (current.id === 'swap') {
      record([
        { wallet: active, entry: { title: current.title, meta: `Just now · To ${wallets.find((w) => w.id === other)?.name ?? ''}`, amount: -cents, kind: 'swap' } },
        { wallet: other, entry: { title: current.title, meta: `Just now · From ${walletName}`, amount: cents, kind: 'swap' } },
      ])
    } else record([{ wallet: active, entry: { title: current.title, meta: `Just now · ${current.label}`, amount: -cents, kind: current.id } }])
    setNotice(`${current.done}: ${text}.`)
    closePanel(current.id)
  }

  const togglePanel = (id: PanelId) => {
    setNotice('')
    if (panel === id) closePanel(null)
    else {
      setPanel(id)
      setAmount(null)
      setFieldKey((k) => k + 1)
    }
  }

  const scrubFromPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    setScrub(Math.round(ratio * last))
  }

  const topUp = () => {
    record([{ wallet: active, entry: { title: 'Sample float credit', meta: 'Just now · Demo', amount: demoTopUpCents, kind: 'topup' } }])
    setNotice(`${money(demoTopUpCents / 100, 'USD', 2)} credited to ${walletName}.`)
  }

  const fullBalance = money(balance / 100, 'USD', 2)
  const collapse = reduced ? transitions.instant : transitions.collapse
  const hide = reduced ? { opacity: 0, transition: transitions.instant } : { height: 0, opacity: 0 }

  return (
    <section className={styles.card} data-house aria-label="Job float and warranty reserve">
      <header className={styles.head}>
        <h3 className={styles.headTitle}>Job float</h3>
        <div className={styles.tools}>
          <Button
            type="button"
            iconOnly
            variant="ghost"
            className={styles.iconButton}
            aria-label="Search ledger"
            aria-expanded={searching}
            aria-controls={`${uid}-ledger`}
            onClick={() => { setSearching((s) => !s); if (searching) setQuery('') }}
          >
            <Search size={iconSize.lg} aria-hidden="true" />
          </Button>
          <Button
            type="button"
            iconOnly
            variant="ghost"
            className={styles.iconButton}
            aria-label={seen ? 'Notices' : 'Notices, 1 new'}
            aria-expanded={noticesOpen}
            aria-controls={`${uid}-notices`}
            onClick={() => { setNoticesOpen((o) => !o); setSeen(true) }}
          >
            <Bell size={iconSize.lg} aria-hidden="true" />
            {seen ? null : <span className={styles.dot} aria-hidden="true" />}
          </Button>
        </div>
      </header>

      <AnimatePresence initial={false}>
        {noticesOpen ? (
          <motion.div
            key="notices"
            id={`${uid}-notices`}
            className={styles.noticeWrap}
            initial={reduced ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={hide}
            transition={collapse}
          >
            <div className={styles.notices}>
              <p className={styles.noteBody}>Second stage from Harrow Estate cleared on 14 Nov.</p>
              <p className={styles.noteBody}>This is a sample notice for the demo accounts.</p>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className={styles.quick} role="group" aria-label="Money actions">
        {panels.map((p) => (
          <Button
            key={p.id}
            size="sm"
            variant="ghost"
            ref={(node) => { actionRefs.current[p.id] = node }}
            type="button"
            aria-pressed={panel === p.id}
            aria-controls={panel === p.id ? `${uid}-panel` : undefined}
            onClick={() => togglePanel(p.id)}
          >
            <span className={styles.actionIcon} aria-hidden="true">{p.icon}</span>
            {p.label}
          </Button>
        ))}
      </div>
      <AnimatePresence initial={false}>
        {current ? (
          <motion.div
            key="panel"
            id={`${uid}-panel`}
            className={styles.panelWrap}
            initial={reduced ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={hide}
            transition={collapse}
          >
            <form className={styles.panel} onSubmit={submit}>
              <MoneyInput
                key={fieldKey}
                label={current.field}
                currency="USD"
                currencies={['USD']}
                quickAdd={[]}
                value={amount}
                onValueChange={(v) => setAmount(v)}
              />
              {tooMuch ? <p role="alert" className={styles.error}>That is more than the {money(balance / 100, 'USD', 2)} in this account.</p> : null}
              <div className={styles.panelActions}>
                <Button type="submit" size="sm" disabled={invalid}>{current.action}</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => closePanel(current.id)}>Cancel</Button>
              </div>
            </form>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className={styles.split}>
        <div className={styles.ledger} id={`${uid}-ledger`}>
          <div className={styles.ledgerHead}>
            <h3 className={styles.ledgerTitle}>Recent activity</h3>
            <Button type="button" size="xs" variant="ghost" aria-expanded={expanded} onClick={() => setExpanded((e) => !e)}>
              {expanded ? 'Show fewer' : 'Show all'}
            </Button>
          </div>
          <AnimatePresence initial={false}>
            {searching ? (
              <motion.div
                key="search"
                className={styles.searchWrap}
                initial={reduced ? false : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={hide}
                transition={collapse}
              >
                <div className={styles.search}>
                  <SearchField label="Search ledger" placeholder="Search by client or supplier" value={query} onValueChange={setQuery} autoFocus />
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
          {/* reuse-ok: static ledger with animated rows, row headers and a date column hidden on narrow screens; SortableDataTable has no per-column hiding */}
          <table className={styles.table}>
            <caption className={styles.srOnly}>Ledger entries</caption>
            <thead>
              <tr>
                <th scope="col" className={styles.colDate}>Date</th>
                <th scope="col">Entry</th>
                <th scope="col" className={styles.colAmount}>Amount</th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false}>
                {visible.map((e) => {
                  const [date, party] = splitMeta(e.meta)
                  return (
                    <motion.tr
                      key={e.id}
                      initial={reduced ? false : { opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, transition: transitions.exit }}
                      transition={reduced ? transitions.instant : transitions.enter}
                    >
                      <td className={`${styles.colDate} ${styles.entryDate}`}>{date}</td>
                      <th scope="row" className={styles.entryTitle}>
                        <span className={e.amount > 0 ? `${styles.entryIcon} ${styles.entryIconGood}` : styles.entryIcon} aria-hidden="true">{iconFor[e.kind]}</span>
                        <span className={styles.entryText}>
                          <span className={styles.entryName}>{e.title}</span>
                          {party ? <span className={styles.entryMeta}>{party}</span> : null}
                        </span>
                      </th>
                      <td className={`${styles.colAmount} ${styles.entryAmount}`}>{hidden ? '••••' : signed(e.amount)}</td>
                    </motion.tr>
                  )
                })}
              </AnimatePresence>
            </tbody>
          </table>
          {visible.length === 0 ? <p className={styles.empty}>No ledger entries match.</p> : null}
        </div>

        <aside className={styles.side} aria-label="Balance">
          <SegmentedControl
            label="Account"
            options={accountOptions}
            value={active}
            onValueChange={(v) => { setActive(v as WalletId); setScrub(null) }}
          />
          <p className={styles.accountNote}>{walletNote}</p>

          <div className={styles.balanceRow}>
            <div className={styles.balance} aria-live="polite">
              <span className={styles.srOnly}>{hidden ? 'Balance hidden' : fullBalance}</span>
              <span aria-hidden="true">
                {hidden ? <span className={styles.masked}>$&bull;&bull;&bull;&bull;&bull;&bull;</span> : <AnimatedCounter value={balance / 100} prefix="$" decimals={2} />}
              </span>
            </div>
            <Button
              type="button"
              iconOnly
              size="sm"
              variant="ghost"
              aria-pressed={hidden}
              aria-label={hidden ? 'Reveal figures' : 'Mask figures'}
              onClick={() => setHidden((h) => !h)}
            >
              {hidden ? <EyeOff size={iconSize.md} aria-hidden="true" /> : <Eye size={iconSize.md} aria-hidden="true" />}
            </Button>
          </div>
          <SegmentedControl label="Range" options={rangeOptions} value={range} onValueChange={(v) => { setRange(v as Range); setScrub(null) }} />
          <p className={styles.change}>
            <Swap id={`${active}${range}${hidden}`}>
              <span className={styles.changeValue}>{hidden ? '+$••••' : signed(delta)}</span> <span className={styles.changePeriod}>{info.period}</span>
            </Swap>
          </p>

          <div className={styles.chart} onPointerMove={scrubFromPointer} onPointerLeave={() => setScrub(null)}>
            <div className={styles.bars} aria-hidden="true">
              {shape.map((level, i) => (
                <span key={`${active}-${range}-${i}`} className={styles.slot}>
                  <motion.span
                    className={i === lit ? `${styles.bar} ${styles.barLit}` : styles.bar}
                    style={{ height: `${Math.max(level, 0.08) * 100}%` }}
                    initial={reduced ? false : { scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={reduced ? transitions.instant : { ...transitions.enter, delay: i * stagger.word * .5 }}
                  />
                </span>
              ))}
            </div>
            {/* reuse-ok: invisible scrub layer over the bar history; Slider draws its own track and thumb */}
            <input
              className={styles.scrubber}
              type="range"
              min={0}
              max={last}
              step={1}
              value={scrub ?? last}
              aria-label="Balance history"
              aria-valuetext={`${scrubLabel || info.label}: ${money((scrubValue ?? balance) / 100, 'USD', 2)}`}
              onChange={(e) => setScrub(Number(e.target.value))}
              onBlur={() => setScrub(null)}
              onKeyDown={(e) => { if (e.key === 'Escape') setScrub(null) }}
            />
          </div>
          <p className={styles.rangeLabel}>
            <Swap id={scrub === null ? range : `s${scrub}`}>
              {scrubValue === null ? info.label : `${scrubLabel} · ${hidden ? '$••••' : money(scrubValue / 100, 'USD', 2)}`}
            </Swap>
          </p>
          <p className={styles.srOnly} role="status">{notice}</p>
        </aside>
      </div>

      <footer className={styles.foot}>
        <span>Demo ledger. No money moves.</span>
        <Button type="button" size="sm" variant="ghost" onClick={topUp}>
          <Plus size={iconSize.md} aria-hidden="true" />
          Credit {money(demoTopUpCents / 100, 'USD', 2)}
        </Button>
      </footer>
    </section>
  )
}
