'use client'
import { motion } from 'motion/react'
import { Fragment, useState, type KeyboardEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { stagger } from '../../../design-system/tokens/tokens'
import { compact } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Collapse } from '../../kit/kit'
import { ChartState, chartStyles as s, DataTable, useWidth } from '../core/chart'
import { linear, niceTicks } from '../core/scale'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import m from './waterfall-chart.module.css'

export { WaterfallChartDemo } from './waterfall-chart-demo'

export type BridgeItem = { name: string; note?: string; value: number }
export type Bridge = Record<string, { start: number; steps: { label: string; delta: number; items?: BridgeItem[] }[] }>

const sample: Bridge = {
  Month: {
    start: 120400,
    steps: [
      { label: 'New', delta: 34200, items: [{ name: 'Northwind Labs', note: 'Business, 60 seats', value: 11800 }, { name: 'Harbor Health', note: 'Business, 45 seats', value: 8900 }, { name: '31 smaller accounts', value: 13500 }] },
      { label: 'Expansion', delta: 12600, items: [{ name: 'Atlas Freight', note: 'Added 40 seats', value: 6200 }, { name: 'Juniper Bank', note: 'Moved to Enterprise', value: 4100 }, { name: '12 smaller accounts', value: 2300 }] },
      { label: 'Contraction', delta: -8100, items: [{ name: 'Meridian Studio', note: 'Removed 25 seats', value: -4900 }, { name: '9 smaller accounts', value: -3200 }] },
      { label: 'Churn', delta: -15300, items: [{ name: 'Lakeside Retail', note: 'Contract ended', value: -9400 }, { name: '7 smaller accounts', value: -5900 }] },
    ],
  },
  Quarter: {
    start: 96800,
    steps: [
      { label: 'New', delta: 78500, items: [{ name: 'Northwind Labs', note: 'Business, 60 seats', value: 11800 }, { name: '88 other accounts', value: 66700 }] },
      { label: 'Expansion', delta: 31200, items: [{ name: 'Atlas Freight', note: 'Added 90 seats', value: 13800 }, { name: '34 other accounts', value: 17400 }] },
      { label: 'Contraction', delta: -19400, items: [{ name: 'Meridian Studio', note: 'Removed 25 seats', value: -4900 }, { name: '21 other accounts', value: -14500 }] },
      { label: 'Churn', delta: -43300, items: [{ name: 'Lakeside Retail', note: 'Contract ended', value: -9400 }, { name: '19 other accounts', value: -33900 }] },
    ],
  },
}

const money = (v: number) => `$${compact(v)}`

export interface WaterfallChartProps {
  /** One bridge per period: a starting value and the signed steps from it. A step may list the items behind it. */
  periods?: Bridge
  /** Plot height in pixels when upright. */
  height?: number
  /** Card title. Also names the chart for assistive technology. */
  title?: string
  /** One quiet line under the title. */
  detail?: string
  /** Formats amounts in the headline, on the bars, in the list and in the table. */
  formatValue?: (value: number) => string
  /** Called when a bar is pressed. */
  onSelect?: (label: string) => void
  /** Controlled selected bar, by label. An empty string selects nothing. */
  selected?: string
  /** Bar selected on first render when uncontrolled, by label, such as "Churn". */
  defaultSelected?: string
  /** Called with the selected label when the selection changes, and with an empty string when it clears. */
  onSelectedChange?: (label: string) => void
  /** Called when another period is picked. */
  onPeriodChange?: (period: string) => void
  loading?: boolean
  emptyLabel?: string
  /** Extra class on the card. */
  className?: string
}

/** A bridge from a starting value to an ending value. Pointing at a bar reads it in the headline; pressing it lists what is behind it. */
export function WaterfallChart({ periods = sample, height = 280, title = 'Recurring revenue', detail = periods === sample ? 'How monthly revenue moved' : undefined, formatValue = periods === sample ? money : compact, onSelect, selected, defaultSelected = '', onSelectedChange, onPeriodChange, loading = false, emptyLabel = 'No changes in this period', className }: WaterfallChartProps) {
  const [ref, width] = useWidth()
  const reduced = useReducedMotion()
  const [period, setPeriod] = useState(Object.keys(periods)[0] ?? '')
  const [ownPicked, setOwnPicked] = useState(defaultSelected)
  const picked = selected ?? ownPicked
  const setPicked = (label: string) => {
    if (label === picked) return
    if (selected === undefined) setOwnPicked(label)
    onSelectedChange?.(label)
  }
  const [hover, setHover] = useState<number | null>(null)
  const [keyboard, setKeyboard] = useState(false)
  const data = periods[period] ?? Object.values(periods)[0]
  let run = data?.start ?? 0
  const bars = data ? [{ label: 'Start', from: 0, to: data.start, delta: data.start }, ...data.steps.map((st) => ({ label: st.label, from: run, to: (run += st.delta), delta: st.delta })), { label: 'End', from: 0, to: run, delta: run }] : []
  const net = data ? run - data.start : 0
  const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '-' : ''}${formatValue(Math.abs(v))}`
  const isTotal = (i: number) => i === 0 || i === bars.length - 1
  const text = (i: number) => (isTotal(i) ? formatValue(bars[i]!.to) : signed(bars[i]!.delta))
  const color = (i: number) => (isTotal(i) ? 'var(--series-1)' : bars[i]!.delta >= 0 ? 'var(--success)' : 'var(--danger)')

  // Upright needs about 44px a bar; a long bridge turns on its side, where every step keeps its own row.
  const sideways = width < Math.max(460, bars.length * 44)
  // A running total can fall below zero, so the axis reaches as far down as the bars do.
  const ticks = niceTicks(Math.min(0, ...bars.map((b) => Math.min(b.from, b.to))), Math.max(1, ...bars.map((b) => Math.max(b.from, b.to))))
  const bottom = ticks[0]!
  const top = ticks[ticks.length - 1]!
  const row = 44
  const labelW = 92
  const axisW = 52
  const h = sideways ? bars.length * row + 24 : height
  // Upright: values rise from the baseline. Sideways: they grow rightwards from the label column.
  const value = sideways ? linear(bottom, top, labelW, width - 64) : linear(bottom, top, height - 28, 28)
  const slot = sideways ? row : (width - axisW) / Math.max(1, bars.length)
  const thick = Math.min(sideways ? 24 : 64, slot * 0.6)
  const mid = (i: number) => (sideways ? row * i + row / 2 : axisW + slot * i + slot / 2)

  const box = (i: number) => {
    const b = bars[i]!
    const lo = Math.min(value(b.from), value(b.to))
    const size = Math.max(2, Math.abs(value(b.from) - value(b.to)))
    return sideways ? { x: lo, y: mid(i) - thick / 2, width: size, height: thick } : { x: mid(i) - thick / 2, y: lo, width: thick, height: size }
  }
  // A bar, its label and its connector share one timing, so a label never runs ahead of the bar it names.
  const travel = (i: number) => (reduced ? { duration: 0 } : { ...transitions.chart, delay: i * stagger.item })
  const collapsed = (i: number) => (sideways ? { ...box(i), x: value(bars[i]!.from), width: 0 } : { ...box(i), y: value(bars[i]!.from), height: 0 })

  const pick = (i: number) => { const label = bars[i]!.label; setPicked(picked === label ? '' : label); onSelect?.(label) }
  const key = (i: number) => (e: KeyboardEvent<SVGGElement>) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (d) {
      e.preventDefault()
      e.currentTarget.parentElement?.querySelectorAll<SVGGElement>('[role="button"]')[i + d]?.focus()
    }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i) }
    if (e.key === 'Escape') { setPicked(''); setHover(null) }
  }
  const pickedAt = bars.findIndex((b) => b.label === picked)
  const at = hover !== null && hover < bars.length ? hover : pickedAt >= 0 ? pickedAt : null
  const items = data?.steps.find((st) => st.label === picked)?.items
  const listable = !!data?.steps.some((st) => st.items?.length)
  const step = at !== null && !isTotal(at) ? bars[at]! : null
  const total = at === 0 ? data?.start ?? 0 : run

  return (
    <ChartCard
      title={title}
      detail={detail}
      className={className}
      actions={Object.keys(periods).length > 1 && <SegmentedControl label="Period" value={period} onValueChange={(v) => { setPeriod(v); setHover(null); onPeriodChange?.(v) }} options={Object.keys(periods).map((k) => ({ value: k, label: k }))} />}
    >
      <ChartHeadline
        loading={loading}
        empty={!bars.length}
        value={step ? step.delta : total}
        text={step ? signed(step.delta) : formatValue(total)}
        change={step || at === 0 ? null : percentChange(run, data?.start)}
        caption={step
          ? `${step.label}. Running total ${formatValue(step.to)}`
          : at === 0 ? `At the start of the ${period.toLowerCase()}` : `${signed(net)} net this ${period.toLowerCase()}`}
      />
      <div ref={ref} className={s.plot}>
        {loading || !bars.length ? <ChartState state={loading ? 'loading' : 'empty'} height={height} shape="bars" message={emptyLabel} /> : (
          <svg className={s.svg} viewBox={`0 0 ${width} ${h}`} role="group" aria-label={title} onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}>
            {ticks.map((t) => sideways
              ? <g key={t}><line className={t === 0 ? s.baseline : s.grid} x1={value(t)} x2={value(t)} y1="0" y2={bars.length * row} />{(t === 0 || t === top || t === bottom) && <text className={s.axis} x={value(t)} y={h - 6} textAnchor="middle">{formatValue(t)}</text>}</g>
              : <g key={t}><line className={t === 0 ? s.baseline : s.grid} x1={axisW} x2={width} y1={value(t)} y2={value(t)} /><text className={s.axis} x={axisW - 8} y={value(t)} dy="0.32em" textAnchor="end">{formatValue(t)}</text></g>)}
            <motion.rect className={s.band} rx="8" initial={false} animate={{ ...(sideways ? { x: 0, y: mid(at ?? 0) - row / 2, width, height: row } : { x: mid(at ?? 0) - slot / 2, y: 4, width: slot, height: height - 32 }), opacity: at === null ? 0 : 1 }} transition={reduced || keyboard ? { duration: 0 } : transitions.glide} />
            {bars.slice(0, -1).map((b, i) => (
              <motion.line key={b.label} className={m.connector} initial={false} animate={sideways ? { x1: value(b.to), x2: value(b.to), y1: mid(i) + thick / 2, y2: mid(i + 1) - thick / 2 } : { x1: mid(i) + thick / 2, x2: mid(i + 1) - thick / 2, y1: value(b.to), y2: value(b.to) }} transition={travel(i)} />
            ))}
            {bars.map((b, i) => {
              const r = box(i)
              return (
                <Fragment key={b.label}>
                  <g className={m.bar} tabIndex={0} role="button" aria-label={`${isTotal(i) ? formatValue(b.to) : signed(b.delta)} ${b.label}`} aria-pressed={picked === b.label}
                    onPointerEnter={(e) => { if (e.pointerType === 'mouse') { setKeyboard(false); setHover(i) } }} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) { setKeyboard(true); setHover(i) } }} onBlur={() => setHover(null)} onClick={() => pick(i)} onKeyDown={key(i)}>
                    <rect className={m.hit} rx="8" {...(sideways ? { x: 0, y: mid(i) - row / 2, width, height: row } : { x: mid(i) - slot / 2, y: 4, width: slot, height: height - 32 })} />
                    <motion.rect rx="6" fill={color(i)} initial={collapsed(i)} animate={{ ...r, opacity: picked && picked !== b.label ? 0.4 : 1 }} transition={travel(i)} />
                  </g>
                  {/* Outside the button, so its accessible name is the whole of what it contains. */}
                  <g aria-hidden="true" pointerEvents="none">
                    <motion.text className={m.value} textAnchor={sideways ? 'start' : 'middle'} dy={sideways ? '0.32em' : undefined} initial={sideways ? { x: collapsed(i).x + 8, y: mid(i) } : { x: mid(i), y: collapsed(i).y - 8 }} animate={sideways ? { x: r.x + r.width + 8, y: mid(i) } : { x: mid(i), y: r.y - 8 }} transition={travel(i)}>{text(i)}</motion.text>
                    <text className={m.label} x={sideways ? 0 : mid(i)} y={sideways ? mid(i) : height - 6} dy={sideways ? '0.32em' : undefined} textAnchor={sideways ? 'start' : 'middle'}>{!sideways && b.label.length * 7.5 > slot ? `${b.label.slice(0, Math.max(3, Math.floor(slot / 9)))}.` : b.label}</text>
                  </g>
                </Fragment>
              )
            })}
          </svg>
        )}
      </div>
      {listable && !loading && !!bars.length && (
        <div>
          <Collapse open={!!items?.length}>
            <ul className={m.items} aria-label={`Behind ${picked}`}>
              {items?.map((item) => (
                <li key={item.name}>
                  <span className={m.itemName}>{item.name}{item.note && <span className={m.itemNote}>{item.note}</span>}</span>
                  <span className={m.itemValue}>{signed(item.value)}</span>
                </li>
              ))}
            </ul>
          </Collapse>
          {!items?.length && <p className={m.hint}>Select a change to see the accounts behind it.</p>}
        </div>
      )}
      <DataTable caption={title} head={['Step', 'Change', 'Total']} rows={bars.map((b) => [b.label, signed(b.delta), formatValue(b.to)])} />
    </ChartCard>
  )
}
