'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ChartNoAxesColumn, TriangleAlert } from 'lucide-react'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { pop, transitions } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { Button } from '../../actions/button/button'
import s from './chart.module.css'

export { s as chartStyles }

/** Charts inside one <ChartSync> share the hovered index, so their crosshairs move together. */
const SyncContext = createContext<[number | null, (i: number | null) => void] | null>(null)
export function ChartSync({ children }: { children: ReactNode }) {
  const state = useState<number | null>(null)
  return <SyncContext.Provider value={state}>{children}</SyncContext.Provider>
}
export function useHoverIndex() {
  const local = useState<number | null>(null)
  return useContext(SyncContext) ?? local
}

export type ChartStatusValue = {
  /** Shows the error state. Pass a string to say what went wrong. */
  error?: boolean | string
  /** Adds a retry button to the error state. */
  onRetry?: () => void
}

const NO_STATUS: ChartStatusValue = {}
const StatusContext = createContext<ChartStatusValue>(NO_STATUS)

/**
 * Hands a failed request to every chart inside: each keeps its card and controls and shows the error in the space the
 * plot held. Wrap one chart or a whole dashboard section.
 */
export function ChartStatus({ error, onRetry, children }: ChartStatusValue & { children: ReactNode }) {
  const value = useMemo(() => ({ error, onRetry }), [error, onRetry])
  return <StatusContext.Provider value={value}>{children}</StatusContext.Provider>
}
export const useChartStatus = () => useContext(StatusContext)

/** Measured width so text stays at its token size at every viewport. */
export function useWidth(fallback = 560) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(fallback)
  const [measured, setMeasured] = useState(false)
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  // The measured element can be replaced (a layout switch, a loading state), so follow whichever one the ref holds now.
  useEffect(() => {
    if (ref.current !== node) setNode(ref.current)
  })
  useEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry || entry.contentRect.width <= 0) return
      setWidth(Math.round(entry.contentRect.width))
      // One frame later, so the first measured shape is drawn in place and only later changes travel.
      requestAnimationFrame(() => setMeasured(true))
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [node])
  return [ref, width, measured] as const
}

export function useHidden() {
  const [hidden, setHidden] = useState<string[]>([])
  const toggle = (name: string) => setHidden((h) => (h.includes(name) ? h.filter((x) => x !== name) : [...h, name]))
  return useMemo(() => ({ hidden, toggle }), [hidden])
}

export type LegendItem = { name: string; color: string; dashed?: boolean; value?: ReactNode }

/** Series toggles. `onHighlight` reports the key under the pointer or focus, so a chart can dim the other series. */
export function Legend({ items, hidden, onToggle, onHighlight }: { items: LegendItem[]; hidden: string[]; onToggle: (name: string) => void; onHighlight?: (name: string | null) => void }) {
  return (
    <ul className={s.legend} aria-label="Legend">
      {items.map((i) => (
        <li key={i.name}>
          <button type="button" className={s.key} aria-pressed={!hidden.includes(i.name)} data-dashed={i.dashed || undefined} style={{ '--series': i.color } as CSSProperties} onClick={() => onToggle(i.name)}
            onPointerEnter={(e) => { if (e.pointerType !== 'touch') onHighlight?.(i.name) }} onPointerLeave={() => onHighlight?.(null)} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) onHighlight?.(i.name) }} onBlur={() => onHighlight?.(null)}>
            <span className={s.swatch} aria-hidden="true" />
            {i.name}
            {i.value !== undefined && <span className={s.keyValue}>{i.value}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
}

export type TooltipRow = { name: string; value: ReactNode; color?: string; dashed?: boolean; active?: boolean; delta?: ReactNode; tone?: 'up' | 'down' }

/** The inside of every chart tooltip: a title, one row per value, and an optional footer. */
export function TooltipBody({ title, aside, rows, footer }: { title: ReactNode; aside?: ReactNode; rows: TooltipRow[]; footer?: ReactNode }) {
  return (
    <>
      <div className={s.tipTitle}><span>{title}</span>{aside && <span>{aside}</span>}</div>
      {rows.map((r) => (
        <div key={r.name} className={s.tipRow} data-active={r.active || undefined} style={r.color ? ({ '--series': r.color } as CSSProperties) : undefined}>
          {r.color && <span className={s.tipSwatch} data-dashed={r.dashed || undefined} aria-hidden="true" />}
          <span className={s.tipName}>{r.name}</span>
          <span className={s.srTable}>: </span>
          <span className={s.tipValue}>{r.value}</span>
          {r.delta !== undefined && <span className={s.tipDelta} data-tone={r.tone}>{r.delta}</span>}
        </div>
      ))}
      {footer && <div className={s.tipFoot}>{footer}</div>}
    </>
  )
}

/** Sits beside the cursor at `x`, flips before it would leave the plot, and travels between points. */
export function Tooltip({ show, x, width, top, instant, children }: { show: boolean; x: number; width: number; top?: number; /** Jump instead of travelling, for keyboard moves. */ instant?: boolean; children: ReactNode }) {
  const reduced = useReducedMotion()
  const flip = x > width / 2
  // CSS percentages in translate resolve against the live tooltip size, including wrapped content.
  const position = { '--cursor-x': `${x}px`, '--plot-width': `${width}px`, '--cursor-y': `${top ?? 0}px` } as CSSProperties
  return (
    <AnimatePresence>
      {show && (
        <motion.div className={s.tooltip} style={position} data-flip={flip || undefined} data-instant={instant || reduced || undefined} initial={reduced || instant ? false : pop.initial} animate={pop.animate} exit={reduced || instant ? { opacity: 0, transition: { duration: 0 } } : pop.exit} transition={transitions.glide} role="status">
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export type ChartStateShape = 'line' | 'bars' | 'ring' | 'rows' | 'cells' | 'graph'

/* Node centres of the graph skeleton, and the pairs joined by an edge. */
const NODES: [number, number][] = [[34, 8], [86, 8], [60, 24], [32, 36], [88, 36], [24, 52], [60, 52], [96, 52]]
const EDGES: [number, number][] = [[0, 2], [1, 2], [3, 2], [0, 6], [1, 6], [3, 6], [1, 4], [3, 5], [4, 7]]

function Skeleton({ shape }: { shape: ChartStateShape }) {
  if (shape === 'ring') return <svg className={s.skeleton} viewBox="0 0 100 100" aria-hidden="true"><circle className={s.ring} cx="50" cy="50" r="36" fill="none" /></svg>
  return (
    <svg className={s.skeleton} viewBox="0 0 120 60" preserveAspectRatio="none" aria-hidden="true">
      {(shape === 'line' || shape === 'bars') && [12, 28, 44].map((y) => <line key={y} className={s.guide} x1="0" x2="120" y1={y} y2={y} />)}
      {shape === 'line' && <path d="M0 44C14 40 20 28 34 30S56 42 70 32 96 12 120 16" />}
      {shape === 'bars' && [30, 20, 36, 14, 26, 8, 22, 18].map((y, i) => <rect key={i} x={3 + i * 15} y={y} width="9" height={60 - y} rx="1" />)}
      {shape === 'rows' && [104, 82, 66, 48, 30].map((w, i) => <rect key={i} x="0" y={3 + i * 12} width={w} height="6" rx="1" />)}
      {shape === 'graph' && EDGES.map(([a, b]) => <line key={`${a}-${b}`} className={s.guide} x1={NODES[a][0]} y1={NODES[a][1]} x2={NODES[b][0]} y2={NODES[b][1]} />)}
      {shape === 'graph' && NODES.map(([x, y]) => <rect key={`${x}-${y}`} x={x - 8} y={y - 4} width="16" height="8" rx="2" />)}
      {shape === 'cells' && Array.from({ length: 48 }, (_, i) => <rect key={i} x={(i % 12) * 10 + 1} y={Math.floor(i / 12) * 15 + 1} width="8" height="12" rx="1" />)}
    </svg>
  )
}

/** What a data region shows while it loads, when there is nothing to draw, or when the data failed to load. */
export function ChartState({ state, height, shape = 'line', message = 'No data for this range', action, onRetry }: { state: 'loading' | 'empty' | 'error'; height?: number; shape?: ChartStateShape; message?: ReactNode; action?: ReactNode; onRetry?: () => void }) {
  return (
    <div className={s.state} style={{ height }} data-state={state}>
      {state === 'loading' ? (
        <><Skeleton shape={shape} /><span role="status" className={s.srTable}>Loading chart</span></>
      ) : (
        <div className={s.empty} role={state === 'error' ? 'alert' : undefined}>
          <span className={s.emptyIcon} data-tone={state === 'error' ? 'danger' : undefined} aria-hidden="true">{state === 'error' ? <TriangleAlert size={iconSize.md} /> : <ChartNoAxesColumn size={iconSize.md} />}</span>
          <span>{message}</span>
          {state === 'error' && onRetry ? <Button size="xs" variant="secondary" onClick={onRetry}>Try again</Button> : action}
        </div>
      )}
    </div>
  )
}

/**
 * Loading, empty and error states for charts with their own chrome. The chart stays mounted, so its measurements and
 * observers survive, and the state takes exactly its box.
 */
export function ChartFrame({ loading = false, empty = false, error: ownError, onRetry, shape, message, children }: ChartStatusValue & { loading?: boolean; empty?: boolean; shape?: ChartStateShape; message?: ReactNode; children: ReactNode }) {
  const status = useChartStatus()
  const error = ownError ?? status.error
  const state = error && !loading ? 'error' : loading ? 'loading' : empty ? 'empty' : null
  return (
    <div className={state ? s.busy : s.idle} aria-busy={loading || undefined}>
      {/* The outermost frame reports an error once; frames inside it stay quiet. */}
      <StatusContext.Provider value={state === 'error' ? NO_STATUS : status}>{children}</StatusContext.Provider>
      {state && <div className={s.veil}><ChartState state={state} shape={shape} message={state === 'error' ? (typeof error === 'string' ? error : 'Could not load this chart') : message} onRetry={onRetry ?? status.onRetry} /></div>}
    </div>
  )
}
/** The same data as a table for screen readers. */
export function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <div className={s.srTable}>
      <table>
        <caption>{caption}</caption>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}
