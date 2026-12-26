'use client'
import { ChartCandlestick, ChevronDown, History, Hand, ListOrdered, Minus, Plus, Star, WalletCards, ZoomIn, ZoomOut } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { AnimatedCounter } from '../components/data-display/animated-counter/animated-counter'
import { InlineCounter } from '../components/kit/kit'
import { useWidth } from '../components/charts/core/chart'
import { linear, linePath, niceTicks } from '../components/charts/core/scale'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { enter, fade, transitions } from '../design-system/motion/presets'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useInterval } from '../hooks/use-timers'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { money } from '../utilities/cx'
import { compactNumber, instruments, livePrice, movingAverage, ranges, seriesFor, starting, type Candle, type Instrument, type Range } from './market-terminal-data'
import s from './market-terminal.module.css'

type View = 'trade' | 'portfolio' | 'orders' | 'history'
type Side = 'buy' | 'sell'
type OpenOrder = { id: number; symbol: string; side: Side; qty: number; limit: number }
type Fill = { id: number; symbol: string; side: Side; qty: number; price: number; type: 'Market' | 'Limit' }

const views: { id: View; label: string; Icon: typeof ChartCandlestick }[] = [
  { id: 'trade', label: 'Trade', Icon: ChartCandlestick },
  { id: 'portfolio', label: 'Portfolio', Icon: WalletCards },
  { id: 'orders', label: 'Open orders', Icon: ListOrdered },
  { id: 'history', label: 'History', Icon: History },
]

const VOL = 80
const AXIS = 46
const PAD_TOP = 10
const PAD_BOTTOM = 22

function Mark({ instrument }: { instrument: Instrument }) {
  return <span className={s.mark} style={{ color: `var(--${instrument.tone})` }} aria-hidden="true">{instrument.symbol[0]}</span>
}

type ChartProps = { candles: Candle[]; price: number; ma20: boolean; ma50: boolean; zoom: number; pan: number; onPan: (pan: number) => void; hand: boolean; resetKey: string; title: string }

/** Candlesticks with volume, moving averages, a crosshair, drag to pan and a last price tag. */
function PriceChart({ candles, price, ma20, ma50, zoom, pan, onPan, hand, resetKey, title }: ChartProps) {
  const reduced = useReducedMotion()
  const [ref, width] = useWidth(420)
  const H = width > 640 ? 560 : 440
  const [hover, setHover] = useState<number | null>(null)
  const drag = useRef<{ x: number; rest: number; pan: number } | null>(null)
  const clip = useId()
  const total = candles.length
  const count = Math.max(8, Math.ceil(total / zoom))
  const maxPan = Math.max(0, total - count)
  const safePan = Math.min(pan, maxPan)
  const end = total - safePan
  const start = Math.max(0, end - count)
  const visible = candles.slice(start, end)
  const m20 = useMemo(() => movingAverage(candles, 20), [candles])
  const m50 = useMemo(() => movingAverage(candles, 50), [candles])
  const plotW = Math.max(120, width - AXIS)
  const slot = plotW / Math.max(1, visible.length)
  const baseY = H - PAD_BOTTOM
  const lows = visible.map((c) => c.low), highs = visible.map((c) => c.high)
  const lo = Math.min(...lows), hi = Math.max(...highs)
  const ticks = niceTicks(lo - (hi - lo) * 0.04, hi + (hi - lo) * 0.04, 6)
  const y = linear(ticks[0], ticks[ticks.length - 1], baseY - VOL * 0.4, PAD_TOP)
  const x = (i: number) => slot * (i + 0.5)
  const maxVol = Math.max(...visible.map((c) => c.volume), 1)
  const intraday = !/^[A-Z][a-z]{2} \d/.test(visible[0]?.label ?? '')
  const labels: { i: number; text: string }[] = []
  visible.forEach((c, i) => {
    if (intraday) { if (i % Math.max(1, Math.round(visible.length / 6)) === 0) labels.push({ i, text: c.label }) }
    else if (i === 0 || c.label.slice(0, 3) !== visible[i - 1].label.slice(0, 3)) { if (i > 1 || labels.length === 0) labels.push({ i, text: c.label.slice(0, 3) }) }
  })
  const path = (series: (number | null)[]) => linePath(series.slice(start, end).flatMap((v, i) => (v === null ? [] : [[x(i), y(v)] as [number, number]])))
  const at = hover === null ? null : Math.min(hover, visible.length - 1)
  const c = at === null ? null : visible[at]

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (!hand) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, rest: 0, pan: safePan }
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) / (box.width || width)) * width
    setHover(Math.max(0, Math.min(visible.length - 1, Math.floor(px / slot))))
    const d = drag.current
    if (d) {
      const moved = (e.clientX - d.x) / slot
      onPan(Math.max(0, Math.min(maxPan, Math.round(d.pan + moved))))
    }
  }
  const key = (e: KeyboardEvent<SVGSVGElement>) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (step) {
      e.preventDefault()
      const next = (at ?? visible.length) + step
      if (next < 0) { onPan(Math.min(maxPan, safePan + 1)); setHover(0) }
      else if (next > visible.length - 1 && safePan > 0) { onPan(Math.max(0, safePan - 1)); setHover(visible.length - 1) }
      else setHover(Math.max(0, Math.min(visible.length - 1, next)))
    } else if (e.key === 'Home') { e.preventDefault(); setHover(0) }
    else if (e.key === 'End') { e.preventDefault(); setHover(visible.length - 1) }
    else if (e.key === 'Escape') setHover(null)
  }
  const last = candles[candles.length - 1]

  return (
    <div ref={ref} className={s.chart}>
      <svg className={s.svg} data-hand={hand || undefined} viewBox={`0 0 ${width} ${H}`} role="application" tabIndex={0} aria-label={`${title}. Last ${price.toFixed(2)}. Arrow keys inspect candles.`} onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }} onPointerLeave={() => { drag.current = null; setHover(null) }} onKeyDown={key} onBlur={() => setHover(null)}>
        <defs><clipPath id={clip}><motion.rect key={resetKey} x="0" y="0" height={H} initial={reduced ? false : { width: 0 }} animate={{ width: plotW }} transition={reduced ? { duration: 0 } : transitions.chart} /></clipPath></defs>
        {ticks.map((t) => <g key={t} transform={`translate(0 ${y(t)})`}><line className={s.grid} x1="0" x2={plotW} /><text className={s.axis} x={plotW + 8} dy="0.32em">{t.toFixed(t % 1 ? 2 : 0)}</text></g>)}
        {labels.map((l) => <text key={`${l.i}-${l.text}`} className={s.axis} x={x(l.i)} y={H - 6} textAnchor="middle">{l.text}</text>)}
        <g clipPath={`url(#${clip})`}>
          {visible.map((k, i) => {
            const up = k.close >= k.open
            const color = up ? 'var(--link-accent)' : 'var(--danger)'
            const bw = Math.max(1, Math.min(10, slot * 0.62))
            const h = (k.volume / maxVol) * VOL
            return (
              <g key={`${start + i}`}>
                <rect x={x(i) - bw / 2} y={baseY - h} width={bw} height={h} fill={color} opacity=".28" />
                <line x1={x(i)} x2={x(i)} y1={y(k.high)} y2={y(k.low)} stroke={color} strokeWidth="1" />
                <rect x={x(i) - bw / 2} y={y(Math.max(k.open, k.close))} width={bw} height={Math.max(1, Math.abs(y(k.open) - y(k.close)))} fill={color} />
              </g>
            )
          })}
          {ma20 && <path className={s.ma} d={path(m20)} fill="none" stroke="var(--series-1)" strokeWidth="1.500" strokeLinejoin="round" />}
          {ma50 && <path className={s.ma} d={path(m50)} fill="none" stroke="var(--series-3)" strokeWidth="1.500" strokeLinejoin="round" />}
        </g>
        {safePan === 0 && (
          <g>
            <line className={s.last} x1="0" x2={plotW} y1={y(price)} y2={y(price)} />
            <g transform={`translate(${plotW + 2} ${y(price)})`}><rect className={s.tag} x="0" y="-9" width={AXIS - 4} height="18" rx="4" /><text className={s.tagText} x={(AXIS - 4) / 2} dy="0.32em" textAnchor="middle">{price.toFixed(2)}</text></g>
          </g>
        )}
        {at !== null && <line className={s.cross} x1={x(at)} x2={x(at)} y1={PAD_TOP} y2={baseY} />}
      </svg>
      <AnimatePresence>
        {c && at !== null && (
          <motion.div key="tip" className={s.tip} style={{ left: `${Math.min(Math.max(x(at), 80), plotW - 80)}px` }} {...(reduced ? fade : enter)}>
            <strong>{c.label}</strong>
            <span>O {c.open.toFixed(2)} H {c.high.toFixed(2)}</span>
            <span>L {c.low.toFixed(2)} C {c.close.toFixed(2)}</span>
            <span>Vol {compactNumber(c.volume)}</span>
          </motion.div>
        )}
      </AnimatePresence>
      <span className={s.srOnly}>Latest candle: open {last.open.toFixed(2)}, high {last.high.toFixed(2)}, low {last.low.toFixed(2)}, close {last.close.toFixed(2)}.</span>
    </div>
  )
}

/** A paper trading terminal: watchlist, live candles with moving averages, an order ticket, open orders, portfolio and history. All data is simulated. */
export function MarketTerminal() {
  const reduced = useReducedMotion()
  const [view, setView] = useState<View>('trade')
  const [symbol, setSymbol] = useState('NVDA')
  const [range, setRange] = useState<Range>('6M')
  const [ma20, setMa20] = useState(true)
  const [ma50, setMa50] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState(0)
  const [hand, setHand] = useState(false)
  const [tick, setTick] = useState(0)
  const [live, setLive] = useState(true)
  const [list, setList] = useState('leaders')
  const [stars, setStars] = useState<string[]>(['AAPL'])
  const [side, setSide] = useState<Side>('buy')
  const [kind, setKind] = useState<'Market' | 'Limit'>('Market')
  const [qty, setQty] = useState(10)
  const [limit, setLimit] = useState(0)
  const [cash, setCash] = useState(starting.cash)
  const [holdings, setHoldings] = useState(starting.holdings)
  const [open, setOpen] = useState<OpenOrder[]>([])
  const [fills, setFills] = useState<Fill[]>([])
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const seq = useRef(0)

  const prices = instruments.map((inst, i) => livePrice(inst, i, tick))
  const index = instruments.findIndex((i) => i.symbol === symbol)
  const inst = instruments[index]
  const price = prices[index]
  const change = price - inst.prev
  const pct = (change / inst.prev) * 100
  const held = holdings[symbol] ?? 0
  const value = cash + instruments.reduce((a, it, i) => a + (holdings[it.symbol] ?? 0) * prices[i], 0)
  const limitPrice = limit > 0 ? limit : price

  const series = useMemo(() => {
    const base = seriesFor(inst, range)
    const copy = base.slice()
    const l = copy[copy.length - 1]
    copy[copy.length - 1] = { ...l, close: price, high: Math.max(l.high, price), low: Math.min(l.low, price) }
    return copy
  }, [inst, range, price])

  const fill = (state: { cash: number; holdings: Record<string, number> }, f: Omit<Fill, 'id'>) => {
    const cost = f.price * f.qty
    state.cash += f.side === 'buy' ? -cost : cost
    state.holdings = { ...state.holdings, [f.symbol]: (state.holdings[f.symbol] ?? 0) + (f.side === 'buy' ? f.qty : -f.qty) }
  }

  useInterval(() => {
    const t = tick + 1
    setTick(t)
    if (!open.length) return
    const state = { cash, holdings }
    const done: Fill[] = []
    const rest: OpenOrder[] = []
    for (const o of open) {
      const i = instruments.findIndex((x) => x.symbol === o.symbol)
      const p = livePrice(instruments[i], i, t)
      const ready = o.side === 'buy' ? p <= o.limit : p >= o.limit
      const ok = o.side === 'buy' ? state.cash >= p * o.qty : (state.holdings[o.symbol] ?? 0) >= o.qty
      if (ready && ok) { const f = { symbol: o.symbol, side: o.side, qty: o.qty, price: p, type: 'Limit' as const }; fill(state, f); done.push({ id: o.id, ...f }) } else if (!ready) rest.push(o)
    }
    if (!done.length && rest.length === open.length) return
    setCash(state.cash); setHoldings(state.holdings); setOpen(rest); setFills([...done, ...fills])
    if (done.length) setNotice({ tone: 'ok', text: `${done.length === 1 ? `Limit order for ${done[0].symbol}` : `${done.length} limit orders`} filled. Simulated.` })
  }, live ? 1500 : null)

  const cost = limitPrice * qty
  const problem = qty < 1 ? 'Enter at least 1 share.' : side === 'buy' && kind === 'Market' && cost > cash ? 'Not enough buying power for this order.' : side === 'sell' && qty > held ? `You hold ${held} ${symbol} shares.` : ''
  const submit = () => {
    if (problem) { setNotice({ tone: 'error', text: problem }); return }
    seq.current += 1
    const id = seq.current
    const marketable = kind === 'Market' || (side === 'buy' ? limitPrice >= price : limitPrice <= price)
    if (marketable) {
      if (side === 'buy' && price * qty > cash) { setNotice({ tone: 'error', text: 'Not enough buying power for this order.' }); return }
      const state = { cash, holdings }
      const f = { symbol, side, qty, price, type: kind }
      fill(state, f)
      setCash(state.cash); setHoldings(state.holdings); setFills([{ id, ...f }, ...fills])
      setNotice({ tone: 'ok', text: `${side === 'buy' ? 'Bought' : 'Sold'} ${qty} ${symbol} at ${money(price, 'USD', 2)}. Simulated.` })
    } else {
      setOpen([...open, { id, symbol, side, qty, limit: limitPrice }])
      setNotice({ tone: 'ok', text: `Limit ${side} order for ${qty} ${symbol} at ${money(limitPrice, 'USD', 2)} is open.` })
    }
  }

  const choose = (next: string) => { setSymbol(next); setPan(0); setZoom(1); setLimit(0); setView('trade'); setNotice(null) }
  const shown = instruments.filter((i) => (list === 'stars' ? stars.includes(i.symbol) : true))
  const toggleStar = () => setStars(stars.includes(symbol) ? stars.filter((x) => x !== symbol) : [...stars, symbol])
  const starred = stars.includes(symbol)
  const changeTone = (n: number) => (n >= 0 ? s.up : s.down)
  const signed = (n: number, digits = 2) => `${n >= 0 ? '+' : '-'}${Math.abs(n).toFixed(digits)}`

  const tradeView = (
    <>
      <header className={s.top}>
        <h2 className={s.heading}>Trade</h2>
        <div className={s.topActions}>
          <button type="button" className={s.iconButton} aria-pressed={starred} aria-label={starred ? `Remove ${symbol} from favorites` : `Add ${symbol} to favorites`} onClick={toggleStar}><Star size={16} fill={starred ? 'currentColor' : 'none'} aria-hidden="true" /></button>
          <button type="button" className={s.live} aria-pressed={live} onClick={() => setLive(!live)}><span className={s.liveDot} data-live={live || undefined} aria-hidden="true" />{live ? 'Live' : 'Paused'}</button>
        </div>
      </header>
      <div className={s.cols}>
        <div className={s.chartCol}>
          <div className={s.quote}>
            <div className={s.quoteMain}>
              <div className={s.nameRow}><Mark instrument={inst} /><strong>{inst.symbol}</strong><span className={s.muted}>{inst.symbol}, {inst.exchange}</span></div>
              <div className={s.priceRow}>
                <span className={s.price} aria-label={`${symbol} price ${money(price, 'USD', 2)}`}><AnimatedCounter value={price} prefix="$" decimals={2} /></span>
                <span className={`${s.change} ${changeTone(change)}`}>{change >= 0 ? '↗' : '↘'} {signed(change)} ({signed(pct)}%)</span>
              </div>
            </div>
            <dl className={s.stats}>
              {([['Open', inst.open.toFixed(2)], ['High', Math.max(inst.high, price).toFixed(2)], ['Low', Math.min(inst.low, price).toFixed(2)], ['Volume', compactNumber(inst.volume)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </div>
          <div className={s.toolbar}>
            <SegmentedControl label="Range" value={range} onValueChange={(v) => { setRange(v as Range); setPan(0); setZoom(1) }} options={ranges.map((r) => ({ value: r, label: r }))} />
            <div className={s.tools}>
              <button type="button" className={s.chip} aria-pressed={ma20} onClick={() => setMa20(!ma20)}><span className={s.swatch} data-c="1" aria-hidden="true" />MA 20</button>
              <button type="button" className={s.chip} aria-pressed={ma50} onClick={() => setMa50(!ma50)}><span className={s.swatch} data-c="3" aria-hidden="true" />MA 50</button>
              <button type="button" className={s.iconButton} aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom(Math.min(4, zoom * 2))}><ZoomIn size={16} aria-hidden="true" /></button>
              <button type="button" className={s.iconButton} aria-label="Zoom out" disabled={zoom <= 1} onClick={() => { setZoom(Math.max(1, zoom / 2)); setPan(0) }}><ZoomOut size={16} aria-hidden="true" /></button>
              <button type="button" className={s.iconButton} aria-pressed={hand} aria-label="Drag to pan" onClick={() => setHand(!hand)}><Hand size={16} aria-hidden="true" /></button>
            </div>
          </div>
          <PriceChart candles={series} price={price} ma20={ma20} ma50={ma50} zoom={zoom} pan={pan} onPan={setPan} hand={hand} resetKey={`${symbol}-${range}`} title={`${inst.name} price, ${range}`} />
        </div>

        <aside className={s.ticket} aria-label="Order ticket">
          <div className={s.ticketHead}><h3 className={s.ticketTitle}>Trade {symbol}</h3><span className={s.muted}>{held} shares held</span></div>
          <div className={s.pair}>
            <SegmentedControl label="Side" value={side} onValueChange={(v) => { setSide(v as Side); setNotice(null) }} options={[{ value: 'buy', label: 'Buy' }, { value: 'sell', label: 'Sell' }]} />
            <SegmentedControl label="Order type" value={kind} onValueChange={(v) => setKind(v as 'Market' | 'Limit')} options={[{ value: 'Market', label: 'Market' }, { value: 'Limit', label: 'Limit' }]} />
          </div>
          <div className={s.field}>
            <label htmlFor="mt-qty" className={s.fieldLabel}>Shares</label>
            <div className={s.stepper}>
              <button type="button" className={s.step} aria-label="Decrease shares" disabled={qty <= 1} onClick={() => setQty(Math.max(1, qty - 1))}><Minus size={14} aria-hidden="true" /></button>
              <input id="mt-qty" className={s.qty} inputMode="numeric" value={qty} aria-invalid={!!problem} onChange={(e) => setQty(Math.max(0, Math.min(100000, Math.floor(Number(e.target.value.replace(/\D/g, '')) || 0))))} />
              <button type="button" className={s.step} aria-label="Increase shares" onClick={() => setQty(Math.min(100000, qty + 1))}><Plus size={14} aria-hidden="true" /></button>
            </div>
          </div>
          <AnimatePresence initial={false}>
            {kind === 'Limit' && (
              <motion.div key="limit" className={s.field} style={{ overflow: 'hidden' }} {...(reduced ? fade : { initial: { height: 0, opacity: 0 }, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0 }, transition: transitions.collapse })}>
                <label htmlFor="mt-limit" className={s.fieldLabel}>Limit price</label>
                <input id="mt-limit" className={s.limit} inputMode="decimal" value={limit ? String(limit) : ''} placeholder={price.toFixed(2)} onChange={(e) => setLimit(Math.max(0, Number(e.target.value.replace(/[^\d.]/g, '')) || 0))} />
              </motion.div>
            )}
          </AnimatePresence>
          <dl className={s.summary}>
            <div><dt>Market price</dt><dd>{money(price, 'USD', 2)}</dd></div>
            <div><dt>Estimated cost</dt><dd><InlineCounter value={Math.round(cost * 100) / 100} prefix="$" decimals={2} /></dd></div>
            <div><dt>Buying power</dt><dd>{money(cash, 'USD', 2)}</dd></div>
          </dl>
          <button type="button" className={s.submit} data-side={side} onClick={submit}>{side === 'buy' ? 'Buy' : 'Sell'} {qty} {symbol}</button>
          <p className={s.fine}>Kestrel paper trading. Orders are simulated.</p>
          <div className={s.notice} role={notice?.tone === 'error' ? 'alert' : 'status'} aria-live="polite">
            <AnimatePresence mode="popLayout" initial={false}>{notice && <motion.p key={notice.text} className={s.noticeText} data-tone={notice.tone} {...(reduced ? fade : enter)}>{notice.text}</motion.p>}</AnimatePresence>
          </div>
        </aside>
      </div>
    </>
  )

  const table = (head: string[], rows: ReactNode[][], empty: string) => (
    <div className={s.tableWrap}>
      {rows.length ? (
        <table className={s.table}>
          <thead><tr>{head.map((h, i) => <th key={h} scope="col" data-num={i > 0 || undefined}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((cell, i) => (i === 0 ? <th key={i} scope="row">{cell}</th> : <td key={i} data-num="">{cell}</td>))}</tr>)}</tbody>
        </table>
      ) : <p className={s.empty}>{empty}</p>}
    </div>
  )

  const content =
    view === 'trade' ? tradeView
    : view === 'portfolio' ? (
      <>
        <header className={s.top}><h2 className={s.heading}>Portfolio</h2></header>
        <p className={s.muted}>Account value <strong className={s.strong}>{money(value, 'USD', 2)}</strong> including {money(cash, 'USD', 2)} in cash.</p>
        {table(['Symbol', 'Shares', 'Price', 'Value', 'Day'], instruments.filter((i) => (holdings[i.symbol] ?? 0) > 0).map((i) => { const k = instruments.indexOf(i); const d = ((prices[k] - i.prev) / i.prev) * 100; return [<button key="b" type="button" className={s.link} onClick={() => choose(i.symbol)}>{i.symbol}</button>, String(holdings[i.symbol]), money(prices[k], 'USD', 2), money(prices[k] * holdings[i.symbol], 'USD', 2), <span key="d" className={changeTone(d)}>{signed(d)}%</span>] }), 'No positions yet.')}
      </>
    )
    : view === 'orders' ? (
      <>
        <header className={s.top}><h2 className={s.heading}>Open orders</h2></header>
        {table(['Symbol', 'Side', 'Shares', 'Limit', ''], open.map((o) => [o.symbol, o.side === 'buy' ? 'Buy' : 'Sell', String(o.qty), money(o.limit, 'USD', 2), <button key="c" type="button" className={s.link} aria-label={`Cancel ${o.side} order for ${o.symbol}`} onClick={() => { setOpen(open.filter((x) => x.id !== o.id)); setNotice({ tone: 'ok', text: `Order for ${o.symbol} cancelled.` }) }}>Cancel</button>]), 'No open orders. Place a limit order from the ticket.')}
      </>
    ) : (
      <>
        <header className={s.top}><h2 className={s.heading}>History</h2></header>
        {table(['Symbol', 'Side', 'Shares', 'Price', 'Type'], fills.map((f) => [f.symbol, f.side === 'buy' ? 'Buy' : 'Sell', String(f.qty), money(f.price, 'USD', 2), f.type]), 'No fills yet. Place an order to see it here.')}
      </>
    )

  return (
    <div className={s.wrap}>
    <div className={s.root}>
      <nav className={s.rail} aria-label="Terminal sections">
        <span className={s.brand} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 12 12 5l8 7M4 19l8-7 8 7" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
        {views.map(({ id, label, Icon }) => <button key={id} type="button" className={s.railButton} aria-label={label} title={label} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}><Icon size={16} aria-hidden="true" /></button>)}
        <img className={s.avatar} src={v2Avatar('Emma Collins')} alt="" />
      </nav>

      <section className={s.side} aria-label="Watchlist">
        <label className={s.listSelect}>
          <span className={s.srOnly}>Watchlist</span>
          <select value={list} onChange={(e) => setList(e.target.value)}><option value="leaders">Tech leaders</option><option value="stars">Favorites</option></select>
          <ChevronDown size={14} aria-hidden="true" />
        </label>
        <ul className={s.watch}>
          {shown.map((it) => {
            const i = instruments.indexOf(it)
            const p = prices[i]
            const d = ((p - it.prev) / it.prev) * 100
            return (
              <li key={it.symbol}>
                <button type="button" className={s.watchRow} aria-pressed={view === 'trade' && it.symbol === symbol} onClick={() => choose(it.symbol)}>
                  <Mark instrument={it} /><span className={s.watchSym}>{it.symbol}</span>
                  <span className={s.watchNums}><span className={s.watchPrice}>{p.toFixed(2)}</span><span className={`${s.watchChange} ${changeTone(d)}`}>{signed(d)}%</span></span>
                </button>
              </li>
            )
          })}
          {!shown.length && <li className={s.empty}>Star a symbol to see it here.</li>}
        </ul>
        <p className={s.account}><span>Account value</span><strong>{money(value, 'USD', 2)}</strong></p>
      </section>

      <div className={s.content} role="region" aria-label="Markets">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={view} className={s.page} {...(reduced ? fade : enter)}>{content}</motion.div>
        </AnimatePresence>
      </div>
    </div>
    </div>
  )
}
