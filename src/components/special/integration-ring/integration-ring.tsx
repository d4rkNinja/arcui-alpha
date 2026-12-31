'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Bug, CalendarDays, Check, CreditCard, Database, ExternalLink, GitBranch, HardDrive, Landmark, LifeBuoy, Link2, Mail, MessageSquare, Pause, PenTool, Play, ReceiptText, Webhook, Workflow, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { duration, iconSize, loop } from '../../../design-system/tokens/tokens'
import { draw, fade, swap } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { Button } from '../../actions/button/button'
import AnimatedCounter from '../../data-display/animated-counter/animated-counter'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import s from './integration-ring.module.css'

export interface OrbitLogo {
  /** Stable id. Defaults to the name. */
  id?: string
  /** Display name, also used for the accessible label. */
  name: string
  /** SVG path data on a 24 by 24 viewBox, an image URL for a full colour mark, or any node. */
  icon: string | ReactNode
  /** CSS colour for path data and node icons. Leave out to follow the text colour. */
  color?: string
  /** Builds the filter segments. */
  category?: string
  /** The line under the name. */
  description?: string
  /** Starting connection status. */
  connected?: boolean
  /** Adds a docs link beside the name. */
  href?: string
}

const sample: OrbitLogo[] = [
  { name: 'Git hosting', icon: <GitBranch size={iconSize.lg} />, color: 'var(--foreground)', category: 'Code', description: 'Link commits and pull requests to releases.', connected: true },
  { name: 'Team chat', icon: <MessageSquare size={iconSize.lg} />, color: 'var(--tone-violet)', category: 'Comms', description: 'Post deploy and incident updates to a channel.', connected: true },
  { name: 'Card payments', icon: <CreditCard size={iconSize.lg} />, color: 'var(--tone-sky)', category: 'Money', description: 'Sync charges, refunds and payouts.' },
  { name: 'Cloud drive', icon: <HardDrive size={iconSize.lg} />, color: 'var(--tone-teal)', category: 'Files', description: 'Attach shared files to any project.' },
  { name: 'Error tracking', icon: <Bug size={iconSize.lg} />, color: 'var(--tone-rose)', category: 'Code', description: 'Open an issue when a new error appears.' },
  { name: 'Email', icon: <Mail size={iconSize.lg} />, color: 'var(--tone-amber)', category: 'Comms', description: 'Send receipts and digests from your domain.' },
  { name: 'Invoicing', icon: <ReceiptText size={iconSize.lg} />, color: 'var(--tone-teal)', category: 'Money', description: 'Create invoices from closed deals.', connected: true },
  { name: 'Design files', icon: <PenTool size={iconSize.lg} />, color: 'var(--tone-orchid)', category: 'Files', description: 'Preview frames inside tickets.' },
  { name: 'CI pipelines', icon: <Workflow size={iconSize.lg} />, color: 'var(--tone-sky)', category: 'Code', description: 'Block a release until the checks pass.', connected: true },
  { name: 'Help desk', icon: <LifeBuoy size={iconSize.lg} />, color: 'var(--tone-rose)', category: 'Comms', description: 'Turn support tickets into tasks.' },
  { name: 'Accounting', icon: <Landmark size={iconSize.lg} />, color: 'var(--tone-violet)', category: 'Money', description: 'Post daily totals to the ledger.' },
  { name: 'Data warehouse', icon: <Database size={iconSize.lg} />, color: 'var(--tone-amber)', category: 'Files', description: 'Export every table on a nightly schedule.' },
  { name: 'Webhooks', icon: <Webhook size={iconSize.lg} />, color: 'var(--tone-orchid)', category: 'Code', description: 'Send signed events to your own endpoint.' },
  { name: 'Calendar', icon: <CalendarDays size={iconSize.lg} />, color: 'var(--tone-sky)', category: 'Comms', description: 'Put milestones on the team calendar.' },
]

export interface IntegrationRingProps {
  /** Services to show. Ten to sixteen read best across the two rings. */
  logos?: OrbitLogo[]
  /** Content of the hub in the middle of the rings, such as your product mark. */
  center?: ReactNode
  /** Called when a service is chosen, and with null and -1 when the choice is cleared. */
  onSelect?: (logo: OrbitLogo | null, index: number) => void
  /** Called by Connect. Return a promise to hold the connecting state; a rejection shows Try again. */
  onConnect?: (logo: OrbitLogo, index: number) => void | Promise<unknown>
  /** Id (or name) of the service chosen on first render. */
  defaultSelected?: string | null
  /** Controlled id (or name) of the chosen service; null clears it. */
  selected?: string | null
  /** Multiplies the orbit speed. 0 holds the rings still. */
  speed?: number
  /** Holds the rings still. */
  paused?: boolean
  /** Label of the first filter segment. */
  allLabel?: string
  /** Title under the rings and accessible name of the service list. */
  label?: string
  /** Extra class on the root. */
  className?: string
  /** Inline styles on the root. */
  style?: CSSProperties
}

interface Placed extends OrbitLogo {
  key: string
  ring: 0 | 1
  base: number
  index: number
}

/** The inner ring takes about a third of the services, spread through the list so categories mix. */
function place(logos: OrbitLogo[]): Placed[] {
  const n = logos.length
  const innerCount = n >= 7 ? Math.round(n * 0.36) : 0
  const inner = logos.map((_, i) => Math.floor(((i + 1) * innerCount) / n) > Math.floor((i * innerCount) / n))
  let a = 0
  let b = 0
  return logos.map((logo, index) => {
    const ring = inner[index] ? 1 : 0
    const base = ring === 1 ? 20 + (b++ * 360) / innerCount : -90 + (a++ * 360) / (n - innerCount)
    return { ...logo, key: logo.id ?? logo.name, ring, base, index }
  })
}

interface Geo { w: number; h: number; chip: number }

const INNER = 0.55
const TILT = -7

/** Position, depth scale and stacking for one service at the current orbit angle. */
function spot(item: Placed, angle: number, geo: Geo) {
  const pad = geo.chip / 2 + 6
  const k = item.ring === 0 ? 1 : INNER
  const rx = Math.max(0, geo.w / 2 - pad) * k
  const ry = Math.max(0, geo.h / 2 - pad - 4) * k
  const t = ((item.base + angle) * Math.PI) / 180
  const tilt = geo.w > geo.h * 1.2 ? (TILT * Math.PI) / 180 : 0
  const px = Math.cos(t) * rx
  const py = Math.sin(t) * ry
  return {
    x: px * Math.cos(tilt) - py * Math.sin(tilt),
    y: px * Math.sin(tilt) + py * Math.cos(tilt),
    depth: 0.93 + 0.07 * ((Math.sin(t) + 1) / 2),
  }
}

const css = (p: { x: number; y: number; depth: number }) => `translate(-50%, -50%) translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) scale(${p.depth.toFixed(3)})`

function Glyph({ icon, color }: { icon: OrbitLogo['icon']; color?: string }) {
  if (typeof icon === 'string') {
    if (/^(\/|https?:|data:)/.test(icon)) return <span className={s.glyph}><img src={icon} alt="" /></span>
    return <span className={s.glyph}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} fill={color ?? 'currentColor'} /></svg></span>
  }
  return <span className={s.glyph} style={{ color }}>{icon}</span>
}

type Phase = 'idle' | 'loading' | 'success' | 'error'

/** The old caption leaves before the new one arrives, so two names are never printed on top of each other. */
const textSwap = () => {
  const base = swap(1)
  return { ...base, exit: { ...base.exit, transition: { duration: duration.instant } }, transition: { ...base.transition, delay: duration.instant } }
}

/** Integrations orbiting your product on two tilted rings. Hover or focus one to rest the orbit and draw its connection; choose it to connect. */
export function IntegrationRing({
  logos = sample,
  center,
  onSelect,
  onConnect,
  defaultSelected = null,
  selected,
  speed = 1,
  paused = false,
  allLabel = 'All',
  label = 'Integrations',
  className,
  style,
}: IntegrationRingProps) {
  const reduced = useReducedMotion()
  const items = useMemo(() => place(logos), [logos])
  const categories = useMemo(() => Array.from(new Set(items.map((i) => i.category).filter((c): c is string => !!c))), [items])
  const [category, setCategory] = useState('')
  const [inner, setInner] = useState<string | null>(defaultSelected)
  const selectedKey = selected !== undefined ? selected : inner
  const chosen = items.find((i) => i.key === selectedKey || i.name === selectedKey) ?? null
  const [hovered, setHovered] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)
  const [roving, setRoving] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const [stopped, setStopped] = useState(false)
  const [connected, setConnected] = useState<Record<string, boolean>>(() => Object.fromEntries(logos.map((l) => [l.id ?? l.name, !!l.connected])))
  const [phase, setPhase] = useState<Record<string, Phase>>({})

  const visible = items.filter((i) => !category || i.category === category)
  const rovingKey = visible.some((i) => i.key === roving) ? roving : (visible.find((i) => i.key === chosen?.key)?.key ?? visible[0]?.key)
  const pointed = items.find((i) => i.key === (hovered ?? focused)) ?? null
  const linked = pointed ?? chosen
  const shown = chosen ?? pointed
  const hold = over || focused !== null || chosen !== null || paused || stopped || speed === 0

  const stageRef = useRef<HTMLDivElement>(null)
  const slots = useRef<Record<string, HTMLLIElement | null>>({})
  const chips = useRef<Record<string, HTMLButtonElement | null>>({})
  const lineRef = useRef<SVGLineElement>(null)
  const ringRefs = useRef<(SVGEllipseElement | null)[]>([null, null])
  const timers = useRef<number[]>([])
  const sim = useRef({ angle: 0, rate: 1, geo: { w: 560, h: 360, chip: 48 } as Geo })
  const live = useRef({ items, linked, hold, speed })

  const write = useCallback(() => {
    const { geo, angle } = sim.current
    const { items: list, linked: link } = live.current
    for (const item of list) {
      const el = slots.current[item.key]
      if (!el) continue
      const p = spot(item, item.ring === 0 ? angle : -angle * 1.4, geo)
      el.style.transform = css(p)
      el.style.zIndex = String(Math.round(p.depth * 100))
      if (link?.key === item.key) {
        lineRef.current?.setAttribute('x2', p.x.toFixed(2))
        lineRef.current?.setAttribute('y2', p.y.toFixed(2))
      }
    }
    const pad = geo.chip / 2 + 6
    ringRefs.current.forEach((ring, i) => {
      if (!ring) return
      const k = i === 0 ? 1 : INNER
      ring.setAttribute('rx', String(Math.max(0, geo.w / 2 - pad) * k))
      ring.setAttribute('ry', String(Math.max(0, geo.h / 2 - pad - 4) * k))
      ring.setAttribute('transform', `rotate(${geo.w > geo.h * 1.2 ? TILT : 0})`)
    })
  }, [])

  useLayoutEffect(() => {
    live.current = { items, linked, hold, speed }
    write()
  })

  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const measure = () => {
      const chip = stage.querySelector('button[data-chip]') as HTMLElement | null
      sim.current.geo = { w: stage.offsetWidth || 560, h: stage.offsetHeight || 360, chip: chip?.offsetWidth || 48 }
      write()
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(stage)
    return () => ro.disconnect()
  }, [write])

  // The orbit eases to rest and back rather than stopping dead. It only runs while the stage is on screen.
  useEffect(() => {
    if (reduced) return
    let frame = 0
    let last = performance.now()
    let onScreen = true
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const m = sim.current
      const want = live.current.hold ? 0 : 1
      m.rate += (want - m.rate) * Math.min(1, dt * 6)
      if (m.rate > 0.001) {
        m.angle += (360 / (loop.drift * 2.4)) * live.current.speed * m.rate * dt
        write()
      }
      frame = onScreen ? requestAnimationFrame(tick) : 0
    }
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1]?.isIntersecting ?? true
      if (onScreen && !frame) {
        last = performance.now()
        frame = requestAnimationFrame(tick)
      }
    })
    if (stageRef.current) io?.observe(stageRef.current)
    frame = requestAnimationFrame(tick)
    return () => {
      io?.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [reduced, write])

  useEffect(() => () => { for (const t of timers.current) window.clearTimeout(t) }, [])

  const choose = (item: Placed | null) => {
    if (item) setRoving(item.key)
    if (selected === undefined) setInner(item ? item.key : null)
    onSelect?.(item, item ? item.index : -1)
  }

  const onKey = (e: KeyboardEvent, item: Placed) => {
    const at = visible.findIndex((i) => i.key === item.key)
    let next: Placed | undefined
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = visible[(at + 1) % visible.length]
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = visible[(at - 1 + visible.length) % visible.length]
    else if (e.key === 'Home') next = visible[0]
    else if (e.key === 'End') next = visible[visible.length - 1]
    else if (e.key === 'Escape' && chosen) {
      e.preventDefault()
      choose(null)
      return
    }
    if (!next) return
    e.preventDefault()
    if (chosen) choose(next)
    else setRoving(next.key)
    chips.current[next.key]?.focus()
  }

  const connect = async (item: Placed) => {
    setPhase((p) => ({ ...p, [item.key]: 'loading' }))
    try {
      if (onConnect) await onConnect(item, item.index)
      else await new Promise<void>((resolve) => timers.current.push(window.setTimeout(resolve, 1100)))
      setConnected((c) => ({ ...c, [item.key]: true }))
      setPhase((p) => ({ ...p, [item.key]: 'success' }))
    } catch {
      setPhase((p) => ({ ...p, [item.key]: 'error' }))
    }
  }

  const connectedCount = visible.filter((i) => connected[i.key]).length
  const state = shown ? (phase[shown.key] ?? 'idle') : 'idle'

  return (
    <div className={[s.root, className].filter(Boolean).join(' ')} style={style} data-house="">
      {categories.length > 1 && (
        <SegmentedControl
          className={s.filter}
          label="Filter by category"
          value={category || allLabel}
          onValueChange={(value) => {
            const next = value === allLabel ? '' : value
            setCategory(next)
            if (chosen && next && chosen.category !== next) choose(null)
          }}
          options={[{ value: allLabel, label: allLabel }, ...categories.map((c) => ({ value: c, label: c }))]}
        />
      )}

      <div ref={stageRef} className={s.stage}>
        <svg className={s.orbits} aria-hidden="true">
          <g className={s.centred}>
            <ellipse ref={(el) => { ringRefs.current[0] = el }} className={s.ring} />
            <ellipse ref={(el) => { ringRefs.current[1] = el }} className={s.ring} />
            {linked && (
              <motion.line key={linked.key} ref={lineRef} className={s.connector} data-on={connected[linked.key] || undefined} x1="0" y1="0" x2="0" y2="0" {...(reduced ? {} : draw)} />
            )}
          </g>
        </svg>
        <div className={s.hub} aria-hidden="true">{center ?? <Link2 size={iconSize.xl} />}</div>
        <ul className={s.list} aria-label={label}>
          {items.map((item) => {
            const dim = !!category && item.category !== category
            const on = connected[item.key]
            const p = spot(item, 0, { w: 560, h: 360, chip: 48 })
            return (
              <li key={item.key} ref={(el) => { slots.current[item.key] = el }} className={s.slot} style={{ transform: css(p) }}>
                <button
                  ref={(el) => { chips.current[item.key] = el }}
                  type="button"
                  data-chip=""
                  className={s.chip}
                  aria-pressed={chosen?.key === item.key}
                  aria-label={`${item.name}${on ? ', connected' : ''}`}
                  data-linked={linked?.key === item.key || undefined}
                  data-dim={dim || undefined}
                  disabled={dim}
                  tabIndex={!dim && rovingKey === item.key ? 0 : -1}
                  onClick={() => choose(chosen?.key === item.key ? null : item)}
                  onKeyDown={(e) => onKey(e, item)}
                  onPointerEnter={(e) => { if (e.pointerType === 'mouse') { setHovered(item.key); setOver(true) } }}
                  onPointerLeave={() => { setHovered(null); setOver(false) }}
                  onFocus={(e) => { setRoving(item.key); if (e.currentTarget.matches(':focus-visible')) setFocused(item.key) }}
                  onBlur={() => setFocused((f) => (f === item.key ? null : f))}
                >
                  <Glyph icon={item.icon} color={item.color} />
                  <AnimatePresence initial={false}>
                    {on && (
                      <motion.span key="on" className={s.badge} aria-hidden="true" {...fade}>
                        <Check size={iconSize.xs} strokeWidth={3} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </button>
              </li>
            )
          })}
        </ul>
        {!reduced && speed !== 0 && !paused && (
          <Button variant="ghost" size="sm" iconOnly className={s.pause} aria-label={stopped ? 'Resume orbit' : 'Pause orbit'} onClick={() => setStopped((v) => !v)}>
            {stopped ? <Play size={iconSize.sm} /> : <Pause size={iconSize.sm} />}
          </Button>
        )}
      </div>

      <div className={s.caption}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={shown?.key ?? 'rest'} className={s.captionBody} {...(reduced ? fade : textSwap())}>
            {shown ? (
              <>
                <h3 className={s.title}>{shown.name}</h3>
                <p className={s.line}>{shown.description ?? shown.category}</p>
              </>
            ) : (
              <>
                <h3 className={s.title}>{label}</h3>
                <p className={s.line}>
                  <AnimatedCounter value={visible.length} /> {category ? `in ${category}` : 'available'}, <AnimatedCounter value={connectedCount} /> connected
                </p>
              </>
            )}
          </motion.div>
        </AnimatePresence>
        <div className={s.actions}>
          {chosen ? (
            <>
              {connected[chosen.key] && state !== 'success' ? (
                <span className={s.status}><Check size={iconSize.md} aria-hidden="true" />Connected</span>
              ) : (
                <Button status={state} successLabel="Connected" onClick={() => { if (state !== 'success') void connect(chosen) }}>Connect</Button>
              )}
              {chosen.href && (
                <a className={s.docs} href={chosen.href} target="_blank" rel="noreferrer">Docs <ExternalLink size={iconSize.sm} aria-hidden="true" /></a>
              )}
              <Button variant="ghost" iconOnly aria-label="Clear selection" onClick={() => { choose(null); chips.current[chosen.key]?.focus() }}>
                <X size={iconSize.md} />
              </Button>
            </>
          ) : (
            <p className={s.hint}>{pointed ? (connected[pointed.key] ? 'Connected' : 'Select to connect') : 'Choose an integration'}</p>
          )}
        </div>
      </div>
      <span className={s.live} role="status">
        {chosen ? `${chosen.name}, ${connected[chosen.key] ? 'connected' : state === 'loading' ? 'connecting' : state === 'error' ? 'could not connect' : 'not connected'}` : ''}
      </span>
    </div>
  )
}

export function IntegrationRingDemo() {
  return (
    <div className={s.demo}>
      <IntegrationRing />
      <p className={s.sampleNote}>Sample integrations. Connecting is simulated.</p>
    </div>
  )
}
