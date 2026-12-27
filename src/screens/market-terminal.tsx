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
import { fundArt } from './market-terminal-art'
import { compactNumber, instruments, livePrice, movingAverage, ranges, seriesFor, starting, type Candle, type Range } from './market-terminal-data'
import s from './market-terminal.module.css'

type View = 'trade' | 'portfolio' | 'orders' | 'history'
type Side = 'buy' | 'sell'
type OpenOrder = { id: number; symbol: string; side: Side; qty: number; limit: number }
type Fill = { id: number; symbol: string; side: Side; qty: number; price: number; type: 'Market' | 'Limit' }

const views: { id: View; label: string; Icon: typeof ChartCandlestick }[] = [
  { id: 'trade', label: 'Trade', Icon: ChartCandlestick },
  { id: 'portfolio', label: 'Holdings', Icon: WalletCards },
  { id: 'orders', label: 'Open orders', Icon: ListOrdered },
  { id: 'history', label: 'History', Icon: History },
]

const VOL = 80
const AXIS = 46
const PAD_TOP = 10
const PAD_BOTTOM = 22

type ChartProps = { candles: Candle[]; price: number; ma20: boolean; ma50: boolean; zoom: number; pan: number; onPan: (pan: number) => void; hand: boolean; resetKey: string; title: string }

/** Candlesticks with volume bars, two moving averages, a crosshair, drag to pan and a last price tag. */
function PriceChart({ candles, price, ma20, ma50, zoom, pan, onPan, hand, resetKey, title }: ChartProps) {
  const reduced = useReducedMotion()
  const [ref, width] = useWidth(420)
  const H = width > 640 ? 480 : 380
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
      <svg className={s.svg} data-hand={hand || undefined} viewBox={`0 0 ${width} ${H}`} role="application" tabIndex={0} aria-label={`${title}. Last ${price.toFixed(2)}. Use the arrow keys to step through candles.`} onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }} onPointerLeave={() => { drag.current = null; setHover(null) }} onKeyDown={key} onBlur={() => setHover(null)}>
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
            <g transform={`translate(${plotW + 2} ${y(price)})`}><rect className={s.tag} x="0" y="-9" width={AXIS - 4} height="18" rx="2" /><text className={s.tagText} x={(AXIS - 4) / 2} dy="0.32em" textAnchor="middle">{price.toFixed(2)}</text></g>
          </g>
        )}
        {at !== null && <line className={s.cross} x1={x(at)} x2={x(at)} y1={PAD_TOP} y2={baseY} />}
      </svg>
      <AnimatePresence>
        {c && at !== null && (
          <motion.div key="tip" className={s.tip} style={{ left: `${Math.min(Math.max(x(at), 80), plotW - 80)}px` }} {...(reduced ? fade : enter)}>
            <strong>{c.label}</strong>
            <span>Open {c.open.toFixed(2)}, high {c.high.toFixed(2)}</span>
            <span>Low {c.low.toFixed(2)}, close {c.close.toFixed(2)}</span>
            <span>Volume {compactNumber(c.volume)}</span>
          </motion.div>
        )}
      </AnimatePresence>
      <span className={s.srOnly}>Latest candle: open {last.open.toFixed(2)}, high {last.high.toFixed(2)}, low {last.low.toFixed(2)}, close {last.close.toFixed(2)}.</span>
    </div>
  )
}

/** A practice trading desk for a rescue team's reserve fund: tabs along the top, live candles, a watchlist in the right margin, an order bar under the chart, open orders, holdings and history. All data is simulated. */
export function MarketTerminal() {
  const reduced = useReducedMotion()
  const uid = useId()
  const [view, setView] = useState<View>('trade')
  const [symbol, setSymbol] = useState('KRW')
  const [range, setRange] = useState<Range>('6M')
  const [ma20, setMa20] = useState(true)
  const [ma50, setMa50] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState(0)
  const [hand, setHand] = useState(false)
  const [tick, setTick] = useState(0)
  const [live, setLive] = useState(true)
  const [list, setList] = useState('reserve')
  const [stars, setStars] = useState<string[]>(['HFC'])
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
    if (done.length) setNotice({ tone: 'ok', text: `${done.length === 1 ? `Limit order for ${done[0].symbol}` : `${done.length} limit orders`} filled. Practice only.` })
  }, live ? 1500 : null)

  const cost = limitPrice * qty
  const problem = qty < 1 ? 'Enter at least 1 unit.' : side === 'buy' && kind === 'Market' && cost > cash ? 'Not enough cash in the fund for this order.' : side === 'sell' && qty > held ? `The fund holds ${held} ${symbol} units.` : ''
  const submit = () => {
    if (problem) { setNotice({ tone: 'error', text: problem }); return }
    seq.current += 1
    const id = seq.current
    const marketable = kind === 'Market' || (side === 'buy' ? limitPrice >= price : limitPrice <= price)
    if (marketable) {
      if (side === 'buy' && price * qty > cash) { setNotice({ tone: 'error', text: 'Not enough cash in the fund for this order.' }); return }
      const state = { cash, holdings }
      const f = { symbol, side, qty, price, type: kind }
      fill(state, f)
      setCash(state.cash); setHoldings(state.holdings); setFills([{ id, ...f }, ...fills])
      setNotice({ tone: 'ok', text: `${side === 'buy' ? 'Bought' : 'Sold'} ${qty} ${symbol} at ${money(price, 'GBP', 2)}. Practice only.` })
    } else {
      setOpen([...open, { id, symbol, side, qty, limit: limitPrice }])
      setNotice({ tone: 'ok', text: `Limit ${side} order for ${qty} ${symbol} at ${money(limitPrice, 'GBP', 2)} is waiting.` })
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
      <div className={s.cols}>
        <div className={s.chartCol}>
          <div className={s.quote}>
            <div className={s.quoteMain}>
              <div className={s.nameRow}><img className={s.mark} src={fundArt(inst.symbol)} alt="" /><h2 className={s.heading}>{inst.symbol}</h2><span className={s.muted}>{inst.name}, {inst.exchange}</span></div>
              <div className={s.priceRow}>
                <span className={s.price} aria-label={`${symbol} price ${money(price, 'GBP', 2)}`}><AnimatedCounter value={price} prefix="£" decimals={2} /></span>
                <span className={`${s.change} ${changeTone(change)}`}>{change >= 0 ? '↗' : '↘'} {signed(change)} ({signed(pct)}%)</span>
              </div>
            </div>
            <button type="button" className={s.iconButton} aria-pressed={starred} aria-label={starred ? `Remove ${symbol} from favourites` : `Add ${symbol} to favourites`} onClick={toggleStar}><Star size={16} fill={starred ? 'currentColor' : 'none'} aria-hidden="true" /></button>
          </div>
          <dl className={s.stats}>
            {([['Open', inst.open.toFixed(2)], ['High', Math.max(inst.high, price).toFixed(2)], ['Low', Math.min(inst.low, price).toFixed(2)], ['Volume', compactNumber(inst.volume)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <div className={s.toolbar}>
            <SegmentedControl label="Range" value={range} onValueChange={(v) => { setRange(v as Range); setPan(0); setZoom(1) }} options={ranges.map((r) => ({ value: r, label: r }))} />
            <div className={s.tools}>
              <button type="button" className={s.chip} aria-pressed={ma20} onClick={() => setMa20(!ma20)}><span className={s.swatch} data-c="1" aria-hidden="true" />Average 20</button>
              <button type="button" className={s.chip} aria-pressed={ma50} onClick={() => setMa50(!ma50)}><span className={s.swatch} data-c="3" aria-hidden="true" />Average 50</button>
              <button type="button" className={s.iconButton} aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom(Math.min(4, zoom * 2))}><ZoomIn size={16} aria-hidden="true" /></button>
              <button type="button" className={s.iconButton} aria-label="Zoom out" disabled={zoom <= 1} onClick={() => { setZoom(Math.max(1, zoom / 2)); setPan(0) }}><ZoomOut size={16} aria-hidden="true" /></button>
              <button type="button" className={s.iconButton} aria-pressed={hand} aria-label="Drag to pan" onClick={() => setHand(!hand)}><Hand size={16} aria-hidden="true" /></button>
            </div>
          </div>
          <PriceChart candles={series} price={price} ma20={ma20} ma50={ma50} zoom={zoom} pan={pan} onPan={setPan} hand={hand} resetKey={`${symbol}-${range}`} title={`${inst.name} price, ${range}`} />

          <section className={s.ticket} aria-label="Order ticket">
            <div className={s.ticketHead}><h3 className={s.ticketTitle}>Order for {symbol}</h3><span className={s.muted}>{held} units held</span></div>
            <div className={s.ticketRow}>
              <SegmentedControl label="Side" value={side} onValueChange={(v) => { setSide(v as Side); setNotice(null) }} options={[{ value: 'buy', label: 'Buy' }, { value: 'sell', label: 'Sell' }]} />
              <SegmentedControl label="Order type" value={kind} onValueChange={(v) => setKind(v as 'Market' | 'Limit')} options={[{ value: 'Market', label: 'Market' }, { value: 'Limit', label: 'Limit' }]} />
              <div className={s.field}>
                <label htmlFor={`${uid}-qty`} className={s.fieldLabel}>Units</label>
                <div className={s.stepper}>
                  <button type="button" className={s.step} aria-label="Decrease units" disabled={qty <= 1} onClick={() => setQty(Math.max(1, qty - 1))}><Minus size={14} aria-hidden="true" /></button>
                  <input id={`${uid}-qty`} className={s.qty} inputMode="numeric" value={qty} aria-invalid={!!problem} onChange={(e) => setQty(Math.max(0, Math.min(100000, Math.floor(Number(e.target.value.replace(/\D/g, '')) || 0))))} />
                  <button type="button" className={s.step} aria-label="Increase units" onClick={() => setQty(Math.min(100000, qty + 1))}><Plus size={14} aria-hidden="true" /></button>
                </div>
              </div>
              <AnimatePresence initial={false}>
                {kind === 'Limit' && (
                  <motion.div key="limit" className={s.field} style={{ overflow: 'hidden' }} {...(reduced ? fade : { initial: { height: 0, opacity: 0 }, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0 }, transition: transitions.collapse })}>
                    <label htmlFor={`${uid}-limit`} className={s.fieldLabel}>Limit price</label>
                    <input id={`${uid}-limit`} className={s.limit} inputMode="decimal" value={limit ? String(limit) : ''} placeholder={price.toFixed(2)} onChange={(e) => setLimit(Math.max(0, Number(e.target.value.replace(/[^\d.]/g, '')) || 0))} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <div className={s.ticketFoot}>
              <dl className={s.summary}>
                <div><dt>Market price</dt><dd>{money(price, 'GBP', 2)}</dd></div>
                <div><dt>Estimated cost</dt><dd><InlineCounter value={Math.round(cost * 100) / 100} prefix="£" decimals={2} /></dd></div>
                <div><dt>Cash in fund</dt><dd>{money(cash, 'GBP', 2)}</dd></div>
              </dl>
              <button type="button" className={s.submit} data-side={side} onClick={submit}>{side === 'buy' ? 'Buy' : 'Sell'} {qty} {symbol}</button>
            </div>
            <div className={s.notice} role={notice?.tone === 'error' ? 'alert' : 'status'} aria-live="polite">
              <AnimatePresence mode="popLayout" initial={false}>{notice && <motion.p key={notice.text} className={s.noticeText} data-tone={notice.tone} {...(reduced ? fade : enter)}>{notice.text}</motion.p>}</AnimatePresence>
            </div>
            <p className={s.fine}>Practice desk. Orders are simulated and no money moves.</p>
          </section>
        </div>

        <section className={s.side} aria-label="Watchlist">
          <div className={s.sideHead}>
            <label className={s.listSelect}>
              <span className={s.srOnly}>Watchlist</span>
              <select value={list} onChange={(e) => setList(e.target.value)}><option value="reserve">Reserve candidates</option><option value="stars">Favourites</option></select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
          </div>
          <ul className={s.watch}>
            {shown.map((it) => {
              const i = instruments.indexOf(it)
              const p = prices[i]
              const d = ((p - it.prev) / it.prev) * 100
              return (
                <li key={it.symbol}>
                  <button type="button" className={s.watchRow} aria-pressed={view === 'trade' && it.symbol === symbol} onClick={() => choose(it.symbol)}>
                    <img className={s.mark} src={fundArt(it.symbol)} alt="" /><span className={s.watchSym}>{it.symbol}</span>
                    <span className={s.watchNums}><span className={s.watchPrice}>{p.toFixed(2)}</span><span className={`${s.watchChange} ${changeTone(d)}`}>{signed(d)}%</span></span>
                  </button>
                </li>
              )
            })}
            {!shown.length && <li className={s.empty}>Star a fund to see it here.</li>}
          </ul>
        </section>
      </div>
    </>
  )

  const table = (head: string[], rows: ReactNode[][], empty: string) => (
    <div className={s.tableWrap}>
      {rows.length ? (
        <table className={s.table}>
          <thead><tr>{head.map((h, i) => <th key={h || 'action'} scope="col" data-num={i > 0 || undefined}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((cell, i) => (i === 0 ? <th key={i} scope="row">{cell}</th> : <td key={i} data-num="">{cell}</td>))}</tr>)}</tbody>
        </table>
      ) : <p className={s.empty}>{empty}</p>}
    </div>
  )

  const content =
    view === 'trade' ? tradeView
    : view === 'portfolio' ? (
      <>
        <h2 className={s.heading}>Holdings</h2>
        <p className={s.muted}>Fund value <strong className={s.strong}>{money(value, 'GBP', 2)}</strong>, of which {money(cash, 'GBP', 2)} is cash.</p>
        {table(['Fund', 'Units', 'Price', 'Value', 'Day'], instruments.filter((i) => (holdings[i.symbol] ?? 0) > 0).map((i) => { const k = instruments.indexOf(i); const d = ((prices[k] - i.prev) / i.prev) * 100; return [<button key="b" type="button" className={s.link} onClick={() => choose(i.symbol)}>{i.symbol}</button>, String(holdings[i.symbol]), money(prices[k], 'GBP', 2), money(prices[k] * holdings[i.symbol], 'GBP', 2), <span key="d" className={changeTone(d)}>{signed(d)}%</span>] }), 'The fund holds nothing yet.')}
      </>
    )
    : view === 'orders' ? (
      <>
        <h2 className={s.heading}>Open orders</h2>
        {table(['Fund', 'Side', 'Units', 'Limit', ''], open.map((o) => [o.symbol, o.side === 'buy' ? 'Buy' : 'Sell', String(o.qty), money(o.limit, 'GBP', 2), <button key="c" type="button" className={s.link} aria-label={`Cancel ${o.side} order for ${o.symbol}`} onClick={() => { setOpen(open.filter((x) => x.id !== o.id)); setNotice({ tone: 'ok', text: `Order for ${o.symbol} cancelled.` }) }}>Cancel</button>]), 'No orders are waiting. Set a limit price in the order bar to queue one.')}
      </>
    ) : (
      <>
        <h2 className={s.heading}>History</h2>
        {table(['Fund', 'Side', 'Units', 'Price', 'Type'], fills.map((f) => [f.symbol, f.side === 'buy' ? 'Buy' : 'Sell', String(f.qty), money(f.price, 'GBP', 2), f.type]), 'Nothing has filled yet. Place an order and it will show here.')}
      </>
    )

  return (
    <div className={s.wrap}>
      <div data-house="" className={s.root}>
        <header className={s.head}>
          <span className={s.brand} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 19l6-10 4 6 3-4 5 8z" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          <p className={s.deskName}>Reserve fund practice desk</p>
          <div className={s.headRight}>
            <p className={s.account}><span>Fund value</span><strong>{money(value, 'GBP', 2)}</strong></p>
            <button type="button" className={s.live} aria-pressed={live} onClick={() => setLive(!live)}><span className={s.liveDot} data-live={live || undefined} aria-hidden="true" />{live ? 'Live' : 'Paused'}</button>
            <img className={s.avatar} src={v2Avatar('Orla Fenwick')} alt="" />
          </div>
        </header>
        <nav className={s.tabs} aria-label="Desk sections">
          {views.map(({ id, label, Icon }) => <button key={id} type="button" className={s.tab} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}><Icon size={16} aria-hidden="true" />{label}</button>)}
        </nav>

        <div className={s.content} role="region" aria-label="Markets">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={view} className={s.page} {...(reduced ? fade : enter)}>{content}</motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
