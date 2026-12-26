'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { fade, transitions } from '../../../design-system/motion/presets'
import { clamp, compact } from '../../../utilities/cx'
import { DataTable, Legend, Tooltip, useHidden, useHoverIndex, useWidth, chartStyles as s } from './chart'
import { areaPath, linear, linePath, niceTicks, seriesColor } from './scale'

export type Series = { name: string; values: number[]; type?: 'line' | 'area' | 'bar' | 'scatter'; color?: string; dashed?: boolean }
export type CartesianProps = {
  labels: string[]
  series: Series[]
  /** Accessible chart title. */
  title: string
  height?: number
  stacked?: boolean
  /** Drag across the plot, or use + and -, to zoom the x range. */
  zoomable?: boolean
  format?: (v: number) => string
  onSelect?: (index: number) => void
}

/** Shared engine for line, area, bar, stacked and scatter series with legend filtering, crosshair, zoom and selection. */
export function CartesianChart({ labels, series, title, height = 240, stacked = false, zoomable = true, format = compact, onSelect }: CartesianProps) {
  const [ref, width] = useWidth()
  const { hidden, toggle } = useHidden()
  const [hover, setHover] = useHoverIndex()
  const [zoom, setZoom] = useState<[number, number] | null>(null)
  const [drag, setDrag] = useState<[number, number] | null>(null)
  const [selected, setSelected] = useState<number | null>(null)

  const [from, to] = zoom && zoom[1] < labels.length ? zoom : [0, labels.length - 1]
  const count = Math.max(1, to - from + 1)
  const shown = series.map((sr, i) => ({ ...sr, color: sr.color ?? seriesColor(i), values: sr.values.slice(from, to + 1) })).filter((sr) => !hidden.includes(sr.name))
  const hasBars = shown.some((sr) => sr.type === 'bar')

  // Stack bases per series, positive values only.
  const bases = shown.map((_, i) => Array.from({ length: count }, (_, j) => (stacked ? shown.slice(0, i).reduce((a, p) => a + (p.values[j] ?? 0), 0) : 0)))
  const tops = shown.map((sr, i) => sr.values.map((v, j) => v + bases[i][j]))
  const all = tops.flat()
  const needsZero = hasBars || stacked || shown.some((sr) => sr.type === 'area')
  const ticks = niceTicks(Math.min(...all, needsZero ? 0 : Infinity), Math.max(...all, needsZero ? 0 : -Infinity))
  const pad = { l: 44, r: 8, t: 8, b: 22 }
  const inner = Math.max(10, width - pad.l - pad.r)
  const y = linear(ticks[0], ticks[ticks.length - 1], height - pad.b, pad.t)
  const slot = inner / (hasBars ? count : Math.max(1, count - 1))
  const x = (j: number) => pad.l + (hasBars ? slot * (j + 0.5) : count === 1 ? inner / 2 : slot * j)
  const every = Math.max(1, Math.ceil(count / Math.max(2, Math.floor(inner / 56))))
  const barSeries = shown.filter((sr) => sr.type === 'bar')
  const barWidth = Math.max(1, (slot * 0.7) / (stacked ? 1 : Math.max(1, barSeries.length)))

  const indexAt = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / (r.width || width)) * width - pad.l
    return clamp(Math.floor(hasBars ? px / slot : px / slot + 0.5), 0, count - 1)
  }
  const select = (j: number) => { setSelected(from + j); onSelect?.(from + j) }
  const zoomTo = (a: number, b: number) => setZoom(b - a < 1 || (a <= 0 && b >= labels.length - 1) ? null : [Math.max(0, a), Math.min(labels.length - 1, b)])
  const key = (e: KeyboardEvent) => {
    const at = hover === null ? -1 : hover - from
    if (e.key === 'ArrowRight') { e.preventDefault(); setHover(from + clamp(at + 1, 0, count - 1)) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); setHover(from + clamp(at - 1, 0, count - 1)) }
    if (e.key === 'Escape') { setHover(null); setZoom(null) }
    if (e.key === 'Enter' && at >= 0) select(at)
    if (zoomable && (e.key === '+' || e.key === '=')) zoomTo(from + Math.ceil(count / 4), to - Math.ceil(count / 4))
    if (zoomable && e.key === '-') zoomTo(from - Math.ceil(count / 2), to + Math.ceil(count / 2))
  }
  const at = hover !== null && hover >= from && hover <= to ? hover - from : null

  return (
    <figure className={s.figure}>
      {series.length > 1 && <Legend items={series.map((sr, i) => ({ name: sr.name, color: sr.color ?? seriesColor(i) }))} hidden={hidden} onToggle={toggle} />}
      <div ref={ref} className={s.plot}>
        <svg className={s.svg} viewBox={`0 0 ${width} ${height}`} role="application" aria-label={`${title}. Arrow keys inspect points${zoomable ? ', plus and minus zoom' : ''}.`} tabIndex={0} onKeyDown={key} onBlur={() => setHover(null)}
          onPointerDown={(e) => zoomable && setDrag([indexAt(e), indexAt(e)])}
          onPointerMove={(e) => { const j = indexAt(e); setHover(from + j); if (drag) setDrag([drag[0], j]) }}
          onPointerUp={(e) => { const j = indexAt(e); if (drag && Math.abs(j - drag[0]) > 1) zoomTo(from + Math.min(j, drag[0]), from + Math.max(j, drag[0])); else select(j); setDrag(null) }}
          onPointerLeave={() => { setHover(null); setDrag(null) }}>
          <AnimatePresence initial={false}>
            {ticks.map((t) => (
              <motion.g key={t} initial={{ opacity: 0, y: y(t) }} animate={{ opacity: 1, y: y(t) }} exit={{ opacity: 0 }} transition={transitions.chart}>
                <line className={s.grid} x1={pad.l} x2={width - pad.r} />
                <text className={s.axis} x={pad.l - 6} dy="0.32em" textAnchor="end">{format(t)}</text>
              </motion.g>
            ))}
          </AnimatePresence>
          {Array.from({ length: count }, (_, j) => j % every === 0 && <text key={labels[from + j]} className={s.axis} x={x(j)} y={height - 6} textAnchor="middle">{labels[from + j]}</text>)}
          {drag && <rect x={x(Math.min(...drag))} y={pad.t} width={Math.abs(x(drag[1]) - x(drag[0]))} height={height - pad.t - pad.b} fill="var(--accent-subtle)" />}
          <AnimatePresence>
            {shown.map((sr, i) => {
              const pts = tops[i].map((v, j) => [x(j), y(v)] as [number, number])
              if (sr.type === 'bar') {
                const offset = stacked ? -barWidth / 2 : -(barWidth * barSeries.length) / 2 + barSeries.indexOf(sr) * barWidth
                return (
                  <motion.g key={sr.name} {...fade}>
                    {sr.values.map((v, j) => (
                      <motion.rect key={labels[from + j]} rx="3" fill={sr.color} initial={{ x: x(j) + offset, width: barWidth, y: y(0), height: 0 }} animate={{ x: x(j) + offset, width: barWidth - 1, y: Math.min(y(tops[i][j]), y(bases[i][j])), height: Math.abs(y(bases[i][j]) - y(bases[i][j] + v)), opacity: selected === null || selected === from + j ? 1 : 0.45 }} transition={transitions.chart} />
                    ))}
                  </motion.g>
                )
              }
              if (sr.type === 'scatter') return <motion.g key={sr.name} {...fade}>{pts.map((p, j) => <motion.circle key={labels[from + j]} fill={sr.color} initial={{ cx: p[0], cy: p[1], r: 0 }} animate={{ cx: p[0], cy: p[1], r: selected === from + j || at === j ? 7 : 4.5 }} transition={transitions.chart} />)}</motion.g>
              const base = bases[i].map((v, j) => [x(j), y(Math.max(v, needsZero ? Math.max(0, ticks[0]) : ticks[0]))] as [number, number])
              return (
                <motion.g key={sr.name} {...fade}>
                  {sr.type === 'area' && <motion.path fill={sr.color} fillOpacity="0.14" initial={false} animate={{ d: areaPath(pts, base) }} transition={transitions.chart} />}
                  <motion.path fill="none" stroke={sr.color} strokeWidth="2" strokeLinejoin="round" strokeDasharray={sr.dashed ? '5 4' : undefined} initial={{ d: linePath(pts), opacity: 0 }} animate={{ d: linePath(pts), opacity: 1 }} transition={transitions.chart} />
                </motion.g>
              )
            })}
          </AnimatePresence>
          {at !== null && (
            <g pointerEvents="none">
              <motion.line className={s.cross} y1={pad.t} y2={height - pad.b} initial={false} animate={{ x1: x(at), x2: x(at) }} transition={transitions.press} />
              {shown.map((sr, i) => sr.type !== 'bar' && sr.type !== 'scatter' && <motion.circle key={sr.name} r="4" fill="var(--surface)" stroke={sr.color} strokeWidth="2" initial={false} animate={{ cx: x(at), cy: y(tops[i][at]) }} transition={transitions.press} />)}
            </g>
          )}
        </svg>
        <Tooltip show={at !== null} x={at === null ? 0 : x(at)} width={width}>
          {at !== null && (<><strong>{labels[from + at]}</strong>{shown.map((sr) => <div key={sr.name}><span className={s.swatch} style={{ background: sr.color, display: 'inline-block' }} /> {sr.name}: {format(sr.values[at])}</div>)}</>)}
        </Tooltip>
      </div>
      {zoom && <button type="button" className={s.key} style={{ alignSelf: 'flex-start' }} onClick={() => setZoom(null)}>Reset zoom</button>}
      <DataTable caption={title} head={['Label', ...series.map((sr) => sr.name)]} rows={labels.map((l, j) => [l, ...series.map((sr) => sr.values[j] ?? '')])} />
    </figure>
  )
}
