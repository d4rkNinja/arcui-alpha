'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AppWindow, Bell, ChartColumn, CreditCard, Database, LifeBuoy, Pause, Play } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import s from './pipeline-diagram.module.css'

export interface FlowNode {
  /** Stable id. Defaults to the label. */
  id?: string
  /** One or two words. */
  label: string
  /** Second line, hidden on narrow layouts. */
  meta?: string
  /** One line shown in the hover tag. */
  detail?: string
  /** Image URL for a full colour mark, SVG path data on a 24 by 24 viewBox, or any node. */
  icon?: string | ReactNode
  /** CSS colour for path data and node icons. */
  color?: string
  /** Destinations only: 0 to 1, thins a destination evenly (0.34 receives about every third record). */
  share?: number
}

export interface FlowCore {
  /** Name of the processing step, shown on the central card. */
  label?: string
  /** Hover tag. */
  detail?: string
  /** Word after the live count. */
  countLabel?: string
  /** Number the count starts from. */
  countStart?: number
}

export interface PipelineDiagramProps {
  /** Where records come from, laid out in a row across the top. Two or three read best. */
  sources?: FlowNode[]
  /** Where processed records go, listed down a branch below the sorting bar. */
  destinations?: FlowNode[]
  /** The sorting bar between them. */
  core?: FlowCore
  /** Multiplies the flow speed. 0 holds still. */
  speed?: number
  /** Holds the flow still, easing to rest. */
  paused?: boolean
  /** Colour of processed records and active routes. Defaults to the accent token. */
  accent?: string
  /** Accessible description. Built from the labels when left out. */
  label?: string
  /** Visible note under the diagram. Pass null to hide it. */
  caption?: ReactNode
  /** Extra class on the root figure. */
  className?: string
  /** Inline styles on the root figure. */
  style?: CSSProperties
}

const defaultSources: FlowNode[] = [
  { label: 'Product app', meta: 'Usage events', detail: 'Clicks and sessions from the web app', icon: <AppWindow size={iconSize.lg} />, color: 'var(--tone-violet)' },
  { label: 'Billing', meta: 'Invoices', detail: 'Payments, refunds and plan changes', icon: <CreditCard size={iconSize.lg} />, color: 'var(--tone-sky)' },
  { label: 'Support desk', meta: 'Tickets', detail: 'New and resolved support tickets', icon: <LifeBuoy size={iconSize.lg} />, color: 'var(--tone-amber)' },
]
const defaultDestinations: FlowNode[] = [
  { label: 'Warehouse', meta: 'Every record', detail: 'Every record is stored for later queries', icon: <Database size={iconSize.lg} />, color: 'var(--tone-teal)' },
  { label: 'Dashboards', meta: 'Live metrics', detail: 'Metrics update as records arrive', icon: <ChartColumn size={iconSize.lg} />, color: 'var(--tone-sky)' },
  { label: 'Alerts', meta: 'About 1 in 3', detail: 'About every third record matches an alert rule', icon: <Bell size={iconSize.lg} />, color: 'var(--tone-rose)', share: 0.34 },
]

interface Pt {
  x: number
  y: number
}

interface Curve {
  path: string
  total: number
  xs: number[]
  ys: number[]
  ls: number[]
}

interface Placed {
  node: FlowNode
  key: string
  x: number
  y: number
  w: number
  h: number
}

interface Geometry {
  width: number
  height: number
  compact: boolean
  core: Pt
  barX: number
  barW: number
  barTop: number
  exit: Pt
  sources: Placed[]
  destinations: Placed[]
  ins: Curve[]
  outs: Curve[]
}

interface RecordEls {
  dot: SVGCircleElement | null
  dotTrail: SVGPolylineElement | null
  core: SVGRectElement | null
  out: Array<{ square: SVGRectElement | null; trail: SVGPolylineElement | null }>
}

const HUB_H = 104
const TILE_H = 88
const GAP_Y = 96
const SLOTS = 6
const SLOT = 1.1
const CYCLE = 6.6
const LIFE = 4
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const mix = (a: Pt, b: Pt, u: number): Pt => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u })

/** A smooth S curve sampled into points, so records can be placed anywhere along it. */
function route(a: Pt, b: Pt): Curve {
  const xs: number[] = []
  const ys: number[] = []
  const ls: number[] = []
  const bend = (b.y - a.y) * 0.55
  let total = 0
  for (let i = 0; i <= 32; i += 1) {
    const u = i / 32
    const v = 1 - u
    const x = v * v * v * a.x + 3 * v * v * u * a.x + 3 * v * u * u * b.x + u * u * u * b.x
    const y = v * v * v * a.y + 3 * v * v * u * (a.y + bend) + 3 * v * u * u * (b.y - bend) + u * u * u * b.y
    if (i > 0) total += Math.hypot(x - xs[i - 1], y - ys[i - 1])
    xs.push(x)
    ys.push(y)
    ls.push(total)
  }
  const path = xs.map((x, i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${ys[i].toFixed(1)}`).join(' ')
  return { path, total, xs, ys, ls }
}

function at(c: Curve, frac: number): Pt {
  const target = clamp(frac, 0, 1) * c.total
  let i = 1
  while (i < c.ls.length - 1 && c.ls[i] < target) i += 1
  const span = c.ls[i] - c.ls[i - 1] || 1
  const u = (target - c.ls[i - 1]) / span
  return { x: c.xs[i - 1] + (c.xs[i] - c.xs[i - 1]) * u, y: c.ys[i - 1] + (c.ys[i] - c.ys[i - 1]) * u }
}

function poly(c: Curve, from: number, to: number) {
  const parts: string[] = []
  for (let i = 0; i <= 12; i += 1) {
    const p = at(c, from + ((to - from) * i) / 12)
    parts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`)
  }
  return parts.join(' ')
}

function build(width: number, sources: FlowNode[], destinations: FlowNode[]): Geometry {
  const compact = width < 440
  const nS = Math.max(sources.length, 1)
  const nD = Math.max(destinations.length, 1)
  const key = (n: FlowNode) => n.id ?? n.label
  const pad = compact ? 8 : 20
  const gap = compact ? 6 : 12
  const row = (nodes: FlowNode[], n: number, y: number): Placed[] => {
    const slot = (width - pad * 2) / n
    const w = Math.min(slot - gap, 168)
    return nodes.map((node, i) => ({ node, key: key(node), x: pad + (i + 0.5) * slot - w / 2, y, w, h: TILE_H }))
  }
  const barTop = 16 + TILE_H + GAP_Y
  const barW = Math.min(width - pad * 2, 240)
  const barX = (width - barW) / 2
  const dstTop = barTop + HUB_H + GAP_Y
  const src = row(sources, nS, 16)
  const dst = row(destinations, nD, dstTop)
  const fan = (i: number, n: number) => width / 2 + (i - (n - 1) / 2) * Math.min(24, barW / (n + 1))
  const ins = src.map((p, i) => route({ x: p.x + p.w / 2, y: p.y + p.h }, { x: fan(i, nS), y: barTop }))
  const outs = dst.map((p, j) => route({ x: fan(j, nD), y: barTop + HUB_H }, { x: p.x + p.w / 2, y: p.y }))
  return { width, height: dstTop + TILE_H + 16, compact, core: { x: width / 2, y: barTop + HUB_H / 2 }, barX, barW, barTop, exit: { x: width / 2, y: barTop + HUB_H }, sources: src, destinations: dst, ins, outs }
}

function Icon({ icon, color }: { icon: FlowNode['icon']; color?: string }) {
  if (icon === undefined) return null
  if (typeof icon === 'string') {
    if (/^(\/|https?:|data:)/.test(icon)) return <span className={s.icon}><img src={icon} alt="" /></span>
    return <span className={s.icon}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} fill={color ?? 'currentColor'} /></svg></span>
  }
  return <span className={s.icon} style={color ? { color } : undefined}>{icon}</span>
}

/** Records travel down curved routes from the sources into a central step, then fan out to the destinations. The central step carries the live count. */
export function PipelineDiagram({
  sources = defaultSources,
  destinations = defaultDestinations,
  core = {},
  speed = 1,
  paused = false,
  accent,
  label,
  caption = 'Sample data. The records and the count are simulated.',
  className,
  style,
}: PipelineDiagramProps) {
  const reduced = useReducedMotion()
  const coreLabel = core.label ?? 'Transform'
  const countLabel = core.countLabel ?? 'records processed'
  const countStart = core.countStart ?? 12480
  // Moving records can be stopped from the diagram itself.
  const [held, setHeld] = useState(false)
  const still = paused || held
  const rootRef = useRef<HTMLElement>(null)
  const [width, setWidth] = useState(760)
  const [hover, setHover] = useState<{ side: 'src' | 'dst' | 'core'; i: number } | null>(null)
  const geo = useMemo(() => build(width, sources, destinations), [width, sources, destinations])
  const recs = useRef<RecordEls[]>(Array.from({ length: SLOTS }, () => ({ dot: null, dotTrail: null, core: null, out: [] })))
  const srcPorts = useRef<Array<SVGCircleElement | null>>([])
  const dstPorts = useRef<Array<SVGCircleElement | null>>([])
  const srcNodes = useRef<Array<HTMLDivElement | null>>([])
  const dstNodes = useRef<Array<HTMLDivElement | null>>([])
  const ringRef = useRef<SVGRectElement>(null)
  const countRef = useRef<HTMLSpanElement>(null)
  const cache = useRef(new WeakMap<Element, Record<string, string>>())
  const sim = useRef({ t: 2.4, spd: 1, sv: 0, angle: 0, raf: 0, last: 0, visible: true })
  const state = useRef({ geo, sources, destinations, countStart, speed, paused, hover: false, reduced })

  const put = useCallback((el: Element | null, attr: string, value: string) => {
    if (!el) return
    const known = cache.current.get(el) ?? {}
    if (known[attr] === value) return
    known[attr] = value
    cache.current.set(el, known)
    el.setAttribute(attr, value)
  }, [])

  const draw = useCallback(
    (still: boolean) => {
      const st = state.current
      const g = st.geo
      const nS = st.sources.length
      const nD = st.destinations.length
      const t = sim.current.t
      const sourceActive = new Array<boolean>(nS).fill(false)
      const destActive = new Array<boolean>(nD).fill(false)
      let bump = 0
      let processed = 0
      for (let k = 0; k < SLOTS; k += 1) {
        const r = recs.current[k]
        const hide = () => {
          put(r.dot, 'opacity', '0')
          put(r.dotTrail, 'opacity', '0')
          put(r.core, 'opacity', '0')
          for (const o of r.out) {
            put(o.square, 'opacity', '0')
            put(o.trail, 'opacity', '0')
          }
        }
        if (still) {
          hide()
          if (k < nS) {
            const p = at(g.ins[k], 0.5)
            put(r.dot, 'transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`)
            put(r.dot, 'opacity', '1')
          }
          if (k === 0) {
            r.out.forEach((o, j) => {
              if (!g.outs[j]) return
              const p = at(g.outs[j], 0.5)
              put(o.square, 'transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`)
              put(o.square, 'opacity', '1')
            })
          }
          continue
        }
        const local = t - k * SLOT
        if (local < 0) {
          hide()
          continue
        }
        const cyc = Math.floor(local / CYCLE)
        const u = (local - cyc * CYCLE) / LIFE
        const n = cyc * SLOTS + k
        const started = Math.floor((local - 0.43 * LIFE) / CYCLE)
        if (local >= 0.43 * LIFE) processed += started + 1
        if (u >= 1) {
          hide()
          continue
        }
        const si = k % nS
        const inC = g.ins[si]
        const entry = at(inC, 1)
        const exit = g.exit
        if (u < 0.36) {
          const e = ease(u / 0.36)
          const p = at(inC, e)
          put(r.dot, 'transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`)
          put(r.dot, 'opacity', String(Math.min(1, u / 0.04).toFixed(2)))
          put(r.dotTrail, 'points', poly(inC, Math.max(0, e - 0.14), e))
          put(r.dotTrail, 'opacity', e > 0.02 ? '1' : '0')
          if (u < 0.25) sourceActive[si] = true
        } else {
          put(r.dot, 'opacity', '0')
          put(r.dotTrail, 'opacity', '0')
        }
        if (u >= 0.36 && u < 0.5) {
          const x = (u - 0.36) / 0.14
          const pos = x < 0.4 ? mix(entry, { x: entry.x, y: exit.y }, ease(x / 0.4)) : mix({ x: entry.x, y: exit.y }, exit, ease((x - 0.4) / 0.6))
          const grow = 0.6 + 0.4 * x + 0.3 * Math.sin(Math.PI * x)
          put(r.core, 'transform', `translate(${pos.x.toFixed(1)} ${pos.y.toFixed(1)}) scale(${grow.toFixed(2)})`)
          put(r.core, 'opacity', '1')
          bump = Math.max(bump, Math.sin((Math.PI * x)))
        } else put(r.core, 'opacity', '0')
        // Pick the destinations that take this record, evenly thinned by share.
        let primary = -1
        const takes = st.destinations.map((d, j) => {
          const share = d.share ?? 1
          const yes = Math.floor((n + 1) * share + 1e-9) > Math.floor(n * share + 1e-9)
          if (yes && primary < 0) primary = j
          return yes
        })
        for (let j = 0; j < nD; j += 1) {
          const o = r.out[j]
          if (!o) continue
          if (u >= 0.5 && takes[j]) {
            const e = ease(Math.min(1, (u - 0.5) / 0.44))
            const p = at(g.outs[j], e)
            const fadeIn = j === primary ? 1 : Math.min(1, (u - 0.5) / 0.1)
            const fadeOut = u > 0.94 ? 1 - (u - 0.94) / 0.06 : 1
            put(o.square, 'transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`)
            put(o.square, 'opacity', (fadeIn * fadeOut).toFixed(2))
            put(o.trail, 'points', poly(g.outs[j], Math.max(0, e - 0.16), e))
            put(o.trail, 'opacity', (fadeIn * fadeOut * (e > 0.02 ? 1 : 0)).toFixed(2))
            if (u > 0.88) destActive[j] = true
          } else {
            put(o.square, 'opacity', '0')
            put(o.trail, 'opacity', '0')
          }
        }
      }
      sourceActive.forEach((a, i) => {
        put(srcPorts.current[i], 'data-active', String(a))
        put(srcNodes.current[i], 'data-active', String(a))
      })
      destActive.forEach((a, j) => {
        put(dstPorts.current[j], 'data-active', String(a))
        put(dstNodes.current[j], 'data-active', String(a))
      })
      put(ringRef.current, 'opacity', (0.3 + 0.6 * bump).toFixed(2))
      put(ringRef.current, 'stroke-width', (1 + 2 * bump).toFixed(2))
      const text = (st.countStart + (still ? 5 : processed)).toLocaleString('en-US')
      const cEl = countRef.current
      if (cEl && cEl.textContent !== text) cEl.textContent = text
    },
    [put],
  )

  const frame = useCallback(
    (now: number) => {
      const m = sim.current
      const st = state.current
      const dt = Math.min(0.05, Math.max(0.001, (now - m.last) / 1000))
      m.last = now
      if (document.hidden || !m.visible) {
        m.raf = 0
        return
      }
      const target = st.paused ? 0 : st.speed * (st.hover ? 0.6 : 1)
      const k = 30
      m.sv += (k * (target - m.spd) - 2 * Math.sqrt(k) * m.sv) * dt
      m.spd += m.sv * dt
      m.t += dt * m.spd
      m.angle += dt * m.spd * 24
      draw(false)
      const rest = target === 0 && Math.abs(m.spd) < 0.002 && Math.abs(m.sv) < 0.01
      if (rest) {
        m.spd = 0
        m.sv = 0
      }
      m.raf = rest ? 0 : requestAnimationFrame(frame)
    },
    [draw],
  )

  const wake = useCallback(() => {
    const m = sim.current
    if (state.current.reduced) {
      draw(true)
      return
    }
    if (m.raf || document.hidden) return
    m.last = performance.now()
    m.raf = requestAnimationFrame(frame)
  }, [draw, frame])

  useEffect(() => {
    state.current = { geo, sources, destinations, countStart, speed, paused: still, hover: hover !== null, reduced }
  })

  useEffect(() => {
    wake()
    if (!reduced) draw(false)
  }, [geo, speed, still, hover, reduced, wake, draw])

  useLayoutEffect(() => {
    const node = rootRef.current
    if (!node) return
    const measure = () => {
      if (node.offsetWidth) setWidth((w) => (w === node.offsetWidth ? w : node.offsetWidth))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(node)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const node = rootRef.current
    const m = sim.current
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
      m.visible = entries[entries.length - 1]?.isIntersecting ?? true
      if (m.visible) wake()
    })
    if (node) io?.observe(node)
    const onVisibility = () => {
      if (!document.hidden) wake()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      io?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      cancelAnimationFrame(m.raf)
      m.raf = 0
    }
  }, [wake])

  const ariaLabel = label ?? `Data flow: ${sources.map((n) => n.label).join(', ')} go through ${coreLabel}, then to ${destinations.map((n) => n.label).join(', ')}`
  const accentStyle = accent ? ({ '--accent': accent } as CSSProperties) : undefined
  const hotIn = (i: number) => (hover?.side === 'src' ? (hover.i === i ? 'hot' : 'dim') : '')
  const hotOut = (j: number) => (hover?.side === 'dst' ? (hover.i === j ? 'hot' : 'dim') : hover?.side === 'src' ? 'hot' : '')
  const tag = hover
    ? hover.side === 'src'
      ? { p: geo.sources[hover.i], text: sources[hover.i].detail ?? sources[hover.i].label }
      : hover.side === 'dst'
        ? { p: geo.destinations[hover.i], text: destinations[hover.i].detail ?? destinations[hover.i].label }
        : core.detail
          ? { p: { x: geo.core.x, y: geo.barTop + HUB_H, w: 0, h: 0 }, text: core.detail }
          : null
    : null
  const enter = (side: 'src' | 'dst' | 'core', i: number) => (e: { pointerType: string }) => {
    if (e.pointerType === 'mouse') setHover({ side, i })
  }

  const renderNode = (p: Placed, side: 'src' | 'dst', i: number) => (
    <div
      key={`${side}-${p.key}`}
      ref={(el) => { (side === 'src' ? srcNodes : dstNodes).current[i] = el }}
      className={s.node}
      data-side={side}
      data-hover={hover?.side === side && hover.i === i}
      style={{ left: p.x, top: p.y, width: p.w, height: p.h }}
      onPointerEnter={enter(side, i)}
      onPointerLeave={() => setHover(null)}
    >
      {<Icon icon={p.node.icon} color={p.node.color} />}
      <span className={s.text}>
        <span className={s.name}>{p.node.label}</span>
        {!geo.compact && p.node.meta && <span className={s.meta}>{p.node.meta}</span>}
      </span>
    </div>
  )

  const lastX = (c: Curve) => c.xs[c.xs.length - 1]
  const lastY = (c: Curve) => c.ys[c.ys.length - 1]

  return (
    <figure ref={rootRef} className={[s.root, className].filter(Boolean).join(' ')} data-house="" style={{ ...accentStyle, ...style }}>
      <div className={s.canvas} role="img" aria-label={ariaLabel} style={{ height: geo.height }}>
        <svg className={s.svg} viewBox={`0 0 ${geo.width} ${geo.height}`} aria-hidden="true">
          {geo.ins.map((c, i) => <path key={`in${i}`} className={s.path} d={c.path} data-state={hotIn(i)} />)}
          {geo.outs.map((c, j) => <path key={`out${j}`} className={s.path} d={c.path} data-state={hotOut(j)} />)}
          {geo.sources.map((p, i) => {
            const c = geo.ins[i]
            return <circle key={`sp${p.key}`} ref={(el) => { srcPorts.current[i] = el }} className={s.port} cx={c.xs[0]} cy={c.ys[0]} r={3.5} />
          })}
          {geo.destinations.map((p, j) => {
            const c = geo.outs[j]
            return <circle key={`dp${p.key}`} ref={(el) => { dstPorts.current[j] = el }} className={s.port} cx={lastX(c)} cy={lastY(c)} r={3.5} />
          })}
          <rect ref={ringRef} className={s.coreRing} x={geo.barX - 4} y={geo.barTop - 4} width={geo.barW + 8} height={HUB_H + 8} rx={24} opacity={0.3} strokeWidth={1} />
          {Array.from({ length: SLOTS }, (_, k) => (
            <g key={`rec${k}`}>
              <polyline ref={(el) => { recs.current[k].dotTrail = el }} className={s.rawTrail} points="" opacity={0} />
              <circle ref={(el) => { recs.current[k].dot = el }} className={s.raw} r={4.5} opacity={0} />
              {destinations.map((d, j) => (
                <polyline key={`t${d.id ?? d.label}`} ref={(el) => { (recs.current[k].out[j] ??= { square: null, trail: null }).trail = el }} className={s.doneTrail} points="" opacity={0} />
              ))}
              <rect ref={(el) => { recs.current[k].core = el }} className={s.done} x={-4.5} y={-4.5} width={9} height={9} rx={1.5} opacity={0} />
              {destinations.map((d, j) => (
                <rect key={`q${d.id ?? d.label}`} ref={(el) => { (recs.current[k].out[j] ??= { square: null, trail: null }).square = el }} className={s.done} x={-4.5} y={-4.5} width={9} height={9} rx={1.5} opacity={0} />
              ))}
            </g>
          ))}
        </svg>
        {geo.sources.map((p, i) => renderNode(p, 'src', i))}
        <div className={s.hub} style={{ left: geo.barX, top: geo.barTop, width: geo.barW, height: HUB_H }} onPointerEnter={enter('core', 0)} onPointerLeave={() => setHover(null)}>
          <span className={s.title}>{coreLabel}</span>
          <span ref={countRef} className={s.count}>{countStart.toLocaleString('en-US')}</span>
          <span className={s.countLabel}>{countLabel}</span>
        </div>
        {geo.destinations.map((p, j) => renderNode(p, 'dst', j))}
        {tag && tag.p && <div className={s.tag} style={{ left: clamp(tag.p.x + tag.p.w / 2, 80, geo.width - 80), top: tag.p.y + tag.p.h + 8 }}>{tag.text}</div>}
      </div>
      <figcaption className={s.foot}>
        {caption && <span>{caption}</span>}
        {!reduced && !paused && (
          <Button variant="ghost" size="sm" onClick={() => setHeld(!held)}>
            {held ? <Play size={iconSize.sm} aria-hidden="true" /> : <Pause size={iconSize.sm} aria-hidden="true" />}
            {held ? 'Play flow' : 'Pause flow'}
          </Button>
        )}
      </figcaption>
    </figure>
  )
}
