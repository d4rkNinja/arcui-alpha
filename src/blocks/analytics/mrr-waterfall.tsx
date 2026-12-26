'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { duration, easing } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { money } from '../../utilities/cx'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Swap } from '../../components/kit/kit'
import s from './mrr-waterfall.module.css'

export type MrrPeriod = 'jul' | 'aug' | 'sep' | 'q3'
export type MrrUnit = 'usd' | 'pct'

type Move = 'new' | 'expansion' | 'reactivation' | 'contraction' | 'churn'
const MOVES: Move[] = ['new', 'expansion', 'reactivation', 'contraction', 'churn']

interface Month {
  /** Movement amounts in dollars, in MOVES order. */
  moves: number[]
  /** Accounts behind each movement, in MOVES order. */
  counts: number[]
  logosStart: number
}

const START = 412380
const MONTHS: Record<'jul' | 'aug' | 'sep', Month> = {
  jul: { moves: [17900, 9800, 2100, -4300, -8100], counts: [58, 31, 7, 14, 10], logosStart: 347 },
  aug: { moves: [18400, 10500, 2260, -4500, -8800], counts: [61, 34, 8, 15, 11], logosStart: 395 },
  sep: { moves: [19500, 10800, 2400, -5049, -9641], counts: [68, 36, 9, 17, 12], logosStart: 445 },
}
const PERIODS: Record<MrrPeriod, { label: string; range: string; end: string; since: string }> = {
  jul: { label: 'Jul', range: 'Jul 1 – Jul 31, 2025', end: 'Jul 31', since: 'Jul 1' },
  aug: { label: 'Aug', range: 'Aug 1 – Aug 31, 2025', end: 'Aug 31', since: 'Aug 1' },
  sep: { label: 'Sep', range: 'Sep 1 – Sep 30, 2025', end: 'Sep 30', since: 'Sep 1' },
  q3: { label: 'Q3', range: 'Jul 1 – Sep 30, 2025', end: 'Sep 30', since: 'Jul 1' },
}
const PERIOD_ORDER: MrrPeriod[] = ['jul', 'aug', 'sep', 'q3']

interface Account { name: string; month: 'Jul' | 'Aug' | 'Sep'; plan: string; amount: number; move: Move }
/** Sample accounts. Names are fictional. */
const ACCOUNTS: Account[] = [
  { name: 'Granite Mutual', month: 'Sep', plan: 'Enterprise, annual', amount: 6400, move: 'new' },
  { name: 'Northpeak Logistics', month: 'Aug', plan: 'Enterprise, annual', amount: 5200, move: 'new' },
  { name: 'Halcyon Health', month: 'Jul', plan: 'Enterprise, annual', amount: 4800, move: 'new' },
  { name: 'Orchard Health', month: 'Sep', plan: 'Scale, 80 seats', amount: 2320, move: 'new' },
  { name: 'Kestrel Freight', month: 'Jul', plan: 'Scale, 60 seats', amount: 1740, move: 'new' },
  { name: 'Alder and Finch', month: 'Aug', plan: 'Scale, 50 seats', amount: 1520, move: 'new' },
  { name: 'Brightwater Labs', month: 'Jul', plan: 'Scale, 45 seats', amount: 1380, move: 'new' },
  { name: 'Copperline Studio', month: 'Sep', plan: 'Scale, 40 seats', amount: 1260, move: 'new' },
  { name: 'Marlow Systems', month: 'Sep', plan: 'Seats 120 to 180', amount: 4200, move: 'expansion' },
  { name: 'Tessel Analytics', month: 'Aug', plan: 'Seats 80 to 130', amount: 3600, move: 'expansion' },
  { name: 'Fernhill Bank', month: 'Jul', plan: 'Add-on, audit logs', amount: 3100, move: 'expansion' },
  { name: 'Ostrava Retail', month: 'Sep', plan: 'Seats 60 to 90', amount: 2050, move: 'expansion' },
  { name: 'Quillon Media', month: 'Aug', plan: 'Seats 40 to 70', amount: 1800, move: 'expansion' },
  { name: 'Pinecrest Co', month: 'Jul', plan: 'Add-on, SSO', amount: 1200, move: 'expansion' },
  { name: 'Lumen Freight', month: 'Sep', plan: 'Scale, 55 seats', amount: 1900, move: 'reactivation' },
  { name: 'Harbor and Pine', month: 'Aug', plan: 'Scale, 40 seats', amount: 1500, move: 'reactivation' },
  { name: 'Vantage Print', month: 'Jul', plan: 'Team, 30 seats', amount: 1300, move: 'reactivation' },
  { name: 'Delta Quill', month: 'Sep', plan: 'Team, 20 seats', amount: 900, move: 'reactivation' },
  { name: 'Redwood Pay', month: 'Aug', plan: 'Team, 18 seats', amount: 760, move: 'reactivation' },
  { name: 'Solace Foods', month: 'Sep', plan: 'Seats 90 to 60', amount: -3200, move: 'contraction' },
  { name: 'Arbor Studio', month: 'Aug', plan: 'Seats 70 to 45', amount: -2700, move: 'contraction' },
  { name: 'Nimbus Retail', month: 'Jul', plan: 'Seats 60 to 40', amount: -2400, move: 'contraction' },
  { name: 'Pellman Group', month: 'Sep', plan: 'Downgraded to Team', amount: -1900, move: 'contraction' },
  { name: 'Eastfield Co', month: 'Aug', plan: 'Seats 35 to 25', amount: -1500, move: 'contraction' },
  { name: 'Vireo Devices', month: 'Sep', plan: 'Enterprise, annual', amount: -5800, move: 'churn' },
  { name: 'Gantry Cloud', month: 'Aug', plan: 'Scale, annual', amount: -4900, move: 'churn' },
  { name: 'Kilnworks', month: 'Jul', plan: 'Scale, 90 seats', amount: -4100, move: 'churn' },
  { name: 'Moreland Tech', month: 'Sep', plan: 'Scale, 50 seats', amount: -2900, move: 'churn' },
  { name: 'Sable Health', month: 'Aug', plan: 'Team, 40 seats', amount: -2200, move: 'churn' },
  { name: 'Tarn Energy', month: 'Jul', plan: 'Team, 30 seats', amount: -1700, move: 'churn' },
]
const MOVE_INFO: Record<Move, { bar: string; title: string; noun: string }> = {
  new: { bar: 'New', title: 'New business', noun: 'new accounts' },
  expansion: { bar: 'Expansion', title: 'Expansion', noun: 'expanding accounts' },
  reactivation: { bar: 'Reactivation', title: 'Reactivation', noun: 'returning accounts' },
  contraction: { bar: 'Contraction', title: 'Contraction', noun: 'downgraded accounts' },
  churn: { bar: 'Churn', title: 'Churn', noun: 'churned accounts' },
}
const SHORT = ['Start', 'New', 'Exp.', 'React.', 'Contr.', 'Churn', 'End']
const FULL = ['Start', 'New', 'Expansion', 'Reactivation', 'Contraction', 'Churn', 'End']
const MINUS = '\u2212'

function readPeriod(p: MrrPeriod) {
  const months = p === 'q3' ? [MONTHS.jul, MONTHS.aug, MONTHS.sep] : [MONTHS[p]]
  const start = p === 'q3' || p === 'jul' ? START : START + sumNet(p === 'aug' ? ['jul'] : ['jul', 'aug'])
  const moves = MOVES.map((_, i) => months.reduce((n, m) => n + m.moves[i], 0))
  const counts = MOVES.map((_, i) => months.reduce((n, m) => n + m.counts[i], 0))
  const net = moves.reduce((a, b) => a + b, 0)
  const logosStart = months[0].logosStart
  const [nw, ex, re, co, ch] = moves
  return {
    start, moves, counts, net, end: start + net, logosStart,
    nrr: ((start + ex + co + ch) / start) * 100,
    quick: (nw + ex + re) / -(co + ch),
    logoChurn: (counts[4] / logosStart) * 100,
  }
}
function sumNet(keys: Array<'jul' | 'aug'>) {
  return keys.reduce((n, k) => n + MONTHS[k].moves.reduce((a, b) => a + b, 0), 0)
}

const signed = (v: number) => `${v < 0 ? MINUS : '+'}${money(Math.abs(v))}`
const kfmt = (v: number, sign: boolean) => `${v < 0 ? MINUS : sign ? '+' : ''}$${(Math.abs(v) / 1000).toFixed(1)}k`
const pfmt = (v: number, sign: boolean) => `${v < 0 ? MINUS : sign ? '+' : ''}${Math.abs(v).toFixed(1)}%`

const H = 236
const MT = 14
const PH = 200
const STEPS: Record<MrrUnit, number[]> = { usd: [5000, 10000, 20000, 25000, 50000], pct: [1, 2, 5, 10, 20] }

export interface MrrWaterfallProps {
  /** Period shown first. */
  defaultPeriod?: MrrPeriod
  /** Unit of the chart bars and axis. */
  defaultUnit?: MrrUnit
  /** Bar selected first. */
  defaultMove?: Move | 'start' | 'end'
  /** Called when a movement bar is selected. */
  onSelect?: (move: Move | 'start' | 'end') => void
}

/** A revenue bridge from starting to ending MRR. Bars open the accounts behind each movement. Periods, bars and accounts are sample data. */
export function MrrWaterfall({ defaultPeriod = 'q3', defaultUnit = 'usd', defaultMove = 'new', onSelect }: MrrWaterfallProps) {
  const reduced = useReducedMotion()
  const [period, setPeriod] = useState<MrrPeriod>(defaultPeriod)
  const [unit, setUnit] = useState<MrrUnit>(defaultUnit)
  const [selected, setSelected] = useState<Move | 'start' | 'end'>(defaultMove)
  const [width, setWidth] = useState(607)
  const chartRef = useRef<HTMLDivElement>(null)
  const bandRefs = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    const node = chartRef.current
    if (!node) return
    setWidth(Math.max(240, node.clientWidth))
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(Math.max(240, node.clientWidth)))
    ro.observe(node)
    return () => ro.disconnect()
  }, [])

  const d = readPeriod(period)
  const info = PERIODS[period]
  const narrow = width < 460
  const ml = narrow ? 36 : 48
  const pw = width - ml
  const band = pw / 7
  const barW = Math.min(45, band * 0.58)

  // Bars: absolute dollar levels, converted to the chosen unit for the axis.
  const k = unit === 'pct' ? 100 / d.start : 1
  const levels: Array<{ lo: number; hi: number; value: number; kind: 'total' | 'up' | 'down' }> = []
  let run = d.start
  levels.push({ lo: 0, hi: d.start * k, value: d.start * k, kind: 'total' })
  d.moves.forEach((m) => {
    const next = run + m
    levels.push({ lo: Math.min(run, next) * k, hi: Math.max(run, next) * k, value: m * k, kind: m >= 0 ? 'up' : 'down' })
    run = next
  })
  levels.push({ lo: 0, hi: d.end * k, value: d.end * k, kind: 'total' })
  const running = [d.start, ...d.moves.map((_, i) => d.start + d.moves.slice(0, i + 1).reduce((a, b) => a + b, 0)), d.end].map((v) => v * k)

  const floor = Math.min(d.start, d.end, ...running.map((v) => v / k)) * k
  const ceil = Math.max(...running)
  const span = ceil - floor
  const steps = STEPS[unit]
  const step = steps.find((st) => Math.ceil((ceil + span * 0.1) / st) - Math.floor((floor - span * 0.6) / st) <= 8) ?? steps[steps.length - 1]
  const axisLo = Math.floor((floor - span * 0.6) / step) * step
  const axisHi = Math.ceil((ceil + span * 0.1) / step) * step
  const y = (v: number) => MT + PH * (1 - (v - axisLo) / (axisHi - axisLo))
  const ticks: number[] = []
  for (let t = axisLo; t <= axisHi + step / 2; t += step) ticks.push(t)
  const tickLabel = (t: number) => (unit === 'usd' ? `$${Math.round(t / 1000)}k` : `${Math.round(t)}%`)
  const label = (v: number, sign: boolean) => (unit === 'usd' ? kfmt(v, sign) : pfmt(v, sign))

  const order: Array<Move | 'start' | 'end'> = ['start', ...MOVES, 'end']
  const idx = order.indexOf(selected)
  const move = selected === 'start' || selected === 'end' ? null : selected
  const accounts = move
    ? ACCOUNTS.filter((a) => a.move === move && (period === 'q3' || a.month.toLowerCase() === period)).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 5)
    : []
  const moveTotal = move ? d.moves[MOVES.indexOf(move)] : 0
  const moveCount = move ? d.counts[MOVES.indexOf(move)] : 0
  const tone = move ? (moveTotal >= 0 ? 'var(--success)' : 'var(--danger)') : 'var(--accent)'

  const choose = (i: number, focus = false) => {
    const next = order[(i + order.length) % order.length]
    setSelected(next)
    onSelect?.(next)
    if (focus) bandRefs.current[(i + order.length) % order.length]?.focus()
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const key = e.key
    const target = key === 'ArrowRight' || key === 'ArrowDown' ? idx + 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? idx - 1 : key === 'Home' ? 0 : key === 'End' ? order.length - 1 : null
    if (target === null) return
    e.preventDefault()
    choose(target, true)
  }

  const describe = (i: number) => {
    const key = order[i]
    if (key === 'start' || key === 'end') return `${FULL[i]}, ${money(i === 0 ? d.start : d.end)}`
    const j = MOVES.indexOf(key)
    return `${MOVE_INFO[key].title}, ${signed(d.moves[j])}, ${d.counts[j]} ${MOVE_INFO[key].noun}`
  }

  const spring = reduced ? { duration: 0 } : transitions.chart
  const pct = (d.net / d.start) * 100

  return (
    <section className={s.root} aria-label="MRR movement">
      <div className={s.header}>
        <div>
          <h3 className={s.title}>MRR movement</h3>
          <p className={s.sub}>All plans · <Swap id={info.range}>{info.range}</Swap></p>
        </div>
        <div className={s.controls}>
          <SegmentedControl label="Period" value={period} onValueChange={(v) => setPeriod(v as MrrPeriod)} options={PERIOD_ORDER.map((p) => ({ value: p, label: PERIODS[p].label }))} />
          <SegmentedControl label="Unit" value={unit} onValueChange={(v) => setUnit(v as MrrUnit)} options={[{ value: 'usd', label: 'USD' }, { value: 'pct', label: '% of start' }]} />
        </div>
      </div>

      <div className={s.summary}>
        <div className={s.ending}>
          <p className={s.endLabel}><Swap id={info.end}>Ending MRR on {info.end}</Swap></p>
          <div className={s.endValue}><InlineCounter value={d.end} prefix="$" /></div>
          <div className={s.delta} data-neg={d.net < 0 || undefined}>
            {d.net >= 0 ? <ArrowUpRight size={14} aria-hidden="true" /> : <ArrowDownRight size={14} aria-hidden="true" />}
            <span><InlineCounter value={Math.abs(d.net)} prefix={d.net >= 0 ? '+$' : `${MINUS}$`} /></span>
            <span><InlineCounter value={Math.abs(pct)} decimals={1} prefix={pct >= 0 ? '+' : MINUS} suffix="%" /></span>
            <span className={s.deltaSince}>since {info.since}</span>
          </div>
        </div>
        <div className={s.kpis}>
          <div className={s.kpi}><p className={s.kpiLabel}>Net revenue retention</p><div className={s.kpiValue}><InlineCounter value={d.nrr} decimals={1} suffix="%" /></div></div>
          <div className={s.kpi}><p className={s.kpiLabel}>Quick ratio</p><div className={s.kpiValue}><InlineCounter value={d.quick} decimals={2} /></div></div>
          <div className={s.kpi}><p className={s.kpiLabel}>Logo churn</p><div className={s.kpiValue}><InlineCounter value={d.logoChurn} decimals={1} suffix="%" /></div></div>
        </div>
      </div>

      <div ref={chartRef} className={s.chart}>
        <svg className={s.svg} role="img" aria-label={`MRR bridge for ${info.range}: starts at ${money(d.start)}, net change ${signed(d.net)}, ends at ${money(d.end)}.`}>
          {ticks.map((t) => (
            <g key={t}>
              <line className={t === axisLo ? s.axis : s.grid} x1={ml} x2={width} y1={y(t)} y2={y(t)} />
              <text className={s.tick} x={ml - 10} y={y(t)} textAnchor="end" dominantBaseline="central">{tickLabel(t)}</text>
            </g>
          ))}
          {levels.map((lv, i) => {
            const cx = ml + band * i + band / 2
            const top = y(lv.hi)
            const bottom = lv.kind === 'total' ? y(axisLo) : y(lv.lo)
            const h = Math.max(2, bottom - top)
            const active = idx === i
            const cls = lv.kind === 'total' ? s.barTotal : lv.kind === 'up' ? s.barUp : s.barDown
            const above = lv.kind !== 'down'
            const showValue = !narrow || active || lv.kind === 'total'
            const labelY = above ? top - 8 : top + h + 14
            return (
              <g key={i}>
                {i < levels.length - 1 && <motion.line className={s.connector} initial={false} animate={{ x1: cx + barW / 2, x2: cx + band - barW / 2, y1: y(running[i]), y2: y(running[i]) }} transition={spring} />}
                <motion.rect className={cls} x={cx - barW / 2} width={barW} rx={2} initial={false} animate={{ y: top, height: h }} transition={spring} />
                {lv.kind === 'total' && <motion.line className={s.slash} x1={cx - barW / 2 - 2} x2={cx + barW / 2 + 2} initial={false} animate={{ y1: y(axisLo) - 8, y2: y(axisLo) - 14 }} transition={spring} />}
                {showValue && (
                  <motion.text className={s.value} data-active={active || undefined} x={cx} textAnchor="middle" initial={false} animate={{ y: labelY }} transition={spring}>
                    {label(lv.value, lv.kind !== 'total')}
                  </motion.text>
                )}
                <text className={s.cat} data-active={active || undefined} x={cx} y={y(axisLo) + 20} textAnchor="middle">{narrow ? SHORT[i] : FULL[i]}</text>
              </g>
            )
          })}
          <motion.rect className={s.underline} height={2} rx={1} width={barW} initial={false} animate={{ x: ml + band * idx + band / 2 - barW / 2 }} y={y(axisLo) + 4} transition={spring} />
        </svg>
        <div className={s.bands} role="radiogroup" aria-label="MRR movements">
          {order.map((key, i) => (
            <button
              key={key}
              ref={(node) => { bandRefs.current[i] = node }}
              type="button"
              role="radio"
              aria-checked={idx === i}
              aria-label={describe(i)}
              tabIndex={idx === i ? 0 : -1}
              className={s.band}
              style={{ left: ml + band * i + 2, width: band - 4, height: H }}
              onClick={() => choose(i)}
              onKeyDown={onKey}
            />
          ))}
        </div>
      </div>
      <span className={s.sr} role="status" aria-live="polite">{describe(idx)}</span>

      <div className={s.detail} style={{ '--tone': tone } as CSSProperties}>
        <div className={s.detailHead}>
          <div>
            <h4 className={s.detailTitle}><span className={s.dot} aria-hidden="true" /><Swap id={selected}>{move ? MOVE_INFO[move].title : selected === 'start' ? 'Starting MRR' : 'Ending MRR'}</Swap></h4>
            <p className={s.detailSub}><Swap id={`${selected}-${period}`}>{move ? `${moveCount} ${MOVE_INFO[move].noun}` : `${selected === 'start' ? money(d.start) : money(d.end)} across ${selected === 'start' ? d.logosStart : d.logosStart + d.counts[0] - d.counts[4]} paying accounts`}</Swap></p>
          </div>
          {move && <span className={s.detailAmount}><InlineCounter value={Math.abs(moveTotal)} prefix={moveTotal >= 0 ? '+$' : `${MINUS}$`} /></span>}
        </div>
        {move && (
          <ul className={s.rows} aria-label={`${MOVE_INFO[move].title} accounts`}>
            <AnimatePresence mode="popLayout" initial={false}>
              {accounts.map((a) => (
                <motion.li key={`${move}-${a.name}`} layout={reduced ? false : 'position'} className={s.row} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : { duration: duration.standard, ease: easing.enter }}>
                  <div>
                    <p className={s.rowName}>{a.name}</p>
                    <p className={s.rowMeta}>{a.month} · {a.plan}</p>
                  </div>
                  <span className={s.rowAmount}>{signed(a.amount)}</span>
                  <motion.span className={s.share} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: Math.min(1, Math.abs(a.amount / moveTotal)) }} transition={spring} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        <p className={s.hint}>{move ? 'Select a bar to see accounts' : 'Select a movement bar to see accounts'}</p>
      </div>
    </section>
  )
}
