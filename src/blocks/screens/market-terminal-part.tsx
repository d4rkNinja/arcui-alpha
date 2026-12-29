'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpDown, Check, TrendingDown, TrendingUp } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Badge } from '../../components/data-display/badge/badge'
import { ReorderableList } from '../../components/data-display/reorderable-list/reorderable-list'
import { SortableDataTable, type DataColumn } from '../../components/data-display/sortable-data-table/sortable-data-table'
import { NumberField } from '../../components/inputs/number-field/number-field'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { collapse } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { buyingPower, cents, money, percent, sellable, signed, type MarketAccount, type MarketOrder, type MarketSide, type MarketSymbol, type Quote } from './market-terminal-data'
import s from './market-terminal.module.css'

/** A gain or loss with a sign and an arrow, so colour is never the only cue. */
export function Change({ value, children }: { value: number; children: ReactNode }) {
  const Icon = value < 0 ? TrendingDown : TrendingUp
  return (
    <span className={s.change} data-down={value < 0 || undefined}>
      <Icon size={iconSize.sm} aria-hidden="true" />{children}
    </span>
  )
}

export type Draft = { side: MarketSide; type: 'Market' | 'Limit'; shares: number; limit: number }

export function OrderTicket({ symbol, quote, account, draft, onDraft, onPlace }: {
  symbol: string; quote: Quote; account: MarketAccount; draft: Draft
  onDraft: (draft: Draft) => void
  /** Returns how the order ended up. */
  onPlace: () => 'Filled' | 'Working'
}) {
  // The result belongs to the order that was sent, so editing anything takes the button back to rest.
  const sent = `${account.id} ${symbol} ${draft.side} ${draft.type} ${draft.shares} ${draft.limit}`
  const [result, setPlaced] = useState<{ status: 'Filled' | 'Working'; sent: string } | null>(null)
  const placed = result?.sent === sent ? result.status : null
  useEffect(() => {
    if (!result) return
    const timer = window.setTimeout(() => setPlaced(null), 1800)
    return () => window.clearTimeout(timer)
  }, [result])

  const limit = draft.type === 'Limit'
  const price = limit ? draft.limit : quote.price
  const total = cents(draft.shares * price)
  const power = buyingPower(account)
  const held = sellable(account, symbol)
  const error = draft.shares < 1 ? 'Enter at least one share.'
    : limit && draft.limit <= 0 ? 'Enter a limit price.'
    : draft.side === 'buy' && total > power ? `Not enough buying power. You can buy up to ${Math.floor(power / price)} shares.`
    : draft.side === 'sell' && draft.shares > held ? (held ? `You have ${held} shares available to sell.` : `You hold no ${symbol} to sell.`)
    : null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!error && !placed) setPlaced({ status: onPlace(), sent })
  }

  return (
    <form className={s.ticket} onSubmit={submit} aria-labelledby="market-ticket">
      <header className={s.head}>
        <h2 id="market-ticket">Trade {symbol}</h2>
        <span className={s.quiet}>{held} available</span>
      </header>
      <SegmentedControl label="Side" fullWidth value={draft.side} onValueChange={(side) => onDraft({ ...draft, side: side as MarketSide })}
        options={[{ value: 'buy', label: 'Buy' }, { value: 'sell', label: 'Sell' }]} />
      <SegmentedControl label="Order type" fullWidth value={draft.type} onValueChange={(type) => onDraft({ ...draft, type: type as Draft['type'], limit: type === 'Limit' ? quote.price : draft.limit })}
        options={[{ value: 'Market', label: 'Market' }, { value: 'Limit', label: 'Limit' }]} />
      <NumberField label="Shares" value={draft.shares} min={0} max={100000} onValueChange={(shares) => onDraft({ ...draft, shares })} />
      <AnimatePresence initial={false}>
        {limit && (
          <motion.div key="limit" {...collapse} className={s.clip}>
            <NumberField label="Limit price" prefix="$" value={draft.limit} min={0} step={0.01} largeStep={1} formatOptions={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }}
              onValueChange={(value) => onDraft({ ...draft, limit: value })} />
          </motion.div>
        )}
      </AnimatePresence>
      <dl className={s.facts}>
        <div><dt>{limit ? 'Limit price' : 'Market price'}</dt><dd>{money(price)}</dd></div>
        <div><dt>{draft.side === 'buy' ? 'Estimated cost' : 'Estimated proceeds'}</dt><dd className={s.total}><AnimatedCounter value={total} prefix="$" decimals={2} /></dd></div>
        <div><dt>Buying power</dt><dd>{money(power)}</dd></div>
      </dl>
      {error && <p className={s.error} role="alert">{error}</p>}
      <Button type="submit" size="lg" className={s.wide} disabled={!!error} status={placed ? 'success' : 'idle'} successLabel={placed === 'Working' ? 'Order placed' : 'Order filled'}>
        {draft.side === 'buy' ? 'Buy' : 'Sell'} {draft.shares} {symbol}
      </Button>
      <p className={s.quiet}>Paper trading. Orders are simulated against sample prices.</p>
    </form>
  )
}

export function Watchlist({ name, symbols, quotes, names, selected, onSelect, onReorder }: {
  name: string; symbols: string[]; quotes: Record<string, Quote>; names: Record<string, MarketSymbol>; selected: string
  onSelect: (symbol: string) => void; onReorder: (symbols: string[]) => void
}) {
  const [sorting, setSorting] = useState(false)
  return (
    <section className={s.card} aria-labelledby="market-watch">
      <header className={s.head}>
        <h2 id="market-watch">{name}</h2>
        {symbols.length > 1 && (
          <Button variant="ghost" size="sm" aria-pressed={sorting} onClick={() => setSorting(!sorting)}>
            {sorting ? <Check size={iconSize.sm} aria-hidden="true" /> : <ArrowUpDown size={iconSize.sm} aria-hidden="true" />}
            {sorting ? 'Done' : 'Reorder'}<span className={s.srOnly}> watchlist</span>
          </Button>
        )}
      </header>
      {!symbols.length ? <p className={s.quiet}>This list is empty. Add a symbol from the search.</p> : sorting ? (
        <ReorderableList label={`Order of ${name}`} items={symbols.map((symbol) => ({ id: symbol, title: symbol, detail: names[symbol].name }))} onReorder={(next) => onReorder(next.map((n) => n.id))} />
      ) : (
        <ul className={s.watch}>
          <GlideHighlight hover="li" className={s.glide} />
          {symbols.map((symbol) => {
            const quote = quotes[symbol]
            const change = quote.price / quote.previous - 1
            return (
              <li key={symbol}>
                {/* reuse-ok: a whole-row symbol picker with name, price and change */}
                <button type="button" className={s.watchRow} aria-pressed={symbol === selected} onClick={() => onSelect(symbol)}>
                  <span className={s.stack}>
                    <span className={s.ticker}>{symbol}</span>
                    <span className={s.quiet}>{names[symbol].name}</span>
                  </span>
                  <span className={s.stack} data-end="">
                    <span className={s.ticker}>{money(quote.price)}</span>
                    <Change value={change}>{percent(change)}</Change>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export function Positions({ account, quotes, names, onOpen, brief = false }: {
  account: MarketAccount; quotes: Record<string, Quote>; names: Record<string, MarketSymbol>; onOpen: (symbol: string) => void
  /** Fewer columns, for the panel under the chart. */
  brief?: boolean
}) {
  const rows = account.positions.map((p) => {
    const quote = quotes[p.symbol]
    return {
      symbol: p.symbol, shares: p.shares, price: quote.price, value: cents(p.shares * quote.price),
      today: cents(p.shares * (quote.price - quote.previous)), total: cents(p.shares * (quote.price - p.average)), average: p.average,
    }
  })
  type Row = (typeof rows)[number]
  const columns: DataColumn<Row>[] = [
    {
      key: 'symbol', label: 'Symbol', sortable: true,
      render: (_, row) => (
        /* reuse-ok: the symbol opens its position details */
        <button type="button" className={s.open} onClick={() => onOpen(row.symbol)}>
          <span className={s.ticker}>{row.symbol}</span><span className={s.quiet}>{names[row.symbol].name}</span>
        </button>
      ),
    },
    { key: 'shares', label: 'Shares', sortable: true, numeric: true },
    { key: 'price', label: 'Price', sortable: true, numeric: true, render: (_, row) => <span className={s.num}>{money(row.price)}</span> },
    { key: 'value', label: 'Market value', sortable: true, numeric: true, render: (_, row) => <span className={s.num}>{money(row.value)}</span> },
    { key: 'today', label: 'Today', sortable: true, numeric: true, render: (_, row) => <Change value={row.today}>{signed(row.today)}</Change> },
    { key: 'total', label: 'Total return', sortable: true, numeric: true, render: (_, row) => <Change value={row.total}>{signed(row.total)}</Change> },
  ]
  const shown = brief ? columns.filter((c) => c.key !== 'price' && c.key !== 'today') : columns
  return <SortableDataTable rows={rows} columns={shown} rowKey="symbol" caption="Positions" emptyMessage="No positions yet. Place a buy order to open one." defaultSort={{ key: 'value', direction: 'desc' }} />
}

const tone = { Working: 'info', Filled: 'success', Cancelled: 'neutral' } as const

export function Orders({ orders, onCancel }: { orders: MarketOrder[]; onCancel: (id: string) => void }) {
  const [filter, setFilter] = useState('All')
  const rows = orders.filter((o) => filter === 'All' || o.status === filter).map((o) => ({ ...o, order: `${o.side === 'buy' ? 'Buy' : 'Sell'} ${o.symbol}` }))
  type Row = (typeof rows)[number]
  const columns: DataColumn<Row>[] = [
    { key: 'order', label: 'Order', render: (_, row) => <span className={s.stack}><span className={s.ticker}>{row.order}</span><span className={s.quiet}>{row.type}, {row.time}</span></span> },
    { key: 'shares', label: 'Shares', numeric: true },
    { key: 'price', label: 'Price', numeric: true, render: (_, row) => <span className={s.num}>{money(row.price)}</span> },
    { key: 'status', label: 'Status', render: (_, row) => <Badge tone={tone[row.status]}>{row.status}</Badge> },
    {
      key: 'id', label: 'Action', render: (_, row) => (row.status === 'Working'
        ? <Button variant="secondary" size="sm" onClick={() => onCancel(row.id)}>Cancel<span className={s.srOnly}> {row.order}</span></Button>
        : <span className={s.quiet}>None</span>),
    },
  ]
  return (
    <div className={s.block}>
      <SegmentedControl label="Order status" value={filter} onValueChange={setFilter} options={['All', 'Working', 'Filled', 'Cancelled'].map((v) => ({ value: v, label: v }))} />
      <SortableDataTable rows={rows} columns={columns} rowKey="id" caption="Orders" emptyMessage={filter === 'All' ? 'No orders yet.' : `No ${filter.toLowerCase()} orders.`} />
    </div>
  )
}

export function Activity({ events }: { events: MarketAccount['events'] }) {
  if (!events.length) return <p className={s.quiet}>Nothing has happened in this account yet.</p>
  return (
    <ul className={s.feed}>
      {events.map((e) => (
        <li key={e.id}>
          <span className={s.stack}><span className={s.ticker}>{e.title}</span><span className={s.quiet}>{e.detail}</span></span>
          <span className={s.stack} data-end="">
            {e.amount !== undefined && <span className={s.ticker}>{signed(e.amount)}</span>}
            <span className={s.quiet}>{e.time}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
