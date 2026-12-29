'use client'
import { motion } from 'motion/react'
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { clamp } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { ChartState, chartStyles as s, DataTable, Legend, useHidden, useWidth } from '../core/chart'
import { polar, seriesColor } from '../core/scale'
import { ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import m from './network-graph.module.css'

export type GraphNode = { id: string; group: number; x?: number; y?: number; /** Traffic through the node. The first node leads the headline. */ value?: number }

export interface NetworkGraphProps {
  /** Nodes. `x` and `y` place them on a 400 by 260 board; left out, they sit around the first node. */
  nodes?: GraphNode[]
  links?: [string, string][]
  /** Accessible name of the graph. */
  title?: string
  /** Names for the node groups, in order. They make a legend that hides a group. */
  groups?: string[]
  /** Printed after every value. */
  unit?: string
  /** The first node's value in the period before, for the change beside the headline. */
  previous?: number
  loading?: boolean
  emptyLabel?: string
}

const nodeSample: GraphNode[] = [
  { id: 'Gateway', group: 0, x: 200, y: 98, value: 1240 },
  { id: 'Auth', group: 0, x: 92, y: 34, value: 610 },
  { id: 'Orders', group: 1, x: 306, y: 34, value: 420 },
  { id: 'Search', group: 1, x: 86, y: 154, value: 380 },
  { id: 'Billing', group: 1, x: 318, y: 154, value: 160 },
  { id: 'Database', group: 2, x: 200, y: 224, value: 1480 },
  { id: 'Queue', group: 3, x: 330, y: 224, value: 220 },
  { id: 'Mailer', group: 3, x: 70, y: 224, value: 90 },
]
const linkSample: [string, string][] = [['Gateway', 'Auth'], ['Gateway', 'Orders'], ['Gateway', 'Search'], ['Orders', 'Billing'], ['Orders', 'Database'], ['Search', 'Database'], ['Auth', 'Database'], ['Billing', 'Queue'], ['Search', 'Mailer']]
const groupSample = ['Edge', 'Core', 'Data', 'Workers']

/** A draggable node-link graph under a headline. Focusing a node traces its neighbours and reads its traffic; arrow keys nudge it. */
export function NetworkGraph({ nodes = nodeSample, links = linkSample, title = 'Service dependencies', groups = nodes === nodeSample ? groupSample : undefined, unit = 'req/s', previous = nodes === nodeSample ? 1150 : undefined, loading = false, emptyLabel = 'No connections to draw' }: NetworkGraphProps) {
  const [ref, width] = useWidth(400)
  const height = Math.round(clamp(width * 0.62, 300, 400))
  const reduced = useReducedMotion()
  // Positions are kept as fractions of the board, so they survive a resize.
  const layout = () => Object.fromEntries(nodes.map((n, i) => [n.id, (n.x !== undefined ? [n.x / 400, n.y! / 260] : i === 0 ? [0.5, 0.48] : polar(0.5, 0.48, 0.36, (i - 1) / (nodes.length - 1))) as [number, number]]))
  const [pos, setPos] = useState<Record<string, [number, number]>>(layout)
  const [focus, setFocus] = useState('')
  const [selected, setSelected] = useState('')
  const [moved, setMoved] = useState(false)
  const { hidden, toggle } = useHidden()
  const dragging = useRef('')
  const travelled = useRef(false)
  const gone = (id: string) => { const n = nodes.find((x) => x.id === id); return !!n && !!groups && hidden.includes(groups[n.group]) }
  const wanted = focus || selected
  const active = nodes.some((n) => n.id === wanted) && !gone(wanted) ? wanted : ''
  const neighbours = (id: string) => links.filter((l) => l.includes(id)).map(([a, b]) => (a === id ? b : a))
  const near = active ? neighbours(active) : []
  const sizeOf = (id: string) => id.length * 7.1 + 38
  const at = (id: string): [number, number] => {
    const p = pos[id] ?? [0.5, 0.5]
    const half = sizeOf(id) / 2
    return [clamp(p[0] * width, half + 2, Math.max(half + 2, width - half - 2)), clamp(p[1] * height, 22, height - 22)]
  }
  const place = (id: string, x: number, y: number) => { setMoved(true); setPos((p) => ({ ...p, [id]: [clamp(x, 0, width) / width, clamp(y, 0, height) / height] })) }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!dragging.current) return
    travelled.current = true
    const r = e.currentTarget.getBoundingClientRect()
    place(dragging.current, ((e.clientX - r.left) / (r.width || width)) * width, ((e.clientY - r.top) / (r.height || height)) * height)
  }
  const key = (id: string) => (e: KeyboardEvent) => {
    const d: Record<string, [number, number]> = { ArrowUp: [0, -12], ArrowDown: [0, 12], ArrowLeft: [-12, 0], ArrowRight: [12, 0] }
    if (e.key === 'Escape') { setSelected(''); setFocus('') }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected((v) => (v === id ? '' : id)) }
    if (!d[e.key]) return
    e.preventDefault()
    place(id, at(id)[0] + d[e.key][0], at(id)[1] + d[e.key][1])
  }
  const travel = reduced || dragging.current ? { duration: 0 } : transitions.press
  const empty = !nodes.length
  const node = nodes.find((n) => n.id === active) ?? nodes[0]
  const hasValues = node?.value !== undefined
  const value = hasValues ? node.value! : active ? near.length : links.length
  const caption = empty ? '' : !hasValues ? (active ? `Connections of ${active}` : `Connections between ${nodes.length} nodes`) : active ? `Through ${active}, ${near.length} ${near.length === 1 ? 'connection' : 'connections'}` : `Into ${nodes[0].id}. Select a node to trace it`

  return (
    <figure className={`${s.figure} ${m.figure}`} aria-busy={loading || undefined}>
      <ChartHeadline loading={loading} empty={empty} value={value} unit={hasValues ? unit : undefined} change={!active && hasValues && previous ? percentChange(value, previous) : null} caption={caption} />
      {groups && !empty && <Legend items={groups.map((name, i) => ({ name, color: seriesColor(i) }))} hidden={hidden} onToggle={toggle} />}
      <div ref={ref} className={s.plot}>
        {loading ? <ChartState state="loading" height={height} shape="ring" /> : empty ? <ChartState state="empty" height={height} message={emptyLabel} /> : (
          <svg viewBox={`0 0 ${width} ${height}`} height={height} className={m.svg} role="group" aria-label={title} onPointerMove={move} onPointerUp={() => (dragging.current = '')} onPointerCancel={() => (dragging.current = '')} onPointerLeave={() => (dragging.current = '')}>
            {links.map(([a, b]) => {
              const on = !!active && (a === active || b === active)
              const [x1, y1] = at(a)
              const [x2, y2] = at(b)
              return <motion.line key={a + b} className={m.link} data-on={on || undefined} initial={reduced ? false : { pathLength: 0, x1, y1, x2, y2 }} animate={{ pathLength: 1, x1, y1, x2, y2, opacity: gone(a) || gone(b) ? 0.12 : !active || on ? 1 : 0.3 }} transition={travel} />
            })}
            {nodes.map((n) => {
              const [x, y] = at(n.id)
              const w = sizeOf(n.id)
              return (
                <motion.g key={n.id} className={m.node} data-on={active === n.id || undefined} data-near={near.includes(n.id) || undefined} tabIndex={gone(n.id) ? -1 : 0} role="button" aria-pressed={selected === n.id} aria-disabled={gone(n.id) || undefined}
                  aria-label={`${n.id}, ${n.value !== undefined ? `${n.value.toLocaleString('en-US')} ${unit}, ` : ''}${neighbours(n.id).length} connections`}
                  initial={false} animate={{ x, y, opacity: gone(n.id) ? 0.24 : !active || n.id === active || near.includes(n.id) ? 1 : 0.4 }} transition={travel}
                  onFocus={() => setFocus(n.id)} onBlur={() => setFocus('')} onPointerEnter={() => !dragging.current && setFocus(n.id)} onPointerLeave={() => !dragging.current && setFocus('')}
                  onPointerDown={() => { dragging.current = n.id; travelled.current = false }} onClick={() => { if (!travelled.current) setSelected((v) => (v === n.id ? '' : n.id)) }} onKeyDown={key(n.id)}>
                  <rect className={m.hit} x={-w / 2} y="-22" width={w} height="44" />
                  <rect className={m.pill} x={-w / 2} y="-17" width={w} height="34" rx="17" />
                  <circle r="4.5" cx={-w / 2 + 16} fill={seriesColor(n.group)} />
                  <text className={m.label} x={-w / 2 + 27} dy="0.35em">{n.id}</text>
                </motion.g>
              )
            })}
          </svg>
        )}
      </div>
      {!loading && !empty && (
        <div className={m.info}>
          {active ? (
            <ul className={m.chips} aria-label={`Connected to ${active}`}>
              {near.map((id) => <li key={id}><button type="button" className={m.chip} style={{ '--series': seriesColor(nodes.find((n) => n.id === id)?.group ?? 0) } as CSSProperties} onPointerDown={(e) => e.preventDefault()} onClick={() => { setSelected(id); setFocus('') }}>{id}</button></li>)}
            </ul>
          ) : <span className={s.muted}>{nodes.length} services, {links.length} connections</span>}
          {moved && <Button size="sm" variant="ghost" onClick={() => { setPos(layout()); setMoved(false) }}>Reset layout</Button>}
        </div>
      )}
      <span className={s.srTable} role="status">{active ? `${active}: connected to ${near.join(', ')}` : ''}</span>
      <DataTable caption={title} head={['Node', 'Connected to']} rows={nodes.map((n) => [n.id, neighbours(n.id).join(', ')])} />
    </figure>
  )
}

export { NetworkGraphDemo } from './network-graph-demo'
