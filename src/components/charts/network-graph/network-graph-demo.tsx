'use client'
import type { CSSProperties } from 'react'
import { Waypoints } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { NetworkGraph, type GraphNode } from './network-graph'
import d from './network-graph-demo.module.css'

/* The night-operations service map. Colour is the layer: edge teal, core violet, data amber, workers blue. */
const nodes: GraphNode[] = [
  { id: 'Gateway', group: 0, x: 200, y: 116 },
  { id: 'Auth', group: 0, x: 92, y: 46 },
  { id: 'Orders', group: 1, x: 306, y: 46 },
  { id: 'Search', group: 1, x: 88, y: 138 },
  { id: 'Billing', group: 1, x: 318, y: 132 },
  { id: 'Database', group: 2, x: 196, y: 212 },
  { id: 'Queue', group: 3, x: 322, y: 208 },
  { id: 'Notify', group: 3, x: 74, y: 210 },
]
const links: [string, string][] = [
  ['Gateway', 'Auth'], ['Gateway', 'Orders'], ['Gateway', 'Search'],
  ['Orders', 'Billing'], ['Orders', 'Database'], ['Search', 'Database'], ['Auth', 'Database'],
  ['Billing', 'Queue'], ['Queue', 'Notify'],
]
const layers = [
  { name: 'Edge', color: 'var(--series-1)' },
  { name: 'Core', color: 'var(--series-2)' },
  { name: 'Data', color: 'var(--series-3)' },
  { name: 'Workers', color: 'var(--series-4)' },
]

/** The reference state: a service map in an operations panel. Nodes drag, neighbours trace, and arrow keys nudge the focused node. */
export function NetworkGraphDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Service map">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Service map</span>
            <span className={d.sub}>Production estate, night operations</span>
          </div>
          <span className={d.headMeta}><Waypoints size={iconSize.sm} aria-hidden="true" />8 services, 9 links</span>
        </header>
        <div className={d.body}>
          <NetworkGraph nodes={nodes} links={links} title="Service dependencies" />
        </div>
        <footer className={d.foot}>
          <span className={d.keys}>
            {layers.map((l) => <span key={l.name} className={d.key} style={{ '--series': l.color } as CSSProperties}><span className={d.swatch} aria-hidden="true" />{l.name}</span>)}
          </span>
          <span data-push="">Drag a node to rearrange the map</span>
        </footer>
      </section>
      <p className={d.muted}>Sample topology. Dragging, tracing and keyboard nudging are real.</p>
    </div>
  )
}
