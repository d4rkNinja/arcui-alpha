'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { motion, useAnimationFrame } from 'motion/react'
import { Pause, Play } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { LOAF_PATH, STATION_PATHS } from './request-path-art'
import styles from './request-path.module.css'

/* ---------- timeline: one 16 second clock drives every frame ---------- */

const CYCLE = 16
const STAGE = [0, 2.4, 5, 7.6, 10.2, 12.6]
const SETTLE = [2.2, 4.9, 7.5, 10.1, 12.4, 14.4]
const TTL_START = 10.3
const TTL_END = 15.2
const STEPS = ['Ask', 'Hub', 'Registry', 'Depot', 'Reply', 'Note']
const TITLES = ['Cafe tablet', 'Regional hub', 'Registry', 'Depot desk', 'Confirmed', 'Pinned note']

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

/* ---------- geometry: five stations down a rail, with side loops for the far hops ---------- */

type NodeKey = 'browser' | 'resolver' | 'root' | 'tld' | 'authoritative'
interface Pt {
  x: number
  y: number
}
const NODE_KEYS: NodeKey[] = ['browser', 'resolver', 'root', 'tld', 'authoritative']
const ROUTE_NODES: NodeKey[][] = [['browser', 'resolver'], ['resolver', 'root'], ['resolver', 'tld'], ['resolver', 'authoritative']]
const ROW = 64
const RAIL = 72
const TRUNK = 18
const rowY = (i: number) => i * ROW + ROW / 2
const stop = (lane: number, i: number): Pt => ({ x: lane, y: rowY(i) })

interface Route {
  d: string
  a: Pt
  b: Pt
  at: (u: number) => Pt
}

/** Builds a path through the points with rounded corners and a lookup by fraction of its length. */
function makeRoute(pts: Pt[], radius: number): Route {
  const first = pts[0]
  const last = pts[pts.length - 1]
  const samples: Pt[] = [first]
  let d = `M${first.x} ${first.y}`
  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = pts[i - 1]
    const cur = pts[i]
    const next = pts[i + 1]
    const lenIn = Math.hypot(cur.x - prev.x, cur.y - prev.y) || 1
    const lenOut = Math.hypot(next.x - cur.x, next.y - cur.y) || 1
    const r = Math.min(radius, lenIn / 2, lenOut / 2)
    const enter = { x: cur.x - ((cur.x - prev.x) / lenIn) * r, y: cur.y - ((cur.y - prev.y) / lenIn) * r }
    const leave = { x: cur.x + ((next.x - cur.x) / lenOut) * r, y: cur.y + ((next.y - cur.y) / lenOut) * r }
    d += ` L${enter.x} ${enter.y} Q${cur.x} ${cur.y} ${leave.x} ${leave.y}`
    samples.push(enter)
    for (let k = 1; k <= 6; k += 1) {
      const s = k / 6
      samples.push({
        x: (1 - s) * (1 - s) * enter.x + 2 * (1 - s) * s * cur.x + s * s * leave.x,
        y: (1 - s) * (1 - s) * enter.y + 2 * (1 - s) * s * cur.y + s * s * leave.y,
      })
    }
  }
  d += ` L${last.x} ${last.y}`
  samples.push(last)
  const len = [0]
  for (let i = 1; i < samples.length; i += 1) len.push(len[i - 1] + Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y))
  const total = len[len.length - 1] || 1
  const at = (u: number): Pt => {
    const goal = clamp(u, 0, 1) * total
    let i = 1
    while (i < samples.length - 1 && len[i] < goal) i += 1
    const span = len[i] - len[i - 1] || 1
    const s = clamp((goal - len[i - 1]) / span, 0, 1)
    return { x: samples[i - 1].x + (samples[i].x - samples[i - 1].x) * s, y: samples[i - 1].y + (samples[i].y - samples[i - 1].y) * s }
  }
  return { d, a: first, b: last, at }
}

const ROUTES: Route[] = [
  makeRoute([stop(TRUNK, 0), stop(TRUNK, 1)], 6),
  makeRoute([stop(TRUNK, 1), stop(TRUNK, 2)], 6),
  makeRoute([stop(TRUNK, 1), stop(40, 1), stop(40, 3), stop(TRUNK, 3)], 8),
  makeRoute([stop(TRUNK, 1), stop(60, 1), stop(60, 4), stop(TRUNK, 4)], 8),
]

const ease = (p: number) => (1 - Math.cos(Math.PI * clamp(p, 0, 1))) / 2

/* ---------- props ---------- */

export interface RequestPathNode {
  /** Name shown on the station row. */
  label?: string
  /** Small line next to the name, such as an address. */
  meta?: string
  /** Text shown in a tag when the pointer rests on the row. */
  detail?: string
  /** Optional mark: a ReactNode, an image URL, or SVG path data. */
  icon?: string | ReactNode
  /** Any CSS color for the mark. */
  color?: string
}

export interface RequestPathProps {
  /** The name being asked about. The registry suffix and the default depot desk are derived from it. */
  domain?: string
  /** The address the depot desk replies with. */
  address?: string
  /** Seconds the dispatch desk keeps the reply pinned. The note counts it down. */
  ttl?: number
  /** Milliseconds the full ask takes, counted up in the tablet status. */
  lookupMs?: number
  /** Milliseconds the repeat ask takes when the note is still pinned. */
  cachedMs?: number
  /** Overrides per station: name, meta line, hover detail and mark. */
  nodes?: Partial<Record<NodeKey, RequestPathNode>>
  /** Multiplies the pace. One ask and repeat cycle takes 16 seconds at 1. 0 holds still. */
  speed?: number
  /** Holds the animation. Paused from the start it shows the repeat ask with every stop answered. */
  paused?: boolean
  /** Any CSS color for the moving packet, lit routes, the countdown and the step bars. Defaults to the theme accent. */
  accent?: string
  /** Shows the step index with the pause button. */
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

function NodeMark({ node, fallback }: { node?: RequestPathNode; fallback: NodeKey }) {
  const icon = node?.icon
  const style = node?.color ? { color: node.color } : undefined
  if (icon === undefined) {
    return (
      <svg className={styles.mark} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={STATION_PATHS[fallback]} />
      </svg>
    )
  }
  if (typeof icon !== 'string') return <span className={styles.mark} style={style}>{icon}</span>
  if (/^(https?:|\/|data:)/.test(icon)) return <img className={styles.mark} src={icon} alt="" width={16} height={16} />
  return (
    <svg className={styles.mark} style={style} viewBox="0 0 24 24" aria-hidden="true">
      <path d={icon} fill="currentColor" />
    </svg>
  )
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

/** A simulated name lookup for a cafe order tablet: hub, registry and depot desk stops, a pinned reply that counts down, and a faster repeat ask. */
export function RequestPath({
  domain = 'orders.marrow-lane.bake',
  address = '198.51.100.42',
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
  const cfg: Cfg = { domain, address, ttl, lookupMs, cachedMs, tldName, nsHost }
  const [view, setView] = useState<View>(() => deriveView(startT, cfg))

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
    // packet, trail and the record it carries
    let shown = false
    let carried = settled ? `A ${address} pinned` : 'Nothing in flight'
    if (!settled) {
      let index = -1
      for (let i = 0; i < LEGS.length; i += 1) if (LEGS[i].start <= time) index = i
      if (index >= 0) {
        const leg = LEGS[index]
        const next = LEGS[index + 1]
        const route = ROUTES[leg.route]
        const dir = (u: number) => route.at(leg.rev ? 1 - u : u)
        let pt: Pt
        let rec = leg.rec
        let p = 1
        if (time <= leg.end) {
          p = ease((time - leg.start) / (leg.end - leg.start))
          pt = dir(p)
          shown = true
        } else {
          pt = leg.rev ? route.a : route.b
          const chained = next && next.start - leg.end <= 0.7
          if (chained) rec = next.rec
          shown = Boolean(chained) || time - leg.end < 0.5
        }
        if (shown) {
          const moving = time <= leg.end
          attr('packet', 'transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`)
          const trail: string[] = []
          if (moving) for (let k = 5; k >= 0; k -= 1) {
            const q = dir(Math.max(0, p - k * 0.03))
            trail.push(`${q.x.toFixed(1)},${q.y.toFixed(1)}`)
          }
          attr('trail', 'points', trail.join(' '))
          const words = { query: `A? ${domain}`, root: `NS ${tldName}`, tld: `NS ${nsHost}`, answer: `A ${address}` }
          carried = words[rec]
        }
      }
    }
    attr('packet', 'visibility', shown ? 'visible' : 'hidden')
    attr('trail', 'visibility', shown ? 'visible' : 'hidden')
    text('wire', carried)
    // countdown under the dispatch desk and the confirmed loaf on the tablet
    const remaining = 1 - clamp((time - TTL_START) / (TTL_END - TTL_START), 0, 1)
    const countOn = time >= TTL_START
    css('ttl', 'transform', `scaleX(${remaining.toFixed(3)})`)
    css('ttl', 'opacity', countOn && remaining > 0 ? String(fade) : '0')
    const loaf = clamp((time - 11.4) / 0.8, 0, 1) * (time < 15.4 ? 1 : fade)
    attr('loaf', 'opacity', String(loaf))
    // step bars
    const step = stepAt(time)
    for (let i = 0; i < 6; i += 1) {
      const end = i === 5 ? CYCLE : STAGE[i + 1]
      const p = settled ? (i <= step ? 1 : 0) : clamp((time - STAGE[i]) / (end - STAGE[i]), 0, 1)
      css(`bar${i}`, 'transform', `scaleX(${p.toFixed(3)})`)
    }
    // active stations
    const near = (n: NodeKey) => {
      if (settled) return false
      if (n === 'resolver' && ((time > 1.9 && time < 10.4) || (time > 12.8 && time < 14.5))) return true
      return LEGS.some((l) => ROUTE_NODES[l.route].includes(n) && time >= l.start - 0.2 && time <= l.end + 0.5)
    }
    for (const n of NODE_KEYS) {
      const on = String(near(n))
      attr(`node-${n}`, 'data-active', on)
      attr(`dot-${n}`, 'data-active', on)
    }
    // discrete view
    const nextView = deriveView(time, cfg)
    const key = JSON.stringify(nextView)
    if (key !== lastView.current) {
      lastView.current = key
      setView(nextView)
    }
  }

  const applyRef = useRef(apply)
  useEffect(() => {
    applyRef.current = apply
  })

  useLayoutEffect(() => {
    applyRef.current(reduced ? (pausedProp ? 14.4 : SETTLE[stepAt(t.current)]) : t.current, reduced)
  }, [reduced, pausedProp, address, domain, ttl, lookupMs, cachedMs, nodes])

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

  const names: { [K in NodeKey]: { label: string; meta?: string } } = {
    browser: { label: nodes?.browser?.label ?? 'Cafe tablet', meta: nodes?.browser?.meta },
    resolver: { label: nodes?.resolver?.label ?? 'Dispatch desk', meta: nodes?.resolver?.meta },
    root: { label: nodes?.root?.label ?? 'Regional hub', meta: nodes?.root?.meta },
    tld: { label: nodes?.tld?.label ?? `${tldName} registry`, meta: nodes?.tld?.meta },
    authoritative: { label: nodes?.authoritative?.label ?? 'Depot desk', meta: nsHost },
  }
  const description =
    label ??
    `Ask for ${domain}: the cafe tablet asks the dispatch desk, which asks the regional hub, the ${tldName} registry and the depot desk ${nsHost}. The reply is ${address}, found in ${lookupMs} ms and pinned for ${ttl} seconds, so the next ask takes ${cachedMs} ms.`
  const status: { [K in NodeKey]: string } = { browser: view.browser, resolver: view.resolver, root: view.root, tld: view.tld, authoritative: view.authoritative }
  const lines = [
    `The cafe tablet asks the dispatch desk where ${domain} lives.`,
    `The regional hub has no address, but names the ${tldName} registry.`,
    `The ${tldName} registry names the depot desk ${nsHost}.`,
    `${nsHost} replies with the address ${address}.`,
    `The dispatch desk pins the reply for ${ttl} seconds and the tablet connects.`,
    `The next ask is answered from the pinned note in ${cachedMs} ms until the time runs out.`,
  ]
  const reg1 = (id: string) => (el: Element | null) => {
    reg.current[id] = el
  }
  const side = controls || caption

  return (
    <figure
      ref={figure}
      data-house=""
      className={cx(styles.root, className)}
      style={{ ...(accent ? ({ '--path-accent': accent } as CSSProperties) : null), ...style }}
    >
      <div className={styles.panel}>
        <div className={styles.head}>
          <h3 className={styles.title}>Where {domain} lives</h3>
          {controls ? (
            <button type="button" className={styles.pause} aria-pressed={paused} aria-label={paused ? 'Play' : 'Pause'} onClick={() => setPaused((v) => !v)}>
              {paused ? <Play size={iconSize.md} aria-hidden="true" /> : <Pause size={iconSize.md} aria-hidden="true" />}
            </button>
          ) : null}
        </div>
        <div className={styles.body} data-side={side || undefined}>
          <div className={styles.path}>
            <div
              ref={reg1('stage')}
              className={styles.ledger}
              role="img"
              aria-label={description}
              onPointerEnter={() => {
                hover.current = true
              }}
              onPointerLeave={() => {
                hover.current = false
              }}
            >
              <svg className={styles.rail} width={RAIL} height={ROW * 5} viewBox={`0 0 ${RAIL} ${ROW * 5}`} aria-hidden="true">
                {ROUTES.map((route, r) => (
                  <g key={r}>
                    <path className={styles.route} d={route.d} />
                    <path ref={reg1(`lit${r}`)} className={styles.lit} d={route.d} pathLength={1} strokeDasharray="1" strokeDashoffset="1" />
                  </g>
                ))}
                {NODE_KEYS.map((k, i) => (
                  <circle key={k} ref={reg1(`dot-${k}`)} className={styles.dot} cx={TRUNK} cy={rowY(i)} r={5} data-active="false" />
                ))}
                <polyline ref={reg1('trail')} className={styles.trail} fill="none" visibility="hidden" />
                <g ref={reg1('packet')} visibility="hidden">
                  <circle className={styles.packetRing} r={8} />
                  <circle className={styles.packet} r={4} />
                </g>
              </svg>
              <ol className={styles.rows}>
                {NODE_KEYS.map((k) => {
                  const n = names[k]
                  const node = nodes?.[k]
                  const chip = status[k]
                  return (
                    <li key={k} ref={reg1(`node-${k}`)} className={styles.row} data-active="false" data-node={k}>
                      <span className={styles.line}>
                        <NodeMark node={node} fallback={k} />
                        <span className={styles.name}>{n.label}</span>
                        {n.meta ? <span className={styles.meta}>{n.meta}</span> : null}
                        {k === 'browser' ? (
                          <svg ref={reg1('loaf')} className={styles.loaf} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity={0}>
                            <path d={LOAF_PATH} />
                          </svg>
                        ) : null}
                      </span>
                      <span className={styles.notes}>
                        {chip ? <span key={k === 'resolver' ? chip : k} className={styles.chip}>{chip}</span> : null}
                        {k === 'resolver' && view.cache ? <span key={view.cache} className={styles.cache}>{view.cache}</span> : null}
                      </span>
                      {k === 'resolver' ? <span ref={reg1('ttl')} className={styles.ttl} style={{ opacity: 0 }} /> : null}
                      {node?.detail ? <span className={styles.tag}>{node.detail}</span> : null}
                    </li>
                  )
                })}
              </ol>
            </div>
            <div className={styles.wire}>
              <span className={styles.wireLabel}>Carrying</span>
              <span ref={reg1('wire')} className={styles.wireText} />
            </div>
          </div>
          {side ? (
            <div className={styles.index}>
              {controls ? (
                <div className={styles.steps} role="group" aria-label="Stages of the ask" onKeyDown={onStepKey}>
                  {STEPS.map((name, i) => (
                    <button
                      key={name}
                      type="button"
                      data-step=""
                      className={styles.step}
                      aria-label={`${i + 1} ${name}, step ${i + 1} of 6`}
                      aria-current={view.step === i ? 'step' : undefined}
                      onClick={() => jump(i)}
                    >
                      <span className={styles.stepNo} aria-hidden="true">{i + 1}</span>{' '}
                      <span className={styles.stepName}>{name}</span>
                      <span className={styles.bar}>
                        <span ref={reg1(`bar${i}`)} className={styles.barFill} />
                      </span>
                    </button>
                  ))}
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
            </div>
          ) : null}
        </div>
      </div>
    </figure>
  )
}

/** Same component under the reference name. */
export const DnsResolution = RequestPath

export { RequestPathDemo } from './request-path-demo'

/* ---------- pure state for a moment in the cycle ---------- */

function stepAt(time: number) {
  let step = 0
  for (let i = 0; i < STAGE.length; i += 1) if (time >= STAGE[i]) step = i
  return step
}

function deriveView(time: number, c: Cfg): View {
  const step = stepAt(time)
  const remaining = 1 - clamp((time - TTL_START) / (TTL_END - TTL_START), 0, 1)
  const expired = time >= TTL_END
  let browser: string
  if (time < 10.4) browser = `Asking, ${Math.round((c.lookupMs * time) / 10.4)} ms`
  else if (time < 12.6) browser = `Linked in ${c.lookupMs} ms`
  else if (time < 14.4) browser = `Asking again, ${c.cachedMs} ms`
  else browser = `Linked in ${c.cachedMs} ms`
  let resolver: string
  if (time < 1.9) resolver = 'Idle'
  else if (time < 2.5) resolver = 'Checking notes'
  else if (time < 5.1) resolver = 'Asking the hub'
  else if (time < 7.7) resolver = `Asking ${c.tldName}`
  else if (time < 10.4) resolver = `Asking ${c.nsHost}`
  else if (time < 12.8) resolver = `Reply pinned for ${c.ttl} s`
  else if (!expired) resolver = 'Pinned note found'
  else resolver = 'Pinned note expired'
  const cache = time >= 10.6 ? (expired ? 'Expired' : `A ${c.address}, ${Math.ceil(c.ttl * remaining)} s left`) : ''
  return {
    step,
    browser,
    resolver,
    root: time >= 2.6 ? `Points to ${c.tldName}` : '',
    tld: time >= 5.2 ? `Points to ${c.nsHost}` : '',
    authoritative: time >= 8.8 ? `Replies ${c.address}` : '',
    cache,
  }
}
