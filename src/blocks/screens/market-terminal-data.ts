import type { Candle } from '../../components/charts/candlestick-chart/candlestick-chart'

export type MarketSymbol = {
  symbol: string
  name: string
  /** Last price at first render. */
  price: number
  /** Change on the day at first render, as a fraction. */
  change: number
}

export type MarketPosition = { symbol: string; shares: number; average: number }
export type MarketSide = 'buy' | 'sell'
export type MarketOrderStatus = 'Working' | 'Filled' | 'Cancelled'
export type MarketOrder = {
  id: string
  symbol: string
  side: MarketSide
  type: 'Market' | 'Limit'
  shares: number
  /** Limit price for a working order, fill price for a filled one. */
  price: number
  status: MarketOrderStatus
  time: string
}
export type MarketEvent = { id: string; time: string; title: string; detail: string; amount?: number }
export type MarketAccount = { id: string; name: string; plan: string; cash: number; positions: MarketPosition[]; orders: MarketOrder[]; events: MarketEvent[] }
export type MarketWatchlist = { id: string; name: string; symbols: string[] }

export const sampleSymbols: MarketSymbol[] = [
  { symbol: 'NBM', name: 'Northbeam', price: 186.42, change: 0.0184 },
  { symbol: 'HLO', name: 'Helio Systems', price: 241.08, change: -0.0072 },
  { symbol: 'QRY', name: 'Quarry Data', price: 92.67, change: 0.0231 },
  { symbol: 'CBN', name: 'Cobalt Networks', price: 318.9, change: 0.0046 },
  { symbol: 'VNT', name: 'Vantor Energy', price: 64.15, change: -0.0128 },
  { symbol: 'MRD', name: 'Meridian Health', price: 147.3, change: 0.0059 },
  { symbol: 'ATF', name: 'Atlas Freight', price: 78.84, change: -0.0041 },
  { symbol: 'LMB', name: 'Lumen Bank', price: 52.36, change: 0.0092 },
]

export const sampleWatchlists: MarketWatchlist[] = [
  { id: 'tech', name: 'Technology', symbols: ['NBM', 'HLO', 'QRY', 'CBN'] },
  { id: 'income', name: 'Income', symbols: ['LMB', 'VNT', 'MRD'] },
  { id: 'research', name: 'Research', symbols: ['ATF', 'QRY', 'MRD', 'NBM'] },
]

export const sampleAccounts: MarketAccount[] = [
  {
    id: 'individual', name: 'Individual', plan: 'Paper account', cash: 24860.35,
    positions: [
      { symbol: 'NBM', shares: 120, average: 141.2 },
      { symbol: 'HLO', shares: 40, average: 252.75 },
      { symbol: 'QRY', shares: 150, average: 71.9 },
      { symbol: 'MRD', shares: 60, average: 133.4 },
      { symbol: 'LMB', shares: 200, average: 47.85 },
    ],
    orders: [
      { id: 'o4', symbol: 'CBN', side: 'buy', type: 'Limit', shares: 15, price: 312, status: 'Working', time: 'Mar 10, 09:41' },
      { id: 'o3', symbol: 'QRY', side: 'buy', type: 'Market', shares: 50, price: 88.12, status: 'Filled', time: 'Mar 6, 15:22' },
      { id: 'o2', symbol: 'VNT', side: 'sell', type: 'Market', shares: 80, price: 66.4, status: 'Filled', time: 'Mar 4, 10:05' },
      { id: 'o1', symbol: 'ATF', side: 'buy', type: 'Limit', shares: 30, price: 74, status: 'Cancelled', time: 'Mar 2, 11:48' },
    ],
    events: [
      { id: 'e4', time: 'Mar 10, 09:41', title: 'Limit order placed', detail: 'Buy 15 CBN at $312.00' },
      { id: 'e3', time: 'Mar 6, 15:22', title: 'Bought QRY', detail: '50 shares at $88.12', amount: -4406 },
      { id: 'e2', time: 'Mar 4, 10:05', title: 'Sold VNT', detail: '80 shares at $66.40', amount: 5312 },
      { id: 'e1', time: 'Mar 2, 09:00', title: 'Deposit', detail: 'From linked bank', amount: 5000 },
    ],
  },
  {
    id: 'retirement', name: 'Retirement', plan: 'Paper account', cash: 8120.5,
    positions: [
      { symbol: 'LMB', shares: 310, average: 44.1 },
      { symbol: 'MRD', shares: 85, average: 151.2 },
      { symbol: 'VNT', shares: 120, average: 58.7 },
    ],
    orders: [{ id: 'r1', symbol: 'MRD', side: 'buy', type: 'Market', shares: 10, price: 145.6, status: 'Filled', time: 'Mar 3, 14:10' }],
    events: [
      { id: 're2', time: 'Mar 3, 14:10', title: 'Bought MRD', detail: '10 shares at $145.60', amount: -1456 },
      { id: 're1', time: 'Mar 2, 09:00', title: 'Deposit', detail: 'Monthly contribution', amount: 600 },
    ],
  },
]

export const money = (value: number) => `${value < 0 ? '−' : ''}$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
export const signed = (value: number) => `${value > 0 ? '+' : ''}${money(value)}`
export const percent = (fraction: number) => `${fraction > 0 ? '+' : fraction < 0 ? '−' : ''}${Math.abs(fraction * 100).toFixed(2)}%`
export const cents = (value: number) => Math.round(value * 100) / 100

/** Mulberry32, so every render of the sample draws the same history. */
export function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** The 90 weekdays that end on the sample day, 10 March 2026. */
const days = (() => {
  const list: string[] = []
  for (let at = Date.UTC(2026, 2, 10); list.length < 90; at -= 86_400_000) {
    const date = new Date(at)
    if (date.getUTCDay() % 6) list.unshift(`${months[date.getUTCMonth()]} ${date.getUTCDate()}`)
  }
  return list
})()

/** A sample daily history whose last candle closes at the symbol's price with the symbol's change on the day. */
export function history({ symbol, price, change }: MarketSymbol): Candle[] {
  const random = seeded([...symbol].reduce((sum, c) => sum * 31 + c.charCodeAt(0), 7))
  const closes = [price, price / (1 + change)]
  while (closes.length < days.length + 1) closes.push(closes[closes.length - 1] / (1 + (random() - 0.47) * 0.032))
  closes.reverse()
  return days.map((label, i) => {
    const open = cents(closes[i])
    const close = cents(closes[i + 1])
    return {
      label, open, close,
      high: cents(Math.max(open, close) * (1 + random() * 0.012)),
      low: cents(Math.min(open, close) * (1 - random() * 0.012)),
      volume: Math.round((0.6 + random() * 1.4) * 2_400_000),
    }
  })
}

export type Quote = { price: number; previous: number; today: Candle }

/** Moves every price by one step. `moves` are numbers from 0 to 1, one per symbol. */
export function step(quotes: Record<string, Quote>, moves: number[]): Record<string, Quote> {
  return Object.fromEntries(Object.entries(quotes).map(([symbol, quote], i) => {
    const price = cents(quote.price * (1 + (moves[i] - 0.5) * 0.004))
    const today = { ...quote.today, close: price, high: Math.max(quote.today.high, price), low: Math.min(quote.today.low, price), volume: quote.today.volume + Math.round(moves[i] * 9000) }
    return [symbol, { ...quote, price, today }]
  }))
}

/** Cash not already set aside for working buy orders. */
export const buyingPower = (account: MarketAccount) =>
  account.cash - account.orders.filter((o) => o.status === 'Working' && o.side === 'buy').reduce((sum, o) => sum + o.shares * o.price, 0)

/** Shares that can still be sold. */
export const sellable = (account: MarketAccount, symbol: string) =>
  (account.positions.find((p) => p.symbol === symbol)?.shares ?? 0) -
  account.orders.filter((o) => o.status === 'Working' && o.side === 'sell' && o.symbol === symbol).reduce((sum, o) => sum + o.shares, 0)

/** Settles one order at a price: cash, position, order status and the activity feed. */
export function fill(account: MarketAccount, order: MarketOrder, price: number): MarketAccount {
  const held = account.positions.find((p) => p.symbol === order.symbol)
  const direction = order.side === 'buy' ? 1 : -1
  const shares = (held?.shares ?? 0) + direction * order.shares
  const average = order.side === 'buy' ? ((held?.shares ?? 0) * (held?.average ?? 0) + order.shares * price) / shares : (held?.average ?? price)
  const next = { symbol: order.symbol, shares, average: cents(average) }
  const positions = held
    ? account.positions.map((p) => (p.symbol === order.symbol ? next : p)).filter((p) => p.shares > 0)
    : [...account.positions, next]
  const done: MarketOrder = { ...order, price, status: 'Filled' }
  return {
    ...account,
    cash: cents(account.cash - direction * order.shares * price),
    positions,
    orders: account.orders.some((o) => o.id === order.id) ? account.orders.map((o) => (o.id === order.id ? done : o)) : [done, ...account.orders],
    events: [{
      id: `${order.id}-filled`, time: 'Today', title: `${order.side === 'buy' ? 'Bought' : 'Sold'} ${order.symbol}`,
      detail: `${order.shares} shares at ${money(price)}`, amount: cents(-direction * order.shares * price),
    }, ...account.events],
  }
}

/** Fills the working limit orders that the current prices have reached. */
export const match = (account: MarketAccount, quotes: Record<string, Quote>) =>
  account.orders.reduce((next, order) => {
    const price = quotes[order.symbol]?.price
    if (order.status !== 'Working' || price === undefined) return next
    return (order.side === 'buy' ? price <= order.price : price >= order.price) ? fill(next, order, price) : next
  }, account)
