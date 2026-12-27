'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, ChevronDown } from 'lucide-react'
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { money } from '../../utilities/cx'
import { InlineCounter, Swap } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import s from './mrr-waterfall.module.css'

/** The keys stay the same so saved choices keep working. Here they stand for May, June, July and the whole season. */
export type MrrPeriod = 'jul' | 'aug' | 'sep' | 'q3'
/** Show the bars in pounds or as a share of the opening value. */
export type MrrUnit = 'usd' | 'pct'

type Move = 'new' | 'expansion' | 'reactivation' | 'contraction' | 'churn'
const MOVES: Move[] = ['new', 'expansion', 'reactivation', 'contraction', 'churn']

interface Month {
  /** Movement amounts in pounds, in MOVES order. */
  moves: number[]
  /** Bookings behind each movement, in MOVES order. */
  counts: number[]
  /** Bookings open at the start of the month. */
  openBookings: number
}

/** Value of forward hire bookings at the start of May, in pounds. */
const START = 286450
const MONTHS: Record<'jul' | 'aug' | 'sep', Month> = {
  jul: { moves: [12400, 6900, 1600, -3100, -5700], counts: [19, 11, 4, 6, 5], openBookings: 96 },
  aug: { moves: [13800, 7400, 1900, -3300, -6200], counts: [21, 12, 5, 7, 5], openBookings: 112 },
  sep: { moves: [11900, 6100, 1450, -3900, -7350], counts: [17, 9, 4, 8, 6], openBookings: 130 },
}
const PERIODS: Record<MrrPeriod, { label: string; range: string; end: string; since: string; month: BookingMonth | null }> = {
  jul: { label: 'May', range: 'May 1 to May 31, 2026', end: 'May 31', since: 'May 1', month: 'May' },
  aug: { label: 'Jun', range: 'Jun 1 to Jun 30, 2026', end: 'Jun 30', since: 'Jun 1', month: 'Jun' },
  sep: { label: 'Jul', range: 'Jul 1 to Jul 31, 2026', end: 'Jul 31', since: 'Jul 1', month: 'Jul' },
  q3: { label: 'Season', range: 'May 1 to Jul 31, 2026', end: 'Jul 31', since: 'May 1', month: null },
}
const PERIOD_ORDER: MrrPeriod[] = ['jul', 'aug', 'sep', 'q3']

type BookingMonth = 'May' | 'Jun' | 'Jul'
interface Booking { name: string; month: BookingMonth; detail: string; amount: number; move: Move }
/** Sample bookings. Crews and boats are fictional. */
const BOOKINGS: Booking[] = [
  { name: 'Whitlock family', month: 'Jul', detail: 'Reed Warbler, 14 nights', amount: 3640, move: 'new' },
  { name: 'Ardent Rowing Club', month: 'Jun', detail: 'Water Vole, 10 nights', amount: 2980, move: 'new' },
  { name: 'Osei and Dunmore', month: 'May', detail: 'Kingcup, 7 nights', amount: 1890, move: 'new' },
  { name: 'The Pargeter party', month: 'Jul', detail: 'Sedge Wren, 7 nights', amount: 1760, move: 'new' },
  { name: 'Tolliver crew', month: 'May', detail: 'Moorhen, 7 nights', amount: 1540, move: 'new' },
  { name: 'Hallam reunion', month: 'Jun', detail: 'Dabchick, 7 nights', amount: 1420, move: 'new' },
  { name: 'Birkett and Lowe', month: 'May', detail: 'Reed Warbler, 4 nights', amount: 980, move: 'new' },
  { name: 'Noor Fairweather', month: 'Jul', detail: 'Marsh Marigold, 3 nights', amount: 760, move: 'new' },
  { name: 'Cranmere family', month: 'Jul', detail: 'Water Vole, 3 more nights', amount: 1260, move: 'expansion' },
  { name: 'Ingleby friends', month: 'Jun', detail: 'Kingcup, 4 more nights', amount: 1180, move: 'expansion' },
  { name: 'Teague and Rask', month: 'May', detail: 'Moorhen, 2 more nights', amount: 640, move: 'expansion' },
  { name: 'Bellwether walkers', month: 'Jul', detail: 'Sedge Wren, 2 more nights', amount: 590, move: 'expansion' },
  { name: 'Okafor party', month: 'Jun', detail: 'Otter’s Rest, 1 more night', amount: 310, move: 'expansion' },
  { name: 'Lindqvist crew', month: 'May', detail: 'Dabchick, 1 more night', amount: 290, move: 'expansion' },
  { name: 'Marsden family', month: 'Jul', detail: 'Reed Warbler, rebooked for August', amount: 720, move: 'reactivation' },
  { name: 'Peverell and Co', month: 'Jun', detail: 'Water Vole, rebooked for July', amount: 640, move: 'reactivation' },
  { name: 'Quayle sisters', month: 'May', detail: 'Kingcup, rebooked for June', amount: 560, move: 'reactivation' },
  { name: 'Ashdown crew', month: 'Jul', detail: 'Moorhen, rebooked for September', amount: 420, move: 'reactivation' },
  { name: 'Rudge family', month: 'Jun', detail: 'Dabchick, rebooked for August', amount: 360, move: 'reactivation' },
  { name: 'Hartnoll party', month: 'Jul', detail: 'Reed Warbler, 7 nights cut to 4', amount: -1180, move: 'contraction' },
  { name: 'Embury friends', month: 'Jun', detail: 'Sedge Wren, 10 nights cut to 7', amount: -980, move: 'contraction' },
  { name: 'Skelton family', month: 'May', detail: 'Kingcup, 7 nights cut to 5', amount: -720, move: 'contraction' },
  { name: 'Voss and Pryor', month: 'Jul', detail: 'Water Vole, 4 nights cut to 3', amount: -410, move: 'contraction' },
  { name: 'Yarrow crew', month: 'Jun', detail: 'Moorhen, 3 nights cut to 2', amount: -310, move: 'contraction' },
  { name: 'Dunmore reunion', month: 'Jul', detail: 'Reed Warbler, 14 nights', amount: -2640, move: 'churn' },
  { name: 'Frayne family', month: 'Jun', detail: 'Water Vole, 10 nights', amount: -2210, move: 'churn' },
  { name: 'Kelsall party', month: 'May', detail: 'Kingcup, 7 nights', amount: -1780, move: 'churn' },
  { name: 'Orrin and Hale', month: 'Jul', detail: 'Sedge Wren, 7 nights', amount: -1320, move: 'churn' },
  { name: 'Treloar crew', month: 'Jun', detail: 'Dabchick, 5 nights', amount: -940, move: 'churn' },
  { name: 'Wynter family', month: 'May', detail: 'Moorhen, 4 nights', amount: -760, move: 'churn' },
]
const MOVE_INFO: Record<Move, { title: string; noun: string }> = {
  new: { title: 'New bookings', noun: 'new bookings' },
  expansion: { title: 'Extensions', noun: 'extended hires' },
  reactivation: { title: 'Returning crews', noun: 'returning crews' },
  contraction: { title: 'Shortened hires', noun: 'shortened hires' },
  churn: { title: 'Cancellations', noun: 'cancelled bookings' },
}
const FULL = ['Opening value', 'New bookings', 'Extensions', 'Returning crews', 'Shortened hires', 'Cancellations', 'Closing value']
const MINUS = '\u2212'

function sumNet(keys: Array<'jul' | 'aug'>) {
  return keys.reduce((n, k) => n + MONTHS[k].moves.reduce((a, b) => a + b, 0), 0)
}
function readPeriod(p: MrrPeriod) {
  const months = p === 'q3' ? [MONTHS.jul, MONTHS.aug, MONTHS.sep] : [MONTHS[p]]
  const start = p === 'q3' || p === 'jul' ? START : START + sumNet(p === 'aug' ? ['jul'] : ['jul', 'aug'])
  const moves = MOVES.map((_, i) => months.reduce((n, m) => n + m.moves[i], 0))
  const counts = MOVES.map((_, i) => months.reduce((n, m) => n + m.counts[i], 0))
  const net = moves.reduce((a, b) => a + b, 0)
  const openBookings = months[0].openBookings
  const [nw, ex, re, co, ch] = moves
  return {
    start, moves, counts, net, end: start + net, openBookings,
    kept: ((start + ex + co + ch) / start) * 100,
    ratio: (nw + ex + re) / -(co + ch),
    cancelled: (counts[4] / openBookings) * 100,
  }
}

const gbp = (v: number) => money(v, 'GBP')
const signed = (v: number) => `${v < 0 ? MINUS : '+'}${gbp(Math.abs(v))}`
const kfmt = (v: number, sign: boolean) => `${v < 0 ? MINUS : sign ? '+' : ''}£${(Math.abs(v) / 1000).toFixed(1)}k`
const pfmt = (v: number, sign: boolean) => `${v < 0 ? MINUS : sign ? '+' : ''}${Math.abs(v).toFixed(1)}%`

const STEPS: Record<MrrUnit, number[]> = { usd: [2500, 5000, 10000, 20000, 25000], pct: [1, 2, 5, 10, 20] }
const MIN_SHOWN = 0.6

export interface MrrWaterfallProps {
  /** Period shown first. */
  defaultPeriod?: MrrPeriod
  /** Unit of the bars and the scale. */
  defaultUnit?: MrrUnit
  /** Row opened first. */
  defaultMove?: Move | 'start' | 'end'
  /** Called when a row is opened. */
  onSelect?: (move: Move | 'start' | 'end') => void
}

/** A bridge from the opening to the closing value of a boat hire yard's forward bookings, drawn as a ledger of horizontal bars. Each row opens in place to list the bookings behind it. Months and bookings are sample data. */
export function MrrWaterfall({ defaultPeriod = 'q3', defaultUnit = 'usd', defaultMove = 'new', onSelect }: MrrWaterfallProps) {
  const reduced = useReducedMotion()
  const uid = useId().replace(/:/g, '')
  const calm = transitions.instant
  const [period, setPeriod] = useState<MrrPeriod>(defaultPeriod)
  const [unit, setUnit] = useState<MrrUnit>(defaultUnit)
  const [selected, setSelected] = useState<Move | 'start' | 'end'>(defaultMove)
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([])

  const d = readPeriod(period)
  const info = PERIODS[period]

  // Bars hold pound levels, converted to the chosen unit for the scale.
  const k = unit === 'pct' ? 100 / d.start : 1
  const running = [d.start, ...d.moves.map((_, i) => d.start + d.moves.slice(0, i + 1).reduce((a, b) => a + b, 0)), d.end].map((v) => v * k)
  const levels: Array<{ lo: number; hi: number; value: number; kind: 'total' | 'up' | 'down' }> = [{ lo: 0, hi: d.start * k, value: d.start * k, kind: 'total' }]
  d.moves.forEach((m, i) => {
    const a = running[i]
    const b = running[i + 1]
    levels.push({ lo: Math.min(a, b), hi: Math.max(a, b), value: m * k, kind: m >= 0 ? 'up' : 'down' })
  })
  levels.push({ lo: 0, hi: d.end * k, value: d.end * k, kind: 'total' })

  const floor = Math.min(...running)
  const ceil = Math.max(...running)
  const span = ceil - floor
  const steps = STEPS[unit]
  const step = steps.find((st) => Math.ceil((ceil + span * 0.1) / st) - Math.floor((floor - span * 0.6) / st) <= 6) ?? steps[steps.length - 1]
  const axisLo = Math.floor((floor - span * 0.6) / step) * step
  const axisHi = Math.ceil((ceil + span * 0.1) / step) * step
  const pos = (v: number) => ((v - axisLo) / (axisHi - axisLo)) * 100
  const ticks: number[] = []
  for (let t = axisLo; t <= axisHi + step / 2; t += step) ticks.push(t)
  const tickLabel = (t: number) => (unit === 'usd' ? `£${Math.round(t / 1000)}k` : `${Math.round(t)}%`)
  const label = (v: number, sign: boolean) => (unit === 'usd' ? kfmt(v, sign) : pfmt(v, sign))

  const order: Array<Move | 'start' | 'end'> = ['start', ...MOVES, 'end']
  const idx = order.indexOf(selected)
  const move = selected === 'start' || selected === 'end' ? null : selected
  const pct = (d.net / d.start) * 100
  const bookingsFor = (m: Move) =>
    BOOKINGS.filter((a) => a.move === m && (info.month === null || a.month === info.month)).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 5)

  const choose = (i: number, focus = false) => {
    const at = (i + order.length) % order.length
    setSelected(order[at])
    onSelect?.(order[at])
    if (focus) rowRefs.current[at]?.focus()
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const key = e.key
    const target = key === 'ArrowDown' ? i + 1 : key === 'ArrowUp' ? i - 1 : key === 'Home' ? 0 : key === 'End' ? order.length - 1 : null
    if (target === null) return
    e.preventDefault()
    choose(target, true)
  }

  const describe = (i: number) => {
    const key = order[i]
    if (key === 'start' || key === 'end') return `${FULL[i]}, ${gbp(i === 0 ? d.start : d.end)}`
    const j = MOVES.indexOf(key)
    return `${MOVE_INFO[key].title}, ${signed(d.moves[j])}, ${d.counts[j]} ${MOVE_INFO[key].noun}`
  }

  const motionFor = reduced ? calm : transitions.chart
  const detailFor = (key: Move | 'start' | 'end') => {
    if (key === 'start' || key === 'end') {
      const bookings = key === 'start' ? d.openBookings : d.openBookings + d.counts[0] - d.counts[4]
      return { heading: FULL[key === 'start' ? 0 : 6], sub: `${gbp(key === 'start' ? d.start : d.end)} across ${bookings} open bookings`, total: 0, list: [] as Booking[] }
    }
    const j = MOVES.indexOf(key)
    return { heading: MOVE_INFO[key].title, sub: `${d.counts[j]} ${MOVE_INFO[key].noun}`, total: d.moves[j], list: bookingsFor(key) }
  }

  return (
    <section className={s.root} aria-label="Booked hire value bridge" data-house>
      <header className={s.head}>
        <div className={s.headText}>
          <h3 className={s.title}>Booked hire value bridge</h3>
          <p className={s.sub}>Heron’s Reach Boats · 12 narrowboats · <Swap id={info.range}>{info.range}</Swap></p>
        </div>
        <div className={s.controls}>
          <SegmentedControl label="Month" value={period} onValueChange={(v) => setPeriod(v as MrrPeriod)} options={PERIOD_ORDER.map((p) => ({ value: p, label: PERIODS[p].label }))} />
          <SegmentedControl label="Show as" value={unit} onValueChange={(v) => setUnit(v as MrrUnit)} options={[{ value: 'usd', label: '£' }, { value: 'pct', label: '% of opening' }]} />
        </div>
      </header>

      <div className={s.body}>
        <aside className={s.margin} aria-label="Totals">
          <p className={s.endLabel}><Swap id={info.end}>Closing value on {info.end}</Swap></p>
          <div className={s.endValue}><InlineCounter value={d.end} prefix="£" label="closing value in pounds" /></div>
          <div className={s.delta} data-neg={d.net < 0 || undefined}>
            {d.net >= 0 ? <ArrowUpRight size={iconSize.sm} aria-hidden="true" /> : <ArrowDownRight size={iconSize.sm} aria-hidden="true" />}
            <span><InlineCounter value={Math.abs(d.net)} prefix={d.net >= 0 ? '+£' : `${MINUS}£`} label="net change in pounds" /></span>
            <span><InlineCounter value={Math.abs(pct)} decimals={1} prefix={pct >= 0 ? '+' : MINUS} suffix="%" label="net change in percent" /></span>
          </div>
          <p className={s.since}>since {info.since}</p>
          <dl className={s.kpis}>
            <div className={s.kpi}><dt className={s.kpiLabel}>Value kept from open bookings</dt><dd className={s.kpiValue}><InlineCounter value={d.kept} decimals={1} suffix="%" label="value kept" /></dd></div>
            <div className={s.kpi}><dt className={s.kpiLabel}>Gains for each £1 lost</dt><dd className={s.kpiValue}><InlineCounter value={d.ratio} decimals={2} prefix="£" label="gains for each pound lost" /></dd></div>
            <div className={s.kpi}><dt className={s.kpiLabel}>Bookings cancelled</dt><dd className={s.kpiValue}><InlineCounter value={d.cancelled} decimals={1} suffix="%" label="bookings cancelled" /></dd></div>
          </dl>
        </aside>

        <div className={s.ledger}>
          <div className={s.axis} aria-hidden="true">
            <span />
            <span className={s.axisTrack}>
              {ticks.map((t, i) => (
                <span key={t} className={s.axisTick} data-edge={i === 0 ? 'first' : i === ticks.length - 1 ? 'last' : undefined} style={{ left: `${pos(t)}%` }}>{tickLabel(t)}</span>
              ))}
            </span>
            <span />
          </div>
          <div role="group" aria-label="Bridge rows">
            {order.map((key, i) => {
              const lv = levels[i]
              const open = idx === i
              const total = lv.kind === 'total'
              const left = total ? 0 : pos(lv.lo)
              const width = Math.max(MIN_SHOWN, pos(lv.hi) - (total ? 0 : pos(lv.lo)))
              const detail = detailFor(key)
              const panel = `${uid}-${key}`
              return (
                <div key={key} className={s.row} data-open={open || undefined}>
                  {/* reuse-ok: the whole waterfall row, label, bar and figure, is one hit area. */}
                  <button
                    ref={(n) => { rowRefs.current[i] = n }}
                    type="button"
                    className={s.rowBtn}
                    aria-expanded={open}
                    aria-controls={panel}
                    onClick={() => choose(i)}
                    onKeyDown={(e) => onKey(e, i)}
                  >
                    <span className={s.rowName}><ChevronDown size={iconSize.sm} className={s.chev} aria-hidden="true" />{FULL[i]}</span>
                    <span className={s.track} style={{ '--n': Math.round((axisHi - axisLo) / step) } as CSSProperties} aria-hidden="true">
                      {i > 0 && <motion.span className={s.link} data-half="in" initial={false} animate={{ left: `${pos(running[i - 1])}%` }} transition={motionFor} />}
                      {i < order.length - 1 && <motion.span className={s.link} data-half="out" initial={false} animate={{ left: `${pos(running[i])}%` }} transition={motionFor} />}
                      <motion.span className={s.bar} data-kind={lv.kind} initial={false} animate={{ left: `${left}%`, width: `${width}%` }} transition={motionFor}>
                        {total && <span className={s.cut} />}
                      </motion.span>
                    </span>
                    <span className={s.rowValue}>{label(lv.value, !total)}</span>
                    {i > 0 && i < order.length - 1 && <span className={s.srOnly}>{d.counts[i - 1]} {MOVE_INFO[MOVES[i - 1]].noun}</span>}
                  </button>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        id={panel}
                        key="detail"
                        className={s.clip}
                        role="region"
                        aria-label={`${detail.heading} details`}
                        initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                        animate={reduced ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
                        exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                        transition={reduced ? calm : transitions.collapse}
                      >
                        <div className={s.detail} data-tone={move ? (detail.total >= 0 ? 'up' : 'down') : 'total'}>
                          <div className={s.detailHead}>
                            <p className={s.detailSub}><Swap id={`${key}-${period}`}>{detail.sub}</Swap></p>
                            {move && <span className={s.detailAmount}><InlineCounter value={Math.abs(detail.total)} prefix={detail.total >= 0 ? '+£' : `${MINUS}£`} label="movement in pounds" /></span>}
                          </div>
                          {move && detail.list.length > 0 && (
                            <ul className={s.items} aria-label={`${detail.heading} bookings`}>
                              <AnimatePresence mode="popLayout" initial={false}>
                                {detail.list.map((a) => (
                                  <motion.li key={`${key}-${a.name}`} layout={reduced ? false : 'position'} className={s.item} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? calm : transitions.enter}>
                                    <span className={s.itemName}>{a.name}</span>
                                    <span className={s.itemMeta}>{a.month} · {a.detail}</span>
                                    <span className={s.itemAmount}>{signed(a.amount)}</span>
                                    <motion.span className={s.share} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: Math.min(1, Math.abs(a.amount / detail.total)) }} transition={motionFor} />
                                  </motion.li>
                                ))}
                              </AnimatePresence>
                            </ul>
                          )}
                          {move && detail.list.length === 0 && <p className={s.empty}>No bookings in this month. Choose another month or the whole season.</p>}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>
          <p className={s.hint}>Choose a row, or use the up and down arrow keys, to see the bookings behind it. Scale starts at {tickLabel(axisLo)}.</p>
        </div>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{describe(idx)}</span>
    </section>
  )
}
