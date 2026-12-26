'use client'
import { motion } from 'motion/react'
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { clamp } from '../../../utilities/cx'
import { chartStyles as s } from '../core/chart'
import { polar, seriesColor } from '../core/scale'

export type GraphNode = { id: string; group: number; x?: number; y?: number }
const nodeSample: GraphNode[] = ['Gateway', 'Auth', 'Orders', 'Billing', 'Search', 'Database', 'Queue'].map((id, i) => ({ id, group: i % 4 }))
const linkSample: [string, string][] = [['Gateway', 'Auth'], ['Gateway', 'Orders'], ['Gateway', 'Search'], ['Orders', 'Billing'], ['Orders', 'Database'], ['Billing', 'Queue'], ['Search', 'Database'], ['Auth', 'Database']]

/** A draggable node-link graph; focusing a node highlights its neighbours. Arrow keys nudge it. */
export function NetworkGraph({ nodes = nodeSample, links = linkSample, title = 'Service dependencies' }: { nodes?: GraphNode[]; links?: [string, string][]; title?: string }) {
  const [pos, setPos] = useState<Record<string, [number, number]>>(() => Object.fromEntries(nodes.map((n, i) => [n.id, n.x !== undefined ? [n.x, n.y!] : i === 0 ? [200, 130] : polar(200, 130, 100, (i - 1) / (nodes.length - 1))])))
  const [focus, setFocus] = useState('')
  const dragging = useRef('')
  const near = new Set(links.filter((l) => l.includes(focus)).flat())
  const at = (id: string) => pos[id] ?? [200, 130]
  const place = (id: string, x: number, y: number) => setPos((p) => ({ ...p, [id]: [clamp(x, 14, 386), clamp(y, 14, 246)] }))
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!dragging.current) return
    const r = e.currentTarget.getBoundingClientRect()
    place(dragging.current, ((e.clientX - r.left) / r.width) * 400, ((e.clientY - r.top) / r.height) * 260)
  }
  const key = (id: string) => (e: KeyboardEvent) => {
    const d: Record<string, [number, number]> = { ArrowUp: [0, -10], ArrowDown: [0, 10], ArrowLeft: [-10, 0], ArrowRight: [10, 0] }
    if (!d[e.key]) return
    e.preventDefault()
    place(id, at(id)[0] + d[e.key][0], at(id)[1] + d[e.key][1])
  }
  return (
    <figure className={s.figure}>
      <svg viewBox="0 0 400 260" className={s.svg} style={{ touchAction: 'none' }} role="group" aria-label={title} onPointerMove={move} onPointerUp={() => (dragging.current = '')} onPointerLeave={() => (dragging.current = '')}>
        {links.map(([a, b]) => <motion.line key={a + b} stroke={focus && (a === focus || b === focus) ? 'var(--accent)' : 'var(--border-strong)'} initial={{ opacity: 0 }} animate={{ x1: at(a)[0], y1: at(a)[1], x2: at(b)[0], y2: at(b)[1], opacity: !focus || a === focus || b === focus ? 1 : 0.2 }} transition={transitions.press} />)}
        {nodes.map((n) => (
          <motion.g key={n.id} tabIndex={0} role="button" aria-label={`${n.id}, ${links.filter((l) => l.includes(n.id)).length} connections`} initial={{ opacity: 0, x: 200, y: 130 }} animate={{ x: at(n.id)[0], y: at(n.id)[1], opacity: !focus || n.id === focus || near.has(n.id) ? 1 : 0.3 }} transition={transitions.press} onFocus={() => setFocus(n.id)} onBlur={() => setFocus('')} onPointerEnter={() => setFocus(n.id)} onPointerLeave={() => !dragging.current && setFocus('')} onPointerDown={() => (dragging.current = n.id)} onKeyDown={key(n.id)} style={{ cursor: 'grab' }}>
            <circle r="10" fill={seriesColor(n.group)} />
            <text className={s.label} y="22" textAnchor="middle">{n.id}</text>
          </motion.g>
        ))}
      </svg>
    </figure>
  )
}
