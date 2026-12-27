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
  /** Day volume in units. */
  volume: number
  /** Semantic colour token that tints the fund's badge label. */
  tone: string
}

const make = (symbol: string, name: string, exchange: string, price: number, changePct: number, tone: string, day?: { open: number; high: number; low: number; volume: number }): Instrument => {
  const prev = Math.round((price / (1 + changePct / 100)) * 100) / 100
  const open = day?.open ?? prev
  return { symbol, name, exchange, price, prev, open, high: day?.high ?? Math.round(Math.max(open, price) * 1.0045 * 100) / 100, low: day?.low ?? Math.round(Math.min(open, price) * 0.9955 * 100) / 100, volume: day?.volume ?? 380_000, tone }
}

/** Sample holdings for a rescue team's practice reserve fund. Every company and price is fictional. */
export const instruments: Instrument[] = [
  make('KRW', 'Kestrel Rope Works', 'Fell Exchange', 48.2, 1.8, 'success', { open: 47.55, high: 48.6, low: 47.3, volume: 1_340_000 }),
  make('HFC', 'Highfell Fuel Co-op', 'Fell Exchange', 112.64, -0.9, 'foreground', { open: 113.4, high: 113.9, low: 111.8, volume: 520_000 }),
  make('LARC', 'Larch Textiles', 'Fell Exchange', 27.35, 0.6, 'link-accent', { open: 27.1, high: 27.55, low: 27.02, volume: 2_100_000 }),
  make('TARN', 'Tarn Water Utilities', 'Fell Exchange', 86.1, -0.4, 'link-accent', { open: 86.5, high: 86.8, low: 85.7, volume: 410_000 }),
  make('SCRE', 'Scree Freight', 'Fell Exchange', 64.75, 2.4, 'success', { open: 63.4, high: 65.2, low: 63.1, volume: 880_000 }),
  make('EYRI', 'Eyrie Medical', 'Fell Exchange', 203.9, -1.3, 'foreground', { open: 206.2, high: 206.9, low: 202.8, volume: 140_000 }),
]

export const starting = { cash: 18420.5, holdings: { KRW: 120, HFC: 70, LARC: 200, TARN: 40, SCRE: 85, EYRI: 15 } as Record<string, number> }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const END = Date.UTC(2026, 9, 30)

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
    list.push({ label: 'Oct 30', open: instrument.open, high: instrument.high, low: instrument.low, close: instrument.price, volume: instrument.volume })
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
