'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Check, ChevronLeft, ChevronRight, CreditCard, Cloud, ExternalLink, Frame, GitBranch, Hash, HardDrive, Layers, Shapes, ShoppingBag, Sparkles, Triangle, X, Zap } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { duration, easing, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { Button } from '../../actions/button/button'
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
  /** Builds the filter chips. */
  category?: string
  /** The line in the detail card. */
  description?: string
  /** Starting connection status. */
  connected?: boolean
  /** Adds a Docs link to the card. */
  href?: string
}

const mark = (node: ReactNode) => node
const sample: OrbitLogo[] = [
  { name: 'Paylane', icon: mark(<CreditCard size={22} />), color: 'var(--tone-violet)', category: 'Payments', description: 'Starts trials and bills usage' },
  { name: 'Voltbase', icon: mark(<Zap size={22} fill="currentColor" />), color: 'var(--success)', category: 'Dev', description: 'Syncs tables and auth users with your workspace' },
  { name: 'Chatcord', icon: mark(<Hash size={22} />), color: 'var(--tone-orchid)', category: 'Comms', description: 'Posts deploy alerts to your channels' },
  { name: 'Figure', icon: mark(<Shapes size={22} />), color: 'var(--tone-rose)', category: 'Design', description: 'Pulls frames into release pages', connected: true },
  { name: 'Dropbin', icon: mark(<Shapes size={22} />), color: 'var(--tone-sky)', category: 'Storage', description: 'Backs up exports every night' },
  { name: 'Linewise', icon: mark(<Layers size={22} />), color: 'var(--tone-violet)', category: 'Dev', description: 'Turns issues into release notes' },
  { name: 'Shopstand', icon: mark(<ShoppingBag size={22} />), color: 'var(--tone-teal)', category: 'Payments', description: 'Sends new orders to your inbox' },
  { name: 'Gitly', icon: mark(<GitBranch size={22} />), category: 'Dev', description: 'Links commits to launches', connected: true },
  { name: 'Prism', icon: mark(<Triangle size={20} fill="currentColor" />), category: 'Dev', description: 'Comments preview links on builds', connected: true },
  { name: 'Pingbird', icon: mark(<Hash size={22} />), color: 'var(--tone-rose)', category: 'Comms', description: 'Mirrors comments to team chat', connected: true },
  { name: 'Driveway', icon: mark(<HardDrive size={22} />), color: 'var(--tone-amber)', category: 'Storage', description: 'Syncs shared folders' },
  { name: 'Framework', icon: mark(<Frame size={22} />), color: 'var(--tone-sky)', category: 'Design', description: 'Publishes pages from your design files' },
  { name: 'Edgecloud', icon: mark(<Cloud size={22} fill="currentColor" />), color: 'var(--warning)', category: 'Storage', description: 'Caches assets close to readers' },
  { name: 'Petalflow', icon: mark(<Sparkles size={22} />), color: 'var(--tone-violet)', category: 'Comms', description: 'Sends product tours by email' },
]

export interface IntegrationRingProps {
  /** Logos to show. Ten to sixteen read best across two rings. */
  logos?: OrbitLogo[]
  /** Content of the centre disc, such as your product mark. */
  center?: ReactNode
  /** Called when a logo opens, when previous or next steps to another, and with null and -1 when the card closes. */
  onSelect?: (logo: OrbitLogo | null, index: number) => void
  /** Called by Connect. Return a promise to hold the connecting state; a rejection shows Try again. */
  onConnect?: (logo: OrbitLogo, index: number) => void | Promise<unknown>
  /** Id (or name) of the logo open on first render. */
  defaultSelected?: string | null
  /** Controlled id (or name) of the open logo; null closes the card. */
  selected?: string | null
  /** Multiplies the rotation speed. 0 holds the orbit still. */
  speed?: number
  /** Holds the orbit still. */
  paused?: boolean
  /** Label of the first category chip. */
  allLabel?: string
  /** Accessible name of the logo list and the idle panel title. */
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

const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180
const INNER_PERIOD = 64
const OUTER_PERIOD = 88

function place(logos: OrbitLogo[]): Placed[] {
  const n = logos.length
  const innerCount = n >= 8 ? Math.round(n * 0.36) : 0
  const flags = logos.map((_, i) => (innerCount > 0 && Math.floor(((i + 1) * innerCount) / n) > Math.floor((i * innerCount) / n) ? 0 : 1))
  const innerTotal = flags.filter((f) => f === 0).length
  const outerTotal = n - innerTotal
  let inner = 0
  let outer = 0
  return logos.map((l, index) => {
    const ring = flags[index] as 0 | 1
    const base = ring === 0 ? -60 + (inner++ * 360) / Math.max(1, innerTotal) : -80 + (outer++ * 360) / Math.max(1, outerTotal)
    return { ...l, key: l.id ?? l.name, ring, base, index }
  })
}

function Glyph({ icon, color }: { icon: OrbitLogo['icon']; color?: string }) {
  if (typeof icon === 'string') {
    if (/^(\/|https?:|data:)/.test(icon)) return <span className={s.glyph}><img src={icon} alt="" /></span>
    return <span className={s.glyph}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} fill={color ?? 'currentColor'} /></svg></span>
  }
  return <span className={s.glyph} style={{ color }}>{icon}</span>
}

type Connect = 'idle' | 'connecting' | 'error'

/** Integrations orbiting a product mark on two rings. Hover or focus rests the orbit; choose one to open its card. */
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
  const pillId = useId()
  const items = useMemo(() => place(logos), [logos])
  const [category, setCategory] = useState<string | null>(null)
  const [innerSelected, setInnerSelected] = useState<string | null>(defaultSelected)
  const selectedKey = selected !== undefined ? selected : innerSelected
  const selectedItem = items.find((i) => i.key === selectedKey || i.name === selectedKey) ?? null
  const [roving, setRoving] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)
  const [hovering, setHovering] = useState(false)
  const [connected, setConnected] = useState<Record<string, boolean>>(() => Object.fromEntries(logos.map((l) => [l.id ?? l.name, !!l.connected])))
  const [phase, setPhase] = useState<Record<string, Connect>>({})
  const [geo, setGeo] = useState({ size: 460, chip: 50, wide: false })
  const [direction, setDirection] = useState(1)
  const [origin, setOrigin] = useState({ x: 0, y: 0 })
  const [announce, setAnnounce] = useState('')

  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const slots = useRef<Record<string, HTMLLIElement | null>>({})
  const chips = useRef<Record<string, HTMLButtonElement | null>>({})
  const lineRef = useRef<SVGLineElement>(null)
  const timers = useRef<number[]>([])
  const sim = useRef({ angle: [0, 0], vel: [0, 0], target: [null, null] as Array<number | null>, mult: 1, mv: 0, raf: 0, last: 0, visible: true })
  const live = useRef({ items, speed, paused, hold: false, selected: selectedItem, geo, reduced })

  const categories = useMemo(() => Array.from(new Set(items.map((i) => i.category).filter((c): c is string => !!c))), [items])
  const visible = useMemo(() => items.filter((i) => category === null || i.category === category), [items, category])
  const rovingKey = visible.some((i) => i.key === roving) ? roving : (visible.find((i) => i.key === selectedItem?.key)?.key ?? visible[0]?.key ?? null)
  const hold = hovering || focused !== null || selectedItem !== null || category !== null || paused

  const radii = useCallback((size: number, chip: number) => {
    const outer = size / 2 - chip / 2 - 2
    return [outer * 0.58, outer]
  }, [])

  const write = useCallback(() => {
    const st = live.current
    const [rIn, rOut] = radii(st.geo.size, st.geo.chip)
    const { angle } = sim.current
    for (const it of st.items) {
      const el = slots.current[it.key]
      if (!el) continue
      const a = ((it.base + angle[it.ring]) * Math.PI) / 180
      const r = it.ring === 0 ? rIn : rOut
      el.style.transform = `translate(${(Math.cos(a) * r).toFixed(2)}px, ${(Math.sin(a) * r).toFixed(2)}px)`
    }
    const line = lineRef.current
    const sel = st.selected
    if (line && sel) {
      const a = ((sel.base + angle[sel.ring]) * Math.PI) / 180
      const r = sel.ring === 0 ? rIn : rOut
      line.setAttribute('x2', (Math.cos(a) * r).toFixed(2))
      line.setAttribute('y2', (Math.sin(a) * r).toFixed(2))
    }
  }, [radii])

  const frame = useCallback(
    (now: number) => {
      const st = live.current
      const m = sim.current
      const dt = Math.min(0.05, Math.max(0, (now - m.last) / 1000))
      m.last = now
      if (document.hidden || !m.visible) {
        m.raf = 0
        return
      }
      // The turn eases to rest and back on a critically damped spring.
      const want = st.hold ? 0 : 1
      const k = 40
      m.mv += (k * (want - m.mult) - 2 * Math.sqrt(k) * m.mv) * dt
      m.mult += m.mv * dt
      let busy = want === 1 || Math.abs(m.mult) > 0.002 || Math.abs(m.mv) > 0.01
      for (let ring = 0; ring < 2; ring += 1) {
        const target = m.target[ring]
        if (target !== null) {
          const delta = wrap(target - m.angle[ring])
          const stiff = 80
          m.vel[ring] += (stiff * delta - 2 * 0.8 * Math.sqrt(stiff) * m.vel[ring]) * dt
          m.angle[ring] += m.vel[ring] * dt
          if (Math.abs(delta) < 0.05 && Math.abs(m.vel[ring]) < 0.1) {
            m.angle[ring] += delta
            m.vel[ring] = 0
          } else busy = true
        } else {
          m.vel[ring] = 0
          const period = ring === 0 ? INNER_PERIOD : OUTER_PERIOD
          m.angle[ring] += (360 / period) * st.speed * m.mult * dt
        }
      }
      write()
      m.raf = busy ? requestAnimationFrame(frame) : 0
    },
    [write],
  )

  const wake = useCallback(() => {
    const m = sim.current
    if (live.current.reduced) {
      m.mult = 0
      m.mv = 0
      for (let ring = 0; ring < 2; ring += 1) {
        const target = m.target[ring]
        if (target !== null) m.angle[ring] += wrap(target - m.angle[ring])
        m.vel[ring] = 0
      }
      write()
      return
    }
    if (m.raf || document.hidden) return
    m.last = performance.now()
    m.raf = requestAnimationFrame(frame)
  }, [frame, write])

  useEffect(() => {
    live.current = { items, speed, paused, hold, selected: selectedItem, geo, reduced }
  })

  // Where the focus spot sits: right of the ring beside the card, below it on narrow layouts.
  const focusAngle = geo.wide ? 0 : 90

  useEffect(() => {
    const m = sim.current
    const fresh: Array<number | null> = [null, null]
    const norm = (ring: number) => m.angle[ring]
    if (selectedItem) {
      fresh[selectedItem.ring] = norm(selectedItem.ring) + wrap(focusAngle - selectedItem.base - norm(selectedItem.ring))
      const other = selectedItem.ring === 0 ? 1 : 0
      if (selectedItem.ring === 1) {
        // Step the inner ring aside so the connector stays clear.
        const clear = (shift: number) => items.filter((i) => i.ring === 0).every((i) => Math.abs(wrap(i.base + norm(0) + shift - focusAngle)) > 24)
        const shifts = [0, 12, -12, 24, -24, 36, -36, 48, -48]
        const pick = shifts.find(clear)
        fresh[other] = pick === undefined || pick === 0 ? null : norm(0) + pick
      }
    } else if (category !== null) {
      for (const ring of [0, 1]) {
        const match = items.filter((i) => i.ring === ring && i.category === category)
        if (!match.length) continue
        const x = match.reduce((a, i) => a + Math.cos((i.base * Math.PI) / 180), 0)
        const y = match.reduce((a, i) => a + Math.sin((i.base * Math.PI) / 180), 0)
        const mean = (Math.atan2(y, x) * 180) / Math.PI
        fresh[ring] = norm(ring) + wrap(focusAngle - mean - norm(ring))
      }
    }
    m.target = fresh
    wake()
  }, [selectedItem, category, items, focusAngle, wake])

  useEffect(() => {
    wake()
  }, [hold, speed, geo, wake])

  useLayoutEffect(() => {
    const root = rootRef.current
    const stage = stageRef.current
    if (!root || !stage) return
    const measure = () => {
      const chip = stage.querySelector('button')?.offsetWidth ?? 50
      setGeo((g) => {
        const next = { size: stage.offsetWidth || g.size, chip: chip || g.chip, wide: root.offsetWidth >= 760 }
        return next.size === g.size && next.chip === g.chip && next.wide === g.wide ? g : next
      })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(root)
    ro.observe(stage)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const stage = stageRef.current
    const m = sim.current
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
      m.visible = entries[entries.length - 1]?.isIntersecting ?? true
      if (m.visible) wake()
    })
    if (stage) io?.observe(stage)
    const onVisibility = () => {
      if (!document.hidden) wake()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      io?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      cancelAnimationFrame(m.raf)
      m.raf = 0
      for (const t of timers.current) window.clearTimeout(t)
    }
  }, [wake])

  const open = (it: Placed | null, step = 0) => {
    if (it) {
      const stage = chips.current[it.key]
      const panel = panelRef.current
      if (stage && panel && !selectedItem) {
        const a = stage.getBoundingClientRect()
        const b = panel.getBoundingClientRect()
        setOrigin({ x: a.left + a.width / 2 - (b.left + b.width / 2), y: a.top + a.height / 2 - (b.top + b.height / 2) })
      }
      setDirection(step || 1)
      setRoving(it.key)
    }
    if (selected === undefined) setInnerSelected(it ? it.key : null)
    onSelect?.(it, it ? it.index : -1)
    setAnnounce(it ? `${it.name}${it.category ? `, ${it.category}` : ''}, ${connected[it.key] ? 'connected' : 'not connected'}` : 'Card closed')
  }

  const focusChip = (key: string | null) => {
    if (!key) return
    setRoving(key)
    chips.current[key]?.focus()
  }

  const step = (from: Placed, delta: number) => {
    const list = visible
    const at = list.findIndex((i) => i.key === from.key)
    const next = list[(at + delta + list.length) % list.length]
    if (!next) return
    if (selectedItem) open(next, delta)
    else setRoving(next.key)
    focusChip(next.key)
  }

  const onKey = (e: KeyboardEvent, it: Placed) => {
    const list = visible
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault()
      step(it, 1)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      step(it, -1)
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      const next = e.key === 'Home' ? list[0] : list[list.length - 1]
      if (!next) return
      if (selectedItem) open(next, e.key === 'Home' ? -1 : 1)
      focusChip(next.key)
    } else if (e.key === 'Escape' && selectedItem) {
      e.preventDefault()
      open(null)
      focusChip(selectedItem.key)
    }
  }

  const connect = async (it: Placed) => {
    setPhase((p) => ({ ...p, [it.key]: 'connecting' }))
    try {
      if (onConnect) await onConnect(it, it.index)
      else await new Promise<void>((resolve) => timers.current.push(window.setTimeout(resolve, 1100)))
      setConnected((c) => ({ ...c, [it.key]: true }))
      setPhase((p) => ({ ...p, [it.key]: 'idle' }))
      setAnnounce(`${it.name} connected`)
    } catch {
      setPhase((p) => ({ ...p, [it.key]: 'error' }))
      setAnnounce(`${it.name} could not connect`)
    }
  }

  const total = items.length
  const connectedCount = items.filter((i) => connected[i.key]).length
  const [rIn, rOut] = radii(geo.size, geo.chip)
  const half = geo.size / 2
  const fade = { duration: duration.standard, ease: easing.enter }
  const slide = reduced ? { opacity: 0 } : { opacity: 0, x: 16 * direction }

  return (
    <div ref={rootRef} className={[s.root, className].filter(Boolean).join(' ')} style={style}>
      {categories.length > 0 && (
        <LayoutGroup id={pillId}>
          <div className={s.filters} role="group" aria-label="Filter by category">
            {[null, ...categories].map((c) => (
              <button key={c ?? 'all'} type="button" className={s.filter} aria-pressed={category === c} onClick={() => { setCategory(c); if (selectedItem && c !== null && selectedItem.category !== c) open(null); setAnnounce(c ? `${items.filter((i) => i.category === c).length} ${c} integrations` : `All ${total} integrations`) }}>
                {category === c && <motion.span layoutId="orbit-pill" className={s.filterPill} transition={reduced ? { duration: duration.instant } : spring.morph} />}
                <span className={s.filterText}>{c ?? allLabel}</span>
              </button>
            ))}
          </div>
        </LayoutGroup>
      )}
      <div className={s.layout}>
        <div ref={stageRef} className={s.stage} onPointerEnter={(e) => e.pointerType === 'mouse' && setHovering(true)} onPointerLeave={() => setHovering(false)}>
          <svg className={s.rings} viewBox={`${-half} ${-half} ${geo.size} ${geo.size}`} aria-hidden="true">
            <circle className={s.ring} r={rIn} />
            <circle className={s.ring} r={rOut} />
            <line ref={lineRef} className={s.connector} data-on={selectedItem !== null} x1="0" y1="0" x2="0" y2="0" />
          </svg>
          <div className={s.center}>{center ?? <span className={s.mark} aria-hidden="true" />}</div>
          <ul className={s.list} aria-label={label}>
            {items.map((it) => {
              const dim = category !== null && it.category !== category
              const on = connected[it.key]
              const [ri, ro] = [rIn, rOut]
              const a = (it.base * Math.PI) / 180
              const r = it.ring === 0 ? ri : ro
              return (
                <li key={it.key} ref={(el) => { slots.current[it.key] = el }} className={s.slot} style={{ transform: `translate(${(Math.cos(a) * r).toFixed(2)}px, ${(Math.sin(a) * r).toFixed(2)}px)` }}>
                  <button
                    ref={(el) => { chips.current[it.key] = el }}
                    type="button"
                    className={s.chip}
                    aria-pressed={selectedItem?.key === it.key}
                    aria-label={`${it.name}${it.category ? `, ${it.category}` : ''}${on ? ', connected' : ''}`}
                    data-dim={dim}
                    tabIndex={!dim && rovingKey === it.key ? 0 : -1}
                    onClick={() => open(selectedItem?.key === it.key ? null : it)}
                    onKeyDown={(e) => onKey(e, it)}
                    onFocus={() => { setFocused(it.key); setRoving(it.key) }}
                    onBlur={() => setFocused((f) => (f === it.key ? null : f))}
                  >
                    <Glyph icon={it.icon} color={it.color} />
                    {on && <span className={s.badge} aria-hidden="true"><Check size={10} strokeWidth={3} /></span>}
                    <span className={s.tag} aria-hidden="true">{it.name}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
        <div ref={panelRef} className={s.panel}>
          <AnimatePresence mode="popLayout" initial={false}>
            {selectedItem ? (
              <motion.section
                key="card"
                className={s.card}
                aria-label={`${selectedItem.name} details`}
                initial={reduced ? { opacity: 0 } : { opacity: 0, x: origin.x, y: origin.y, scale: 0.2 }}
                animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                exit={{ opacity: 0, transition: { duration: duration.exit, ease: easing.exit } }}
                transition={reduced ? fade : spring.morph}
              >
                <AnimatePresence mode="popLayout" initial={false} custom={direction}>
                  <motion.div key={selectedItem.key} className={s.card} style={{ border: 0, padding: 0, boxShadow: 'none', background: 'transparent' }} initial={slide} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: { duration: duration.exit } }} transition={fade}>
                    <div className={s.cardHead}>
                      <span className={s.cardGlyph}><Glyph icon={selectedItem.icon} color={selectedItem.color} /></span>
                      <div>
                        <h3 className={s.cardTitle}>{selectedItem.name}</h3>
                        <p className={s.cardMeta}>{selectedItem.category ?? 'Integration'}</p>
                      </div>
                      <span className={s.spacer} />
                      <span className={s.status} data-connected={!!connected[selectedItem.key]}>
                        {connected[selectedItem.key] && <Check size={14} aria-hidden="true" />}
                        {connected[selectedItem.key] ? 'Connected' : 'Not connected'}
                      </span>
                    </div>
                    {selectedItem.description && <p className={s.muted}>{selectedItem.description}</p>}
                  </motion.div>
                </AnimatePresence>
                <div className={s.actions}>
                  {!connected[selectedItem.key] && (
                    <Button size="sm" loading={phase[selectedItem.key] === 'connecting'} onClick={() => connect(selectedItem)}>
                      {phase[selectedItem.key] === 'connecting' ? 'Connecting' : phase[selectedItem.key] === 'error' ? 'Try again' : 'Connect'}
                    </Button>
                  )}
                  {selectedItem.href && (
                    <a className={s.docs} href={selectedItem.href} target="_blank" rel="noreferrer">Docs <ExternalLink size={14} aria-hidden="true" /></a>
                  )}
                  <span className={s.spacer} />
                  <Button size="sm" variant="ghost" iconOnly aria-label="Previous integration" onClick={() => { step(selectedItem, -1) }}><ChevronLeft size={16} /></Button>
                  <Button size="sm" variant="ghost" iconOnly aria-label="Next integration" onClick={() => { step(selectedItem, 1) }}><ChevronRight size={16} /></Button>
                  <Button size="sm" variant="ghost" iconOnly aria-label="Close details" onClick={() => { open(null); focusChip(selectedItem.key) }}><X size={16} /></Button>
                </div>
              </motion.section>
            ) : (
              <motion.div key="idle" className={s.idle} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: duration.exit } }} transition={fade}>
                <h3 className={s.title}>{label}</h3>
                <p className={s.muted}>{category ? `${visible.length} ${category}` : `${total} integrations`}, {connectedCount} connected</p>
                <p className={s.hint}>Choose an integration.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <span className={s.live} role="status" aria-live="polite">{announce}</span>
    </div>
  )
}
