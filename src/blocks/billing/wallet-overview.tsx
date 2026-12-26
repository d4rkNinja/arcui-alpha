'use client'
import { useId, useMemo, useRef, useState } from 'react'
import type { FormEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import {
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  LayoutPanelLeft,
  Plus,
  Receipt,
  Search,
  Type,
  Wallet,
} from 'lucide-react'
import { money } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { MoneyInput } from '../../components/inputs/money-input/money-input'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Popover, PopoverContent, PopoverTrigger } from '../../components/overlays/popover/popover'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { transitions } from '../../design-system/motion/presets'
import styles from './wallet-overview.module.css'

type WalletId = 'main' | 'reserve'
type Range = '1w' | '1m' | '1y'
type PanelId = 'send' | 'deposit' | 'swap' | 'buy'
type Kind = 'receipt' | 'tools' | 'type' | PanelId | 'topup'

/** One line of the activity list. Amounts are in cents, negative when money leaves. */
export interface WalletEntry {
  /** Stable key. */
  id: number
  /** Main line. */
  title: string
  /** Date and category line. */
  meta: string
  /** Signed amount in cents. */
  amount: number
  /** Icon family. */
  kind: Kind
}

export interface WalletOverviewProps {
  /** Starting balance of the main wallet in cents. The reserve wallet starts at 285,000 cents. */
  initialBalanceCents?: number
  /** Amount in cents added by the footer button. */
  demoTopUpCents?: number
}

const wallets: { id: WalletId; name: string }[] = [
  { id: 'main', name: 'Main wallet' },
  { id: 'reserve', name: 'Reserve wallet' },
]

const seedEntries: Record<WalletId, WalletEntry[]> = {
  main: [
    { id: 1, title: 'Client payment', meta: '18 Sep · Studio North', amount: 85000, kind: 'receipt' },
    { id: 2, title: 'Workspace tools', meta: '16 Sep · Subscription', amount: -4800, kind: 'tools' },
    { id: 3, title: 'Type license', meta: '14 Sep · Purchase', amount: -1200, kind: 'type' },
    { id: 4, title: 'Cloud hosting', meta: '09 Sep · Subscription', amount: -2900, kind: 'tools' },
    { id: 5, title: 'Retainer', meta: '04 Sep · Studio North', amount: 120000, kind: 'receipt' },
  ],
  reserve: [
    { id: 11, title: 'Quarterly set aside', meta: '15 Sep · Transfer', amount: 50000, kind: 'receipt' },
    { id: 12, title: 'Insurance', meta: '02 Sep · Subscription', amount: -9500, kind: 'tools' },
  ],
}

const baseCents: Record<WalletId, (initial: number) => number> = {
  main: (initial) => initial,
  reserve: () => 285000,
}

const deltas: Record<WalletId, Record<Range, number>> = {
  main: { '1w': 41260, '1m': 201600, '1y': 980640 },
  reserve: { '1w': 5000, '1m': 32000, '1y': 140000 },
}

const shapes: Record<Range, number[]> = {
  '1w': [0.1, 0.18, 0.15, 0.3, 0.42, 0.38, 0.55, 0.6, 0.52, 0.75, 0.88, 1],
  '1m': [0.206, 0.258, 0.165, 0.412, 0.36, 0.505, 0.412, 0.7, 0.608, 0.804, 0.763, 1],
  '1y': [0.05, 0.12, 0.2, 0.18, 0.35, 0.45, 0.5, 0.62, 0.7, 0.78, 0.9, 1],
}

const rangeInfo: Record<Range, { label: string; period: string; unit: string; steps: number }> = {
  '1w': { label: 'Last 7 days', period: 'this week', unit: 'Day', steps: 7 },
  '1m': { label: 'Last 30 days', period: 'this month', unit: 'Day', steps: 30 },
  '1y': { label: 'Last 12 months', period: 'this year', unit: 'Month', steps: 12 },
}

const rangeOptions = [
  { value: '1w', label: '1W' },
  { value: '1m', label: '1M' },
  { value: '1y', label: '1Y' },
]

const panels: { id: PanelId; label: string; icon: ReactNode; field: string; action: string; title: string }[] = [
  { id: 'send', label: 'Send', icon: <ArrowUpRight size={16} />, field: 'Amount to send', action: 'Send money', title: 'Transfer sent' },
  { id: 'deposit', label: 'Deposit', icon: <Plus size={16} />, field: 'Amount to deposit', action: 'Deposit', title: 'Deposit' },
  { id: 'swap', label: 'Swap', icon: <ArrowLeftRight size={16} />, field: 'Amount to move to the other wallet', action: 'Swap', title: 'Wallet swap' },
  { id: 'buy', label: 'Buy', icon: <CreditCard size={16} />, field: 'Amount to spend', action: 'Buy', title: 'Card purchase' },
]

const iconFor: Record<Kind, ReactNode> = {
  receipt: <Receipt size={16} />,
  tools: <LayoutPanelLeft size={16} />,
  type: <Type size={16} />,
  send: <ArrowUpRight size={16} />,
  deposit: <Plus size={16} />,
  swap: <ArrowLeftRight size={16} />,
  buy: <CreditCard size={16} />,
  topup: <Plus size={16} />,
}

const W = 540
const H = 100
const yFor = (shape: number) => 2 + (1 - shape) * (H - 4)

/** Signed currency with a true minus sign, such as +$850.00 or −$48.00. */
function signed(cents: number) {
  return `${cents < 0 ? '\u2212' : '+'}${money(Math.abs(cents) / 100, 'USD', 2)}`
}

/** Text that rises a few pixels and fades when its value changes. */
function Swap({ id, children }: { id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <span className={styles.swap}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={id}
          initial={reduced ? false : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -5, transition: transitions.exit }}
          transition={reduced ? { duration: 0 } : transitions.enter}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Balance, history chart, quick money actions and recent activity in one card. All data is local sample state. */
export function WalletOverview({ initialBalanceCents = 1_248_032, demoTopUpCents = 12450 }: WalletOverviewProps) {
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

  const series = useMemo(() => {
    const shape = shapes[range]
    const first = shape[0] ?? 0
    return shape.map((s) => Math.round(balance - delta * (1 - (s - first) / (1 - first))))
  }, [range, balance, delta])
  const points = shapes[range].map((s, i, all) => ({ x: (i / (all.length - 1)) * W, y: yFor(s) }))
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  const area = `${line} L ${W} ${H} L 0 ${H} Z`
  const last = points.length - 1
  const marker = scrub === null ? null : points[scrub]
  const scrubValue = scrub === null ? null : series[scrub]
  const scrubLabel = scrub === null ? '' : `${info.unit} ${Math.round((scrub / last) * (info.steps - 1)) + 1} of ${info.steps}`

  const sample = entries[active]
  const filtered = sample.filter((e) => `${e.title} ${e.meta}`.toLowerCase().includes(query.trim().toLowerCase()))
  const visible = expanded || query ? filtered : filtered.slice(0, 3)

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
    if (current.id === 'deposit') record([{ wallet: active, entry: { title: current.title, meta: 'Just now · Deposit', amount: cents, kind: 'deposit' } }])
    else if (current.id === 'swap') {
      record([
        { wallet: active, entry: { title: current.title, meta: `Just now · To ${wallets.find((w) => w.id === other)?.name ?? ''}`, amount: -cents, kind: 'swap' } },
        { wallet: other, entry: { title: current.title, meta: `Just now · From ${walletName}`, amount: cents, kind: 'swap' } },
      ])
    } else record([{ wallet: active, entry: { title: current.title, meta: `Just now · ${current.label}`, amount: -cents, kind: current.id } }])
    setNotice(`${current.action} complete: ${text}.`)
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
    record([{ wallet: active, entry: { title: 'Top up', meta: 'Just now · Demo', amount: demoTopUpCents, kind: 'topup' } }])
    setNotice(`Added ${money(demoTopUpCents / 100, 'USD', 2)} to ${walletName}.`)
  }

  const draw = reduced ? { duration: 0 } : transitions.chart
  const fullBalance = money(balance / 100, 'USD', 2)

  return (
    <section className={styles.card} aria-label="Wallet">
      <div className={styles.top}>
        <Dropdown.Root>
          <Dropdown.Trigger className={styles.switcher}>
            <Wallet size={16} aria-hidden="true" />
            <Swap id={active}>{walletName}</Swap>
            <ChevronDown size={14} aria-hidden="true" className={styles.chev} />
          </Dropdown.Trigger>
          <Dropdown.Portal>
            <Dropdown.Content className={styles.menu} sideOffset={6} align="start" collisionPadding={12}>
              <Dropdown.RadioGroup value={active} onValueChange={(v) => { setActive(v as WalletId); setScrub(null) }}>
                {wallets.map((w) => (
                  <Dropdown.RadioItem key={w.id} value={w.id} className={styles.menuItem}>
                    <span>{w.name}</span>
                    <Dropdown.ItemIndicator className={styles.menuCheck}><Check size={14} aria-hidden="true" /></Dropdown.ItemIndicator>
                  </Dropdown.RadioItem>
                ))}
              </Dropdown.RadioGroup>
            </Dropdown.Content>
          </Dropdown.Portal>
        </Dropdown.Root>
        <div className={styles.tools}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Search activity"
            aria-expanded={searching}
            aria-controls={`${uid}-activity`}
            onClick={() => { setSearching((s) => !s); if (searching) setQuery('') }}
          >
            <Search size={18} aria-hidden="true" />
          </button>
          <Popover onOpenChange={(open) => { if (open) setSeen(true) }}>
            <PopoverTrigger className={styles.iconButton} aria-label={seen ? 'Notifications' : 'Notifications, 1 new'}>
              <Bell size={18} aria-hidden="true" />
              {seen ? null : <span className={styles.dot} aria-hidden="true" />}
            </PopoverTrigger>
            <PopoverContent align="end" className={styles.notes}>
              <p className={styles.noteTitle}>Notifications</p>
              <p className={styles.noteBody}>Client payment of $850.00 cleared on 18 Sep.</p>
              <p className={styles.noteBody}>Sample notification for this demo wallet.</p>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div className={styles.body}>
        <div className={styles.balanceLabel}>
          <span>Available balance</span>
          <button
            type="button"
            className={styles.eye}
            aria-pressed={hidden}
            aria-label={hidden ? 'Show balance' : 'Hide balance'}
            onClick={() => setHidden((h) => !h)}
          >
            {hidden ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
          </button>
        </div>
        <div className={styles.balance} aria-live="polite">
          <span className={styles.srOnly}>{hidden ? 'Balance hidden' : fullBalance}</span>
          <span aria-hidden="true">
            {hidden ? <span className={styles.masked}>$&bull;&bull;&bull;&bull;&bull;&bull;</span> : <AnimatedCounter value={balance / 100} prefix="$" decimals={2} />}
          </span>
        </div>
        <p className={styles.chip}>
          <ArrowUpRight size={14} aria-hidden="true" />
          <Swap id={`${active}${range}${hidden}`}>
            <span className={styles.chipValue}>{hidden ? '+$••••' : signed(delta)}</span> <span className={styles.chipPeriod}>{info.period}</span>
          </Swap>
        </p>

        <div className={styles.chart} onPointerMove={scrubFromPointer} onPointerLeave={() => setScrub(null)}>
          <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
            {[25, 50, 75].map((y) => <line key={y} x1="0" x2={W} y1={y} y2={y} className={styles.grid} vectorEffect="non-scaling-stroke" />)}
            <motion.path className={styles.area} initial={false} animate={{ d: area }} transition={draw} />
            <motion.path
              className={styles.line}
              fill="none"
              vectorEffect="non-scaling-stroke"
              initial={reduced ? false : { pathLength: 0, d: line }}
              animate={{ d: line, pathLength: 1 }}
              transition={reduced ? { duration: 0 } : { d: transitions.chart, pathLength: { ...transitions.page } }}
            />
          </svg>
          {marker ? (
            <>
              <span className={styles.guide} style={{ left: `${(marker.x / W) * 100}%` }} aria-hidden="true" />
              <span className={styles.marker} style={{ left: `${(marker.x / W) * 100}%`, top: `${marker.y}%` }} aria-hidden="true" />
            </>
          ) : null}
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

        <div className={styles.rangeRow}>
          <span className={styles.rangeLabel}>
            <Swap id={scrub === null ? range : `s${scrub}`}>
              {scrubValue === null ? info.label : `${scrubLabel} · ${hidden ? '$••••' : money(scrubValue / 100, 'USD', 2)}`}
            </Swap>
          </span>
          <SegmentedControl label="Range" options={rangeOptions} value={range} onValueChange={(v) => { setRange(v as Range); setScrub(null) }} />
        </div>

        <div className={styles.actions}>
          {panels.map((p) => (
            <button
              key={p.id}
              ref={(node) => { actionRefs.current[p.id] = node }}
              type="button"
              className={styles.action}
              aria-pressed={panel === p.id}
              aria-controls={current ? `${uid}-panel` : undefined}
              onClick={() => togglePanel(p.id)}
            >
              <span className={styles.actionIcon} aria-hidden="true">{p.icon}</span>
              {p.label}
            </button>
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
              exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
              transition={reduced ? { duration: 0 } : transitions.collapse}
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
                {tooMuch ? <p role="alert" className={styles.error}>That is more than the {money(balance / 100, 'USD', 2)} available.</p> : null}
                <div className={styles.panelActions}>
                  <Button type="submit" size="sm" disabled={invalid}>{current.action}</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => closePanel(current.id)}>Cancel</Button>
                </div>
              </form>
            </motion.div>
          ) : null}
        </AnimatePresence>
        <p className={styles.srOnly} role="status">{notice}</p>
      </div>

      <div className={styles.activity} id={`${uid}-activity`}>
        <div className={styles.activityHead}>
          <h3 className={styles.activityTitle}>Recent activity</h3>
          <button type="button" className={styles.viewAll} aria-expanded={expanded} onClick={() => setExpanded((e) => !e)}>
            {expanded ? 'Show less' : 'View all'}
            <ChevronRight size={16} aria-hidden="true" className={expanded ? `${styles.chevRight} ${styles.chevOpen}` : styles.chevRight} />
          </button>
        </div>
        <AnimatePresence initial={false}>
          {searching ? (
            <motion.div
              key="search"
              className={styles.searchWrap}
              initial={reduced ? false : { height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
              transition={reduced ? { duration: 0 } : transitions.collapse}
            >
              <input
                className={styles.search}
                type="search"
                aria-label="Search activity"
                placeholder="Search activity"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
        <ul className={styles.list} aria-label="Recent activity">
          <AnimatePresence initial={false}>
            {visible.map((e) => (
              <motion.li
                key={e.id}
                className={styles.entry}
                initial={reduced ? false : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
                transition={reduced ? { duration: 0 } : transitions.collapse}
              >
                <div className={styles.entryInner}>
                  <span className={e.amount > 0 && e.kind === 'receipt' ? `${styles.entryIcon} ${styles.entryIconGood}` : styles.entryIcon} aria-hidden="true">{iconFor[e.kind]}</span>
                  <div className={styles.entryCopy}>
                    <span className={styles.entryTitle}>{e.title}</span>
                    <span className={styles.entryMeta}>{e.meta}</span>
                  </div>
                  <span className={styles.entryAmount}>{hidden ? '••••' : signed(e.amount)}</span>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {visible.length === 0 ? <p className={styles.empty}>No matching activity.</p> : null}
      </div>

      <div className={styles.foot}>
        <span>Demo wallet</span>
        <button type="button" className={styles.topUp} onClick={topUp}>
          <Plus size={16} aria-hidden="true" />
          Add {money(demoTopUpCents / 100, 'USD', 2)}
        </button>
      </div>
    </section>
  )
}
