'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { chartStyles as s, DataTable, useWidth } from '../core/chart'
import { seriesColor } from '../core/scale'

export type Flow = { from: string; to: string; value: number }
const sample: Flow[] = [{ from: 'Search', to: 'Signup', value: 40 }, { from: 'Ads', to: 'Signup', value: 25 }, { from: 'Ads', to: 'Bounce', value: 20 }, { from: 'Signup', to: 'Paid', value: 28 }, { from: 'Signup', to: 'Free', value: 37 }]

export function layoutSankey(flows: Flow[], width: number, height: number) {
  const names = [...new Set(flows.flatMap((f) => [f.from, f.to]))]
  const depth = new Map(names.map((n) => [n, 0]))
  for (let pass = 0; pass < names.length; pass++) for (const f of flows) depth.set(f.to, Math.max(depth.get(f.to)!, depth.get(f.from)! + 1))
  const columns = Math.max(...depth.values()) + 1
  const total = (n: string) => Math.max(flows.filter((f) => f.to === n).reduce((a, f) => a + f.value, 0), flows.filter((f) => f.from === n).reduce((a, f) => a + f.value, 0))
  const perColumn = Array.from({ length: columns }, (_, c) => names.filter((n) => depth.get(n) === c))
  const gap = 12
  const scale = Math.min(...perColumn.map((col) => (height - gap * (col.length - 1)) / col.reduce((a, n) => a + total(n), 0)))
  const nodes = perColumn.flatMap((col, c) => {
    let y = 0
    return col.map((name) => { const node = { name, x: (c * (width - 12)) / Math.max(1, columns - 1), y, h: total(name) * scale, value: total(name) }; y += node.h + gap; return node })
  })
  const node = (n: string) => nodes.find((x) => x.name === n)!
  const out: Record<string, number> = {}, into: Record<string, number> = {}
  const links = flows.map((f) => {
    const a = node(f.from), b = node(f.to), h = f.value * scale
    const y0 = a.y + (out[f.from] ?? 0) + h / 2, y1 = b.y + (into[f.to] ?? 0) + h / 2
    out[f.from] = (out[f.from] ?? 0) + h; into[f.to] = (into[f.to] ?? 0) + h
    const x0 = a.x + 12, x1 = b.x, mid = (x0 + x1) / 2
    return { ...f, width: h, d: `M${x0},${y0}C${mid},${y0} ${mid},${y1} ${x1},${y1}` }
  })
  return { nodes, links }
}

/** Flow between stages; hover or focus a node to trace its share. */
export function SankeyChart({ flows = sample, height = 240, title = 'Visitor journey' }: { flows?: Flow[]; height?: number; title?: string }) {
  const [ref, width] = useWidth()
  const [focus, setFocus] = useState('')
  const { nodes, links } = layoutSankey(flows, width, height)
  return (
    <figure className={s.figure}>
      <div ref={ref} className={s.plot}>
        <svg className={s.svg} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={title}>
          {links.map((l, i) => <motion.path key={`${l.from}-${l.to}`} fill="none" stroke={seriesColor(i)} initial={{ d: l.d, strokeWidth: l.width, pathLength: 0 }} animate={{ d: l.d, strokeWidth: l.width, pathLength: 1, strokeOpacity: !focus ? 0.3 : l.from === focus || l.to === focus ? 0.65 : 0.08 }} transition={transitions.chart} />)}
          {nodes.map((n) => (
            <g key={n.name} tabIndex={0} role="img" aria-label={`${n.name}: ${n.value}`} onPointerEnter={() => setFocus(n.name)} onPointerLeave={() => setFocus('')} onFocus={() => setFocus(n.name)} onBlur={() => setFocus('')}>
              <motion.rect width="12" rx="3" fill="var(--foreground)" initial={false} animate={{ x: n.x, y: n.y, height: n.h }} transition={transitions.chart} />
              <text className={s.label} x={n.x > width / 2 ? n.x - 6 : n.x + 18} y={n.y + n.h / 2} dy="0.32em" textAnchor={n.x > width / 2 ? 'end' : 'start'}>{n.name} {n.value}</text>
            </g>
          ))}
        </svg>
      </div>
      <DataTable caption={title} head={['From', 'To', 'Value']} rows={flows.map((f) => [f.from, f.to, f.value])} />
    </figure>
  )
}
