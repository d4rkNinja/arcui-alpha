'use client'
import { motion } from 'motion/react'
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { clamp } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { ChartFrame, ChartState, chartStyles as s, DataTable, Legend, useHidden, useWidth } from '../core/chart'
import { polar, seriesColor } from '../core/scale'
import { ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import m from './network-graph.module.css'

export type GraphNode = { id: string; group: number; x?: number; y?: number; /** Traffic through the node. The first node leads the headline. */ value?: number }

export interface NetworkGraphProps {
  /** Nodes. `x` and `y` place them on a 400 by 260 board; left out, they sit around the first node. */
  nodes?: GraphNode[]
  /** Connections from caller to callee. The optional third value is the traffic on that connection and sets its thickness. */
  links?: [string, string, number?][]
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
const linkSample: [string, string, number][] = [['Gateway', 'Auth', 610], ['Gateway', 'Orders', 420], ['Gateway', 'Search', 380], ['Orders', 'Billing', 160], ['Orders', 'Database', 520], ['Search', 'Database', 360], ['Auth', 'Database', 600], ['Billing', 'Queue', 150], ['Search', 'Mailer', 90]]
const groupSample = ['Edge', 'Core', 'Data', 'Workers']

/** A draggable node-link graph under a headline. Thicker connections carry more traffic. Focusing a node traces its neighbours, shows which way requests flow and reads each connection; arrow keys nudge it. */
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
  const neighbours = (id: string) => links.filter(([a, b]) => a === id || b === id).map(([a, b]) => (a === id ? b : a))
  const busiest = Math.max(0, ...links.map((l) => l[2] ?? 0))
  // Width follows the square root, so a quiet connection stays visible beside a busy one.
  const weight = (v?: number) => (v === undefined || !busiest ? 1.5 : 1 + 6 * Math.sqrt(v / busiest))
  const read = (v: number) => v.toLocaleString('en-US')
  const near = active ? neighbours(active) : []
  // More nodes than the board can name without stacking them: draw dots, and name the one being read.
  const dense = nodes.length > Math.max(12, (width * height) / 9000)
  const sizeOf = (id: string) => {
    const v = nodes.find((n) => n.id === id)?.value
    return Math.max(id.length * 7.4 + 36, v === undefined ? 0 : read(v).length * 7 + 36)
  }
  const at = (id: string): [number, number] => {
    const p = pos[id] ?? [0.5, 0.5]
    const half = dense ? 12 : sizeOf(id) / 2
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
    <ChartFrame shape="graph">
    <figure className={`${s.figure} ${m.figure}`} aria-busy={loading || undefined}>
      <ChartHeadline loading={loading} empty={empty} value={value} unit={hasValues ? unit : undefined} change={!active && hasValues && previous ? percentChange(value, previous) : null} caption={caption} />
      {groups && !empty && <Legend items={groups.map((name, i) => ({ name, color: seriesColor(i) }))} hidden={hidden} onToggle={toggle} />}
      <div ref={ref} className={s.plot}>
        {loading ? <ChartState state="loading" height={height} shape="graph" /> : empty ? <ChartState state="empty" height={height} message={emptyLabel} /> : (
          <svg viewBox={`0 0 ${width} ${height}`} height={height} className={m.svg} role="group" aria-label={title} onPointerMove={move} onPointerUp={() => (dragging.current = '')} onPointerCancel={() => (dragging.current = '')} onPointerLeave={() => (dragging.current = '')}>
            {links.map(([a, b, v]) => {
              const on = !!active && (a === active || b === active)
              const [x1, y1] = at(a)
              const [x2, y2] = at(b)
              const ends = { x1, y1, x2, y2 }
              return (
                <motion.g key={a + b} initial={false} animate={{ opacity: gone(a) || gone(b) ? 0.12 : !active || on ? 1 : 0.3 }} transition={travel}>
                  <motion.line className={m.link} data-on={on || undefined} style={{ strokeWidth: weight(v) }} initial={ends} animate={ends} transition={travel} />
                  {/* Dashes run from caller to callee, only on the connections being read. */}
                  {on && <motion.line className={m.flow} initial={ends} animate={ends} transition={travel} />}
                </motion.g>
              )
            })}
            {nodes.map((n) => {
              const [x, y] = at(n.id)
              const w = sizeOf(n.id)
              return (
                <motion.g key={n.id} className={m.node} data-on={active === n.id || undefined} data-near={near.includes(n.id) || undefined} tabIndex={gone(n.id) ? -1 : 0} role="button" aria-pressed={selected === n.id} aria-disabled={gone(n.id) || undefined}
                  aria-label={`${n.id}, ${n.value !== undefined ? `${n.value.toLocaleString('en-US')} ${unit}, ` : ''}${neighbours(n.id).length} ${neighbours(n.id).length === 1 ? 'connection' : 'connections'}`}
                  initial={false} animate={{ x, y, opacity: gone(n.id) ? 0.24 : !active || n.id === active || near.includes(n.id) ? 1 : 0.4 }} transition={travel}
                  onFocus={() => setFocus(n.id)} onBlur={() => setFocus('')} onPointerEnter={() => !dragging.current && setFocus(n.id)} onPointerLeave={() => !dragging.current && setFocus('')}
                  onPointerDown={() => { dragging.current = n.id; travelled.current = false }} onClick={() => { if (!travelled.current) setSelected((v) => (v === n.id ? '' : n.id)) }} onKeyDown={key(n.id)}>
                  {dense && n.id !== active ? (
                    <>
                      <circle className={m.pill} r="11" />
                      <circle r="4" fill={seriesColor(n.group)} />
                    </>
                  ) : (
                    <>
                      <rect className={m.pill} x={-w / 2} y="-22" width={w} height="44" rx="12" />
                      <circle r="4" cx={-w / 2 + 14} cy={n.value === undefined ? 0 : -8} fill={seriesColor(n.group)} />
                      <text className={m.label} x={-w / 2 + 24} y={n.value === undefined ? 0 : -8} dy="0.35em">{n.id}</text>
                      {' '}
                      {n.value !== undefined && <text className={m.amount} x={-w / 2 + 24} y="9" dy="0.35em">{read(n.value)}</text>}
                    </>
                  )}
                </motion.g>
              )
            })}
            {/* What each traced connection carries, drawn last so no line crosses a figure. */}
            {links.map(([a, b, v]) => {
              if (v === undefined || !active || (a !== active && b !== active) || gone(a) || gone(b)) return null
              const [x1, y1] = at(a)
              const [x2, y2] = at(b)
              return <text key={a + b} className={m.carried} x={(x1 + x2) / 2} y={(y1 + y2) / 2} dy="0.35em" textAnchor="middle" aria-hidden="true">{read(v)}</text>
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
          ) : <span className={s.muted}>{nodes.length} {nodes.length === 1 ? 'service' : 'services'}, {links.length} {links.length === 1 ? 'connection' : 'connections'}</span>}
          {moved && <Button size="sm" variant="ghost" onClick={() => { setPos(layout()); setMoved(false) }}>Reset layout</Button>}
        </div>
      )}
      <span className={s.srTable} role="status">{active ? `${active}: connected to ${near.join(', ')}` : ''}</span>
      <DataTable caption={title} head={['Node', 'Connections']} rows={nodes.map((n) => [n.id, links.filter(([a, b]) => a === n.id || b === n.id).map(([a, b, v]) => `${a === n.id ? `to ${b}` : `from ${a}`}${v === undefined ? '' : ` ${read(v)} ${unit}`}`).join(', ')])} />
    </figure>
    </ChartFrame>
  )
}

export { NetworkGraphDemo } from './network-graph-demo'
