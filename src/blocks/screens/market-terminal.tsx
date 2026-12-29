'use client'
import { Activity as ActivityIcon, BriefcaseBusiness, CandlestickChart as CandlesIcon, Eye, List, ListOrdered, Pause, Play, Star } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../../components/actions/button/button'
import { CandlestickChart } from '../../components/charts/candlestick-chart/candlestick-chart'
import { Sparkline } from '../../components/charts/sparkline/sparkline'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/disclosure/tabs/tabs'
import { Alert } from '../../components/feedback/alert/alert'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import Toast from '../../components/feedback/toast/toast'
import { Announce } from '../../components/kit/kit'
import { iconSize } from '../../design-system/tokens/tokens'
import { AppShell, ShellSearch, useShell, type NavItem, type ShellPanel } from '../navigation/app-shell'
import {
  buyingPower, cents, fill, history, match, money, percent, sampleAccounts, sampleSymbols, sampleWatchlists, seeded, sellable, signed, step,
  type MarketAccount, type MarketOrder, type MarketSymbol, type MarketWatchlist, type Quote,
} from './market-terminal-data'
import { Activity, Change, Orders, OrderTicket, Positions, Watchlist, type Draft } from './market-terminal-part'
import s from './market-terminal.module.css'

export type { MarketAccount, MarketEvent, MarketOrder, MarketPosition, MarketSymbol, MarketWatchlist } from './market-terminal-data'

export type MarketTerminalProps = {
  /** Product name in the search dialog and footer. */
  brand?: string
  /** Instruments that can be charted and traded. Their history is generated from the price and change. */
  symbols?: MarketSymbol[]
  /** Accounts with cash, positions, orders and activity. The sidebar switches between them. */
  defaultAccounts?: MarketAccount[]
  /** Named lists of symbols. */
  defaultWatchlists?: MarketWatchlist[]
  /** Milliseconds between simulated price moves. Zero keeps prices still. */
  interval?: number
  /** Shows placeholders while quotes load, or a retry when loading failed. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when someone asks to load again. */
  onRetry?: () => void
  /** Called with every order that is placed or cancelled. */
  onOrder?: (order: MarketOrder) => void
}

function Footer({ value, brand }: { value: number; brand: string }) {
  const { rail } = useShell()
  if (rail) return null
  return (
    <p className={s.footer}>
      <span className={s.quiet}>Account value</span>
      <span className={s.footerValue}>{money(value)}</span>
      <span className={s.quiet}>{brand} paper trading, sample data</span>
    </p>
  )
}

/**
 * A brokerage app screen: a candlestick trade page with an order ticket and reorderable watchlist, plus positions, orders
 * and activity pages with an account summary and a position panel. Prices and fills are simulated in local state.
 */
export function MarketTerminal({
  brand = 'Northline', symbols = sampleSymbols, defaultAccounts = sampleAccounts, defaultWatchlists = sampleWatchlists,
  interval = 2500, status = 'ready', onRetry, onOrder,
}: MarketTerminalProps) {
  const names = useMemo(() => Object.fromEntries(symbols.map((x) => [x.symbol, x])), [symbols])
  const past = useMemo(() => Object.fromEntries(symbols.map((x) => [x.symbol, history(x)])), [symbols])
  const [market, setMarket] = useState(() => ({
    quotes: Object.fromEntries(symbols.map((x) => {
      const days = past[x.symbol]
      return [x.symbol, { price: x.price, previous: days[days.length - 2].close, today: days[days.length - 1] } satisfies Quote]
    })) as Record<string, Quote>,
    accounts: defaultAccounts,
  }))
  const [accountId, setAccountId] = useState(defaultAccounts[0].id)
  const [lists, setLists] = useState(defaultWatchlists)
  const [listId, setListId] = useState(defaultWatchlists[0].id)
  const [symbol, setSymbol] = useState(defaultWatchlists[0].symbols[0] ?? symbols[0].symbol)
  const [page, setPage] = useState('trade')
  const [inspect, setInspect] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>({ side: 'buy', type: 'Market', shares: 10, limit: 0 })
  const [live, setLive] = useState(true)
  const [retried, setRetried] = useState(false)
  const [toast, setToast] = useState<{ id: number; title: string } | null>(null)
  const load = retried ? 'ready' : status
  const random = useRef(seeded(2026))
  const orderCount = useRef(0)
  const filledSeen = useRef<Set<string> | null>(null)

  useEffect(() => {
    if (!live || !interval || load !== 'ready') return
    const timer = window.setInterval(() => {
      const moves = symbols.map(() => random.current())
      setMarket((m) => {
        const quotes = step(m.quotes, moves)
        return { quotes, accounts: m.accounts.map((a) => match(a, quotes)) }
      })
    }, interval)
    return () => window.clearInterval(timer)
  }, [live, interval, load, symbols])

  const tell = (title: string) => setToast((t) => ({ id: (t?.id ?? 0) + 1, title }))

  // A working limit order can fill on a price move, so fills are announced from the data.
  useEffect(() => {
    const filled = market.accounts.flatMap((a) => a.orders.filter((o) => o.status === 'Filled'))
    const seen = filledSeen.current
    filledSeen.current = new Set(filled.map((o) => o.id))
    const fresh = seen && filled.find((o) => !seen.has(o.id))
    if (fresh) tell(`${fresh.side === 'buy' ? 'Bought' : 'Sold'} ${fresh.shares} ${fresh.symbol} at ${money(fresh.price)}`)
  }, [market.accounts])

  const { quotes } = market
  const account = market.accounts.find((a) => a.id === accountId) ?? market.accounts[0]
  const list = lists.find((l) => l.id === listId) ?? lists[0]
  const quote = quotes[symbol]
  const info = names[symbol]
  const change = quote.price / quote.previous - 1
  const invested = account.positions.reduce((sum, p) => sum + p.shares * quotes[p.symbol].price, 0)
  const value = cents(account.cash + invested)
  const today = cents(account.positions.reduce((sum, p) => sum + p.shares * (quotes[p.symbol].price - quotes[p.symbol].previous), 0))
  const total = cents(account.positions.reduce((sum, p) => sum + p.shares * (quotes[p.symbol].price - p.average), 0))
  const cost = invested - total
  const working = account.orders.filter((o) => o.status === 'Working').length
  const watched = list.symbols.includes(symbol)
  const days = [...past[symbol].slice(0, -1), quote.today]
  const average = (count: number) => days.slice(-count).reduce((sum, d) => sum + d.close, 0) / count

  const updateAccount = (change: (a: MarketAccount) => MarketAccount) =>
    setMarket((m) => ({ ...m, accounts: m.accounts.map((a) => (a.id === account.id ? change(a) : a)) }))

  const place = () => {
    const order: MarketOrder = {
      id: `new-${++orderCount.current}`, symbol, side: draft.side, type: draft.type, shares: draft.shares,
      price: draft.type === 'Limit' ? draft.limit : quote.price, status: 'Working', time: 'Today',
    }
    const now = draft.type === 'Market' || (draft.side === 'buy' ? quote.price <= draft.limit : quote.price >= draft.limit)
    if (now) updateAccount((a) => fill(a, order, quote.price))
    else {
      updateAccount((a) => ({
        ...a, orders: [order, ...a.orders],
        events: [{ id: `${order.id}-placed`, time: 'Today', title: 'Limit order placed', detail: `${order.side === 'buy' ? 'Buy' : 'Sell'} ${order.shares} ${symbol} at ${money(order.price)}` }, ...a.events],
      }))
      tell(`Limit order placed for ${draft.shares} ${symbol}`)
    }
    onOrder?.({ ...order, price: now ? quote.price : order.price, status: now ? 'Filled' : 'Working' })
    return now ? 'Filled' as const : 'Working' as const
  }
  const cancel = (id: string) => {
    const order = account.orders.find((o) => o.id === id)
    if (!order) return
    updateAccount((a) => ({
      ...a, orders: a.orders.map((o) => (o.id === id ? { ...o, status: 'Cancelled' } : o)),
      events: [{ id: `${id}-cancelled`, time: 'Today', title: 'Order cancelled', detail: `${order.side === 'buy' ? 'Buy' : 'Sell'} ${order.shares} ${order.symbol}` }, ...a.events],
    }))
    tell('Order cancelled')
    onOrder?.({ ...order, status: 'Cancelled' })
  }

  const pick = (next: string) => { setSymbol(next); setDraft((d) => ({ ...d, limit: quotes[next].price })) }
  const trade = (next: string, side?: Draft['side']) => {
    pick(next)
    // Selling from a position starts with everything that can be sold.
    if (side) setDraft((d) => ({ ...d, side, limit: quotes[next].price, shares: side === 'sell' ? sellable(account, next) : 10 }))
    setPage('trade'); setInspect(null)
  }
  const goTo = (next: string) => {
    setInspect(null)
    if (next.startsWith('w-')) { setListId(next.slice(2)); setPage('trade'); const first = lists.find((l) => l.id === next.slice(2))?.symbols[0]; if (first) pick(first) }
    else setPage(next)
  }
  const toggleWatch = () => setLists((all) => all.map((l) => (l.id === list.id ? { ...l, symbols: watched ? l.symbols.filter((x) => x !== symbol) : [...l.symbols, symbol] } : l)))

  const tradePage = (
    <div className={s.page}>
      <div className={s.layout}>
        <div className={s.main}>
          <header className={s.instrument}>
            <div className={s.stack}>
              <h2 className={s.name}>{info.name} <span className={s.quiet}>{symbol}</span></h2>
              <p className={s.day}>
                <Change value={change}>{signed(quote.price - quote.previous)} ({percent(change)})</Change>
                <span className={s.quiet}>today</span>
              </p>
            </div>
            <Button variant={watched ? 'soft' : 'secondary'} aria-pressed={watched} onClick={toggleWatch}>
              <Star size={iconSize.sm} aria-hidden="true" fill={watched ? 'currentColor' : 'none'} />{watched ? 'Watching' : 'Watch'}
            </Button>
          </header>
          <CandlestickChart key={symbol} data={days} height={300} title={`${symbol} daily`} detail={`${info.name}, simulated prices`} />
          <dl className={s.averages}>
            {[20, 50].map((count) => (
              <div key={count}>
                <dt>{count} day average</dt>
                <dd>{money(average(count))} <Change value={quote.price - average(count)}>{quote.price >= average(count) ? 'Price above' : 'Price below'}</Change></dd>
              </div>
            ))}
          </dl>
        </div>
        <div className={s.side}>
          <OrderTicket symbol={symbol} quote={quote} account={account} draft={draft} onDraft={setDraft} onPlace={place} />
          <Watchlist name={list.name} symbols={list.symbols} quotes={quotes} names={names} selected={symbol} onSelect={pick}
            onReorder={(next) => setLists((all) => all.map((l) => (l.id === list.id ? { ...l, symbols: next } : l)))} />
        </div>
        <Tabs defaultValue="positions" className={s.book}>
          <TabsList aria-label="Portfolio">
            <TabsTrigger value="positions" count={account.positions.length}>Positions</TabsTrigger>
            <TabsTrigger value="orders" count={working}>Orders</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>
          <TabsContent value="positions"><Positions brief account={account} quotes={quotes} names={names} onOpen={setInspect} /></TabsContent>
          <TabsContent value="orders"><Orders orders={account.orders} onCancel={cancel} /></TabsContent>
          <TabsContent value="activity"><Activity events={account.events.slice(0, 6)} /></TabsContent>
        </Tabs>
      </div>
    </div>
  )

  const summary = (
    <dl className={s.summary}>
      <div><dt>Account value</dt><dd className={s.headline}><AnimatedCounter value={value} prefix="$" decimals={2} /></dd></div>
      <div><dt>Today</dt><dd><Change value={today}>{signed(today)}</Change><span className={s.quiet}>{percent(today / (value - today || 1))}</span></dd></div>
      <div><dt>Total return</dt><dd><Change value={total}>{signed(total)}</Change><span className={s.quiet}>{percent(total / (cost || 1))}</span></dd></div>
      <div><dt>Buying power</dt><dd>{money(buyingPower(account))}</dd></div>
    </dl>
  )

  const guard = (content: NavItem['content']) =>
    load === 'loading' ? <Skeleton label="Loading quotes" variant="rows" lines={8} />
      : load === 'error' ? (
        <Alert tone="danger" title="Quotes did not load" action={<Button variant="secondary" size="sm" onClick={() => { setRetried(true); onRetry?.() }}>Try again</Button>}>
          No orders can be placed until prices are back.
        </Alert>
      ) : content

  const actions = load === 'ready' && interval > 0 ? (
    <Button variant="secondary" onClick={() => setLive(!live)}>
      {live ? <Pause size={iconSize.sm} aria-hidden="true" /> : <Play size={iconSize.sm} aria-hidden="true" />}
      {live ? 'Pause prices' : 'Resume prices'}
    </Button>
  ) : undefined

  const items: NavItem[] = [
    { id: 'trade', label: 'Trade', icon: <CandlesIcon size={iconSize.md} />, actions, content: guard(tradePage) },
    { id: 'positions', label: 'Positions', icon: <BriefcaseBusiness size={iconSize.md} />, badge: account.positions.length, actions, content: guard(<div className={s.page}>{summary}<Positions account={account} quotes={quotes} names={names} onOpen={setInspect} /></div>) },
    { id: 'orders', label: 'Orders', icon: <ListOrdered size={iconSize.md} />, badge: working || undefined, actions, content: guard(<div className={s.page}>{summary}<Orders orders={account.orders} onCancel={cancel} /></div>) },
    { id: 'activity', label: 'Activity', icon: <ActivityIcon size={iconSize.md} />, actions, content: guard(<div className={s.page}>{summary}<div className={s.narrow}><Activity events={account.events} /></div></div>) },
    ...lists.map((l) => ({
      id: `w-${l.id}`, label: l.name, group: 'Watchlists', icon: l.id === list.id ? <Eye size={iconSize.md} /> : <List size={iconSize.md} />,
      badge: l.symbols.length, content: null,
    })),
  ]

  const position = account.positions.find((p) => p.symbol === inspect)
  let panel: ShellPanel | null = null
  if (position) {
    const q = quotes[position.symbol]
    const worth = position.shares * q.price
    const gain = cents(position.shares * (q.price - position.average))
    const closes = [...past[position.symbol].slice(-30, -1).map((d) => d.close), q.price]
    panel = {
      id: position.symbol,
      title: position.symbol,
      description: names[position.symbol].name,
      content: (
        <div className={s.detail}>
          <p className={s.price}><AnimatedCounter value={cents(worth)} prefix="$" decimals={2} /><Change value={gain}>{signed(gain)}</Change></p>
          <Sparkline data={closes} label="Last 30 days" width={260} labels={past[position.symbol].slice(-30).map((d) => d.label)} formatValue={(v) => money(v)} tone={closes[closes.length - 1] >= closes[0] ? 'success' : 'danger'} />
          <dl className={s.facts}>
            <div><dt>Shares</dt><dd>{position.shares}</dd></div>
            <div><dt>Average cost</dt><dd>{money(position.average)}</dd></div>
            <div><dt>Last price</dt><dd>{money(q.price)}</dd></div>
            <div><dt>Today</dt><dd>{signed(position.shares * (q.price - q.previous))}</dd></div>
            <div><dt>Share of account</dt><dd>{((worth / value) * 100).toFixed(1)}%</dd></div>
          </dl>
        </div>
      ),
      footer: (
        <div className={s.actions}>
          <Button onClick={() => trade(position.symbol, 'buy')}>Buy more</Button>
          <Button variant="secondary" onClick={() => trade(position.symbol, 'sell')}>Sell</Button>
        </div>
      ),
    }
  }

  return (
    <>
      <AppShell
        height="full"
        items={items}
        page={page}
        onPageChange={goTo}
        workspaces={market.accounts.map((a) => ({ id: a.id, name: a.name, plan: a.plan }))}
        workspace={account.id}
        onWorkspaceChange={(id) => { setAccountId(id); setInspect(null) }}
        search={<ShellSearch label="Find a symbol" placeholder="Search by symbol or company"
          items={symbols.map((x) => ({ id: x.symbol, label: x.symbol, description: x.name, keywords: [x.name], group: 'Symbols', verb: 'Chart symbol' }))}
          onSelect={(c) => trade(c.id)} />}
        footer={<Footer value={value} brand={brand} />}
        panel={panel}
        onPanelClose={() => setInspect(null)}
      />
      {toast && (
        <div className={s.toast}>
          <Toast key={toast.id} title={toast.title} duration={5000} onOpenChange={(o) => { if (!o) setToast(null) }} />
        </div>
      )}
      <Announce>{toast?.title ?? ''}</Announce>
    </>
  )
}
