'use client'
import { AppWindow, Bell, Database, LayoutDashboard, Warehouse, Webhook } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp } from '../../../utilities/cx'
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
  /** Name of the processing step. */
  label?: string
  /** Hover tag. */
  detail?: string
  /** Word after the live count. */
  countLabel?: string
  /** Number the count starts from. */
  countStart?: number
}

export interface PipelineDiagramProps {
  /** Where records come from. Three read best. */
  sources?: FlowNode[]
  /** Where processed records go. */
  destinations?: FlowNode[]
  /** The processing step in the middle. */
  core?: FlowCore
  /** Multiplies the flow speed. 0 holds still. */
  speed?: number
  /** Holds the flow still, easing to rest. */
  paused?: boolean
  /** Colour of processed records and active paths. Defaults to the accent token. */
  accent?: string
  /** Accessible description. Built from the labels when left out. */
  label?: string
  /** Visible caption under the diagram. */
  caption?: ReactNode
  /** Extra class on the root figure. */
  className?: string
  /** Inline styles on the root figure. */
  style?: CSSProperties
}

const defaultSources: FlowNode[] = [
  { label: 'App', meta: 'Web and iOS', detail: 'Page views and sign ups from the app', icon: <AppWindow size={18} /> },
  { label: 'Database', meta: 'Supabase', detail: 'Row changes from the main database', icon: <Database size={18} />, color: 'var(--success)' },
  { label: 'Events', meta: 'Stripe webhooks', detail: 'Webhook events from payments', icon: <Webhook size={18} />, color: 'var(--tone-violet)' },
]
const defaultDestinations: FlowNode[] = [
  { label: 'Warehouse', meta: 'Every record', detail: 'Every processed record is stored', icon: <Warehouse size={18} /> },
  { label: 'Dashboard', meta: 'Live metrics', detail: 'Aggregates for the live dashboard', icon: <LayoutDashboard size={18} /> },
  { label: 'Alerts', meta: 'Slack', detail: 'About one record in three raises an alert', icon: <Bell size={18} />, color: 'var(--tone-orchid)', share: 0.34 },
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

const HALF = 44
const SAMPLES = 48
const SLOTS = 6
const SLOT = 1.1
const CYCLE = 6.6
const LIFE = 4
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)

function curve(a: Pt, b: Pt, vertical: boolean): Curve {
  const k = (vertical ? Math.abs(b.y - a.y) : Math.abs(b.x - a.x)) * 0.5
  const c1 = vertical ? { x: a.x, y: a.y + k } : { x: a.x + k, y: a.y }
  const c2 = vertical ? { x: b.x, y: b.y - k } : { x: b.x - k, y: b.y }
  const xs: number[] = []
  const ys: number[] = []
  const ls: number[] = []
  let total = 0
  for (let i = 0; i <= SAMPLES; i += 1) {
    const t = i / SAMPLES
    const m = 1 - t
    const x = m ** 3 * a.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t ** 3 * b.x
    const y = m ** 3 * a.y + 3 * m * m * t * c1.y + 3 * m * t * t * c2.y + t ** 3 * b.y
    if (i > 0) total += Math.hypot(x - xs[i - 1], y - ys[i - 1])
    xs.push(x)
    ys.push(y)
    ls.push(total)
  }
  const f = (n: number) => n.toFixed(1)
  return { path: `M${f(a.x)} ${f(a.y)} C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(b.x)} ${f(b.y)}`, total, xs, ys, ls }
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
  for (let i = 0; i <= 6; i += 1) {
    const p = at(c, from + ((to - from) * i) / 6)
    parts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`)
  }
  return parts.join(' ')
}

function build(width: number, sources: FlowNode[], destinations: FlowNode[]): Geometry {
  const compact = width < 440
  const nS = sources.length
  const nD = destinations.length
  const key = (n: FlowNode) => n.id ?? n.label
  if (!compact) {
    const height = Math.round(clamp(width * 0.684, 380, 560))
    const pad = clamp(width * 0.072, 16, 56)
    const w = Math.max(96, Math.min(135, (width - HALF * 2 - pad * 2 - 96) / 2))
    const h = 50
    const cy = height * 0.504
    const cx = width / 2
    const rows = (list: FlowNode[], x: number): Placed[] => {
      const gap = Math.min(height * 0.168, (height - 40 - h) / Math.max(1, list.length - 1))
      return list.map((node, i) => ({ node, key: key(node), x, y: cy + (i - (list.length - 1) / 2) * gap - h / 2, w, h }))
    }
    const src = rows(sources, pad)
    const dst = rows(destinations, width - pad - w)
    const ins = src.map((p, i) => curve({ x: p.x + p.w, y: p.y + h / 2 }, { x: cx - HALF, y: cy + (i - (nS - 1) / 2) * 12 }, false))
    const outs = dst.map((p, j) => curve({ x: cx + HALF, y: cy + (j - (nD - 1) / 2) * 12 }, { x: p.x, y: p.y + h / 2 }, false))
    return { width, height, compact, core: { x: cx, y: cy }, sources: src, destinations: dst, ins, outs }
  }
  const height = 440
  const pad = 12
  const gap = 8
  const h = 44
  const cx = width / 2
  const cy = height / 2 - 12
  const row = (list: FlowNode[], y: number): Placed[] => {
    const w = (width - pad * 2 - gap * (list.length - 1)) / Math.max(1, list.length)
    return list.map((node, i) => ({ node, key: key(node), x: pad + i * (w + gap), y, w, h }))
  }
  const src = row(sources, 16)
  const dst = row(destinations, height - 16 - h)
  const ins = src.map((p, i) => curve({ x: p.x + p.w / 2, y: p.y + h }, { x: cx + (i - (nS - 1) / 2) * 12, y: cy - HALF }, true))
  const outs = dst.map((p, j) => curve({ x: cx + (j - (nD - 1) / 2) * 12, y: cy + HALF }, { x: p.x + p.w / 2, y: p.y }, true))
  return { width, height, compact, core: { x: cx, y: cy }, sources: src, destinations: dst, ins, outs }
}

function Icon({ icon, color }: { icon: FlowNode['icon']; color?: string }) {
  if (icon === undefined) return null
  if (typeof icon === 'string') {
    if (/^(\/|https?:|data:)/.test(icon)) return <span className={s.icon}><img src={icon} alt="" /></span>
    return <span className={s.icon}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} fill={color ?? 'currentColor'} /></svg></span>
  }
  return <span className={s.icon} style={color ? { color } : undefined}>{icon}</span>
}

/** Records travel from sources through a processing core to destinations, with a live count. */
export function PipelineDiagram({
  sources = defaultSources,
  destinations = defaultDestinations,
  core = {},
  speed = 1,
  paused = false,
  accent,
  label,
  caption,
  className,
  style,
}: PipelineDiagramProps) {
  const reduced = useReducedMotion()
  const coreLabel = core.label ?? 'Transform'
  const countLabel = core.countLabel ?? 'processed'
  const countStart = core.countStart ?? 12480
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
  const dashRef = useRef<SVGCircleElement>(null)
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
        const ctr = g.core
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
          const pos = x < 0.5 ? { x: entry.x + (ctr.x - entry.x) * ease(x * 2), y: entry.y + (ctr.y - entry.y) * ease(x * 2) } : { x: ctr.x, y: ctr.y }
          const grow = x < 0.5 ? 0.4 + 0.9 * (x * 2) : 1.3 - 0.3 * ((x - 0.5) * 2)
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
      const angle = sim.current.angle
      put(dashRef.current, 'transform', `rotate(${(angle % 360).toFixed(1)} ${g.core.x} ${g.core.y})`)
      const text = (st.countStart + (still ? 5 : processed)).toLocaleString('en-US')
      const cEl = countRef.current
      if (cEl && cEl.textContent !== `${text} ${countLabel}`) cEl.textContent = `${text} ${countLabel}`
    },
    [countLabel, put],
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
    state.current = { geo, sources, destinations, countStart, speed, paused, hover: hover !== null, reduced }
  })

  useEffect(() => {
    wake()
    if (!reduced) draw(false)
  }, [geo, speed, paused, hover, reduced, wake, draw])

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

  const ariaLabel = label ?? `Data flow: ${sources.map((n) => n.label).join(', ')} go into ${coreLabel}, then to ${destinations.map((n) => n.label).join(', ')}`
  const accentStyle = accent ? ({ '--accent': accent } as CSSProperties) : undefined
  const hotIn = (i: number) => (hover?.side === 'src' ? (hover.i === i ? 'hot' : 'dim') : '')
  const hotOut = (j: number) => (hover?.side === 'dst' ? (hover.i === j ? 'hot' : 'dim') : hover?.side === 'src' ? 'hot' : '')
  const tag = hover
    ? hover.side === 'src'
      ? { p: geo.sources[hover.i], text: sources[hover.i].detail ?? sources[hover.i].label }
      : hover.side === 'dst'
        ? { p: geo.destinations[hover.i], text: destinations[hover.i].detail ?? destinations[hover.i].label }
        : core.detail
          ? { p: { x: geo.core.x - 0, y: geo.core.y + HALF + 40, w: 0, h: 0 }, text: core.detail }
          : null
    : null
  const enter = (side: 'src' | 'dst' | 'core', i: number) => (e: { pointerType: string }) => {
    if (e.pointerType === 'mouse') setHover({ side, i })
  }

  const renderNode = (p: Placed, side: 'src' | 'dst', i: number) => (
    <div
      key={`${side}-${p.key}`}
      ref={(el) => { (side === 'src' ? srcNodes : dstNodes).current[i] = el }}
      className={[s.node, geo.compact ? s.nodeCompact : ''].filter(Boolean).join(' ')}
      data-hover={hover?.side === side && hover.i === i}
      style={{ left: p.x, top: p.y, width: p.w, height: p.h }}
      onPointerEnter={enter(side, i)}
      onPointerLeave={() => setHover(null)}
    >
      {(!geo.compact || p.w >= 110) && <Icon icon={p.node.icon} color={p.node.color} />}
      <span className={s.text}>
        <span className={s.name}>{p.node.label}</span>
        {!geo.compact && p.node.meta && <span className={s.meta}>{p.node.meta}</span>}
      </span>
    </div>
  )

  return (
    <figure ref={rootRef} className={[s.root, className].filter(Boolean).join(' ')} style={{ ...accentStyle, ...style }}>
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
            return <circle key={`dp${p.key}`} ref={(el) => { dstPorts.current[j] = el }} className={s.port} cx={c.xs[SAMPLES]} cy={c.ys[SAMPLES]} r={3.5} />
          })}
          <rect className={s.coreBody} x={geo.core.x - HALF} y={geo.core.y - HALF} width={HALF * 2} height={HALF * 2} rx={22} onPointerEnter={enter('core', 0)} onPointerLeave={() => setHover(null)} />
          <rect className={s.coreEdge} x={geo.core.x - HALF + 4} y={geo.core.y - HALF + 4} width={HALF * 2 - 8} height={HALF * 2 - 8} rx={18} />
          <rect ref={ringRef} className={s.coreRing} x={geo.core.x - HALF - 3} y={geo.core.y - HALF - 3} width={HALF * 2 + 6} height={HALF * 2 + 6} rx={25} opacity={0.3} strokeWidth={1} />
          <circle ref={dashRef} className={s.coreDash} cx={geo.core.x} cy={geo.core.y} r={24} />
          <circle className={s.coreDot} cx={geo.core.x} cy={geo.core.y} r={6} />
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
        {geo.destinations.map((p, j) => renderNode(p, 'dst', j))}
        <div className={s.coreLabel} style={{ left: geo.core.x, top: geo.core.y + HALF + 12 }}>
          <span className={s.coreName}>{coreLabel}</span>
          <span ref={countRef} className={s.count}>{countStart.toLocaleString('en-US')} {countLabel}</span>
        </div>
        {tag && tag.p && <div className={s.tag} style={{ left: tag.p.x + tag.p.w / 2, top: tag.p.y + tag.p.h + 8 }}>{tag.text}</div>}
      </div>
      {caption && <figcaption className={s.caption}>{caption}</figcaption>}
    </figure>
  )
}
