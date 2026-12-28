'use client'
import { motion } from 'motion/react'
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { clamp } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { ChartState, chartStyles as s, DataTable, useWidth } from '../core/chart'
import { polar, seriesColor } from '../core/scale'
import m from './network-graph.module.css'

export type GraphNode = { id: string; group: number; x?: number; y?: number }
const nodeSample: GraphNode[] = ['Gateway', 'Auth', 'Orders', 'Billing', 'Search', 'Database', 'Queue'].map((id, i) => ({ id, group: i % 4 }))
const linkSample: [string, string][] = [['Gateway', 'Auth'], ['Gateway', 'Orders'], ['Gateway', 'Search'], ['Orders', 'Billing'], ['Orders', 'Database'], ['Billing', 'Queue'], ['Search', 'Database'], ['Auth', 'Database']]

/** A draggable node-link graph. Focusing a node highlights its neighbours and lists them; arrow keys nudge it. */
export function NetworkGraph({ nodes = nodeSample, links = linkSample, title = 'Service dependencies', loading = false, emptyLabel = 'No connections to draw' }: { nodes?: GraphNode[]; links?: [string, string][]; title?: string; loading?: boolean; emptyLabel?: string }) {
  const [ref, width] = useWidth(400)
  const height = Math.round(clamp(width * 0.62, 260, 360))
  const reduced = useReducedMotion()
  // Positions are kept as fractions of the board, so they survive a resize.
  const layout = () => Object.fromEntries(nodes.map((n, i) => [n.id, (n.x !== undefined ? [n.x / 400, n.y! / 260] : i === 0 ? [0.5, 0.48] : polar(0.5, 0.48, 0.34, (i - 1) / (nodes.length - 1))) as [number, number]]))
  const [pos, setPos] = useState<Record<string, [number, number]>>(layout)
  const [focus, setFocus] = useState('')
  const [selected, setSelected] = useState('')
  const [moved, setMoved] = useState(false)
  const dragging = useRef('')
  const active = focus || selected
  const near = links.filter((l) => l.includes(active)).map(([a, b]) => (a === active ? b : a))
  const at = (id: string): [number, number] => { const p = pos[id] ?? [0.5, 0.5]; return [p[0] * width, p[1] * height] }
  const place = (id: string, x: number, y: number) => { setMoved(true); setPos((p) => ({ ...p, [id]: [clamp(x, 24, width - 24) / width, clamp(y, 16, height - 28) / height] })) }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!dragging.current) return
    const r = e.currentTarget.getBoundingClientRect()
    place(dragging.current, ((e.clientX - r.left) / (r.width || width)) * width, ((e.clientY - r.top) / (r.height || height)) * height)
  }
  const key = (id: string) => (e: KeyboardEvent) => {
    const d: Record<string, [number, number]> = { ArrowUp: [0, -10], ArrowDown: [0, 10], ArrowLeft: [-10, 0], ArrowRight: [10, 0] }
    if (e.key === 'Escape') setSelected('')
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected((v) => (v === id ? '' : id)) }
    if (!d[e.key]) return
    e.preventDefault()
    place(id, at(id)[0] + d[e.key][0], at(id)[1] + d[e.key][1])
  }
  const degree = (id: string) => links.filter((l) => l.includes(id)).length
  const travel = reduced ? { duration: 0 } : transitions.press
  return (
    <figure className={s.figure} aria-busy={loading || undefined}>
      <div ref={ref} className={s.plot}>
        {loading ? <ChartState state="loading" height={height} shape="ring" /> : !nodes.length ? <ChartState state="empty" height={height} message={emptyLabel} /> : (
          <div className={m.board}>
            <svg viewBox={`0 0 ${width} ${height}`} className={m.svg} role="group" aria-label={title} onPointerMove={move} onPointerUp={() => (dragging.current = '')} onPointerCancel={() => (dragging.current = '')} onPointerLeave={() => (dragging.current = '')}>
              {links.map(([a, b]) => <motion.line key={a + b} className={m.link} data-on={(!!active && (a === active || b === active)) || undefined} initial={false} animate={{ x1: at(a)[0], y1: at(a)[1], x2: at(b)[0], y2: at(b)[1], opacity: !active || a === active || b === active ? 1 : 0.24 }} transition={travel} />)}
              {nodes.map((n) => (
                <motion.g key={n.id} className={m.node} data-on={active === n.id || undefined} tabIndex={0} role="button" aria-pressed={selected === n.id} aria-label={`${n.id}, ${degree(n.id)} connections`}
                  initial={false} animate={{ x: at(n.id)[0], y: at(n.id)[1], opacity: !active || n.id === active || near.includes(n.id) ? 1 : 0.32 }} transition={travel}
                  onFocus={() => setFocus(n.id)} onBlur={() => setFocus('')} onPointerEnter={() => setFocus(n.id)} onPointerLeave={() => !dragging.current && setFocus('')}
                  onPointerDown={() => (dragging.current = n.id)} onClick={() => setSelected((v) => (v === n.id ? '' : n.id))} onKeyDown={key(n.id)}>
                  <circle className={m.hit} r="22" />
                  <circle className={m.halo} r={Math.min(16, 9 + degree(n.id) * 1.5)} />
                  <circle r={Math.min(11, 4 + degree(n.id) * 1.5)} fill={seriesColor(n.group)} />
                  <text className={`${s.label} ${m.label}`} y={Math.min(16, 9 + degree(n.id) * 1.5) + 14} textAnchor="middle">{n.id}</text>
                </motion.g>
              ))}
            </svg>
          </div>
        )}
      </div>
      <div className={m.info}>
        {active ? (
          <>
            <span role="status" className={s.label}>{active}: {near.length} connections</span>
            <ul className={m.chips}>{near.map((id) => <li key={id} className={m.chip}>{id}</li>)}</ul>
          </>
        ) : (
          <>
            <span role="status" className={s.muted}>{nodes.length} services, {links.length} connections. Select one to trace it.</span>
            {moved && <Button size="xs" variant="ghost" onClick={() => { setPos(layout()); setMoved(false) }}>Reset layout</Button>}
          </>
        )}
      </div>
      <DataTable caption={title} head={['Node', 'Connected to']} rows={nodes.map((n) => [n.id, links.filter((l) => l.includes(n.id)).map(([a, b]) => (a === n.id ? b : a)).join(', ')])} />
    </figure>
  )
}

export { NetworkGraphDemo } from './network-graph-demo'
