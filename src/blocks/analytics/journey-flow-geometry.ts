/** Sample data and geometry for the journey flow Sankey. All numbers are made up for the demo. */
export type NodeId = 'visited' | 'signed' | 'bounced' | 'onboarded' | 'dropped' | 'activated' | 'stalled' | 'paid' | 'free'
export type Tone = 'main' | 'drop' | 'paid' | 'free'
/** Primary counts per channel: visited, signed up, onboarded, activated, paid. Everything else is derived. */
export type Vec = [number, number, number, number, number]

export interface NodeDef { id: NodeId; name: string; stage: number; tone: Tone; value: (v: Vec) => number }
export interface LinkDef { from: NodeId; to: NodeId; value: (v: Vec) => number }

export const stages = ['Visit', 'Account', 'Setup', 'First week', 'Plan']
export const nodeDefs: NodeDef[] = [
  { id: 'visited', name: 'Visited', stage: 0, tone: 'main', value: (v) => v[0] },
  { id: 'signed', name: 'Signed up', stage: 1, tone: 'main', value: (v) => v[1] },
  { id: 'bounced', name: 'Bounced', stage: 1, tone: 'drop', value: (v) => v[0] - v[1] },
  { id: 'onboarded', name: 'Onboarded', stage: 2, tone: 'main', value: (v) => v[2] },
  { id: 'dropped', name: 'Dropped', stage: 2, tone: 'drop', value: (v) => v[1] - v[2] },
  { id: 'activated', name: 'Activated', stage: 3, tone: 'main', value: (v) => v[3] },
  { id: 'stalled', name: 'Stalled', stage: 3, tone: 'drop', value: (v) => v[2] - v[3] },
  { id: 'paid', name: 'Paid', stage: 4, tone: 'paid', value: (v) => v[4] },
  { id: 'free', name: 'Free', stage: 4, tone: 'free', value: (v) => v[2] - v[4] },
]
export const linkDefs: LinkDef[] = [
  { from: 'visited', to: 'signed', value: (v) => v[1] },
  { from: 'visited', to: 'bounced', value: (v) => v[0] - v[1] },
  { from: 'signed', to: 'onboarded', value: (v) => v[2] },
  { from: 'signed', to: 'dropped', value: (v) => v[1] - v[2] },
  { from: 'onboarded', to: 'activated', value: (v) => v[3] },
  { from: 'onboarded', to: 'stalled', value: (v) => v[2] - v[3] },
  { from: 'activated', to: 'paid', value: (v) => v[4] },
  { from: 'activated', to: 'free', value: (v) => v[3] - v[4] },
  { from: 'stalled', to: 'free', value: (v) => v[2] - v[3] },
]

export const channels: Array<{ id: string; label: string; vec: Vec }> = [
  { id: 'all', label: 'All users', vec: [16965, 5275, 3952, 2525, 1020] },
  { id: 'organic', label: 'Organic', vec: [7420, 2968, 2330, 1560, 690] },
  { id: 'ads', label: 'Paid ads', vec: [6150, 1476, 1050, 590, 160] },
  { id: 'referral', label: 'Referral', vec: [3395, 831, 572, 375, 170] },
]

export const nodeIndex = (id: NodeId) => nodeDefs.findIndex((n) => n.id === id)
export const nodeName = (id: NodeId) => nodeDefs[nodeIndex(id)].name

export const lerpVec = (a: Vec, b: Vec, t: number): Vec => a.map((x, i) => x + (b[i] - x) * t) as Vec

// Layout constants, in pixels of the SVG.
export const TOP = 36
export const PLOT = 300
export const AXIS = 32
export const HEIGHT = TOP + PLOT + AXIS
export const GAP = 40
export const BAR = 10
export const PAD_X = 2

export interface NodeGeo { id: NodeId; x: number; y: number; h: number }
export interface LinkGeo { d: string; x: number; y: number }
export interface Geo { nodes: NodeGeo[]; links: LinkGeo[]; columns: number[] }

/** Positions of every bar and ribbon for the given counts and chart width. */
export function geometry(v: Vec, width: number): Geo {
  const scale = (PLOT - GAP) / Math.max(1, v[0])
  const usable = Math.max(1, width - PAD_X * 2 - BAR)
  const columns = stages.map((_, k) => PAD_X + (k * usable) / (stages.length - 1))
  const tops = new Map<number, number>()
  const nodes: NodeGeo[] = nodeDefs.map((n) => {
    const y = tops.get(n.stage) ?? TOP
    const h = Math.max(1.5, n.value(v) * scale)
    tops.set(n.stage, y + h + GAP)
    return { id: n.id, x: columns[n.stage], y, h }
  })
  const outUsed = new Map<NodeId, number>()
  const inUsed = new Map<NodeId, number>()
  const links: LinkGeo[] = linkDefs.map((l) => {
    const a = nodes[nodeIndex(l.from)]
    const b = nodes[nodeIndex(l.to)]
    const t = Math.max(0.75, l.value(v) * scale)
    const oy = a.y + (outUsed.get(l.from) ?? 0)
    const iy = b.y + (inUsed.get(l.to) ?? 0)
    outUsed.set(l.from, (outUsed.get(l.from) ?? 0) + t)
    inUsed.set(l.to, (inUsed.get(l.to) ?? 0) + t)
    const x0 = a.x + BAR
    const x1 = b.x
    const xm = (x0 + x1) / 2
    const d = `M${x0.toFixed(2)} ${oy.toFixed(2)}C${xm.toFixed(2)} ${oy.toFixed(2)} ${xm.toFixed(2)} ${iy.toFixed(2)} ${x1.toFixed(2)} ${iy.toFixed(2)}L${x1.toFixed(2)} ${(iy + t).toFixed(2)}C${xm.toFixed(2)} ${(iy + t).toFixed(2)} ${xm.toFixed(2)} ${(oy + t).toFixed(2)} ${x0.toFixed(2)} ${(oy + t).toFixed(2)}Z`
    return { d, x: xm, y: (oy + iy + t) / 2 }
  })
  return { nodes, links, columns }
}

function collect(start: NodeId, dir: 'up' | 'down', nodes: Set<NodeId>, links: Set<number>) {
  linkDefs.forEach((l, i) => {
    const next = dir === 'down' ? (l.from === start ? l.to : null) : l.to === start ? l.from : null
    if (!next) return
    links.add(i)
    nodes.add(next)
    collect(next, dir, nodes, links)
  })
}

/** Nodes and links on every path that runs through the given nodes (upstream and downstream). */
export function trace(through: NodeId[]): { nodes: Set<NodeId>; links: Set<number> } {
  const nodes = new Set<NodeId>(through)
  const links = new Set<number>()
  through.forEach((n) => { collect(n, 'up', nodes, links); collect(n, 'down', nodes, links) })
  return { nodes, links }
}

/** Nodes and links a single ribbon belongs to: itself, everything upstream of its source and downstream of its target. */
export function traceLink(index: number): { nodes: Set<NodeId>; links: Set<number> } {
  const l = linkDefs[index]
  const nodes = new Set<NodeId>([l.from, l.to])
  const links = new Set<number>([index])
  collect(l.from, 'up', nodes, links)
  collect(l.to, 'down', nodes, links)
  return { nodes, links }
}
