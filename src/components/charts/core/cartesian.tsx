'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { fade, transitions } from '../../../design-system/motion/presets'
import { MorphPath } from './morph'
import { duration, stagger } from '../../../design-system/tokens/tokens'
import { clamp, compact } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { ChartState, DataTable, Legend, Tooltip, TooltipBody, useHidden, useHoverIndex, useWidth, useChartStatus, chartStyles as s, type ChartStatusValue, type TooltipRow } from './chart'
import { linear, niceTicks, seriesColor } from './scale'

export type Series = { name: string; values: number[]; type?: 'line' | 'area' | 'bar' | 'scatter'; color?: string; dashed?: boolean }
export type CartesianProps = ChartStatusValue & {
  labels: string[]
  series: Series[]
  /** Accessible chart title. */
  title: string
  height?: number
  stacked?: boolean
  /** Drag across the plot, or use + and -, to zoom the x range. */
  zoomable?: boolean
  format?: (v: number) => string
  /** Which way a change is good news. Colours the tooltip deltas; use `down` for latency, cost or error rates. */
  goodDirection?: 'up' | 'down'
  /** Fires when a point is pinned. The tooltip then compares every other point with the pinned one. */
  onSelect?: (index: number) => void
  /** Show a skeleton in place of the plot. */
  loading?: boolean
  /** Message when there is nothing to plot. */
  emptyLabel?: string
  /** Series toggles above the plot. Shown by default when there is more than one series. */
  legend?: boolean
  /** A title or headline value in the header above the plot. */
  heading?: ReactNode
  /** Controls on the right of the header, such as a segmented switch. */
  actions?: ReactNode
}

/**
 * A stable key per x position. Labels that survive a change keep their marks; when a range replaces every label
 * (months become weeks) the marks keep their place counted from the latest point, so they morph instead of regrowing.
 */
function useIdentity(labels: string[]) {
  const signature = labels.join('\u0000')
  const [held, setHeld] = useState(() => ({ signature, labels, keys: labels, round: 0, entering: new Set<string>() }))
  if (held.signature === signature) return held
  const overlaps = labels.some((label) => held.labels.includes(label))
  const round = held.round + 1
  const used = new Set<string>()
  const keys = labels.map((label, i) => {
    const kept = held.keys[overlaps ? held.labels.indexOf(label) : held.keys.length - labels.length + i]
    // Every new position needs its own key: a shared one makes React drop or duplicate marks.
    const key = kept !== undefined && !used.has(kept) ? kept : `#${round}:${i}`
    used.add(key)
    return key
  })
  // Marks that join while others slide over. Their bars wait for the room to open.
  const entering = new Set(overlaps ? keys.filter((key) => !held.keys.includes(key)) : [])
  const next = { signature, labels, keys, round, entering }
  setHeld(next)
  return next
}

const signed = (v: number, format: (v: number) => string) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${format(Math.abs(v))}`

/** Shared engine for line, area, bar, stacked and scatter series with legend filtering, crosshair, zoom and point comparison. */
export function CartesianChart({ labels, series, title, height = 240, stacked = false, zoomable = true, format = compact, goodDirection = 'up', onSelect, loading = false, emptyLabel = 'No data for this range', legend, heading, actions, error: ownError, onRetry }: CartesianProps) {
  const status = useChartStatus()
  const error = ownError ?? status.error
  const failed = !!error && !loading
  const { keys, entering } = useIdentity(labels)
  const [ref, width, measured] = useWidth()
  const { hidden, toggle } = useHidden()
  const [hover, setHover] = useHoverIndex()
  const [zoom, setZoom] = useState<[number, number] | null>(null)
  const [drag, setDrag] = useState<[number, number] | null>(null)
  const [pinned, setPinned] = useState<number | null>(null)
  const [emphasis, setEmphasis] = useState<string | null>(null)
  const [keyboard, setKeyboard] = useState(false)
  const reduced = useReducedMotion()
  const travel = reduced || keyboard ? { duration: 0 } : transitions.glide
  const tChart = reduced ? { duration: 0 } : transitions.chart
  const tFade = reduced ? { duration: 0 } : fade.transition
  const tSwap = reduced ? { duration: 0 } : transitions.instant

  const [from, to] = zoom && zoom[1] < labels.length ? zoom : [0, labels.length - 1]
  const count = Math.max(1, to - from + 1)
  const all = series.map((sr, i) => ({ ...sr, color: sr.color ?? seriesColor(i) }))
  const shown = all.map((sr) => ({ ...sr, values: sr.values.slice(from, to + 1) })).filter((sr) => !hidden.includes(sr.name))
  const hasBars = all.some((sr) => sr.type === 'bar')
  const empty = !labels.length || !series.some((sr) => sr.values.length)

  // Stack bases per series, positive values only.
  const bases = shown.map((_, i) => Array.from({ length: count }, (_, j) => (stacked ? shown.slice(0, i).reduce((a, p) => a + (p.values[j] ?? 0), 0) : 0)))
  const tops = shown.map((sr, i) => sr.values.map((v, j) => v + bases[i][j]))
  const flat = tops.flat()
  const needsZero = hasBars || stacked || shown.some((sr) => sr.type === 'area')
  const ticks = niceTicks(Math.min(...flat, needsZero || !flat.length ? 0 : Infinity), Math.max(...flat, needsZero || !flat.length ? 0 : -Infinity))
  // The gutter fits the longest tick label, so narrow plots keep every pixel they can.
  const pad = { l: Math.max(...ticks.map((t) => format(t).length)) * 7 + 10, r: 8, t: 8, b: 24 }
  const inner = Math.max(10, width - pad.l - pad.r)
  const y = linear(ticks[0], ticks[ticks.length - 1], height - pad.b, pad.t)
  const slot = inner / (hasBars ? count : Math.max(1, count - 1))
  const x = (j: number) => pad.l + (hasBars ? slot * (j + 0.5) : count === 1 ? inner / 2 : slot * j)
  const widest = Math.max(1, ...labels.map((l) => l.length)) * 7 + 16
  const every = Math.max(1, Math.ceil(count / Math.max(2, Math.floor(inner / widest))))
  // Where a date label is drawn: the end ones are pulled inward to stay inside the plot.
  const labelX = (j: number) => clamp(x(j), pad.l + labels[from + j].length * 3.5, width - labels[from + j].length * 3.5)
  const barSeries = shown.filter((sr) => sr.type === 'bar')
  const barWidth = Math.max(1, Math.min(48, (slot * 0.64) / (stacked ? 1 : Math.max(1, barSeries.length))))

  const indexAt = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / (r.width || width)) * width - pad.l
    return clamp(Math.floor(hasBars ? px / slot : px / slot + 0.5), 0, count - 1)
  }
  const pin = (j: number) => { setPinned((p) => (p === from + j ? null : from + j)); onSelect?.(from + j) }
  const zoomTo = (a: number, b: number) => setZoom(b - a < 1 || (a <= 0 && b >= labels.length - 1) ? null : [Math.max(0, a), Math.min(labels.length - 1, b)])
  const move = (j: number) => { setKeyboard(true); setHover(from + clamp(j, 0, count - 1)) }
  const key = (e: KeyboardEvent) => {
    const at = hover === null ? -1 : hover - from
    if (e.key === 'ArrowRight') { e.preventDefault(); move(at + 1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); move(at - 1) }
    if (e.key === 'Home') { e.preventDefault(); move(0) }
    if (e.key === 'End') { e.preventDefault(); move(count - 1) }
    if (e.key === 'Escape') { setHover(null); setZoom(null); setPinned(null) }
    if (e.key === 'Enter' && at >= 0) pin(at)
    if (zoomable && (e.key === '+' || e.key === '=')) zoomTo(from + Math.ceil(count / 4), to - Math.ceil(count / 4))
    if (zoomable && e.key === '-') zoomTo(from - Math.ceil(count / 2), to + Math.ceil(count / 2))
  }
  const at = hover !== null && hover >= from && hover <= to ? hover - from : null
  const dim = (name: string) => (emphasis && emphasis !== name && shown.some((sr) => sr.name === emphasis) ? 0.24 : 1)

  // Each row is compared with the pinned point, or with the one before it.
  const reference = at === null ? null : pinned !== null && pinned !== from + at ? pinned : from + at - 1
  const rows: TooltipRow[] = at === null ? [] : shown.map((sr) => {
    const value = sr.values[at]
    const before = reference !== null && reference >= 0 ? series.find((x2) => x2.name === sr.name)?.values[reference] : undefined
    const change = before === undefined || value === undefined ? undefined : value - before
    return { name: sr.name, color: sr.color, dashed: sr.dashed, active: emphasis === sr.name, value: format(value), delta: change === undefined ? undefined : signed(change, format), tone: change === undefined || change === 0 ? undefined : change > 0 === (goodDirection === 'up') ? 'up' : 'down' }
  })
  if (at !== null && stacked && shown.length > 1) rows.push({ name: 'Total', value: format(shown.reduce((a, sr) => a + (sr.values[at] ?? 0), 0)) })

  const showLegend = (legend ?? series.length > 1) && !empty

  return (
    <figure className={s.figure} aria-busy={loading || undefined}>
      {(heading || actions) && <div className={s.toolbar}><div>{heading}</div>{actions}</div>}
      {showLegend && <Legend items={all.map((sr) => ({ name: sr.name, color: sr.color, dashed: sr.dashed }))} hidden={hidden} onToggle={toggle} onHighlight={setEmphasis} />}
      <div ref={ref} className={s.plot}>
        {loading ? <ChartState state="loading" height={height} shape={hasBars ? 'bars' : 'line'} /> : failed ? <ChartState state="error" height={height} message={typeof error === 'string' ? error : 'Could not load this chart'} onRetry={onRetry ?? status.onRetry} /> : empty || !shown.length ? <ChartState state="empty" height={height} message={empty ? emptyLabel : 'Choose a series to show'} /> : (
          <>
            <svg className={s.svg} viewBox={`0 0 ${width} ${height}`} role="application" aria-label={`${title}. Arrow keys inspect points, Enter pins one to compare${zoomable ? ', plus and minus zoom' : ''}.`} tabIndex={0} onKeyDown={key} onBlur={() => setHover(null)}
              onPointerDown={(e) => { setKeyboard(false); if (zoomable) setDrag([indexAt(e), indexAt(e)]) }}
              onPointerMove={(e) => { const j = indexAt(e); setKeyboard(false); setHover(from + j); if (drag) setDrag([drag[0], j]) }}
              onPointerUp={(e) => { const j = indexAt(e); if (drag && Math.abs(j - drag[0]) > 1) zoomTo(from + Math.min(j, drag[0]), from + Math.max(j, drag[0])); else pin(j); setDrag(null) }}
              onPointerCancel={() => setDrag(null)}
              onPointerLeave={(e) => { if (e.pointerType !== 'touch') setHover(null); setDrag(null) }}>
              <AnimatePresence initial={false}>
                {ticks.map((t) => (
                  // A tick that has to move is replaced, so labels never travel through one another.
                  <motion.g key={`${t}:${Math.round(y(t))}`} initial={{ opacity: 0, y: y(t) }} animate={{ opacity: 1, y: y(t) }} exit={{ opacity: 0, transition: tSwap }} transition={{ ...tChart, opacity: { ...tSwap, delay: reduced ? 0 : duration.instant } }}>
                    <line className={t === ticks[0] ? s.baseline : s.grid} x1={pad.l} x2={width - pad.r} />
                    <text className={s.axis} x={pad.l - 8} dy="0.32em" textAnchor="end">{format(t)}</text>
                  </motion.g>
                ))}
              </AnimatePresence>
              {Array.from({ length: count }, (_, j) => (j % every === 0 || j === at) && (
                <text key={labels[from + j]} className={j === at ? s.value : s.axis} x={labelX(j)} y={height - 6} textAnchor="middle" opacity={j !== at && at !== null && Math.abs(labelX(j) - labelX(at)) < (labels[from + j].length + labels[from + at].length) * 3.5 + 8 ? 0 : 1}>{labels[from + j]}</text>
              ))}
              {hasBars && <motion.rect className={s.band} rx="6" y={pad.t} height={height - pad.t - pad.b} width={slot} initial={false} animate={{ x: x(at ?? count - 1) - slot / 2, opacity: at === null ? 0 : 1 }} transition={travel} />}
              {!hasBars && at !== null && <motion.line className={s.cross} y1={pad.t} y2={height - pad.b} initial={{ x1: x(at), x2: x(at) }} animate={{ x1: x(at), x2: x(at) }} transition={travel} />}
              {pinned !== null && pinned >= from && pinned <= to && <line className={s.cross} x1={x(pinned - from)} x2={x(pinned - from)} y1={pad.t} y2={height - pad.b} strokeDasharray="3 3" />}
              {drag && <rect x={x(Math.min(...drag))} y={pad.t} width={Math.abs(x(drag[1]) - x(drag[0]))} height={height - pad.t - pad.b} fill="var(--accent-subtle)" />}
              <g className={hasBars ? undefined : s.wipe}>
                <AnimatePresence>
                  {shown.map((sr, i) => {
                    const pts = tops[i].map((v, j) => [x(j), y(v)] as [number, number])
                    if (sr.type === 'bar') {
                      const offset = stacked ? -barWidth / 2 : -(barWidth * barSeries.length) / 2 + barSeries.indexOf(sr) * barWidth
                      const last = !stacked || i === shown.length - 1
                      return (
                        <motion.g key={sr.name} initial={{ opacity: 0 }} animate={{ opacity: dim(sr.name) }} exit={{ opacity: 0 }} transition={tFade}>
                          {sr.values.map((v, j) => {
                            const top = Math.min(y(tops[i][j]), y(bases[i][j]))
                            const size = Math.abs(y(bases[i][j]) - y(bases[i][j] + v))
                            // Only the end of a stack is rounded, so segments read as one bar.
                            const r = last ? Math.min(4, barWidth / 3, size) : 0
                            const w = Math.max(1, barWidth - 2)
                            const left = x(j) + offset + 1
                            const d = (t: number, h: number) => `M${left},${t + h}v${-Math.max(0, h - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${Math.max(0, h - r)}z`
                            const fresh = entering.has(keys[from + j])
                            return (
                              <motion.g key={keys[from + j]} initial={fresh && !reduced ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ ...tFade, delay: reduced ? 0 : duration.considered }}>
                                <motion.path fill={sr.color} initial={{ d: fresh ? d(top, size) : d(y(0), 0) }} animate={{ d: d(top, size), opacity: pinned === null || pinned === from + j || at === j ? 1 : 0.45 }} transition={reduced ? { duration: 0 } : { ...transitions.chart, delay: at !== null ? 0 : Math.min(j, 12) * stagger.char }} />
                              </motion.g>
                            )
                          })}
                        </motion.g>
                      )
                    }
                    if (sr.type === 'scatter') return <motion.g key={sr.name} initial={{ opacity: 0 }} animate={{ opacity: dim(sr.name) }} exit={{ opacity: 0 }}>{pts.map((p, j) => <motion.circle key={keys[from + j]} fill={sr.color} stroke="var(--surface)" strokeWidth="1.5" initial={{ cx: p[0], cy: p[1], r: 2 }} animate={{ cx: p[0], cy: p[1], r: pinned === from + j || at === j ? 6.5 : 4.5 }} transition={reduced ? { duration: 0 } : transitions.chart} />)}</motion.g>
                    const base = bases[i].map((v, j) => [x(j), y(Math.max(v, needsZero ? Math.max(0, ticks[0]) : ticks[0]))] as [number, number])
                    return (
                      <motion.g key={sr.name} initial={{ opacity: 0 }} animate={{ opacity: dim(sr.name) }} exit={{ opacity: 0 }} transition={tFade}>
                        {sr.type === 'area' && <MorphPath points={pts} base={base} instant={!measured} frame={width} fill={sr.color} fillOpacity={stacked ? 0.24 : 0.1} />}
                        <MorphPath points={pts} instant={!measured} frame={width} fill="none" stroke={sr.color} strokeWidth={emphasis === sr.name ? 2.75 : 2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={sr.dashed ? '4 5' : undefined} />
                      </motion.g>
                    )
                  })}
                </AnimatePresence>
              </g>
              {at !== null && shown.map((sr, i) => sr.type !== 'bar' && sr.type !== 'scatter' && <motion.circle key={sr.name} r="4" fill="var(--surface)" stroke={sr.color} strokeWidth="2" pointerEvents="none" initial={{ cx: x(at), cy: y(tops[i][at]) }} animate={{ cx: x(at), cy: y(tops[i][at]) }} transition={travel} />)}
            </svg>
            <Tooltip show={at !== null} x={at === null ? 0 : x(at) + (hasBars ? slot / 2 - 8 : 0) * (x(at) > width / 2 ? -1 : 1)} width={width} instant={keyboard}>
              {at !== null && <TooltipBody title={labels[from + at]} aside={reference !== null && reference >= 0 ? `vs ${labels[reference]}` : undefined} rows={rows} footer={pinned === from + at ? 'Pinned. Other points compare with this one.' : undefined} />}
            </Tooltip>
          </>
        )}
      </div>
      {(zoom || pinned !== null) && !loading && (
        <div className={s.toolbar}>
          <span className={s.muted}>{[zoom && `Showing ${labels[from]} to ${labels[to]}`, pinned !== null && `Comparing with ${labels[pinned]}`].filter(Boolean).join(' · ')}</span>
          <span>
            {pinned !== null && <Button size="xs" variant="ghost" onClick={() => setPinned(null)}>Unpin</Button>}
            {zoom && <Button size="xs" variant="ghost" onClick={() => setZoom(null)}>Reset zoom</Button>}
          </span>
        </div>
      )}
      <DataTable caption={title} head={['Label', ...series.map((sr) => sr.name)]} rows={labels.map((l, j) => [l, ...series.map((sr) => sr.values[j] ?? '')])} />
    </figure>
  )
}
