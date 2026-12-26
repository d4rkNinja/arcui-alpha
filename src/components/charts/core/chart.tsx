'use client'
import { AnimatePresence, motion } from 'motion/react'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { pop, transitions } from '../../../design-system/motion/presets'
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

/** Measured width so text stays at its token size at every viewport. */
export function useWidth(fallback = 560) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(fallback)
  useEffect(() => {
    const node = ref.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => entry && entry.contentRect.width > 0 && setWidth(Math.round(entry.contentRect.width)))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

export function useHidden() {
  const [hidden, setHidden] = useState<string[]>([])
  const toggle = (name: string) => setHidden((h) => (h.includes(name) ? h.filter((x) => x !== name) : [...h, name]))
  return useMemo(() => ({ hidden, toggle }), [hidden])
}

export function Legend({ items, hidden, onToggle }: { items: { name: string; color: string }[]; hidden: string[]; onToggle: (name: string) => void }) {
  return (
    <ul className={s.legend} aria-label="Legend">
      {items.map((i) => (
        <li key={i.name}>
          <button type="button" className={s.key} aria-pressed={!hidden.includes(i.name)} onClick={() => onToggle(i.name)}>
            <span className={s.swatch} style={{ background: i.color }} aria-hidden="true" />
            {i.name}
          </button>
        </li>
      ))}
    </ul>
  )
}

export function Tooltip({ show, x, width, children }: { show: boolean; x: number; width: number; children: ReactNode }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div className={s.tooltip} {...pop} animate={{ opacity: 1, scale: 1, left: x > width / 2 ? x - 12 : x + 12, x: x > width / 2 ? '-100%' : '0%' }} initial={{ opacity: 0, scale: 0.95, left: x, x: '0%' }} transition={transitions.press} role="status">
          {children}
        </motion.div>
      )}
    </AnimatePresence>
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
