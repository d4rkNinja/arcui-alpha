'use client'
import { Ellipsis } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { iconSize, duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartState, chartStyles, DataTable, useWidth } from '../core/chart'
import { seriesColor } from '../core/scale'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import s from './sankey-chart.module.css'

export type Flow = { from: string; to: string; value: number }

/** Breaks a label on spaces into lines of at most `chars` characters, three at most. */
function wrapLabel(label: string, chars: number) {
  const lines: string[] = []
  for (const word of label.split(' ')) {
    const last = lines[lines.length - 1]
    if (last !== undefined && last.length + word.length + 1 <= chars) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines.slice(0, 3).map((line) => (line.length > chars ? `${line.slice(0, Math.max(1, chars - 1))}…` : line))
}

export function layoutSankey(flows: Flow[], width: number, height: number) {
  const names = [...new Set(flows.flatMap((f) => [f.from, f.to]))]
  const depth = new Map(names.map((n) => [n, 0]))
  for (let pass = 0; pass < names.length; pass++) for (const f of flows) depth.set(f.to, Math.max(depth.get(f.to)!, depth.get(f.from)! + 1))
  const columns = Math.max(...depth.values()) + 1
  const total = (n: string) => Math.max(flows.filter((f) => f.to === n).reduce((a, f) => a + f.value, 0), flows.filter((f) => f.from === n).reduce((a, f) => a + f.value, 0))
  const perColumn = Array.from({ length: columns }, (_, c) => names.filter((n) => depth.get(n) === c))
  const gap = Math.min(12, (height * 0.3) / Math.max(1, Math.max(...perColumn.map((col) => col.length)) - 1))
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

export type SankeyNode = { id: string; label: string; column?: number }
export type SankeyLink = { source: string; target: string; value: number }
export type SankeyDataset = { id: string; label: string; links: SankeyLink[] }

const sampleNodes: SankeyNode[] = [
  { id: 'email', label: 'Email' },
  { id: 'chat', label: 'Chat' },
  { id: 'form', label: 'Web form' },
  { id: 'docs', label: 'Docs reply' },
  { id: 'agent', label: 'Agent' },
  { id: 'engineer', label: 'Engineer' },
  { id: 'solved', label: 'Solved' },
  { id: 'reopened', label: 'Reopened' },
  { id: 'open', label: 'Open' },
]
const september: SankeyLink[] = [
  { source: 'email', target: 'docs', value: 380 },
  { source: 'email', target: 'agent', value: 920 },
  { source: 'email', target: 'engineer', value: 190 },
  { source: 'chat', target: 'docs', value: 640 },
  { source: 'chat', target: 'agent', value: 520 },
  { source: 'chat', target: 'engineer', value: 80 },
  { source: 'form', target: 'docs', value: 150 },
  { source: 'form', target: 'agent', value: 330 },
  { source: 'form', target: 'engineer', value: 210 },
  { source: 'docs', target: 'solved', value: 990 },
  { source: 'docs', target: 'reopened', value: 180 },
  { source: 'agent', target: 'solved', value: 1390 },
  { source: 'agent', target: 'reopened', value: 210 },
  { source: 'agent', target: 'open', value: 170 },
  { source: 'engineer', target: 'solved', value: 300 },
  { source: 'engineer', target: 'reopened', value: 60 },
  { source: 'engineer', target: 'open', value: 120 },
]
/* The same flows a month earlier, each stage adding up like September's. */
const augustValues = [330, 880, 180, 560, 510, 80, 140, 320, 210, 860, 170, 1330, 220, 160, 290, 60, 120]
const august: SankeyLink[] = september.map((l, i) => ({ ...l, value: augustValues[i] ?? l.value }))
const sampleDatasets: SankeyDataset[] = [
  { id: 'aug', label: 'August', links: august },
  { id: 'sep', label: 'September', links: september },
]
const NODE = 10
const GAP = 14
const GLIDE = (duration.considered * 1000) / 3
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const number = (v: number) => v.toLocaleString('en-US')
const percent = (v: number) => `${Math.round(v * 100)}%`

type ANode = SankeyNode & { c: number; main: number; pos: number; len: number; value: number; root: number }
type ALink = SankeyLink & { a: number; b: number; sPos: number; tPos: number; w: number }
type Arranged = { nodes: ANode[]; links: ALink[]; cols: number; spacing: number }
type Focus = { kind: 'node' | 'link'; i: number }

/** Centres for labels of the given widths, as close to their wanted spot as they can sit without touching. */
export function spread(wanted: number[], widths: number[], span: number, gap = 8) {
  const at = wanted.map((v, i) => clamp(v, widths[i]! / 2, span - widths[i]! / 2))
  for (let i = at.length - 2; i >= 0; i--) at[i] = Math.min(at[i]!, at[i + 1]! - (widths[i]! + widths[i + 1]!) / 2 - gap)
  for (let i = 0; i < at.length; i++) at[i] = Math.max(at[i]!, i ? at[i - 1]! + (widths[i]! + widths[i - 1]!) / 2 + gap : widths[i]! / 2)
  return at
}

function arrange(nodes: SankeyNode[], links: SankeyLink[], W: number, H: number, vertical: boolean, gutter: number): Arranged {
  const idx = new Map(nodes.map((n, i) => [n.id, i]))
  const valid = links.filter((l) => l.value > 0 && l.source !== l.target && idx.has(l.source) && idx.has(l.target))
  const col = nodes.map((n) => n.column ?? 0)
  for (let pass = 0; pass < nodes.length; pass++)
    for (const l of valid) {
      const a = idx.get(l.source)!
      const b = idx.get(l.target)!
      if (nodes[b].column === undefined) col[b] = Math.max(col[b], col[a] + 1)
    }
  const inn = nodes.map(() => 0)
  const out = nodes.map(() => 0)
  for (const l of valid) {
    out[idx.get(l.source)!] += l.value
    inn[idx.get(l.target)!] += l.value
  }
  const value = nodes.map((_, i) => Math.max(inn[i], out[i]))
  const cols = Math.max(0, ...col) + 1
  const members = Array.from({ length: cols }, (_, c) => nodes.map((_, i) => i).filter((i) => col[i] === c && value[i] > 0))
  const cross = vertical ? W : H
  // A crowded column narrows its gaps, so the gaps never take the whole plot and leave the flows no width.
  const gapOf = (count: number) => Math.min(GAP, (cross * 0.3) / Math.max(1, count - 1))
  const k = Math.min(...members.filter((m) => m.length).map((m) => (cross - gapOf(m.length) * (m.length - 1)) / m.reduce((sum, i) => sum + value[i], 0)))
  const room = vertical ? 44 : 0
  const spacing = cols > 1 ? ((vertical ? H : W - gutter) - NODE - room) / (cols - 1) : 0
  const placed: ANode[] = nodes.map((n, i) => ({ ...n, c: col[i], main: col[i] * spacing, pos: 0, len: value[i] * (Number.isFinite(k) ? k : 0), value: value[i], root: -1 }))
  for (const m of members) {
    const gap = gapOf(m.length)
    const used = m.reduce((sum, i) => sum + placed[i].len, 0) + gap * Math.max(0, m.length - 1)
    let at = vertical ? (cross - used) / 2 : cross - used
    for (const i of m) {
      placed[i].pos = at
      at += placed[i].len + gap
    }
  }
  const roots = placed.filter((n) => n.c === 0 && n.value > 0)
  roots.forEach((n, r) => (n.root = r))
  const outAt = nodes.map(() => 0)
  const inAt = nodes.map(() => 0)
  const sorted = valid.map((l, i) => ({ l, i, a: idx.get(l.source)!, b: idx.get(l.target)! }))
  const slotsOut = [...sorted].sort((x, y) => x.b - y.b)
  const slotsIn = [...sorted].sort((x, y) => x.a - y.a)
  const sPos = new Map<number, number>()
  const tPos = new Map<number, number>()
  for (const { l, i, a } of slotsOut) {
    sPos.set(i, placed[a].pos + outAt[a])
    outAt[a] += l.value * (Number.isFinite(k) ? k : 0)
  }
  for (const { l, i, b } of slotsIn) {
    tPos.set(i, placed[b].pos + inAt[b])
    inAt[b] += l.value * (Number.isFinite(k) ? k : 0)
  }
  const arrangedLinks: ALink[] = sorted.map(({ l, i, a, b }) => ({ ...l, a, b, sPos: sPos.get(i) ?? 0, tPos: tPos.get(i) ?? 0, w: l.value * (Number.isFinite(k) ? k : 0) }))
  // The dominant source of each node, by pushing flow forward.
  const contrib = placed.map((n) => (n.root >= 0 ? new Map<number, number>([[n.root, n.value]]) : new Map<number, number>()))
  for (let c = 0; c < cols; c++)
    for (const l of arrangedLinks.filter((x) => placed[x.a].c === c)) {
      const share = out[l.a] > 0 ? l.value / out[l.a] : 0
      for (const [r, v] of contrib[l.a]) contrib[l.b].set(r, (contrib[l.b].get(r) ?? 0) + v * share)
    }
  placed.forEach((n, i) => {
    if (n.root >= 0) return
    let best = -1
    let top = 0
    for (const [r, v] of contrib[i]) if (v > top) [best, top] = [r, v]
    n.root = best
  })
  return { nodes: placed, links: arrangedLinks, cols, spacing }
}

/** Fraction of each link's flow that passes through the focus, assuming each node mixes what reaches it. */
function trace(arr: Arranged, hot: Focus | null): number[] {
  const { nodes, links } = arr
  if (!hot) return links.map(() => 0)
  const out = nodes.map((_, i) => links.filter((l) => l.a === i).reduce((sum, l) => sum + l.value, 0))
  const inn = nodes.map((_, i) => links.filter((l) => l.b === i).reduce((sum, l) => sum + l.value, 0))
  const p = new Map<number, number>()
  const q = new Map<number, number>()
  let pStart: number
  let qStart: number
  if (hot.kind === 'node') {
    p.set(hot.i, 1)
    q.set(hot.i, 1)
    pStart = qStart = nodes[hot.i].c
  } else {
    const l = links[hot.i]
    p.set(l.a, out[l.a] > 0 ? l.value / out[l.a] : 0)
    q.set(l.b, inn[l.b] > 0 ? l.value / inn[l.b] : 0)
    pStart = nodes[l.a].c
    qStart = nodes[l.b].c
  }
  for (let c = pStart - 1; c >= 0; c--)
    nodes.forEach((n, i) => {
      if (n.c !== c || !out[i]) return
      p.set(i, links.filter((l) => l.a === i).reduce((sum, l) => sum + l.value * (p.get(l.b) ?? 0), 0) / out[i])
    })
  const maxC = Math.max(...nodes.map((n) => n.c))
  for (let c = qStart + 1; c <= maxC; c++)
    nodes.forEach((n, i) => {
      if (n.c !== c || !inn[i]) return
      q.set(i, links.filter((l) => l.b === i).reduce((sum, l) => sum + l.value * (q.get(l.a) ?? 0), 0) / inn[i])
    })
  return links.map((l, i) => {
    if (hot.kind === 'link' && hot.i === i) return 1
    const downstream = nodes[l.a].c >= qStart && q.has(l.a)
    if (downstream) return q.get(l.a) ?? 0
    return p.get(l.b) ?? 0
  })
}

function useGlide(target: number[], instant: boolean, initial: number[]) {
  const [value, setValue] = useState(initial)
  useEffect(() => {
    if (instant) {
      setValue(target)
      return
    }
    let raf = 0
    let prev = performance.now()
    let current = value
    const tick = (now: number) => {
      const dt = Math.min(now - prev, 64)
      prev = now
      const k = 1 - Math.exp(-dt / GLIDE)
      let done = true
      const next = target.map((x, i) => {
        const y = current[i] ?? x
        const d = x - y
        if (Math.abs(d) > 0.01) done = false
        return y + d * k
      })
      current = done ? target : next
      setValue(current)
      if (!done) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, instant])
  return value
}

export type SankeyChartProps = {
  /** Nodes in the order they stack within each column. Columns default to each node's distance from a source. */
  nodes?: SankeyNode[]
  /** Flows between node ids. A node's value is the larger of what flows in and out. Ignored when datasets are given. */
  links?: SankeyLink[]
  /** Periods to switch between, oldest first, all drawn with the same nodes. The one before the shown period gives the change. */
  datasets?: SankeyDataset[]
  /** Card title. Also names the chart for assistive technology. */
  label?: string
  /** One quiet line under the title. */
  detail?: string
  /** Stage names printed over each column. Hidden when a name would not fit and in the upright layout. */
  columns?: string[]
  /** Unit after values in the table and announcements, such as "players". */
  unit?: string
  /** What the first column adds up to, used in the caption and in shares such as "21% of tickets". */
  totalLabel?: string
  /** Formats node values, the headline and the table. */
  formatValue?: (value: number) => string
  /** Plot height in pixels. The upright layout below 420px wide uses at least 440. */
  height?: number
  /** Controlled particles along the ribbons. */
  particles?: boolean
  /** Initial particles state when uncontrolled. */
  defaultParticles?: boolean
  /** Called when the built-in toggle is pressed. */
  onParticlesChange?: (on: boolean) => void
  /** Shows the moving dots toggle under the plot. */
  particleToggle?: boolean
  /** Controlled dataset id. */
  period?: string
  /** Initial dataset id when uncontrolled. */
  defaultPeriod?: string
  /** Called when the dataset changes. */
  onPeriodChange?: (id: string) => void
  /** Shown when there are no positive links. */
  emptyLabel?: string
  /** Extra class on the card. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

/** Flows between stages as ribbons with drifting particles. Point at or focus any block or ribbon to pour its share through every stage, and the headline reads it. */
export function SankeyChart({
  nodes = sampleNodes,
  links,
  datasets = links ? [{ id: 'main', label: '', links }] : sampleDatasets,
  label = 'Support ticket flow',
  detail = nodes === sampleNodes ? 'From channel to outcome' : undefined,
  columns = nodes === sampleNodes ? ['Channel', 'First reply', 'Outcome'] : undefined,
  unit = '',
  totalLabel = nodes === sampleNodes ? 'tickets' : 'the total',
  formatValue = number,
  height = 320,
  particles: particlesProp,
  defaultParticles = true,
  onParticlesChange,
  particleToggle = true,
  period: periodProp,
  defaultPeriod = datasets[datasets.length - 1]?.id,
  onPeriodChange,
  emptyLabel = 'Nothing has flowed yet',
  className, loading = false,
}: SankeyChartProps) {
  const reduced = useReducedMotion()
  const hintId = useId()
  const [ref, width] = useWidth(600)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [innerPeriod, setInnerPeriod] = useState(defaultPeriod)
  const [innerParticles, setInnerParticles] = useState(defaultParticles)
  const [hover, setHover] = useState<Focus | null>(null)
  const [pinned, setPinned] = useState<Focus | null>(null)
  const [kb, setKb] = useState<number | null>(null)
  const [inView, setInView] = useState(false)

  const index = Math.max(0, datasets.findIndex((d) => d.id === (periodProp ?? innerPeriod)))
  const dataset = datasets[index]
  const before = datasets[index - 1]
  const vertical = width < 420
  const H = vertical ? Math.max(440, height) : height
  const W = Math.max(width, 200)
  const gutter = vertical ? 0 : 96
  const arr = useMemo(() => arrange(nodes, dataset?.links ?? [], W, H, vertical, gutter), [nodes, dataset, W, H, vertical, gutter])
  const previous = useMemo(() => (before ? arrange(nodes, before.links, W, H, vertical, gutter) : null), [nodes, before, W, H, vertical, gutter])
  const empty = arr.links.length === 0
  const hot: Focus | null = hover ?? pinned ?? (kb !== null ? { kind: 'node' as const, i: kb } : null)
  const fractions = useMemo(() => trace(arr, hot), [arr, hot?.kind, hot?.i]) // eslint-disable-line react-hooks/exhaustive-deps

  const nn = arr.nodes.length
  const target = useMemo(() => [...arr.nodes.flatMap((n) => [n.pos, n.len]), ...arr.links.flatMap((l, i) => [l.sPos, l.tPos, l.w, fractions[i] ?? 0])], [arr, fractions])
  const initial = useMemo(() => (reduced ? target : [...arr.nodes.flatMap((n) => [n.pos + n.len / 2, 0]), ...arr.links.flatMap((l) => [l.sPos + l.w / 2, l.tPos + l.w / 2, 0, 0])]), []) // eslint-disable-line react-hooks/exhaustive-deps
  const vec = useGlide(target, reduced, initial)

  const particlesOn = particlesProp ?? innerParticles
  const showParticles = particlesOn && !reduced && !empty
  const geo = useRef({ arr, vec, vertical, nn })
  useEffect(() => {
    geo.current = { arr, vec, vertical, nn }
  })

  useEffect(() => {
    const node = ref.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(([e]) => e && setInView(e.isIntersecting), { threshold: 0.1 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [ref])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !showParticles || !inView) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    const rand = seeded(7)
    const dots = Array.from({ length: 400 }, () => ({ t: rand(), o: rand() - 0.5 }))
    let color = getComputedStyle(canvas).color
    let raf = 0
    let prev = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const dt = Math.min(now - prev, 64) / 1000
      prev = now
      if (frame++ % 90 === 0) color = getComputedStyle(canvas).color
      const g = geo.current
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      ctx.fillStyle = color
      ctx.globalAlpha = 0.5
      let d = 0
      g.arr.links.forEach((l, i) => {
        const o = 2 * g.nn + i * 4
        const [sPos, tPos, w] = [g.vec[o] ?? 0, g.vec[o + 1] ?? 0, g.vec[o + 2] ?? 0]
        if (w < 0.5) return
        const m0 = g.arr.nodes[l.a].main + NODE
        const m1 = g.arr.nodes[l.b].main
        const len = Math.abs(m1 - m0) + Math.abs(tPos - sPos) + 1
        const count = clamp(Math.round(w / 3), 3, 34)
        for (let n = 0; n < count; n++) {
          const dot = dots[d++ % dots.length]
          dot.t = (dot.t + (36 * dt) / len) % 1
          const t = dot.t
          const u = 1 - t
          const mm = (m0 + m1) / 2
          const main = m0 * u ** 3 + 3 * mm * u * u * t + 3 * mm * u * t * t + m1 * t ** 3
          const cross = (sPos + w / 2) * (u ** 3 + 3 * u * u * t) + (tPos + w / 2) * (3 * u * t * t + t ** 3) + dot.o * w * 0.8
          ctx.beginPath()
          ctx.arc(g.vertical ? cross : main, g.vertical ? main : cross, 1.1, 0, Math.PI * 2)
          ctx.fill()
        }
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ctx.clearRect(0, 0, W, H)
    }
  }, [showParticles, inView, W, H])

  const firstTotal = arr.nodes.filter((n) => n.c === 0).reduce((sum, n) => sum + n.value, 0)
  const colorOf = (root: number) => (root >= 0 ? seriesColor(root) : 'var(--text-muted)')
  const nodeFill = (n: ANode) => (n.c === 0 && n.root >= 0 ? seriesColor(n.root) : undefined)
  const lit = new Set<number>()
  if (hot) {
    if (hot.kind === 'node') lit.add(hot.i)
    arr.links.forEach((l, i) => {
      if ((fractions[i] ?? 0) > 0.001) {
        lit.add(l.a)
        lit.add(l.b)
      }
    })
  }
  const isHot = (kind: 'node' | 'link', i: number) => hot?.kind === kind && hot.i === i
  const withUnit = (v: number) => [formatValue(v), unit].filter(Boolean).join(' ')

  const describeNode = (i: number) => {
    const n = arr.nodes[i]!
    const next = arr.links.filter((l) => l.a === i).sort((x, y) => y.value - x.value)[0]
    return `${n.label}: ${withUnit(n.value)}, ${percent(firstTotal > 0 ? n.value / firstTotal : 0)} of ${totalLabel}${next ? `. Most go on to ${arr.nodes[next.b]!.label}` : ''}`
  }
  const announce = kb !== null && arr.nodes[kb] ? describeNode(kb) : ''
  const colNodes = (c: number) => arr.nodes.map((n, i) => ({ n, i })).filter((x) => x.n.c === c && x.n.value > 0)
  const onKey = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || empty) return
    const cur = kb !== null ? arr.nodes[kb] : undefined
    const along = vertical ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
    const across = vertical ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']
    if (!cur || kb === null) {
      if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') {
        setKb(colNodes(0)[0]?.i ?? null)
        e.preventDefault()
      }
      return
    }
    let next: number | undefined
    if (e.key === along[0] || e.key === along[1]) {
      const list = colNodes(cur.c)
      const at = list.findIndex((x) => x.i === kb)
      next = list[clamp(at + (e.key === along[1] ? 1 : -1), 0, list.length - 1)]?.i
    } else if (e.key === across[0] || e.key === across[1]) {
      const list = colNodes(cur.c + (e.key === across[1] ? 1 : -1))
      const mid = cur.pos + cur.len / 2
      next = list.sort((x, y) => Math.abs(x.n.pos + x.n.len / 2 - mid) - Math.abs(y.n.pos + y.n.len / 2 - mid))[0]?.i
    } else if (e.key === 'Home') next = colNodes(0)[0]?.i
    else if (e.key === 'End') next = colNodes(arr.cols - 1)[0]?.i
    else if (e.key === 'Escape') {
      setKb(null)
      setPinned(null)
      e.preventDefault()
      return
    } else return
    e.preventDefault()
    if (next !== undefined) setKb(next)
  }

  const ribbonPath = (m0: number, m1: number, a0: number, a1: number, w: number) => {
    const mm = (m0 + m1) / 2
    const P = (m: number, c: number) => (vertical ? `${c},${m}` : `${m},${c}`)
    return `M${P(m0, a0)}C${P(mm, a0)} ${P(mm, a1)} ${P(m1, a1)}L${P(m1, a1 + w)}C${P(mm, a1 + w)} ${P(mm, a0 + w)} ${P(m0, a0 + w)}Z`
  }

  /* The headline reads the whole flow, or the block or ribbon in hand, against the period before. */
  const hotNode = hot?.kind === 'node' ? arr.nodes[hot.i] : undefined
  const hotLink = hot?.kind === 'link' ? arr.links[hot.i] : undefined
  const value = hotNode?.value ?? hotLink?.value ?? firstTotal
  const earlier = !previous ? undefined
    : hotNode ? previous.nodes.find((n) => n.id === hotNode.id)?.value
      : hotLink ? previous.links.find((l) => l.source === hotLink.source && l.target === hotLink.target)?.value
        : previous.nodes.filter((n) => n.c === 0).reduce((sum, n) => sum + n.value, 0)
  const caption = hotNode
    ? `${hotNode.label}, ${percent(firstTotal > 0 ? hotNode.value / firstTotal : 0)} of ${totalLabel}`
    : hotLink
      ? `${arr.nodes[hotLink.a]!.label} to ${arr.nodes[hotLink.b]!.label}, ${percent(arr.nodes[hotLink.a]!.value > 0 ? hotLink.value / arr.nodes[hotLink.a]!.value : 0)} of ${arr.nodes[hotLink.a]!.label}`
      : [`All ${totalLabel}`, before && `compared with ${before.label}`].filter(Boolean).join(', ')

  const headerFits = !vertical && arr.spacing > 90
  const setParticles = (on: boolean) => {
    if (particlesProp === undefined) setInnerParticles(on)
    onParticlesChange?.(on)
  }
  const pin = (next: Focus) => setPinned((p) => (p?.kind === next.kind && p.i === next.i ? null : next))
  const leave = (e: PointerEvent) => e.pointerType === 'mouse' && setHover(null)

  return (
    <ChartCard
      title={label}
      detail={detail}
      className={className}
      actions={datasets.length > 1 && (
        <SegmentedControl
          label="Period"
          options={datasets.map((d) => ({ value: d.id, label: d.label }))}
          value={dataset?.id ?? ''}
          onValueChange={(v) => {
            if (periodProp === undefined) setInnerPeriod(v)
            onPeriodChange?.(v)
            setPinned(null)
          }}
        />
      )}
    >
      <ChartHeadline
        loading={loading}
        empty={empty}
        value={value}
        text={formatValue(value)}
        change={percentChange(value, earlier)}
        caption={caption}
      />

      <div className={s.plotWrap} ref={ref}>
        {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} shape="rows" height={H} message={emptyLabel} /> : (
          <>
            {columns && headerFits && (
              <div className={s.cols} aria-hidden="true">
                {columns.slice(0, arr.cols).map((name, c) => (
                  <span key={name} className={s.colName} style={{ left: c * arr.spacing }}>{name}</span>
                ))}
              </div>
            )}
            <div
              className={s.plot}
              role="group"
              tabIndex={0}
              aria-label={label}
              aria-describedby={hintId}
              style={{ width: W, height: H }}
              onKeyDown={onKey}
              onFocus={(e) => e.target === e.currentTarget && e.currentTarget.matches(':focus-visible') && kb === null && setKb(colNodes(0)[0]?.i ?? null)}
              onBlur={() => setKb(null)}
              onPointerLeave={leave}
            >
              <span id={hintId} className={chartStyles.srTable}>
                {vertical ? 'Left and right arrows move within a stage, up and down arrows between stages.' : 'Up and down arrows move within a stage, left and right arrows between stages.'} Home and End jump to the first or last stage. Escape lets go of a pinned flow.
              </span>
              <svg className={s.svg} width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
                <g>
                  {arr.links.map((l, i) => {
                    const o = 2 * nn + i * 4
                    const [sPos, tPos, w, tr] = [vec[o] ?? 0, vec[o + 1] ?? 0, vec[o + 2] ?? 0, vec[o + 3] ?? 0]
                    if (w < 0.3) return null
                    const from = arr.nodes[l.a]!
                    const m0 = from.main + NODE
                    const m1 = arr.nodes[l.b]!.main
                    const colored = from.c === 0
                    const base = hot ? 0.08 : colored ? 0.24 : 0.14
                    return (
                      <g key={`${l.source}-${l.target}`}>
                        <path
                          className={s.ribbon}
                          d={ribbonPath(m0, m1, sPos, tPos, w)}
                          fill={colored ? colorOf(from.root) : 'var(--text-muted)'}
                          style={{ opacity: isHot('link', i) ? 0.4 : base }}
                          onPointerEnter={(e) => e.pointerType === 'mouse' && setHover({ kind: 'link', i })}
                          onClick={() => pin({ kind: 'link', i })}
                        />
                        {tr > 0.005 && <path className={s.pour} d={ribbonPath(m0, m1, sPos + (w * (1 - tr)) / 2, tPos + (w * (1 - tr)) / 2, w * tr)} fill={colorOf(from.root)} opacity={0.5} />}
                      </g>
                    )
                  })}
                </g>
                {arr.nodes.map((n, i) => {
                  const pos = vec[2 * i] ?? n.pos
                  const len = vec[2 * i + 1] ?? n.len
                  if (len < 0.5) return null
                  const mid = pos + len / 2
                  const inline = !vertical && len < 38
                  const [bx, by, bw, bh] = vertical ? [pos, n.main, len, NODE] : [n.main, pos, NODE, len]
                  const lx = n.main + NODE + 8
                  // Upright, each name gets the room up to the midpoint with its neighbours and wraps inside it.
                  let anchor = 0
                  let lines: string[] = []
                  // A column too crowded to name every node leaves the names to the pointer, the keyboard and the table.
                  let quiet = !vertical && len < 14
                  if (vertical) {
                    const column = arr.nodes.filter((o) => o.c === n.c && o.value > 0).sort((a, b) => a.pos - b.pos)
                    const room = Math.max(4, Math.floor(W / column.length / 7.6))
                    const widths = column.map((o) => Math.max(formatValue(o.value).length, ...wrapLabel(o.label, room).map((l) => l.length)) * 7.6 + 4)
                    lines = wrapLabel(n.label, room)
                    anchor = spread(column.map((o) => o.pos + o.len / 2), widths, W)[column.findIndex((o) => o.id === n.id)] ?? mid
                    quiet = widths.reduce((sum, w) => sum + w, 0) > W
                    if (quiet) anchor = clamp(mid, widths[column.findIndex((o) => o.id === n.id)]! / 2, W - widths[column.findIndex((o) => o.id === n.id)]! / 2)
                  }
                  if (quiet && hot && lit.has(i)) quiet = false
                  return (
                    <g key={n.id} className={s.node} data-dim={(hot && !lit.has(i)) || undefined} onPointerEnter={(e) => e.pointerType === 'mouse' && setHover({ kind: 'node', i })} onClick={() => pin({ kind: 'node', i })}>
                      <rect className={s.nodeBar} x={bx} y={by} width={bw} height={bh} rx={3} style={{ fill: nodeFill(n) }} />
                      {quiet ? null : vertical ? (
                        <>
                          <text className={s.name} textAnchor="middle">{lines.map((line, at) => <tspan key={at} x={anchor} y={n.main + NODE + 16 + at * 15}>{line}</tspan>)}</text>
                          <text className={s.value} x={anchor} y={n.main + NODE + 18 + lines.length * 15} textAnchor="middle">{formatValue(n.value)}</text>
                        </>
                      ) : inline ? (
                        <text x={lx} y={mid} dominantBaseline="middle">
                          <tspan className={s.name}>{n.label}</tspan>
                          <tspan className={s.value} dx={8}>{formatValue(n.value)}</tspan>
                        </text>
                      ) : (
                        <>
                          <text className={s.name} x={lx} y={mid - 10} dominantBaseline="middle">{n.label}</text>
                          <text className={s.value} x={lx} y={mid + 10} dominantBaseline="middle">{formatValue(n.value)}</text>
                        </>
                      )}
                    </g>
                  )
                })}
              </svg>
              <canvas ref={canvasRef} className={s.canvas} aria-hidden="true" style={{ display: showParticles ? 'block' : 'none' }} />
            </div>
          </>
        )}
      </div>

      {particleToggle && !reduced && !empty && !loading && (
        <div className={s.foot}>
          <button type="button" className={chartStyles.key} aria-pressed={particlesOn} onClick={() => setParticles(!particlesOn)}>
            <Ellipsis size={iconSize.md} aria-hidden="true" />
            Moving dots
          </button>
        </div>
      )}

      <div className={chartStyles.srTable} role="status" aria-live="polite">{announce}</div>
      <DataTable
        caption={`${label}, ${dataset?.label ?? ''}`}
        head={['Origin', 'To', unit ? `Count (${unit})` : 'Count', 'Portion leaving the origin']}
        rows={arr.links.map((l) => [arr.nodes[l.a]!.label, arr.nodes[l.b]!.label, formatValue(l.value), percent(arr.nodes[l.a]!.value > 0 ? l.value / arr.nodes[l.a]!.value : 0)])}
      />
    </ChartCard>
  )
}

export { SankeyChartDemo } from './sankey-chart-demo'
