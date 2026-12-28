'use client'
import { motion } from 'motion/react'
import { Fragment, useState, type KeyboardEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { stagger } from '../../../design-system/tokens/tokens'
import { compact } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartState, chartStyles as s, DataTable, Tooltip, TooltipBody, useWidth } from '../core/chart'
import { linear, niceTicks } from '../core/scale'

export { WaterfallChartDemo } from './waterfall-chart-demo'

export type Bridge = Record<string, { start: number; steps: { label: string; delta: number }[] }>
const sample: Bridge = {
  Month: { start: 120, steps: [{ label: 'New', delta: 34 }, { label: 'Expansion', delta: 12 }, { label: 'Contraction', delta: -8 }, { label: 'Churn', delta: -15 }] },
  Quarter: { start: 90, steps: [{ label: 'New', delta: 78 }, { label: 'Expansion', delta: 31 }, { label: 'Contraction', delta: -19 }, { label: 'Churn', delta: -37 }] },
}

const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${compact(Math.abs(v))}`

/** A bridge from a starting value to an ending value. Bars float on connector lines, and the chart turns on its side when narrow. */
export function WaterfallChart({ periods = sample, height = 240, title = 'Recurring revenue bridge', onSelect, loading = false, emptyLabel = 'No changes in this period' }: { periods?: Bridge; height?: number; title?: string; onSelect?: (label: string) => void; loading?: boolean; emptyLabel?: string }) {
  const [ref, width] = useWidth()
  const reduced = useReducedMotion()
  const [period, setPeriod] = useState(Object.keys(periods)[0] ?? '')
  const [picked, setPicked] = useState('')
  const [hover, setHover] = useState<number | null>(null)
  const [keyboard, setKeyboard] = useState(false)
  const data = periods[period] ?? Object.values(periods)[0]
  let run = data?.start ?? 0
  const bars = data ? [{ label: 'Start', from: 0, to: data.start, delta: data.start }, ...data.steps.map((st) => ({ label: st.label, from: run, to: (run += st.delta), delta: st.delta })), { label: 'End', from: 0, to: run, delta: run }] : []
  const net = data ? run - data.start : 0
  const share = data?.start ? Math.round((net / data.start) * 1000) / 10 : 0
  const isTotal = (i: number) => i === 0 || i === bars.length - 1
  const text = (i: number) => (isTotal(i) ? compact(bars[i].to) : signed(bars[i].delta))
  const color = (i: number) => (isTotal(i) ? 'var(--series-1)' : bars[i].delta >= 0 ? 'var(--success)' : 'var(--danger)')

  const sideways = width < 460
  const ticks = niceTicks(0, Math.max(1, ...bars.map((b) => Math.max(b.from, b.to))))
  const top = ticks[ticks.length - 1]
  const row = 36
  const labelW = 88
  const h = sideways ? bars.length * row + 20 : height
  // Upright: values rise from the baseline. Sideways: they grow rightwards from the label column.
  const value = sideways ? linear(0, top, labelW, width - 40) : linear(0, top, height - 24, 20)
  const slot = sideways ? row : (width - 36) / Math.max(1, bars.length)
  const thick = Math.min(sideways ? 18 : 56, slot * 0.6)
  const mid = (i: number) => (sideways ? row * i + row / 2 : 36 + slot * i + slot / 2)

  const box = (i: number) => {
    const b = bars[i]
    const lo = Math.min(value(b.from), value(b.to))
    const size = Math.max(2, Math.abs(value(b.from) - value(b.to)))
    return sideways ? { x: lo, y: mid(i) - thick / 2, width: size, height: thick } : { x: mid(i) - thick / 2, y: lo, width: thick, height: size }
  }
  const collapsed = (i: number) => (sideways ? { ...box(i), x: value(bars[i].from), width: 0 } : { ...box(i), y: value(bars[i].from), height: 0 })

  const pick = (i: number) => { setPicked((p) => (p === bars[i].label ? '' : bars[i].label)); onSelect?.(bars[i].label) }
  const key = (i: number) => (e: KeyboardEvent<SVGGElement>) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (d) {
      e.preventDefault()
      const next = e.currentTarget.parentElement?.querySelectorAll<SVGGElement>('[role="button"]')[i + d]
      next?.focus()
    }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i) }
    if (e.key === 'Escape') { setPicked(''); setHover(null) }
  }
  const at = hover !== null && hover < bars.length ? hover : null

  return (
    <figure className={s.figure} aria-busy={loading || undefined}>
      <div className={s.toolbar}>
        <p className={s.readout}>
          <span className={s.figureValue}>{compact(run)}</span>
          <span className={s.delta} data-tone={net > 0 ? 'up' : net < 0 ? 'down' : undefined}>{signed(net)} ({net >= 0 ? '+' : '−'}{Math.abs(share)}%)</span>
        </p>
        {Object.keys(periods).length > 1 && <SegmentedControl label="Period" value={period} onValueChange={(v) => { setPeriod(v); setHover(null) }} options={Object.keys(periods).map((k) => ({ value: k, label: k }))} />}
      </div>
      <div ref={ref} className={s.plot}>
        {loading ? <ChartState state="loading" height={height} shape="bars" /> : !bars.length ? <ChartState state="empty" height={height} message={emptyLabel} /> : (
          <>
            <svg className={s.svg} viewBox={`0 0 ${width} ${h}`} role="group" aria-label={title} onPointerLeave={() => setHover(null)}>
              {!sideways && ticks.map((t) => <g key={t}><line className={t === 0 ? s.baseline : s.grid} x1="36" x2={width} y1={value(t)} y2={value(t)} /><text className={s.axis} x="28" y={value(t)} dy="0.32em" textAnchor="end">{compact(t)}</text></g>)}
              {sideways && ticks.map((t) => <g key={t}><line className={t === 0 ? s.baseline : s.grid} x1={value(t)} x2={value(t)} y1="0" y2={bars.length * row} /><text className={s.axis} x={value(t)} y={h - 4} textAnchor="middle">{compact(t)}</text></g>)}
              <motion.rect className={s.band} rx="6" initial={false} animate={{ ...(sideways ? { x: 0, y: mid(at ?? 0) - row / 2, width, height: row } : { x: mid(at ?? 0) - slot / 2, y: 12, width: slot, height: height - 36 }), opacity: at === null ? 0 : 1 }} transition={reduced || keyboard ? { duration: 0 } : transitions.glide} />
              {bars.slice(0, -1).map((b, i) => (
                <motion.line key={b.label} className={s.cross} strokeDasharray="2 3" initial={false} animate={sideways ? { x1: value(b.to), x2: value(b.to), y1: mid(i) + thick / 2, y2: mid(i + 1) - thick / 2 } : { x1: mid(i) + thick / 2, x2: mid(i + 1) - thick / 2, y1: value(b.to), y2: value(b.to) }} transition={transitions.chart} />
              ))}
              {bars.map((b, i) => {
                const r = box(i)
                return (
                  <Fragment key={b.label}>
                  <g tabIndex={0} role="button" aria-label={`${!isTotal(i) && b.delta > 0 ? '+' : ''}${isTotal(i) ? b.to : b.delta} ${b.label}`} aria-pressed={picked === b.label}
                    onPointerEnter={() => { setKeyboard(false); setHover(i) }} onFocus={() => { setKeyboard(true); setHover(i) }} onBlur={() => setHover(null)} onClick={() => pick(i)} onKeyDown={key(i)}>
                    <rect fill="transparent" {...(sideways ? { x: 0, y: mid(i) - row / 2, width, height: row } : { x: mid(i) - slot / 2, y: 12, width: slot, height: height - 36 })} />
                    <motion.rect rx="4" fill={color(i)} initial={collapsed(i)} animate={{ ...r, opacity: picked && picked !== b.label ? 0.4 : 1 }} transition={{ ...transitions.chart, delay: reduced ? 0 : i * stagger.item }} />
                  </g>
                  {/* Outside the button, so its accessible name is the whole of what it contains. */}
                  <g aria-hidden="true" pointerEvents="none">
                    <motion.text className={s.value} textAnchor={sideways ? 'start' : 'middle'} dy={sideways ? '0.32em' : undefined} initial={false} animate={sideways ? { x: r.x + r.width + 6, y: mid(i) } : { x: mid(i), y: r.y - 6 }} transition={transitions.chart}>{text(i)}</motion.text>
                    <text className={s.axis} x={sideways ? 0 : mid(i)} y={sideways ? mid(i) : height - 6} dy={sideways ? '0.32em' : undefined} textAnchor={sideways ? 'start' : 'middle'}>{!sideways && b.label.length * 7 > slot ? `${b.label.slice(0, Math.max(3, Math.floor(slot / 8)))}.` : b.label}</text>
                  </g>
                  </Fragment>
                )
              })}
            </svg>
            <Tooltip show={at !== null} x={at === null ? 0 : sideways ? box(at).x + box(at).width / 2 : mid(at)} width={width} top={at !== null && sideways ? mid(at) + row / 2 : 0} instant={keyboard}>
              {at !== null && <TooltipBody title={bars[at].label} rows={isTotal(at) ? [{ name: 'Total', color: color(at), value: compact(bars[at].to) }] : [{ name: 'Change', color: color(at), value: signed(bars[at].delta) }, { name: 'Running total', value: compact(bars[at].to) }, { name: 'Of start', value: `${Math.round((bars[at].delta / (data.start || 1)) * 100)}%` }]} />}
            </Tooltip>
          </>
        )}
      </div>
      <DataTable caption={title} head={['Step', 'Change', 'Total']} rows={bars.map((b) => [b.label, b.delta, b.to])} />
    </figure>
  )
}
