'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Anchor, Archive, Bell, Check, ChevronLeft, ChevronRight, Compass, CreditCard, ExternalLink, Fuel, Landmark, LayoutGrid, Mail, MessageSquare, Radio, Ticket, Users, Waves, Wrench, X, CloudSun } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { iconSize, duration, easing, loop } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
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
  /** Builds the index entries. */
  category?: string
  /** The line in the detail panel. */
  description?: string
  /** Starting connection status. */
  connected?: boolean
  /** Adds a service page link to the detail panel. */
  href?: string
}

const sample: OrbitLogo[] = [
  { name: 'Gangway', icon: <Ticket size={iconSize.xl} />, color: 'var(--tone-sky)', category: 'Ticketing', description: 'Sells foot passenger tickets at the quay kiosks' },
  { name: 'Fareloop', icon: <CreditCard size={iconSize.xl} />, color: 'var(--tone-violet)', category: 'Ticketing', description: 'Charges and refunds fares by card' },
  { name: 'Seatmap', icon: <LayoutGrid size={iconSize.xl} />, color: 'var(--tone-teal)', category: 'Ticketing', description: 'Lets riders pick a deck seat before boarding' },
  { name: 'Tidewatch', icon: <Waves size={iconSize.xl} />, color: 'var(--tone-sky)', category: 'Weather', description: 'Brings tide heights into the timetable', connected: true },
  { name: 'Gullcast', icon: <CloudSun size={iconSize.xl} />, color: 'var(--tone-amber)', category: 'Weather', description: 'Warns of squalls on each route' },
  { name: 'Fogbell', icon: <Bell size={iconSize.xl} />, color: 'var(--tone-rose)', category: 'Weather', description: 'Posts a delay notice when fog closes a harbour' },
  { name: 'Keelbook', icon: <Wrench size={iconSize.xl} />, color: 'var(--tone-teal)', category: 'Fleet', description: 'Logs hull checks and engine service', connected: true },
  { name: 'Bunkerly', icon: <Fuel size={iconSize.xl} />, color: 'var(--tone-amber)', category: 'Fleet', description: 'Orders fuel for each vessel before sailing' },
  { name: 'Crewrota', icon: <Users size={iconSize.xl} />, color: 'var(--tone-violet)', category: 'Fleet', description: 'Builds shift rosters for deck crews', connected: true },
  { name: 'Quaycall', icon: <Radio size={iconSize.xl} />, color: 'var(--tone-orchid)', category: 'Messages', description: 'Sends announcements to the waiting hall' },
  { name: 'Pierpost', icon: <Mail size={iconSize.xl} />, color: 'var(--tone-sky)', category: 'Messages', description: 'Emails sailing changes to ticket holders' },
  { name: 'Signalpad', icon: <MessageSquare size={iconSize.xl} />, color: 'var(--tone-rose)', category: 'Messages', description: 'Texts boarding calls to riders', connected: true },
  { name: 'Ledgerwake', icon: <Landmark size={iconSize.xl} />, color: 'var(--tone-teal)', category: 'Finance', description: 'Posts the day takings to the accounts' },
  { name: 'Dockvault', icon: <Archive size={iconSize.xl} />, category: 'Finance', description: 'Stores signed passenger lists for seven years' },
]

export interface IntegrationRingProps {
  /** Services to show. Ten to sixteen read best across the two lanes. */
  logos?: OrbitLogo[]
  /** Content of the quay square between the lanes, such as your product mark. */
  center?: ReactNode
  /** Called when a service opens, when previous or next steps to another, and with null and -1 when the panel closes. */
  onSelect?: (logo: OrbitLogo | null, index: number) => void
  /** Called by Connect. Return a promise to hold the connecting state; a rejection shows Try again. */
  onConnect?: (logo: OrbitLogo, index: number) => void | Promise<unknown>
  /** Id (or name) of the service open on first render. */
  defaultSelected?: string | null
  /** Controlled id (or name) of the open service; null closes the panel. */
  selected?: string | null
  /** Multiplies the drift speed. 0 holds the lanes still. */
  speed?: number
  /** Holds the lanes still. */
  paused?: boolean
  /** Label of the first index entry. */
  allLabel?: string
  /** Accessible name of the service list and the panel title. */
  label?: string
  /** Extra class on the root. */
  className?: string
  /** Inline styles on the root. */
  style?: CSSProperties
}

interface Placed extends OrbitLogo {
  key: string
  /** Lane 0 drifts right along the top, lane 1 drifts left along the bottom. */
  ring: 0 | 1
  base: number
  index: number
}

const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180
const TOP_PERIOD = loop.drift * 1.6
const BOTTOM_PERIOD = loop.drift * 2.2
const LANE_Y = 0.27

function place(logos: OrbitLogo[]): Placed[] {
  const n = logos.length
  const topCount = n >= 8 ? Math.ceil(n / 2) : 0
  const flags = logos.map((_, i) => (topCount > 0 && Math.floor(((i + 1) * topCount) / n) > Math.floor((i * topCount) / n) ? 0 : 1))
  const topTotal = flags.filter((f) => f === 0).length
  const bottomTotal = n - topTotal
  let top = 0
  let bottom = 0
  return logos.map((l, index) => {
    const ring = flags[index] as 0 | 1
    const base = ring === 0 ? -150 + (top++ * 360) / Math.max(1, topTotal) : -90 + (bottom++ * 360) / Math.max(1, bottomTotal)
    return { ...l, key: l.id ?? l.name, ring, base, index }
  })
}

interface Geo {
  w: number
  h: number
  chip: number
}

/** Where a service sits for a lane angle: a lane is a loop a little longer than the stage, so chips leave one edge and return at the other. */
const spot = (it: Placed, angle: number, g: Geo) => ({
  x: (wrap(it.base + angle) / 360) * (g.w + g.chip * 2),
  y: (it.ring === 0 ? -1 : 1) * g.h * LANE_Y,
})

function Glyph({ icon, color }: { icon: OrbitLogo['icon']; color?: string }) {
  if (typeof icon === 'string') {
    if (/^(\/|https?:|data:)/.test(icon)) return <span className={s.glyph}><img src={icon} alt="" /></span>
    return <span className={s.glyph}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} fill={color ?? 'currentColor'} /></svg></span>
  }
  return <span className={s.glyph} style={{ color }}>{icon}</span>
}

type Connect = 'idle' | 'connecting' | 'error'

/** Harbour services drifting along two ferry lanes past a quay square. Hover or focus rests the lanes; choose a service to open its panel below. */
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
  label = 'Harbour services',
  className,
  style,
}: IntegrationRingProps) {
  const reduced = useReducedMotion()
  const items = useMemo(() => place(logos), [logos])
  const [category, setCategory] = useState<string | null>(null)
  const [innerSelected, setInnerSelected] = useState<string | null>(defaultSelected)
  const selectedKey = selected !== undefined ? selected : innerSelected
  const selectedItem = items.find((i) => i.key === selectedKey || i.name === selectedKey) ?? null
  const [roving, setRoving] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  const [hovering, setHovering] = useState(false)
  const [connected, setConnected] = useState<Record<string, boolean>>(() => Object.fromEntries(logos.map((l) => [l.id ?? l.name, !!l.connected])))
  const [phase, setPhase] = useState<Record<string, Connect>>({})
  const [geo, setGeo] = useState<Geo>({ w: 560, h: 240, chip: 50 })
  const [direction, setDirection] = useState(1)
  const [origin, setOrigin] = useState({ x: 0, y: 0 })
  const [announce, setAnnounce] = useState('')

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
  // The lane brings the open service, or the keyboard-focused one, to the berth at the middle of the stage.
  const anchor = selectedItem ?? (keyboardFocus && focused !== null ? (items.find((i) => i.key === focused) ?? null) : null)

  const write = useCallback(() => {
    const st = live.current
    const { angle } = sim.current
    for (const it of st.items) {
      const el = slots.current[it.key]
      if (!el) continue
      const p = spot(it, angle[it.ring], st.geo)
      el.style.transform = `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px)`
    }
    const line = lineRef.current
    const sel = st.selected
    if (line && sel) {
      const p = spot(sel, angle[sel.ring], st.geo)
      line.setAttribute('x2', p.x.toFixed(2))
      line.setAttribute('y2', p.y.toFixed(2))
    }
  }, [])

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
      // The drift eases to rest and back on a critically damped spring.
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
          const period = ring === 0 ? TOP_PERIOD : -BOTTOM_PERIOD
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

  useEffect(() => {
    const m = sim.current
    const fresh: Array<number | null> = [null, null]
    if (anchor) {
      fresh[anchor.ring] = m.angle[anchor.ring] + wrap(0 - anchor.base - m.angle[anchor.ring])
    } else if (category !== null) {
      for (const ring of [0, 1]) {
        const match = items.filter((i) => i.ring === ring && i.category === category)
        if (!match.length) continue
        const x = match.reduce((a, i) => a + Math.cos((i.base * Math.PI) / 180), 0)
        const y = match.reduce((a, i) => a + Math.sin((i.base * Math.PI) / 180), 0)
        const mean = (Math.atan2(y, x) * 180) / Math.PI
        fresh[ring] = m.angle[ring] + wrap(0 - mean - m.angle[ring])
      }
    }
    m.target = fresh
    wake()
  }, [anchor, category, items, wake])

  useEffect(() => {
    wake()
  }, [hold, speed, geo, wake])

  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const measure = () => {
      const chip = stage.querySelector('button')?.offsetWidth ?? 50
      setGeo((g) => {
        const next = { w: stage.offsetWidth || g.w, h: stage.offsetHeight || g.h, chip: chip || g.chip }
        return next.w === g.w && next.h === g.h && next.chip === g.chip ? g : next
      })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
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
      const chip = chips.current[it.key]
      const panel = panelRef.current
      if (chip && panel && !selectedItem) {
        const a = chip.getBoundingClientRect()
        const b = panel.getBoundingClientRect()
        setOrigin({ x: a.left + a.width / 2 - (b.left + b.width / 2), y: a.top + a.height / 2 - (b.top + b.height / 2) })
      }
      setDirection(step || 1)
      setRoving(it.key)
    }
    if (selected === undefined) setInnerSelected(it ? it.key : null)
    onSelect?.(it, it ? it.index : -1)
    setAnnounce(it ? `${it.name}${it.category ? `, ${it.category}` : ''}, ${connected[it.key] ? 'connected' : 'not connected'}` : 'Panel closed')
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
  const fade = { duration: duration.standard, ease: easing.enter }
  const slide = reduced ? { opacity: 0 } : { opacity: 0, x: 16 * direction }
  const countIn = (c: string | null) => (c === null ? total : items.filter((i) => i.category === c).length)
  const pillMove = reduced ? { duration: duration.instant } : transitions.morph

  return (
    <div className={[s.root, className].filter(Boolean).join(' ')} style={style} data-house="" data-drift={(speed !== 0 && !paused && !hold && !reduced) || undefined}>
      <header className={s.head}>
        <h3 className={s.title}>{label}</h3>
        <span className={s.summary}>{connectedCount} of {total} connected</span>
      </header>
      <div className={s.body}>
        {categories.length > 0 && (
          <div className={s.index} role="group" aria-label="Narrow by kind of service">
            {[null, ...categories].map((c) => (
              <button
                key={c ?? 'all'}
                type="button"
                className={s.entry}
                aria-pressed={category === c}
                onClick={() => {
                  setCategory(c)
                  if (selectedItem && c !== null && selectedItem.category !== c) open(null)
                  setAnnounce(c ? `${countIn(c)} ${c} services` : `All ${total} services`)
                }}
              >
                {category === c && <motion.span layoutId={`${label}-marker`} className={s.marker} transition={pillMove} />}
                <span className={s.entryText}>{c ?? allLabel}</span>
                <span className={s.entryCount}>{countIn(c)}</span>
              </button>
            ))}
          </div>
        )}
        <div className={s.main}>
          <div ref={stageRef} className={s.stage} onPointerEnter={(e) => e.pointerType === 'mouse' && setHovering(true)} onPointerLeave={() => setHovering(false)}>
            <svg className={s.lanes} viewBox={`${-geo.w / 2} ${-geo.h / 2} ${geo.w} ${geo.h}`} aria-hidden="true">
              <line className={s.rail} x1={-geo.w / 2} x2={geo.w / 2} y1={-geo.h * LANE_Y} y2={-geo.h * LANE_Y} />
              <line className={s.rail} x1={-geo.w / 2} x2={geo.w / 2} y1={geo.h * LANE_Y} y2={geo.h * LANE_Y} />
              <line className={s.gate} x1="0" x2="0" y1={-geo.h * LANE_Y} y2={geo.h * LANE_Y} />
              <line ref={lineRef} className={s.connector} data-on={selectedItem !== null} x1="0" y1="0" x2="0" y2="0" />
            </svg>
            <div className={s.center}>{center ?? <Compass className={s.mark} size={iconSize.xl} aria-hidden="true" />}</div>
            <ul className={s.list} aria-label={label}>
              {items.map((it) => {
                const dim = category !== null && it.category !== category
                const on = connected[it.key]
                const p = spot(it, 0, geo)
                return (
                  <li key={it.key} ref={(el) => { slots.current[it.key] = el }} className={s.slot} data-lane={it.ring} style={{ transform: `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px)` }}>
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
                      onFocus={(e) => { setFocused(it.key); setRoving(it.key); setKeyboardFocus(e.currentTarget.matches(':focus-visible')) }}
                      onBlur={() => { setFocused((f) => (f === it.key ? null : f)); setKeyboardFocus(false) }}
                    >
                      <Glyph icon={it.icon} color={it.color} />
                      {on && <span className={s.badge} aria-hidden="true"><Check size={iconSize.xs} strokeWidth={3} /></span>}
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
                  key="detail"
                  className={s.detail}
                  aria-label={`${selectedItem.name} details`}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, x: origin.x, y: origin.y, scale: 0.2 }}
                  animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                  exit={{ opacity: 0, transition: transitions.exit }}
                  transition={reduced ? fade : transitions.morph}
                >
                  <AnimatePresence mode="popLayout" initial={false} custom={direction}>
                    <motion.div key={selectedItem.key} className={s.detailBody} initial={slide} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: transitions.exit }} transition={fade}>
                      <div className={s.detailHead}>
                        <span className={s.detailGlyph}><Glyph icon={selectedItem.icon} color={selectedItem.color} /></span>
                        <div>
                          <h4 className={s.detailTitle}>{selectedItem.name}</h4>
                          <p className={s.detailMeta}>{selectedItem.category ?? 'Service'}</p>
                        </div>
                        <span className={s.spacer} />
                        <span className={s.status} data-connected={!!connected[selectedItem.key]}>
                          {connected[selectedItem.key] && <Check size={iconSize.sm} aria-hidden="true" />}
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
                      <a className={s.docs} href={selectedItem.href} target="_blank" rel="noreferrer">Service page <ExternalLink size={iconSize.sm} aria-hidden="true" /></a>
                    )}
                    <span className={s.spacer} />
                    <Button size="sm" variant="ghost" iconOnly aria-label="Previous service" onClick={() => { step(selectedItem, -1) }}><ChevronLeft size={iconSize.md} /></Button>
                    <Button size="sm" variant="ghost" iconOnly aria-label="Next service" onClick={() => { step(selectedItem, 1) }}><ChevronRight size={iconSize.md} /></Button>
                    <Button size="sm" variant="ghost" iconOnly aria-label="Close details" onClick={() => { open(null); focusChip(selectedItem.key) }}><X size={iconSize.md} /></Button>
                  </div>
                </motion.section>
              ) : (
                <motion.div key="idle" className={s.idle} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: transitions.exit }} transition={fade}>
                  <p className={s.idleLine}><Anchor size={iconSize.md} aria-hidden="true" />{category ? `${visible.length} ${category} services on the lanes` : `${total} services on the lanes`}</p>
                  <p className={s.hint}>Choose a service to bring it to the berth.</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
      <span className={s.live} role="status" aria-live="polite">{announce}</span>
    </div>
  )
}

/** Preview: the service lanes sit inside a harbour operations workspace. They rest until a service is chosen or the drift control is switched on. */
export function IntegrationRingDemo() {
  const uid = useId()
  const [drift, setDrift] = useState(false)

  return (
    <section className={s.demo} data-house aria-labelledby={`${uid}-title`}>
      <header className={s.demoBar}>
        <div className={s.demoHeading}>
          <h3 id={`${uid}-title`} className={s.demoTitle}>Harbour link-up board</h3>
          <p className={s.demoSub}>Evening ferry operations · service connections</p>
        </div>
        <div className={s.driftControl} role="group" aria-label="Lane drift">
          <span className={s.driftLabel}>Lane drift</span>
          <span className={s.driftButtons}>
            <button type="button" className={s.driftButton} aria-pressed={!drift} onClick={() => setDrift(false)}>Still</button>
            <button type="button" className={s.driftButton} aria-pressed={drift} onClick={() => setDrift(true)}>Drift</button>
          </span>
        </div>
      </header>
      <IntegrationRing speed={drift ? 0.75 : 0} className={s.demoRing} />
      <p className={s.sampleNote}>Sample services. Connections are simulated; no external accounts are contacted.</p>
    </section>
  )
}
