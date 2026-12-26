'use client'
import { motion, useAnimationFrame } from 'motion/react'
import { Cloud, Pause, Play } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import styles from './request-path.module.css'

/* ---------- timeline: one 16 second clock drives every frame ---------- */

const CYCLE = 16
const STAGE = [0, 2.4, 5, 7.6, 10.2, 12.6]
const SETTLE = [2.2, 4.9, 7.5, 10.1, 12.4, 14.4]
const TTL_START = 10.3
const TTL_END = 15.2
const STEPS = ['Ask', 'Root', '.dev', 'Nameserver', 'Answer', 'Cache']
const TITLES = ['Browser', 'Root server', 'TLD server', 'Authoritative nameserver', 'Connection', 'Cache']

type Payload = 'query' | 'root' | 'tld' | 'answer'
interface Leg {
  route: 0 | 1 | 2 | 3
  rev: boolean
  start: number
  end: number
  rec: Payload
}
const LEGS: Leg[] = [
  { route: 0, rev: false, start: 0.2, end: 1.9, rec: 'query' },
  { route: 1, rev: false, start: 2.5, end: 3.6, rec: 'query' },
  { route: 1, rev: true, start: 3.9, end: 4.9, rec: 'root' },
  { route: 2, rev: false, start: 5.1, end: 6.2, rec: 'query' },
  { route: 2, rev: true, start: 6.5, end: 7.5, rec: 'tld' },
  { route: 3, rev: false, start: 7.7, end: 8.8, rec: 'query' },
  { route: 3, rev: true, start: 9.1, end: 10.1, rec: 'answer' },
  { route: 0, rev: true, start: 10.4, end: 11.8, rec: 'answer' },
  { route: 0, rev: false, start: 12.8, end: 13.5, rec: 'query' },
  { route: 0, rev: true, start: 13.8, end: 14.5, rec: 'answer' },
]

/* ---------- geometry ---------- */

type NodeKey = 'browser' | 'resolver' | 'root' | 'tld' | 'authoritative'
interface Pt {
  x: number
  y: number
}
interface Layout {
  w: number
  h: number
  pos: { [K in NodeKey]: Pt }
  labelDy: { [K in NodeKey]: number }
}
const LAYOUTS: { wide: Layout; narrow: Layout } = {
  wide: {
    w: 580,
    h: 380,
    pos: { browser: { x: 60, y: 181 }, resolver: { x: 268, y: 169 }, root: { x: 510, y: 49 }, tld: { x: 510, y: 171 }, authoritative: { x: 510, y: 295 } },
    labelDy: { browser: 40, resolver: 52, root: 42, tld: 42, authoritative: 42 },
  },
  narrow: {
    w: 360,
    h: 470,
    pos: { browser: { x: 72, y: 119 }, resolver: { x: 72, y: 309 }, root: { x: 270, y: 74 }, tld: { x: 270, y: 224 }, authoritative: { x: 270, y: 374 } },
    labelDy: { browser: 40, resolver: 52, root: 42, tld: 42, authoritative: 42 },
  },
}

interface Arc {
  a: Pt
  b: Pt
  d: string
  at: (u: number) => Pt
}
function makeArc(a: Pt, b: Pt): Arc {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const dist = Math.hypot(dx, dy) || 1
  const lift = Math.min(dist * 0.36, 120)
  const c = { x: (a.x + b.x) / 2 + (dy / dist) * lift * 2, y: (a.y + b.y) / 2 + (-dx / dist) * lift * 2 }
  const q = (s: number): Pt => ({
    x: (1 - s) * (1 - s) * a.x + 2 * (1 - s) * s * c.x + s * s * b.x,
    y: (1 - s) * (1 - s) * a.y + 2 * (1 - s) * s * c.y + s * s * b.y,
  })
  const N = 32
  const len = [0]
  let prev = q(0)
  for (let i = 1; i <= N; i += 1) {
    const p = q(i / N)
    len.push(len[i - 1] + Math.hypot(p.x - prev.x, p.y - prev.y))
    prev = p
  }
  const total = len[N]
  const at = (u: number) => {
    const goal = clamp(u, 0, 1) * total
    let i = 1
    while (i < N && len[i] < goal) i += 1
    const span = len[i] - len[i - 1] || 1
    return q((i - 1 + (goal - len[i - 1]) / span) / N)
  }
  return { a, b, d: `M${a.x} ${a.y} Q${c.x} ${c.y} ${b.x} ${b.y}`, at }
}

const ease = (p: number) => (1 - Math.cos(Math.PI * clamp(p, 0, 1))) / 2

/* ---------- props ---------- */

export interface RequestPathNode {
  /** Name drawn under the node. */
  label?: string
  /** Small line under the name, such as an address. */
  meta?: string
  /** Text shown in a tag when the pointer rests on the node. */
  detail?: string
  /** Optional mark: a ReactNode, an image URL, or SVG path data. */
  icon?: string | ReactNode
  /** Any CSS color for the mark. */
  color?: string
}

export interface RequestPathProps {
  /** The name being looked up. The TLD and the default nameserver are derived from it. */
  domain?: string
  /** The address the nameserver answers with. */
  address?: string
  /** Time to live of the answer in seconds. The cached record counts it down. */
  ttl?: number
  /** Milliseconds the full lookup takes, counted up in the browser status. */
  lookupMs?: number
  /** Milliseconds the cached lookup takes. */
  cachedMs?: number
  /** Overrides per node: name, meta line, hover detail and mark. */
  nodes?: Partial<Record<NodeKey, RequestPathNode>>
  /** Multiplies the pace. One lookup and cache cycle takes 16 seconds at 1. 0 holds still. */
  speed?: number
  /** Holds the animation. Paused from the start it shows the cached state with every hop answered. */
  paused?: boolean
  /** Any CSS color for the moving query, lit routes, the TTL ring and the scrubber. Defaults to the theme accent. */
  accent?: string
  /** Shows the step scrubber with a pause button. */
  controls?: boolean
  /** Shows the current stage title and one line that narrates it. */
  caption?: boolean
  /** Accessible description. Defaults to a sentence built from the props. */
  label?: string
  /** Class on the root figure. */
  className?: string
  /** Inline styles on the root figure. */
  style?: CSSProperties
}

interface View {
  step: number
  browser: string
  resolver: string
  root: string
  tld: string
  authoritative: string
  cache: string
}

/* ---------- drawing pieces ---------- */

function Slab({ cx: x, cy: y, w, th }: { cx: number; cy: number; w: number; th: number }) {
  const q = w / 4
  return (
    <g>
      <path className={styles.side} d={`M${x - w / 2} ${y} L${x} ${y + q} L${x} ${y + q + th} L${x - w / 2} ${y + th}Z`} />
      <path className={styles.side} d={`M${x} ${y + q} L${x + w / 2} ${y} L${x + w / 2} ${y + th} L${x} ${y + q + th}Z`} />
      <path className={styles.top} d={`M${x} ${y - q} L${x + w / 2} ${y} L${x} ${y + q} L${x - w / 2} ${y}Z`} />
    </g>
  )
}

const iso = (x: number, y: number, w: number, u: number, v: number) => `${x - w / 2 + (u + v) * (w / 2)} ${y + (v - u) * (w / 4)}`

function NodeMark({ icon, color }: { icon?: string | ReactNode; color?: string }) {
  if (icon === undefined) return null
  const style = color ? { color } : undefined
  if (typeof icon !== 'string') return <span className={styles.mark} style={style}>{icon}</span>
  if (/^(https?:|\/|data:)/.test(icon)) return <img className={styles.mark} src={icon} alt="" width={14} height={14} />
  return (
    <svg className={styles.mark} style={style} viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path d={icon} fill="currentColor" />
    </svg>
  )
}

const NODE_KEYS: NodeKey[] = ['browser', 'resolver', 'root', 'tld', 'authoritative']
const ROUTE_NODES: NodeKey[][] = [['browser', 'resolver'], ['resolver', 'root'], ['resolver', 'tld'], ['resolver', 'authoritative']]

/** A simulated DNS lookup on a layered stage: query, root, TLD and nameserver hops, a TTL cache and a cached second lookup. */
export function RequestPath({
  domain = 'app.acme.dev',
  address = '203.0.113.24',
  ttl = 300,
  lookupMs = 84,
  cachedMs = 1,
  nodes,
  speed = 1,
  paused: pausedProp = false,
  accent,
  controls = true,
  caption = true,
  label,
  className,
  style,
}: RequestPathProps) {
  const reduced = useReducedMotion()
  const labels = domain.split('.')
  const tldName = `.${labels[labels.length - 1]}`
  const nsHost = nodes?.authoritative?.meta ?? `ns1.${labels.slice(-2).join('.')}`
  const [layoutName, setLayoutName] = useState<'wide' | 'narrow'>('wide')
  const layout = LAYOUTS[layoutName]
  const [paused, setPaused] = useState(pausedProp)
  useEffect(() => setPaused(pausedProp), [pausedProp])
  const startT = pausedProp ? 14.4 : 0
  const t = useRef(startT)
  const rate = useRef(pausedProp ? 0 : 1)
  const hover = useRef(false)
  const visible = useRef(true)
  const figure = useRef<HTMLElement>(null)
  const reg = useRef<{ [id: string]: Element | null }>({})
  const written = useRef(new WeakMap<Element, { [k: string]: string }>())
  const lastView = useRef('')
  const [view, setView] = useState<View>(() => deriveView(startT, { domain, address, ttl, lookupMs, cachedMs, tldName, nsHost }))
  const cfg = { domain, address, ttl, lookupMs, cachedMs, tldName, nsHost }

  const arcs = useMemo(() => {
    const p = layout.pos
    return [makeArc(p.browser, p.resolver), makeArc(p.resolver, p.root), makeArc(p.resolver, p.tld), makeArc(p.resolver, p.authoritative)]
  }, [layout])

  useLayoutEffect(() => {
    const node = figure.current
    if (!node) return
    const measure = () => setLayoutName(node.offsetWidth < 520 ? 'narrow' : 'wide')
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const node = figure.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const attr = (id: string, name: string, value: string) => {
    const el = reg.current[id]
    if (!el) return
    const rec = written.current.get(el) ?? {}
    if (rec[`a:${name}`] === value) return
    rec[`a:${name}`] = value
    written.current.set(el, rec)
    el.setAttribute(name, value)
  }
  const css = (id: string, name: string, value: string) => {
    const el = reg.current[id] as HTMLElement | null
    if (!el) return
    const rec = written.current.get(el) ?? {}
    if (rec[`s:${name}`] === value) return
    rec[`s:${name}`] = value
    written.current.set(el, rec)
    el.style.setProperty(name, value)
  }
  const text = (id: string, value: string) => {
    const el = reg.current[id]
    if (!el) return
    const rec = written.current.get(el) ?? {}
    if (rec.text === value) return
    rec.text = value
    written.current.set(el, rec)
    el.textContent = value
  }

  const apply = (time: number, settled: boolean) => {
    const fade = settled ? 1 : 1 - clamp((time - 15.4) / 0.6, 0, 1)
    css('stage', '--fade', String(fade))
    // lit routes
    for (let r = 0; r < 4; r += 1) {
      const first = LEGS.find((l) => l.route === r && !l.rev)
      const p = first ? (settled ? (time >= first.end ? 1 : 0) : ease((time - first.start) / (first.end - first.start))) : 0
      attr(`lit${r}`, 'stroke-dashoffset', String(1 - p))
      attr(`lit${r}`, 'opacity', String(fade))
    }
    // packet, trail, shadow, record chip
    let shown = false
    if (!settled) {
      let index = -1
      for (let i = 0; i < LEGS.length; i += 1) if (LEGS[i].start <= time) index = i
      if (index >= 0) {
        const leg = LEGS[index]
        const next = LEGS[index + 1]
        const arc = arcs[leg.route]
        const dir = (u: number) => arc.at(leg.rev ? 1 - u : u)
        let pt: Pt
        let rec = leg.rec
        let p = 1
        if (time <= leg.end) {
          p = ease((time - leg.start) / (leg.end - leg.start))
          pt = dir(p)
          shown = true
        } else {
          pt = leg.rev ? arc.a : arc.b
          const chained = next && next.start - leg.end <= 0.7
          if (chained) rec = next.rec
          shown = Boolean(chained) || time - leg.end < 0.5
        }
        if (shown) {
          const moving = time <= leg.end
          const rise = moving ? Math.sin(Math.PI * p) : 0
          attr('packet', 'transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`)
          const trail: string[] = []
          if (moving) for (let k = 5; k >= 0; k -= 1) {
            const q = dir(Math.max(0, p - k * 0.03))
            trail.push(`${q.x.toFixed(1)},${q.y.toFixed(1)}`)
          }
          attr('trail', 'points', trail.join(' '))
          const a = leg.rev ? arc.b : arc.a
          const b = leg.rev ? arc.a : arc.b
          const sx = a.x + (b.x - a.x) * p
          const sy = a.y + (b.y - a.y) * p + 6
          attr('shadow', 'cx', sx.toFixed(1))
          attr('shadow', 'cy', sy.toFixed(1))
          attr('shadow', 'rx', (6 - rise * 2).toFixed(1))
          attr('shadow', 'opacity', moving ? String(0.22 * (1 - rise * 0.6) * fade) : '0')
          css('chip', 'left', `${((pt.x / layout.w) * 100).toFixed(2)}%`)
          css('chip', 'top', `${((pt.y / layout.h) * 100).toFixed(2)}%`)
          const words = { query: `A? ${domain}`, root: `NS ${tldName}`, tld: `NS ${nsHost}`, answer: `A ${address}` }
          text('chip', words[rec])
        }
      }
    }
    attr('packet', 'visibility', shown ? 'visible' : 'hidden')
    attr('trail', 'visibility', shown ? 'visible' : 'hidden')
    attr('shadow', 'visibility', shown ? 'visible' : 'hidden')
    css('chip', 'opacity', shown ? String(fade) : '0')
    // TTL ring and page
    const remaining = 1 - clamp((time - TTL_START) / (TTL_END - TTL_START), 0, 1)
    const ringOn = time >= TTL_START
    attr('ring', 'stroke-dashoffset', String(1 - remaining))
    attr('ring', 'opacity', ringOn && remaining > 0 ? String(fade) : '0')
    const page = clamp((time - 11.4) / 0.8, 0, 1) * (time < 15.4 ? 1 : fade)
    attr('page', 'opacity', String(page))
    // scrubber bars
    const step = stepAt(time)
    for (let i = 0; i < 6; i += 1) {
      const end = i === 5 ? CYCLE : STAGE[i + 1]
      const p = settled ? (i <= step ? 1 : 0) : clamp((time - STAGE[i]) / (end - STAGE[i]), 0, 1)
      css(`bar${i}`, 'transform', `scaleX(${p.toFixed(3)})`)
    }
    // active nodes
    const near = (n: NodeKey) => {
      if (settled) return false
      if (n === 'resolver' && ((time > 1.9 && time < 10.4) || (time > 12.8 && time < 14.5))) return true
      return LEGS.some((l) => ROUTE_NODES[l.route].includes(n) && time >= l.start - 0.2 && time <= l.end + 0.5)
    }
    for (const n of NODE_KEYS) attr(`node-${n}`, 'data-active', String(near(n)))
    // discrete view
    const next = deriveView(time, cfg)
    const key = JSON.stringify(next)
    if (key !== lastView.current) {
      lastView.current = key
      setView(next)
    }
  }

  const applyRef = useRef(apply)
  useEffect(() => {
    applyRef.current = apply
  })

  useLayoutEffect(() => {
    applyRef.current(reduced ? (pausedProp ? 14.4 : SETTLE[stepAt(t.current)]) : t.current, reduced)
  }, [layoutName, reduced, pausedProp, address, domain, ttl, lookupMs, cachedMs, nodes])

  useAnimationFrame((_, delta) => {
    if (reduced || !visible.current) return
    const dt = Math.min(delta, 64)
    const goal = paused || speed === 0 ? 0 : speed * (hover.current ? 0.5 : 1)
    rate.current += (goal - rate.current) * (1 - Math.exp(-dt / 140))
    if (Math.abs(goal - rate.current) < 0.002) rate.current = goal
    if (rate.current === 0) return
    t.current = (t.current + (dt / 1000) * rate.current) % CYCLE
    applyRef.current(t.current, false)
  })

  const jump = (i: number) => {
    t.current = reduced ? SETTLE[i] : STAGE[i] + 0.05
    applyRef.current(reduced ? SETTLE[i] : t.current, reduced)
  }

  const onStepKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-step]'))
    const at = buttons.findIndex((b) => b === document.activeElement)
    const go = (n: number) => {
      event.preventDefault()
      buttons[clamp(n, 0, buttons.length - 1)]?.focus()
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') go(at + 1)
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') go(at - 1)
    else if (event.key === 'Home') go(0)
    else if (event.key === 'End') go(buttons.length - 1)
  }

  const meta = (k: NodeKey, fallback: string) => ({ label: nodes?.[k]?.label ?? fallback, extra: k === 'authoritative' ? undefined : nodes?.[k]?.meta, node: nodes?.[k] })
  const names = {
    browser: meta('browser', 'Browser'),
    resolver: meta('resolver', 'Resolver'),
    root: meta('root', 'Root server'),
    tld: meta('tld', 'TLD server'),
    authoritative: meta('authoritative', 'Nameserver'),
  }
  const description =
    label ??
    `Lookup of ${domain}: the browser asks a resolver, which asks the root server, the ${tldName} server and the nameserver ${nsHost}. The answer is ${address}, found in ${lookupMs} ms and cached for ${ttl} seconds, so the next lookup takes ${cachedMs} ms.`
  const chipFor: { [K in NodeKey]: string } = { browser: view.browser, resolver: view.resolver, root: view.root, tld: view.tld, authoritative: view.authoritative }
  const lines = [
    `The browser asks its resolver for ${domain}.`,
    'The root server does not know the address, but points to the ' + tldName + ' servers.',
    `The ${tldName} server points to the authoritative nameserver ${nsHost}.`,
    `${nsHost} answers with the address ${address}.`,
    `The resolver caches the answer for ${ttl} seconds and the page connects.`,
    `The next lookup is answered from the cache in ${cachedMs} ms until the TTL runs out.`,
  ]
  const p = layout.pos
  const reg1 = (id: string) => (el: Element | null) => {
    reg.current[id] = el
  }

  return (
    <figure
      ref={figure}
      className={cx(styles.root, className)}
      style={{ ...(accent ? ({ '--dns-accent': accent } as CSSProperties) : null), ...style }}
    >
      <div
        ref={reg1('stage')}
        className={styles.stage}
        role="img"
        aria-label={description}
        style={{ aspectRatio: `${layout.w} / ${layout.h}` }}
        onPointerEnter={() => {
          hover.current = true
        }}
        onPointerLeave={() => {
          hover.current = false
        }}
      >
        <svg className={styles.svg} viewBox={`0 0 ${layout.w} ${layout.h}`} aria-hidden="true">
          {arcs.map((arc, r) => (
            <g key={r}>
              <path className={styles.route} d={arc.d} />
              <path ref={reg1(`lit${r}`)} className={styles.lit} d={arc.d} pathLength={1} strokeDasharray="1" strokeDashoffset="1" />
            </g>
          ))}
          <g ref={reg1('node-browser')} className={styles.node} data-active="false">
            <Slab cx={p.browser.x} cy={p.browser.y} w={100} th={7} />
            {[0.28, 0.4, 0.52, 0.64].map((u, i) => (
              <path key={u} className={styles.line} d={`M${iso(p.browser.x, p.browser.y, 100, u, 0.22)} L${iso(p.browser.x, p.browser.y, 100, u, 0.5 + (i % 2) * 0.22)}`} />
            ))}
            <circle className={styles.dot} cx={Number(iso(p.browser.x, p.browser.y, 100, 0.14, 0.18).split(' ')[0])} cy={Number(iso(p.browser.x, p.browser.y, 100, 0.14, 0.18).split(' ')[1])} r={2} />
            <g ref={reg1('page')} opacity={0}>
              <path className={styles.pageFill} d={`M${iso(p.browser.x, p.browser.y, 100, 0.08, 0.08)} L${iso(p.browser.x, p.browser.y, 100, 0.08, 0.92)} L${iso(p.browser.x, p.browser.y, 100, 0.92, 0.92)} L${iso(p.browser.x, p.browser.y, 100, 0.92, 0.08)}Z`} />
              {[0.28, 0.4, 0.52, 0.64].map((u, i) => (
                <path key={u} className={styles.pageLine} d={`M${iso(p.browser.x, p.browser.y, 100, u, 0.22)} L${iso(p.browser.x, p.browser.y, 100, u, 0.5 + (i % 2) * 0.22)}`} />
              ))}
            </g>
          </g>
          <g ref={reg1('node-resolver')} className={styles.node} data-active="false">
            <Slab cx={p.resolver.x} cy={p.resolver.y} w={112} th={12} />
            <Slab cx={p.resolver.x} cy={p.resolver.y - 7} w={64} th={8} />
            <Slab cx={p.resolver.x} cy={p.resolver.y - 15} w={50} th={6} />
            <ellipse
              ref={reg1('ring')}
              className={styles.ring}
              cx={p.resolver.x}
              cy={p.resolver.y - 7}
              rx={42}
              ry={21}
              pathLength={1}
              strokeDasharray="1"
              strokeDashoffset="0"
              opacity={0}
              transform={`rotate(-90 ${p.resolver.x} ${p.resolver.y - 7})`}
            />
          </g>
          {(['root', 'tld', 'authoritative'] as const).map((k) => (
            <g key={k} ref={reg1(`node-${k}`)} className={styles.node} data-active="false">
              <Slab cx={p[k].x} cy={p[k].y + 9} w={76} th={6} />
              <Slab cx={p[k].x} cy={p[k].y} w={76} th={6} />
              <circle className={styles.dot} cx={p[k].x} cy={p[k].y} r={2} />
              <circle className={styles.led} cx={p[k].x + 22} cy={p[k].y + 4} r={1.6} />
            </g>
          ))}
          <ellipse ref={reg1('shadow')} className={styles.shadow} rx={6} ry={2.5} visibility="hidden" />
          <polyline ref={reg1('trail')} className={styles.trail} fill="none" visibility="hidden" />
          <g ref={reg1('packet')} visibility="hidden">
            <circle className={styles.packetRing} r={7} />
            <circle className={styles.packet} r={3.5} />
          </g>
        </svg>
        {NODE_KEYS.map((k) => {
          const n = names[k]
          const chip = chipFor[k]
          return (
            <div
              key={k}
              className={styles.label}
              style={{ left: `${(p[k].x / layout.w) * 100}%`, top: `${((p[k].y + layout.labelDy[k]) / layout.h) * 100}%` }}
              data-node={k}
            >
              <span className={styles.name}>
                {k === 'resolver' && n.node?.icon === undefined ? <Cloud size={14} className={styles.cloud} aria-hidden="true" /> : <NodeMark icon={n.node?.icon} color={n.node?.color} />}
                {n.label}
              </span>
              {n.extra ? <span className={styles.meta}>{n.extra}</span> : null}
              {chip ? <span key={k === 'resolver' ? chip : k} className={styles.chip}>{chip}</span> : null}
              {k === 'resolver' && view.cache ? <span key={view.cache} className={styles.cache}>{view.cache}</span> : null}
              {n.node?.detail ? <span className={styles.tag}>{n.node.detail}</span> : null}
            </div>
          )
        })}
        <span ref={reg1('chip')} className={styles.record} />
      </div>
      {controls ? (
        <div className={styles.controls}>
          <button type="button" className={styles.pause} aria-pressed={paused} aria-label={paused ? 'Play' : 'Pause'} onClick={() => setPaused((v) => !v)}>
            {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
          </button>
          <div className={styles.steps} role="group" aria-label="Lookup steps" onKeyDown={onStepKey}>
            {STEPS.map((name, i) => (
              <button
                key={name}
                type="button"
                data-step=""
                className={styles.step}
                aria-label={`Step ${i + 1} of 6, ${name}`}
                aria-current={view.step === i ? 'step' : undefined}
                onClick={() => jump(i)}
              >
                <span className={styles.bar}>
                  <span ref={reg1(`bar${i}`)} className={styles.barFill} />
                </span>
                <span className={styles.stepName}>{name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {caption ? (
        <div className={styles.caption} aria-hidden="true">
          <motion.span key={view.step} className={styles.captionTitle} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
            {TITLES[view.step]}
          </motion.span>
          <motion.span key={`l${view.step}`} className={styles.captionLine} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
            {lines[view.step]}
          </motion.span>
        </div>
      ) : null}
    </figure>
  )
}

/** Same component under the reference name. */
export const DnsResolution = RequestPath

/* ---------- pure state for a moment in the cycle ---------- */

function stepAt(time: number) {
  let step = 0
  for (let i = 0; i < STAGE.length; i += 1) if (time >= STAGE[i]) step = i
  return step
}

interface Cfg {
  domain: string
  address: string
  ttl: number
  lookupMs: number
  cachedMs: number
  tldName: string
  nsHost: string
}

function deriveView(time: number, c: Cfg): View {
  const step = stepAt(time)
  const remaining = 1 - clamp((time - TTL_START) / (TTL_END - TTL_START), 0, 1)
  const expired = time >= TTL_END
  let browser: string
  if (time < 10.4) browser = `Resolving ${Math.round((c.lookupMs * time) / 10.4)} ms`
  else if (time < 12.6) browser = `Connected in ${c.lookupMs} ms`
  else if (time < 14.4) browser = `Resolving ${c.cachedMs} ms`
  else browser = `Connected in ${c.cachedMs} ms`
  let resolver: string
  if (time < 1.9) resolver = 'Ready'
  else if (time < 2.5) resolver = 'Checking cache'
  else if (time < 5.1) resolver = 'Asking root'
  else if (time < 7.7) resolver = `Asking ${c.tldName}`
  else if (time < 10.4) resolver = `Asking ${c.nsHost}`
  else if (time < 12.8) resolver = `Cached for ${c.ttl} s`
  else if (!expired) resolver = 'Cache hit'
  else resolver = 'Cache expired'
  const cache = time >= 10.6 ? (expired ? 'Expired' : `A ${c.address}, TTL ${Math.ceil(c.ttl * remaining)} s`) : ''
  return {
    step,
    browser,
    resolver,
    root: time >= 2.6 ? `Try ${c.tldName}` : '',
    tld: time >= 5.2 ? `Try ${c.nsHost}` : '',
    authoritative: time >= 8.8 ? `Answers ${c.address}` : '',
    cache,
  }
}
