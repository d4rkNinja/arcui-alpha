'use client'
import { AnimatePresence, motion, useAnimationFrame, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react'
import { Pause, Play } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { enter, transitions } from '../../../design-system/motion/presets'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { STATION_PATHS } from './request-path-art'
import styles from './request-path.module.css'

type NodeKey = 'browser' | 'resolver' | 'root' | 'tld' | 'authoritative'
type Record_ = 'query' | 'root' | 'tld' | 'answer'

const NODE_KEYS: NodeKey[] = ['browser', 'resolver', 'root', 'tld', 'authoritative']
const SERVERS = ['root', 'tld', 'authoritative'] as const

/* One clock drives every frame. Each leg is a message travelling along one link. */
const CYCLE = 16
const STAGE = [0, 2.2, 5, 7.8, 10.6, 12.8]
const LEGS: { from: NodeKey; to: NodeKey; start: number; end: number; record: Record_ }[] = [
  { from: 'browser', to: 'resolver', start: 0.2, end: 1.8, record: 'query' },
  { from: 'resolver', to: 'root', start: 2.3, end: 3.4, record: 'query' },
  { from: 'root', to: 'resolver', start: 3.7, end: 4.8, record: 'root' },
  { from: 'resolver', to: 'tld', start: 5.1, end: 6.2, record: 'query' },
  { from: 'tld', to: 'resolver', start: 6.5, end: 7.6, record: 'tld' },
  { from: 'resolver', to: 'authoritative', start: 7.9, end: 9, record: 'query' },
  { from: 'authoritative', to: 'resolver', start: 9.3, end: 10.4, record: 'answer' },
  { from: 'resolver', to: 'browser', start: 10.8, end: 12.3, record: 'answer' },
  { from: 'browser', to: 'resolver', start: 13, end: 13.8, record: 'query' },
  { from: 'resolver', to: 'browser', start: 14.1, end: 14.9, record: 'answer' },
]
/** The resolver holds the answer from the moment it lands. */
const CACHED_AT = LEGS[6].end

const linkOf = (from: NodeKey, to: NodeKey) => (from === 'resolver' ? to : from) as Exclude<NodeKey, 'resolver'>
const ease = (p: number) => (1 - Math.cos(Math.PI * clamp(p, 0, 1))) / 2
const stepAt = (time: number) => STAGE.reduce((step, start, i) => (time >= start ? i : step), 0)
const stepEnd = (i: number) => (i === STAGE.length - 1 ? CYCLE : STAGE[i + 1])
/** The moment inside a step where all of its messages have landed. */
const settledTime = (i: number) => stepEnd(i) - 0.05

interface Frame {
  step: number
  /** Messages that have arrived. */
  done: number
  /** Message in flight, or -1. */
  leg: number
  /** Whole seconds since the answer was cached. */
  age: number
}

function frameAt(time: number, ttl: number): Frame {
  const done = LEGS.filter((leg) => leg.end <= time).length
  const leg = LEGS.findIndex((l) => time >= l.start && time < l.end)
  // The ring and the number drain together, compressed so the change is visible inside one cycle.
  const age = time < CACHED_AT ? 0 : Math.floor(((time - CACHED_AT) / 12) * ttl * 0.2)
  return { step: stepAt(time), done, leg, age }
}

export interface RequestPathNode {
  /** Name of the station. */
  label?: string
  /** Small line under the name, such as an address. */
  meta?: string
  /** One sentence about the station, shown in the caption while it is hovered or focused. */
  detail?: string
  /** Optional mark: a ReactNode, an image URL, or SVG path data. */
  icon?: string | ReactNode
  /** Any CSS color for the mark. */
  color?: string
}

export interface RequestPathProps {
  /** The name being looked up. The registry suffix and the default nameserver are derived from it. */
  domain?: string
  /** The address the nameserver answers with. */
  address?: string
  /** Seconds the resolver keeps the answer. The ring under it drains. */
  ttl?: number
  /** Milliseconds the full lookup takes. */
  lookupMs?: number
  /** Milliseconds the repeat lookup takes while the answer is cached. */
  cachedMs?: number
  /** Overrides per station: name, meta line, detail sentence and mark. */
  nodes?: Partial<Record<NodeKey, RequestPathNode>>
  /** Multiplies the pace. One lookup and repeat takes 16 seconds at 1. 0 holds still. */
  speed?: number
  /** Holds the animation. Paused from the start it shows the finished lookup. */
  paused?: boolean
  /** Any CSS color for the message, lit links, the cache ring and the step bars. Defaults to the theme accent. */
  accent?: string
  /** Shows play, pause and the six step buttons. */
  controls?: boolean
  /** Shows the current step title and one line that narrates it. */
  caption?: boolean
  /** Accessible description. Defaults to a sentence built from the props. */
  label?: string
  /** Class on the root figure. */
  className?: string
  /** Inline styles on the root figure. */
  style?: CSSProperties
}

function NodeMark({ node, fallback }: { node?: RequestPathNode; fallback: NodeKey }) {
  const icon = node?.icon
  const style = node?.color ? { color: node.color } : undefined
  if (icon !== undefined && typeof icon !== 'string') return <span className={styles.mark} style={style}>{icon}</span>
  if (typeof icon === 'string' && /^(https?:|\/|data:)/.test(icon)) return <img className={styles.mark} src={icon} alt="" />
  return (
    <svg className={styles.mark} style={style} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={icon ?? STATION_PATHS[fallback]} />
    </svg>
  )
}

function StepBar({ clock, index }: { clock: MotionValue<number>; index: number }) {
  const scaleX = useTransform(clock, (time) => clamp((time - STAGE[index]) / (stepEnd(index) - STAGE[index] - 0.06), 0, 1))
  return (
    <span className={styles.bar} aria-hidden="true">
      <motion.span className={styles.barFill} style={{ scaleX }} />
    </span>
  )
}

/** Link geometry between measured tiles. Wide layouts fan out to the right, narrow layouts loop down a left rail. */
function measure(diagram: HTMLElement, tiles: Partial<Record<NodeKey, HTMLElement | null>>) {
  const origin = diagram.getBoundingClientRect()
  const box = (key: NodeKey) => {
    const r = tiles[key]!.getBoundingClientRect()
    const left = r.left - origin.left
    const top = r.top - origin.top
    return { left, right: left + r.width, top, bottom: top + r.height, x: left + r.width / 2, y: top + r.height / 2 }
  }
  if (NODE_KEYS.some((key) => !tiles[key])) return null
  const resolver = box('resolver')
  const browser = box('browser')
  const wide = box('root').left > resolver.right
  const paths = {} as Record<Exclude<NodeKey, 'resolver'>, string>
  // Every path is drawn from the resolver outwards, so a message coming back runs it in reverse.
  paths.browser = wide ? `M${resolver.left} ${resolver.y} L${browser.right} ${browser.y}` : `M${resolver.x} ${resolver.top} L${browser.x} ${browser.bottom}`
  SERVERS.forEach((key, i) => {
    const end = box(key)
    if (wide) {
      const half = (end.left - resolver.right) / 2
      paths[key] = `M${resolver.right} ${resolver.y} C${resolver.right + half} ${resolver.y} ${end.left - half} ${end.y} ${end.left} ${end.y}`
    } else {
      const lane = resolver.left - (resolver.left / 4) * (i + 1)
      const radius = Math.min(10, (resolver.left - lane) / 1)
      const from = resolver.y + (i - 1) * 6
      paths[key] = `M${resolver.left} ${from} H${lane + radius} Q${lane} ${from} ${lane} ${from + radius} V${end.y - radius} Q${lane} ${end.y} ${lane + radius} ${end.y} H${end.left}`
    }
  })
  return paths
}

/**
 * A simulated name lookup: the browser asks a resolver, which asks the root, the registry and the nameserver in turn,
 * caches the answer and serves the second lookup from that cache. Play it, or step through it.
 */
export function RequestPath({
  domain = 'app.meridian.dev',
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
  const parts = domain.split('.')
  const tldName = `.${parts[parts.length - 1]}`
  const nsHost = nodes?.authoritative?.meta ?? `ns1.${parts.slice(-2).join('.')}`

  const startAt = pausedProp || reduced ? settledTime(5) : 0
  const clock = useMotionValue(startAt)
  const [frame, setFrame] = useState(() => frameAt(startAt, ttl))
  const [paused, setPaused] = useState(pausedProp)
  const [focusNode, setFocusNode] = useState<NodeKey | null>(null)
  useEffect(() => setPaused(pausedProp), [pausedProp])

  const figure = useRef<HTMLElement>(null)
  const diagram = useRef<HTMLDivElement>(null)
  const tiles = useRef<Partial<Record<NodeKey, HTMLElement | null>>>({})
  const flight = useRef<SVGPathElement>(null)
  const packet = useRef<SVGGElement>(null)
  const chip = useRef<HTMLSpanElement>(null)
  const visible = useRef(true)
  const [paths, setPaths] = useState<ReturnType<typeof measure>>(null)

  useLayoutEffect(() => {
    const node = diagram.current
    if (!node) return
    const update = () => setPaths(measure(node, tiles.current))
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [domain, nodes])

  useEffect(() => {
    const node = figure.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const records: Record<Record_, string> = { query: `A? ${domain}`, root: `Try ${tldName}`, tld: `Try ${nsHost}`, answer: `A ${address}` }

  /* Places the message on its link. Imperative so a frame costs no React render. */
  const place = useCallback((time: number) => {
    const index = LEGS.findIndex((l) => time >= l.start && time < l.end)
    const path = flight.current
    const group = packet.current
    const tag = chip.current
    const box = diagram.current
    if (!path || !group || !tag || !box || !paths) return
    if (index < 0 || reduced) {
      group.style.opacity = '0'
      tag.style.opacity = '0'
      path.style.opacity = '0'
      return
    }
    const leg = LEGS[index]
    const d = paths[linkOf(leg.from, leg.to)]
    if (path.getAttribute('d') !== d) path.setAttribute('d', d)
    if (typeof path.getTotalLength !== 'function') return
    const inward = leg.to === 'resolver'
    const total = path.getTotalLength()
    const u = ease((time - leg.start) / (leg.end - leg.start))
    const point = path.getPointAtLength((inward ? 1 - u : u) * total)
    path.style.opacity = '1'
    path.style.strokeDasharray = `${total}`
    path.style.strokeDashoffset = `${inward ? -(1 - u) * total : (1 - u) * total}`
    group.style.opacity = '1'
    group.style.transform = `translate(${point.x}px, ${point.y}px)`
    tag.style.opacity = '1'
    const width = tag.offsetWidth
    const x = clamp(point.x - width / 2, 0, Math.max(0, box.clientWidth - width))
    // The label keeps to its own lane above the stations and follows the dot across, so it never covers their text.
    tag.style.transform = `translateX(${x}px)`
  }, [paths, reduced])

  const sync = useCallback((time: number) => {
    const next = frameAt(time, ttl)
    setFrame((now) => (now.step === next.step && now.done === next.done && now.leg === next.leg && now.age === next.age ? now : next))
    place(time)
  }, [place, ttl])

  useMotionValueEvent(clock, 'change', sync)
  useLayoutEffect(() => sync(clock.get()), [sync, clock, frame.leg])
  useEffect(() => {
    if (reduced) clock.set(settledTime(pausedProp ? 5 : stepAt(clock.get()) || 5))
  }, [reduced, pausedProp, clock])

  useAnimationFrame((_, delta) => {
    if (reduced || paused || speed === 0 || !visible.current) return
    clock.set((clock.get() + (Math.min(delta, 64) / 1000) * speed) % CYCLE)
  })

  const jump = (i: number) => clock.set(reduced || paused ? settledTime(i) : STAGE[i] + 0.01)

  const onStepKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: buttons.length - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    const target = clamp(next, 0, buttons.length - 1)
    buttons[target].focus()
    jump(target)
  }

  const { step, done, leg, age } = frame
  const info: Record<NodeKey, { label: string; meta: string; detail: string; step: number }> = {
    browser: { label: 'Browser', meta: domain, detail: 'Needs an address before it can open a connection.', step: 0 },
    resolver: { label: 'Resolver', meta: '192.0.2.53', detail: 'Does the walking for you and remembers each answer until it expires.', step: 0 },
    root: { label: 'Root server', meta: 'a.root-servers.net', detail: 'Knows which servers are responsible for every top level domain.', step: 1 },
    tld: { label: `${tldName} registry`, meta: 'TLD server', detail: `Knows the nameservers for every ${tldName} name.`, step: 2 },
    authoritative: { label: 'Nameserver', meta: nsHost, detail: `Holds the records for ${parts.slice(-2).join('.')} and gives the final answer.`, step: 3 },
  }
  NODE_KEYS.forEach((key) => {
    const o = nodes?.[key]
    info[key] = { ...info[key], label: o?.label ?? info[key].label, meta: o?.meta ?? info[key].meta, detail: o?.detail ?? info[key].detail }
  })

  const left = Math.max(0, ttl - age)
  const status: Record<NodeKey, string> = {
    browser: done >= 10 ? `Connected in ${cachedMs} ms` : step === 5 ? 'Asking again' : done >= 8 ? `Connected in ${lookupMs} ms` : 'Waiting for an address',
    resolver: done >= 7 ? `Cached, ${left} s left` : done >= 5 ? 'Asking the nameserver' : done >= 3 ? `Asking ${tldName}` : done >= 1 ? 'Asking the root' : 'Cache is empty',
    root: done >= 3 ? `Try ${tldName}` : done === 2 ? 'Looking up' : 'Not asked yet',
    tld: done >= 5 ? `Try ${nsHost}` : done === 4 ? 'Looking up' : 'Not asked yet',
    authoritative: done >= 7 ? address : done === 6 ? 'Looking up' : 'Not asked yet',
  }
  const answered: Record<NodeKey, boolean> = { browser: done >= 8, resolver: done >= 7, root: done >= 3, tld: done >= 5, authoritative: done >= 7 }
  const inFlight = leg >= 0 ? LEGS[leg] : null
  const active = (key: NodeKey) => (inFlight ? inFlight.from === key || inFlight.to === key : false)
  const visited = (key: NodeKey) => LEGS.slice(0, done).some((l) => linkOf(l.from, l.to) === key)

  const captions = [
    { title: 'Ask the resolver', line: `The browser asks the resolver for ${domain}. Nothing is cached yet.` },
    { title: 'Ask the root', line: `The root server has no address, but points to the ${tldName} registry.` },
    { title: 'Ask the registry', line: `The ${tldName} registry points to ${nsHost}.` },
    { title: 'Get the answer', line: `${nsHost} answers with ${address}.` },
    { title: 'Connect', line: `The resolver keeps the answer for ${ttl} seconds and the browser connects in ${lookupMs} ms.` },
    { title: 'Answer from cache', line: `The second lookup stops at the resolver and takes ${cachedMs} ms.` },
  ]
  const shown = focusNode ? { key: focusNode, title: info[focusNode].label, line: info[focusNode].detail } : { key: String(step), ...captions[step] }
  const description = label ?? `DNS lookup for ${domain}. The browser asks a resolver, which asks a root server, the ${tldName} registry and ${nsHost}. The answer is ${address}, found in ${lookupMs} ms and cached for ${ttl} seconds, so the next lookup takes ${cachedMs} ms.`

  const node = (key: NodeKey) => (
    <button
      type="button"
      className={styles.node}
      data-node={key}
      data-active={active(key)}
      data-answered={answered[key]}
      onClick={() => jump(info[key].step)}
      onPointerEnter={(event) => event.pointerType === 'mouse' && setFocusNode(key)}
      onPointerLeave={() => setFocusNode(null)}
      onFocus={() => setFocusNode(key)}
      onBlur={() => setFocusNode(null)}
    >
      <span className={styles.tile} ref={(el) => { tiles.current[key] = el }}>
        <NodeMark node={nodes?.[key]} fallback={key} />
        {key === 'resolver' ? (
          <svg className={styles.ttl} viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="17" pathLength={1} strokeDasharray="1" strokeDashoffset={done >= 7 ? 1 - left / ttl : 1} />
          </svg>
        ) : null}
      </span>
      <span className={styles.text}>
        <span className={styles.name}>{info[key].label}</span>
        <span className={styles.meta}>{info[key].meta}</span>
        <span className={styles.status}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span key={key === 'resolver' && done >= 7 ? 'cached' : status[key]} initial={enter.initial} animate={enter.animate} exit={{ opacity: 0, transition: transitions.instant }} transition={{ ...transitions.enter, delay: duration.instant }}>{status[key]}</motion.span>
          </AnimatePresence>
        </span>
        <span className={styles.srOnly}>. Show this step.</span>
      </span>
    </button>
  )

  return (
    <figure
      ref={figure}
      className={cx(styles.root, className)}
      style={{ ...(accent ? ({ '--path-accent': accent } as CSSProperties) : null), ...style }}
    >
      <figcaption className={styles.head}>
        <h3 className={styles.title}>How {domain} resolves</h3>
        <p className={styles.lede}>A simulated lookup, then the same question again.</p>
      </figcaption>
      <p className={styles.srOnly}>{description}</p>

      <div ref={diagram} className={styles.diagram}>
        <svg className={styles.links} aria-hidden="true">
          {paths
            ? (Object.keys(paths) as (keyof typeof paths)[]).map((key) => (
                <path key={key} className={styles.link} data-lit={visited(key) || undefined} d={paths[key]} />
              ))
            : null}
          <path ref={flight} className={styles.flight} style={{ opacity: 0 }} />
          <g ref={packet} style={{ opacity: 0 }}>
            <circle className={styles.halo} />
            <circle className={styles.packet} />
          </g>
        </svg>
        {node('browser')}
        {node('resolver')}
        <div className={styles.servers}>
          {SERVERS.map((key) => (
            <div key={key}>{node(key)}</div>
          ))}
        </div>
        <span ref={chip} className={styles.record} style={{ opacity: 0 }} aria-hidden="true">{inFlight ? records[inFlight.record] : ''}</span>
      </div>

      {controls ? (
        <div className={styles.transport}>
          <button type="button" className={styles.play} aria-label={paused || reduced ? 'Play' : 'Pause'} disabled={reduced} onClick={() => setPaused((v) => !v)}>
            {paused || reduced ? <Play size={iconSize.md} aria-hidden="true" /> : <Pause size={iconSize.md} aria-hidden="true" />}
          </button>
          <div className={styles.steps} role="group" aria-label="Lookup steps" onKeyDown={onStepKey}>
            {captions.map((c, i) => (
              <button
                key={c.title}
                type="button"
                className={styles.step}
                title={c.title}
                aria-label={`Step ${i + 1} of 6: ${c.title}`}
                aria-current={step === i ? 'step' : undefined}
                tabIndex={step === i ? 0 : -1}
                onClick={() => jump(i)}
              >
                <StepBar clock={clock} index={i} />
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {caption ? (
        <div className={styles.caption} aria-live={paused || reduced ? 'polite' : 'off'}>
          <motion.div key={shown.key} initial={enter.initial} animate={enter.animate} transition={enter.transition}>
            <p className={styles.captionTitle}>{shown.title}</p>
            <p className={styles.captionLine}>{shown.line}</p>
          </motion.div>
        </div>
      ) : null}
    </figure>
  )
}

/** Same component under the reference name. */
export const DnsResolution = RequestPath

export { RequestPathDemo } from './request-path-demo'
