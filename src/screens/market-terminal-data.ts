import { seeded } from '../utilities/cx'

export type Candle = { label: string; open: number; high: number; low: number; close: number; volume: number }
export type Range = '1D' | '5D' | '1M' | '6M' | '1Y'
export const ranges: Range[] = ['1D', '5D', '1M', '6M', '1Y']

export type Instrument = {
  symbol: string
  name: string
  exchange: string
  /** Last price at the start of the session. */
  price: number
  /** Previous close. */
  prev: number
  open: number
  high: number
  low: number
  /** Day volume in shares. */
  volume: number
  /** Semantic colour token for the generic mark. */
  tone: string
}

const make = (symbol: string, name: string, exchange: string, price: number, changePct: number, tone: string, day?: { open: number; high: number; low: number; volume: number }): Instrument => {
  const prev = Math.round((price / (1 + changePct / 100)) * 100) / 100
  const open = day?.open ?? prev
  return { symbol, name, exchange, price, prev, open, high: day?.high ?? Math.round(Math.max(open, price) * 1.0045 * 100) / 100, low: day?.low ?? Math.round(Math.min(open, price) * 0.9955 * 100) / 100, volume: day?.volume ?? 38_000_000, tone }
}

/** Sample instruments. Prices are fictional. */
export const instruments: Instrument[] = [
  make('NVDA', 'NVIDIA', 'Nasdaq', 212.94, 2.22, 'success', { open: 208.1, high: 214.6, low: 207.42, volume: 134_000_000 }),
  make('AAPL', 'Apple', 'Nasdaq', 268.17, -0.7, 'foreground', { open: 269.4, high: 270.5, low: 266.9, volume: 52_000_000 }),
  make('MSFT', 'Microsoft', 'Nasdaq', 538.52, 0.86, 'link-accent', { open: 534.2, high: 540.1, low: 533.3, volume: 21_000_000 }),
  make('AMZN', 'Amazon', 'Nasdaq', 241.77, -0.75, 'tone-amber', { open: 243.2, high: 244.1, low: 240.6, volume: 41_000_000 }),
  make('GOOGL', 'Alphabet', 'Nasdaq', 286.06, 1.05, 'link-accent', { open: 283.4, high: 287.5, low: 282.9, volume: 28_000_000 }),
  make('META', 'Meta', 'Nasdaq', 743.39, -0.74, 'link-accent', { open: 749.5, high: 751.2, low: 740.8, volume: 14_000_000 }),
]

export const starting = { cash: 24860.35, holdings: { NVDA: 120, AAPL: 70, MSFT: 20, AMZN: 17, GOOGL: 30, META: 6 } as Record<string, number> }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const END = Date.UTC(2025, 10, 7)

/** Trading days ending on a fixed date, oldest first. */
function tradingDays(count: number): Date[] {
  const days: Date[] = []
  let t = END
  while (days.length < count) {
    const d = new Date(t)
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) days.unshift(d)
    t -= 86_400_000
  }
  return days
}

function walk(seed: number, count: number, from: number, to: number, volatility: number): number[] {
  const r = seeded(seed)
  const raw: number[] = [from]
  let drift = 0
  for (let i = 1; i < count; i++) {
    drift = drift * 0.9 + (r() - 0.5) * volatility
    raw.push(raw[i - 1] * (1 + (r() - 0.5) * volatility + drift * 0.15))
  }
  const miss = to - raw[count - 1]
  return raw.map((v, i) => Math.max(1, v + (miss * i) / (count - 1)))
}

const seedOf = (symbol: string) => [...symbol].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 100000

function candles(seed: number, closes: number[], labels: string[], volumeBase: number, wick: number): Candle[] {
  const r = seeded(seed + 99)
  return closes.map((close, i) => {
    const open = i === 0 ? close * (1 + (r() - 0.5) * wick) : closes[i - 1]
    const high = Math.max(open, close) * (1 + r() * wick)
    const low = Math.min(open, close) * (1 - r() * wick)
    return { label: labels[i], open: round(open), high: round(high), low: round(low), close: round(close), volume: Math.round(volumeBase * (0.55 + r() * 0.9)) }
  })
}
const round = (n: number) => Math.round(n * 100) / 100

const cache = new Map<string, Candle[]>()

/** Deterministic candles for a symbol and range. The last candle ends at the session price. */
export function seriesFor(instrument: Instrument, range: Range): Candle[] {
  const key = `${instrument.symbol}:${range}`
  const hit = cache.get(key)
  if (hit) return hit
  const seed = seedOf(instrument.symbol)
  const daily = (() => {
    const days = tradingDays(252)
    const start = instrument.price * (1.04 + ((seed % 17) - 8) / 100)
    const closes = walk(seed, 252, start, instrument.prev, 0.034)
    const list = candles(seed, closes, days.map((d) => `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`), instrument.volume, 0.008)
    list.push({ label: 'Nov 7', open: instrument.open, high: instrument.high, low: instrument.low, close: instrument.price, volume: instrument.volume })
    return list
  })()
  let out: Candle[]
  if (range === '1Y') out = daily
  else if (range === '6M') out = daily.slice(-127)
  else if (range === '1M') out = daily.slice(-22)
  else if (range === '5D') {
    const n = 65
    const closes = walk(seed + 5, n, daily[daily.length - 6].close, instrument.price, 0.006)
    out = candles(seed + 5, closes, closes.map((_, i) => `D${Math.floor(i / 13) + 1} ${9 + Math.floor(((i % 13) * 30) / 60 + 0.5)}:00`), instrument.volume / 13, 0.003)
  } else {
    const n = 78
    const closes = walk(seed + 1, n, instrument.open, instrument.price, 0.0016)
    out = candles(seed + 1, closes, closes.map((_, i) => `${9 + Math.floor((30 + i * 5) / 60)}:${String((30 + i * 5) % 60).padStart(2, '0')}`), instrument.volume / n, 0.0007)
  }
  cache.set(key, out)
  return out
}

/** Simple moving average aligned to the series; early points are null. */
export function movingAverage(list: Candle[], period: number): (number | null)[] {
  let sum = 0
  return list.map((c, i) => {
    sum += c.close
    if (i >= period) sum -= list[i - period].close
    return i >= period - 1 ? sum / period : null
  })
}

/** Live price for a tick: a small deterministic wobble around the session price. */
export function livePrice(instrument: Instrument, index: number, tick: number): number {
  if (tick === 0) return instrument.price
  const noise = (seeded(tick * 13 + index * 7 + 3)() - 0.5) * 0.0016
  return round(instrument.price * (1 + 0.0018 * Math.sin(tick * 0.45 + index) + noise))
}

export function compactNumber(n: number): string {
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 0 }).format(n)
}
