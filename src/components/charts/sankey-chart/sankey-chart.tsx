'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Ellipsis } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartFrame, DataTable, useWidth } from '../core/chart'
import { seriesColor } from '../core/scale'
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

export type SankeyNode = { id: string; label: string; column?: number }
export type SankeyLink = { source: string; target: string; value: number }
export type SankeyDataset = { id: string; label: string; links: SankeyLink[] }

const sampleNodes: SankeyNode[] = [
  { id: 'school', label: 'School visits' },
  { id: 'open', label: 'Open rehearsal day' },
  { id: 'sibling', label: 'Sibling referrals' },
  { id: 'offered', label: 'Offered a seat' },
  { id: 'waitlisted', label: 'Waitlisted' },
  { id: 'declined', label: 'Declined' },
  { id: 'strings', label: 'Strings' },
  { id: 'winds', label: 'Winds and brass' },
  { id: 'percussion', label: 'Percussion' },
  { id: 'returned', label: 'Returned' },
  { id: 'left', label: 'Left' },
]
const intake26: SankeyLink[] = [
  { source: 'school', target: 'offered', value: 142 },
  { source: 'school', target: 'waitlisted', value: 38 },
  { source: 'school', target: 'declined', value: 30 },
  { source: 'open', target: 'offered', value: 64 },
  { source: 'open', target: 'waitlisted', value: 31 },
  { source: 'open', target: 'declined', value: 25 },
  { source: 'sibling', target: 'offered', value: 48 },
  { source: 'sibling', target: 'waitlisted', value: 12 },
  { source: 'sibling', target: 'declined', value: 10 },
  { source: 'offered', target: 'strings', value: 150 },
  { source: 'offered', target: 'winds', value: 74 },
  { source: 'offered', target: 'percussion', value: 30 },
  { source: 'waitlisted', target: 'strings', value: 31 },
  { source: 'waitlisted', target: 'winds', value: 36 },
  { source: 'waitlisted', target: 'percussion', value: 14 },
  { source: 'strings', target: 'returned', value: 138 },
  { source: 'strings', target: 'left', value: 43 },
  { source: 'winds', target: 'returned', value: 82 },
  { source: 'winds', target: 'left', value: 28 },
  { source: 'percussion', target: 'returned', value: 29 },
  { source: 'percussion', target: 'left', value: 15 },
]
const intake25: SankeyLink[] = intake26.map((l, i) => ({ ...l, value: Math.max(2, Math.round(l.value * (0.78 + 0.05 * ((i * 3) % 5)))) }))
const sampleDatasets: SankeyDataset[] = [
  { id: 'y2025', label: '2025', links: intake25 },
  { id: 'y2026', label: '2026', links: intake26 },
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
  const k = Math.min(...members.filter((m) => m.length).map((m) => (cross - GAP * (m.length - 1)) / m.reduce((sum, i) => sum + value[i], 0)))
  const room = vertical ? 44 : 0
  const spacing = cols > 1 ? ((vertical ? H : W - gutter) - NODE - room) / (cols - 1) : 0
  const placed: ANode[] = nodes.map((n, i) => ({ ...n, c: col[i], main: col[i] * spacing, pos: 0, len: value[i] * (Number.isFinite(k) ? k : 0), value: value[i], root: -1 }))
  for (const m of members) {
    const used = m.reduce((sum, i) => sum + placed[i].len, 0) + GAP * Math.max(0, m.length - 1)
    let at = vertical ? (cross - used) / 2 : cross - used
    for (const i of m) {
      placed[i].pos = at
      at += placed[i].len + GAP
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
  /** Datasets to switch between, all drawn with the same nodes. */
  datasets?: SankeyDataset[]
  /** Names the chart for assistive technology and titles the panel. */
  label?: string
  /** Stage names printed under each column. Hidden when a name would not fit and in the upright layout. */
  columns?: string[]
  /** Unit after values in the tooltip, readout and table, such as "players". */
  unit?: string
  /** What the first column adds up to, used in the subtitle and in shares such as "21% of applicants". */
  totalLabel?: string
  /** Formats node values, the tooltip and the table. */
  formatValue?: (value: number) => string
  /** Plot height in pixels. The upright layout below 420px wide uses at least 480. */
  height?: number
  /** Controlled particles along the ribbons. */
  particles?: boolean
  /** Initial particles state when uncontrolled. */
  defaultParticles?: boolean
  /** Called when the built-in toggle is pressed. */
  onParticlesChange?: (on: boolean) => void
  /** Shows the Flow toggle in the header band. */
  particleToggle?: boolean
  /** Controlled dataset id. */
  period?: string
  /** Initial dataset id when uncontrolled. */
  defaultPeriod?: string
  /** Called when the dataset changes. */
  onPeriodChange?: (id: string) => void
  /** Shown when there are no positive links. */
  emptyLabel?: string
  /** Extra class on the root. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

/** Applicants moving through stages as ribbons with drifting particles. Point at or focus any block or ribbon to pour its share through every stage, with a readout panel beside the plot. */
export function SankeyChart({
  nodes = sampleNodes,
  links,
  datasets = links ? [{ id: 'main', label: '', links }] : sampleDatasets,
  label = 'Audition to seat',
  columns = nodes === sampleNodes ? ['Heard from', 'Audition result', 'Section', 'Next season'] : undefined,
  unit = '',
  totalLabel = nodes === sampleNodes ? 'applicants' : 'the total',
  formatValue = number,
  height = 260,
  particles: particlesProp,
  defaultParticles = true,
  onParticlesChange,
  particleToggle = true,
  period: periodProp,
  defaultPeriod = datasets[datasets.length - 1]?.id,
  onPeriodChange,
  emptyLabel = 'No applicants recorded',
  className, loading = false,
}: SankeyChartProps) {
  const reduced = useReducedMotion()
  const hintId = useId()
  const [ref, width] = useWidth(612)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [innerPeriod, setInnerPeriod] = useState(defaultPeriod)
  const [innerParticles, setInnerParticles] = useState(defaultParticles)
  const [hover, setHover] = useState<Focus | null>(null)
  const [pinned, setPinned] = useState<Focus | null>(null)
  const [kb, setKb] = useState<number | null>(null)
  const [inView, setInView] = useState(false)

  const dataset = datasets.find((d) => d.id === (periodProp ?? innerPeriod)) ?? datasets[0]
  const vertical = width < 420
  const H = vertical ? Math.max(480, height) : height
  const W = Math.max(width, 200)
  const gutter = vertical ? 0 : 108
  const arr = useMemo(() => arrange(nodes, dataset?.links ?? [], W, H, vertical, gutter), [nodes, dataset, W, H, vertical, gutter])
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
      ctx.globalAlpha = 0.55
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
    const n = arr.nodes[i]
    const next = arr.links.filter((l) => l.a === i).sort((x, y) => y.value - x.value)[0]
    return `${n.label}: ${withUnit(n.value)}, ${percent(firstTotal > 0 ? n.value / firstTotal : 0)} of ${totalLabel}${next ? `. Most go on to ${arr.nodes[next.b].label}` : ''}`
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

  let tip: { x: number; y: number; body: ReactNode } | null = null
  let readout: { title: string; rows: [string, string][] } | null = null
  if (hot && !empty) {
    if (hot.kind === 'node' && arr.nodes[hot.i]) {
      const n = arr.nodes[hot.i]
      const next = arr.links.filter((l) => l.a === hot.i).sort((x, y) => y.value - x.value)[0]
      const [x, y] = vertical ? [n.pos + n.len / 2, n.main + NODE] : [n.main + NODE + 8, n.pos + n.len / 2]
      tip = { x, y, body: <><b>{n.label}</b> {withUnit(n.value)}<br />{percent(firstTotal > 0 ? n.value / firstTotal : 0)} of {totalLabel}</> }
      readout = {
        title: n.label,
        rows: [
          ['Count', withUnit(n.value)],
          [`Share of ${totalLabel}`, percent(firstTotal > 0 ? n.value / firstTotal : 0)],
          ...(next ? ([['Largest onward flow', `${arr.nodes[next.b].label}, ${formatValue(next.value)}`]] as [string, string][]) : []),
        ],
      }
    } else if (hot.kind === 'link' && arr.links[hot.i]) {
      const l = arr.links[hot.i]
      const a = arr.nodes[l.a]
      const b = arr.nodes[l.b]
      const [x, y] = vertical ? [(l.sPos + l.tPos) / 2 + l.w / 2, (a.main + b.main) / 2] : [(a.main + NODE + b.main) / 2, (l.sPos + l.tPos) / 2 + l.w / 2]
      tip = { x, y, body: <><b>{a.label}</b> into <b>{b.label}</b><br />{withUnit(l.value)}, {percent(a.value > 0 ? l.value / a.value : 0)} of {a.label}</> }
      readout = {
        title: `${a.label} into ${b.label}`,
        rows: [
          ['Count', withUnit(l.value)],
          [`Share of ${a.label}`, percent(a.value > 0 ? l.value / a.value : 0)],
          [`Share of ${b.label}`, percent(b.value > 0 ? l.value / b.value : 0)],
        ],
      }
    }
  }

  const headerFits = !vertical && arr.spacing > 90
  const setParticles = (on: boolean) => {
    if (particlesProp === undefined) setInnerParticles(on)
    onParticlesChange?.(on)
  }
  const fade = reduced ? transitions.instant : transitions.press
  const subtitle = `${formatValue(firstTotal)} ${totalLabel}`

  return (
    <ChartFrame loading={loading} shape="rows"><div className={[s.root, className].filter(Boolean).join(' ')} data-house>
      <figure className={s.card}>
        <figcaption className={s.head}>
          <h3 className={s.title}>{label}</h3>
          <p className={s.subtitle}>{subtitle}</p>
          {datasets.length > 1 && (
            <SegmentedControl
              label="Intake year"
              options={datasets.map((d) => ({ value: d.id, label: d.label }))}
              value={dataset?.id ?? ''}
              onValueChange={(v) => {
                if (periodProp === undefined) setInnerPeriod(v)
                onPeriodChange?.(v)
                setPinned(null)
              }}
            />
          )}
          {particleToggle && !reduced && !empty && (
            <button type="button" className={s.flow} aria-pressed={particlesOn} onClick={() => setParticles(!particlesOn)}>
              <Ellipsis size={iconSize.md} aria-hidden="true" />
              Moving dots
            </button>
          )}
        </figcaption>

        <div className={s.layout}>
          <div className={s.plotWrap} ref={ref}>
            {empty ? (
              <div className={s.empty}>{emptyLabel}</div>
            ) : (
              <div
                className={s.plot}
                role="group"
                tabIndex={0}
                aria-label={label}
                aria-describedby={hintId}
                style={{ width: W, height: H }}
                onKeyDown={onKey}
                onFocus={(e) => e.target === e.currentTarget && kb === null && setKb(colNodes(0)[0]?.i ?? null)}
                onBlur={() => setKb(null)}
                onPointerLeave={() => setHover(null)}
              >
                <span id={hintId} className={s.live}>
                  {vertical ? 'Left and right arrows move within a stage, up and down arrows between stages.' : 'Up and down arrows move within a stage, left and right arrows between stages.'} Home and End jump to the first or last stage. Escape lets go of a pinned flow.
                </span>
                <svg className={s.svg} width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
                  <g>
                    {arr.links.map((l, i) => {
                      const o = 2 * nn + i * 4
                      const [sPos, tPos, w, tr] = [vec[o] ?? 0, vec[o + 1] ?? 0, vec[o + 2] ?? 0, vec[o + 3] ?? 0]
                      if (w < 0.3) return null
                      const m0 = arr.nodes[l.a].main + NODE
                      const m1 = arr.nodes[l.b].main
                      const colored = arr.nodes[l.a].c === 0
                      const base = hot ? 0.1 : colored ? 0.26 : 0.16
                      return (
                        <g key={`${l.source}-${l.target}`}>
                          <path
                            className={s.ribbon}
                            d={ribbonPath(m0, m1, sPos, tPos, w)}
                            fill={colored ? colorOf(arr.nodes[l.a].root) : 'var(--text-muted)'}
                            style={{ opacity: isHot('link', i) ? 0.4 : base }}
                            onPointerEnter={(e) => e.pointerType === 'mouse' && setHover({ kind: 'link', i })}
                            onClick={() => setPinned((p) => (p?.kind === 'link' && p.i === i ? null : { kind: 'link', i }))}
                          />
                          {tr > 0.005 && <path className={s.pour} d={ribbonPath(m0, m1, sPos + (w * (1 - tr)) / 2, tPos + (w * (1 - tr)) / 2, w * tr)} fill={colorOf(arr.nodes[l.a].root)} opacity={0.5} />}
                        </g>
                      )
                    })}
                  </g>
                  {arr.nodes.map((n, i) => {
                    const pos = vec[2 * i] ?? n.pos
                    const len = vec[2 * i + 1] ?? n.len
                    if (len < 0.5) return null
                    const mid = pos + len / 2
                    const inline = !vertical && len < 34
                    const [bx, by, bw, bh] = vertical ? [pos, n.main, len, NODE] : [n.main, pos, NODE, len]
                    const lx = n.main + NODE + 8
                    // Upright, each name gets the room up to the midpoint with its neighbours and wraps inside it.
                    let anchor = 0
                    let lines: string[] = []
                    if (vertical) {
                      const centers = arr.nodes.filter((o) => o.c === n.c && o.value > 0).map((o) => o.pos + o.len / 2).sort((a, b) => a - b)
                      const own = n.pos + n.len / 2
                      const before = [...centers].reverse().find((v) => v < own)
                      const after = centers.find((v) => v > own)
                      const lo = before === undefined ? 0 : (before + own) / 2
                      const hi = after === undefined ? W : (after + own) / 2
                      lines = wrapLabel(n.label, Math.max(4, Math.floor((hi - lo - 2) / 6)))
                      const half = (Math.max(...lines.map((l) => l.length)) * 6.5) / 2
                      anchor = clamp(mid, Math.min(lo + half, W / 2), Math.max(hi - half, W / 2))
                    }
                    return (
                      <g key={n.id} className={s.node} style={{ opacity: hot && !lit.has(i) ? 0.4 : 1 }} onPointerEnter={(e) => e.pointerType === 'mouse' && setHover({ kind: 'node', i })} onClick={() => setPinned((p) => (p?.kind === 'node' && p.i === i ? null : { kind: 'node', i }))}>
                        <rect className={s.nodeBar} x={bx} y={by} width={bw} height={bh} style={{ fill: nodeFill(n) }} />
                        {vertical ? (
                          <>
                            <text className={`${s.text} ${s.name}`} textAnchor="middle" style={{ fontSize: 'var(--text-xs)' }}>{lines.map((line, at) => <tspan key={at} x={anchor} y={n.main + NODE + 16 + at * 14}>{line}</tspan>)}</text>
                            <text className={`${s.text} ${s.value}`} x={anchor} y={n.main + NODE + 18 + lines.length * 14} textAnchor="middle" style={{ fontSize: 'var(--text-sm)' }}>{formatValue(n.value)}</text>
                          </>
                        ) : inline ? (
                          <text className={s.text} x={lx} y={mid} dominantBaseline="middle">
                            <tspan className={s.name}>{n.label}</tspan>
                            <tspan className={s.value} dx={8}>{formatValue(n.value)}</tspan>
                          </text>
                        ) : (
                          <>
                            <text className={`${s.text} ${s.name}`} x={lx} y={mid - 9} dominantBaseline="middle">{n.label}</text>
                            <text className={`${s.text} ${s.value}`} x={lx} y={mid + 9} dominantBaseline="middle">{formatValue(n.value)}</text>
                          </>
                        )}
                      </g>
                    )
                  })}
                </svg>
                <canvas ref={canvasRef} className={s.canvas} aria-hidden="true" style={{ display: showParticles ? 'block' : 'none' }} />
                <AnimatePresence>
                  {tip && (
                    <motion.div
                      key="tip"
                      className={s.tip}
                      initial={reduced ? false : { opacity: 0 }}
                      animate={{ opacity: 1, left: clamp(tip.x, 0, Math.max(0, W - 160)), top: clamp(tip.y - 20, 0, Math.max(0, H - 48)) }}
                      exit={{ opacity: 0 }}
                      transition={fade}
                      aria-hidden="true"
                    >
                      {tip.body}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
            {columns && headerFits && !empty && (
              <div className={s.cols} aria-hidden="true">
                {columns.slice(0, arr.cols).map((name, c) => (
                  <span key={name} className={s.colName} style={{ left: c * arr.spacing }}>{name}</span>
                ))}
              </div>
            )}
          </div>

          {!empty && (
            <aside className={s.side} aria-label="Readout">
              <h4 className={s.sideTitle}>{readout ? readout.title : 'Readout'}</h4>
              {readout ? (
                <dl className={s.facts}>
                  {readout.rows.map(([k, v]) => (
                    <div key={k} className={s.fact}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className={s.sideHint}>Point at a block or ribbon, or focus the chart and use the arrow keys, to follow where those applicants go.</p>
              )}
            </aside>
          )}
        </div>

        <div className={s.live} role="status" aria-live="polite">
          {announce}
        </div>
        <DataTable
          caption={`${label}, ${dataset?.label ?? ''}`}
          head={['Origin', 'To', unit ? `Count (${unit})` : 'Count', 'Portion leaving the origin']}
          rows={arr.links.map((l) => [arr.nodes[l.a].label, arr.nodes[l.b].label, formatValue(l.value), percent(arr.nodes[l.a].value > 0 ? l.value / arr.nodes[l.a].value : 0)])}
        />
      </figure>
    </div></ChartFrame>
  )
}

export { SankeyChartDemo } from './sankey-chart-demo'
