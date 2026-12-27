'use client'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Clock, Moon, Sun } from 'lucide-react'
import { worldLand, WORLD } from '../marketing/stats-band/stats-band-world'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { clamp, cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { branchArt } from './offices-map-art'
import s from './offices-map.module.css'

export interface Office {
  id: string
  city: string
  country: string
  lat: number
  lon: number
  /** IANA time zone, for example Europe/Lisbon. */
  timeZone: string
  address: string
  headcount: number
  /** Names shown as faces in the branch details. */
  team: string[]
  photo: { src: string; alt: string }
  /** Where the label sits on wide maps, so close branches do not overlap. */
  labelSide?: 'left' | 'right' | 'top' | 'bottom'
}

export interface OfficesMapProps {
  /** Branches with city, country, position, time zone, address, headcount, team faces and picture. */
  offices?: Office[]
  /** Heading. */
  title?: string
  /** Line under the heading. */
  description?: string
  /** Controlled id of the branch whose details are open. Leave out for uncontrolled use. */
  activeOfficeId?: string | null
  /** Called when a branch is hovered, focused, tapped or closed. */
  onActiveOfficeChange?: (id: string | null) => void
  /** Local desk hours, start inclusive and end exclusive. Weekends count as closed. */
  workingHours?: [number, number]
  /** Sends arcs between open branches on a loop while the map is in view. */
  autoplay?: boolean
  /** Extra class on the section. */
  className?: string
}

export const sampleOffices: Office[] = [
  { id: 'portland', city: 'Portland', country: 'USA', lat: 45.52, lon: -122.68, timeZone: 'America/Los_Angeles', address: '14 Cedar Wharf, unit 3', headcount: 9, team: ['Ingrid Valtonen', 'Rafael Odhiambo', 'Mirela Szabo'], photo: { src: branchArt('hammer'), alt: 'Drawing of a hammer on a pegboard' }, labelSide: 'top' },
  { id: 'montreal', city: 'Montréal', country: 'Canada', lat: 45.5, lon: -73.57, timeZone: 'America/Toronto', address: '220 Rue des Ateliers', headcount: 12, team: ['Théo Marchetti', 'Amara Lindgren', 'Guillermo Faye'], photo: { src: branchArt('saw'), alt: 'Drawing of a handsaw on a pegboard' }, labelSide: 'bottom' },
  { id: 'porto', city: 'Porto', country: 'Portugal', lat: 41.15, lon: -8.61, timeZone: 'Europe/Lisbon', address: 'Rua da Forja 41', headcount: 7, team: ['Beatriz Anand', 'Casimir Dlamini', 'Odette Varga'], photo: { src: branchArt('spade'), alt: 'Drawing of a spade on a pegboard' }, labelSide: 'bottom' },
  { id: 'leeds', city: 'Leeds', country: 'United Kingdom', lat: 53.8, lon: -1.55, timeZone: 'Europe/London', address: '6 Millrace Yard', headcount: 11, team: ['Fenella Osei', 'Hugo Brennan', 'Sanaa Petrov'], photo: { src: branchArt('wrench'), alt: 'Drawing of a spanner on a pegboard' }, labelSide: 'left' },
  { id: 'gothenburg', city: 'Gothenburg', country: 'Sweden', lat: 57.71, lon: 11.97, timeZone: 'Europe/Stockholm', address: 'Verktygsgatan 8', headcount: 8, team: ['Linnea Achterberg', 'Mohan Dupree', 'Tove Karanja'], photo: { src: branchArt('ladder'), alt: 'Drawing of a stepladder on a pegboard' }, labelSide: 'right' },
  { id: 'nairobi', city: 'Nairobi', country: 'Kenya', lat: -1.29, lon: 36.82, timeZone: 'Africa/Nairobi', address: '31 Jua Kali Lane', headcount: 14, team: ['Wanjiru Eriksen', 'Dario Mbatha', 'Hester Quill'], photo: { src: branchArt('drill'), alt: 'Drawing of a power drill on a pegboard' }, labelSide: 'left' },
  { id: 'chennai', city: 'Chennai', country: 'India', lat: 13.08, lon: 80.27, timeZone: 'Asia/Kolkata', address: '9 Anna Workshop Street', headcount: 10, team: ['Kavya Rosenthal', 'Lorcan Adeyemi', 'Pia Nakamura-Wells'], photo: { src: branchArt('wheel'), alt: 'Drawing of a bicycle wheel on a pegboard' }, labelSide: 'bottom' },
  { id: 'melbourne', city: 'Melbourne', country: 'Australia', lat: -37.81, lon: 144.96, timeZone: 'Australia/Melbourne', address: '77 Brunswick Foundry Road', headcount: 6, team: ['Aroha Whitlock', 'Isidore Bangura', 'Dagny Pereira'], photo: { src: branchArt('roller'), alt: 'Drawing of a paint roller on a pegboard' }, labelSide: 'bottom' },
]

const defaultHours: [number, number] = [9, 18]

/* The map shows every continent: longitude -170 to 180, latitude 76 to -56. */
const BOUNDS = { west: -170, east: 180, north: 76, south: -56 }
const ASPECT = (BOUNDS.east - BOUNDS.west) / (BOUNDS.north - BOUNDS.south)
const COLS = 140
const ROWS = Math.round(COLS / ASPECT)

const project = (lon: number, lat: number) => ({
  x: ((lon - BOUNDS.west) / (BOUNDS.east - BOUNDS.west)) * 100,
  y: ((BOUNDS.north - lat) / (BOUNDS.north - BOUNDS.south)) * 100,
})

/** Smoothed land mask: the coarse world grid, sampled between its cells. */
function coarse(lon: number, lat: number): number {
  const fx = ((((lon - WORLD.west) % 360) + 360) % 360) / (WORLD.east - WORLD.west) * WORLD.columns - 0.5
  const fy = ((WORLD.north - lat) / (WORLD.north - WORLD.south)) * WORLD.rows - 0.5
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const cell = (x: number, y: number) => (y < 0 || y >= WORLD.rows ? 0 : worldLand[y * WORLD.columns + ((x % WORLD.columns) + WORLD.columns) % WORLD.columns] ? 1 : 0)
  const tx = fx - x0
  const ty = fy - y0
  return cell(x0, y0) * (1 - tx) * (1 - ty) + cell(x0 + 1, y0) * tx * (1 - ty) + cell(x0, y0 + 1) * (1 - tx) * ty + cell(x0 + 1, y0 + 1) * tx * ty
}
interface Dot {
  x: number
  y: number
  lon: number
  lat: number
}
let dotCache: Dot[] | null = null
function landDots(): Dot[] {
  if (dotCache) return dotCache
  const out: Dot[] = []
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const lon = BOUNDS.west + ((c + 0.5) / COLS) * (BOUNDS.east - BOUNDS.west)
      const lat = BOUNDS.north - ((r + 0.5) / ROWS) * (BOUNDS.north - BOUNDS.south)
      if (coarse(lon, lat) >= 0.5) out.push({ x: (c + 0.5) / COLS, y: (r + 0.5) / ROWS, lon, lat })
    }
  return (dotCache = out)
}

const formats = new Map<string, Intl.DateTimeFormat>()
function zone(date: Date, timeZone: string) {
  let f = formats.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone, hour12: false, weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
    formats.set(timeZone, f)
  }
  const p: Record<string, string> = {}
  for (const part of f.formatToParts(date)) p[part.type] = part.value
  const hour = Number(p.hour) % 24
  const minute = Number(p.minute)
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), hour, minute, Number(p.second))
  return { hour, minute, weekend: p.weekday === 'Sat' || p.weekday === 'Sun', offset: Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000) }
}
const pad = (n: number) => String(n).padStart(2, '0')

interface Status {
  time: string
  open: boolean
  night: boolean
  label: string
  gap: string
  /** How far through the local day it is, 0 to 1. */
  day: number
}
function statusOf(o: Office, now: Date, hours: [number, number]): Status {
  const z = zone(now, o.timeZone)
  const open = !z.weekend && z.hour >= hours[0] && z.hour < hours[1]
  const label = open ? `Desk open until ${pad(hours[1])}:00` : z.weekend ? 'Desk closed for the weekend' : z.hour < hours[0] ? `Desk opens at ${pad(hours[0])}:00` : 'Desk closed for the day'
  const diff = z.offset - -now.getTimezoneOffset()
  const abs = Math.abs(diff)
  const span = `${Math.floor(abs / 60)}h${abs % 60 ? ` ${abs % 60}m` : ''}`
  return { time: `${pad(z.hour)}:${pad(z.minute)}`, open, night: z.hour < 6 || z.hour >= 18, label, gap: diff === 0 ? 'On your clock' : `${span} ${diff < 0 ? 'earlier' : 'later'} than your clock`, day: (z.hour + z.minute / 60) / 24 }
}

/** Sun height at a place, for shading the night side. */
function sunHeight(lat: number, lon: number, now: Date): number {
  const start = Date.UTC(now.getUTCFullYear(), 0, 0)
  const day = (now.getTime() - start) / 86400000
  const dec = (-23.44 * Math.cos(((2 * Math.PI) / 365) * (day + 10)) * Math.PI) / 180
  const hours = now.getUTCHours() + now.getUTCMinutes() / 60
  const sub = -15 * (hours - 12)
  const phi = (lat * Math.PI) / 180
  const h = ((lon - sub) * Math.PI) / 180
  return Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(h)
}

const LEVELS = 5

/** The land as dots in one SVG, grouped into five brightness levels so the night side stays dim. It scales with the map, so it always shows the whole world. */
function Land({ now }: { now: Date | null }) {
  const paths = useMemo(() => {
    const unit = 100 / COLS
    const r = unit * 0.3
    const buckets: string[] = Array.from({ length: LEVELS }, () => '')
    for (const d of landDots()) {
      const light = now ? sunHeight(d.lat, d.lon, now) : 0.4
      const t = clamp((light + 0.12) / 0.3, 0, 1)
      const k = Math.round(t * t * (3 - 2 * t) * (LEVELS - 1))
      const cx = d.x * 100
      const cy = (d.y * 100) / ASPECT
      buckets[k] += `M${(cx - r).toFixed(2)} ${cy.toFixed(2)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(r * 2).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-r * 2).toFixed(2)} 0z`
    }
    return buckets
  }, [now])
  return (
    <svg className={s.land} viewBox={`0 0 100 ${(100 / ASPECT).toFixed(2)}`} aria-hidden focusable="false">
      {paths.map((d, k) => (d ? <path key={k} d={d} fillOpacity={0.22 + (0.62 * k) / (LEVELS - 1)} /> : null))}
    </svg>
  )
}

interface Arc {
  key: number
  from: number
  to: number
}

/** A dotted world shaded by daylight with pulsing branch markers and arcs between open branches, above an index of branches that each unfold in place into local time, a day track, the team and the address. */
export function OfficesMap({
  offices = sampleOffices,
  title = 'Branches',
  description = 'Pick a branch to see its desk hours and who runs it.',
  activeOfficeId,
  onActiveOfficeChange,
  workingHours = defaultHours,
  autoplay = true,
  className,
}: OfficesMapProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const root = useRef<HTMLElement>(null)
  const markers = useRef(new Map<string, HTMLButtonElement>())
  const [inner, setInner] = useState<string | null>(offices[0]?.id ?? null)
  const active = activeOfficeId !== undefined ? activeOfficeId : inner
  const [now, setNow] = useState<Date | null>(null)
  const [wide, setWide] = useState(false)
  const [visible, setVisible] = useState(false)
  const [arcs, setArcs] = useState<Arc[]>([])
  const [fan, setFan] = useState<string | null>(null)
  const seq = useRef(0)
  const cursor = useRef(0)

  useEffect(() => setNow(new Date()), [])
  useInterval(() => setNow(new Date()), 30000)
  useEffect(() => {
    const node = root.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => {
      setWide(e.contentRect.width >= 720)
    })
    ro.observe(node)
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    io?.observe(node)
    return () => {
      ro.disconnect()
      io?.disconnect()
    }
  }, [])

  const choose = (id: string | null) => {
    if (activeOfficeId === undefined) setInner(id)
    onActiveOfficeChange?.(id)
  }
  const statuses = useMemo(() => (now ? offices.map((o) => statusOf(o, now, workingHours)) : null), [offices, now, workingHours])
  const openCount = statuses ? statuses.filter((x) => x.open).length : 0
  const sorted = useMemo(() => [...offices].sort((a, b) => a.lon - b.lon), [offices])
  const idx = (id: string) => offices.findIndex((o) => o.id === id)
  const office = offices.find((o) => o.id === active)

  const addArc = (from: number, to: number) => {
    const key = ++seq.current
    setArcs((a) => [...a.slice(-8), { key, from, to }])
  }
  useInterval(() => {
    const open = offices.map((_, i) => i).filter((i) => statuses?.[i]?.open)
    if (open.length < 2) return
    const from = open[cursor.current % open.length]
    const to = open[(cursor.current + 1 + Math.floor(cursor.current / open.length)) % open.length]
    cursor.current++
    if (from !== to) addArc(from, to)
  }, autoplay && visible && !reduced ? 2400 : null)

  const point = (o: Office) => project(o.lon, o.lat)
  const arcPath = (a: Office, b: Office) => {
    const p = point(a)
    const q = point(b)
    const k = ASPECT
    const dx = q.x - p.x
    const dy = (q.y - p.y) / k
    const lift = Math.hypot(dx, dy) * 0.35
    return `M${p.x.toFixed(2)} ${(p.y / k).toFixed(2)} Q${((p.x + q.x) / 2).toFixed(2)} ${(((p.y + q.y) / 2 - lift * k) / k).toFixed(2)} ${q.x.toFixed(2)} ${(q.y / k).toFixed(2)}`
  }

  const move = (e: KeyboardEvent, id: string) => {
    const i = sorted.findIndex((o) => o.id === id)
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? sorted.length - 1 : null
    if (e.key === 'Escape') {
      e.stopPropagation()
      choose(null)
      return
    }
    if (next === null || next < 0 || next >= sorted.length) return
    e.preventDefault()
    choose(sorted[next].id)
    markers.current.get(sorted[next].id)?.focus()
  }

  return (
    <section data-house="" ref={root} className={cx(s.root, wide && s.wide, className)} aria-label={title}>
      <header className={s.head}>
        <div>
          <h2 className={s.title}>{title}</h2>
          <p className={s.desc}>{description}</p>
        </div>
        <span className={s.count} role="status" aria-live="polite">
          <Clock size={iconSize.sm} aria-hidden />
          {statuses ? `${openCount} of ${offices.length} desks open now` : `${offices.length} branches`}
        </span>
      </header>

      <div className={s.layout}>
        <div className={s.mapWrap}>
          <div className={s.map} style={{ aspectRatio: ASPECT }}>
            <Land now={now} />
            <svg className={s.arcs} viewBox={`0 0 100 ${(100 / ASPECT).toFixed(2)}`} aria-hidden>
              <AnimatePresence>
                {arcs.map((a) => (
                  <motion.g key={a.key}>
                    <motion.path
                      d={arcPath(offices[a.from], offices[a.to])}
                      className={s.arc}
                      initial={{ pathLength: 0, pathOffset: 0, opacity: 1 }}
                      animate={{ pathLength: [0, 1, 1], pathOffset: [0, 0, 1], opacity: [1, 1, 0.4] }}
                      transition={{ duration: duration.considered * 8, times: [0, 0.5, 1], ease: easing.enter }}
                      onAnimationComplete={() => setArcs((all) => all.filter((x) => x.key !== a.key))}
                    />
                    <motion.circle
                      cx={point(offices[a.to]).x}
                      cy={point(offices[a.to]).y / ASPECT}
                      className={s.ping}
                      initial={{ r: 0.4, opacity: 0 }}
                      animate={{ r: [0.4, 0.4, 2.4], opacity: [0, 0.7, 0] }}
                      transition={{ duration: duration.considered * 8, times: [0.45, 0.5, 1], ease: easing.enter }}
                    />
                  </motion.g>
                ))}
                {!reduced && fan && office
                  ? offices.filter((o) => o.id !== fan).map((o) => (
                      <motion.path key={`fan-${o.id}`} d={arcPath(offices[idx(fan)], o)} className={s.arc} initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 0.6 }} exit={{ opacity: 0 }} transition={transitions.enter} />
                    ))
                  : null}
              </AnimatePresence>
            </svg>
            {offices.map((o, i) => {
              const p = point(o)
              const on = o.id === active
              const open = statuses?.[i]?.open
              return (
                // reuse-ok: a map pin placed over the artwork by coordinates, with its own ring and roving focus.
                <button
                  key={o.id}
                  ref={(n) => {
                    if (n) markers.current.set(o.id, n)
                    else markers.current.delete(o.id)
                  }}
                  type="button"
                  className={cx(s.marker, on && s.markerOn, open && s.markerOpen)}
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}
                  aria-label={`${o.city}, ${o.country}${statuses ? `, ${statuses[i].time} local time, ${statuses[i].open ? 'desk open' : 'desk closed'}` : ''}, ${o.headcount} people`}
                  aria-expanded={on}
                  aria-controls={`${uid}-${o.id}`}
                  tabIndex={on || (!active && o.id === sorted[0].id) ? 0 : -1}
                  onClick={() => choose(o.id)}
                  onFocus={() => choose(o.id)}
                  onPointerEnter={() => setFan(o.id)}
                  onPointerLeave={() => setFan(null)}
                  onKeyDown={(e) => move(e, o.id)}
                >
                  <span className={s.ring} aria-hidden />
                  {wide ? <span className={cx(s.label, s[`side-${o.labelSide ?? 'right'}`])} aria-hidden>{o.city}</span> : null}
                </button>
              )
            })}
          </div>
        </div>

        <ul className={s.branches}>
          {offices.map((o, i) => {
            const on = o.id === active
            const st = statuses?.[i] ?? null
            return (
              <li key={o.id} className={cx(s.branch, on && s.branchOn)} onPointerEnter={() => setFan(o.id)} onPointerLeave={() => setFan(null)}>
                {/* reuse-ok: the whole branch row (city, time, status and chevron) is one disclosure hit area. */}
                <button type="button" className={s.branchHead} aria-expanded={on} aria-controls={`${uid}-${o.id}`} onClick={() => choose(on ? null : o.id)}>
                  <span className={s.city}>
                    {o.city}
                    <span className={s.country}>{o.country}</span>
                  </span>
                  {st && (
                    <span className={s.time}>
                      {st.night ? <Moon size={iconSize.sm} aria-hidden /> : <Sun size={iconSize.sm} aria-hidden />}
                      {st.time}
                    </span>
                  )}
                  {st && <span className={cx(s.chip, st.open && s.chipOpen)}>{st.open ? 'Open' : 'Closed'}</span>}
                  <motion.span className={s.chev} initial={false} animate={{ rotate: on ? 180 : 0 }} transition={reduced ? transitions.instant : transitions.spring} aria-hidden>
                    <ChevronDown size={iconSize.md} />
                  </motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {on && (
                    <motion.div
                      key="details"
                      id={`${uid}-${o.id}`}
                      role="group"
                      aria-label={`${o.city} branch`}
                      className={s.details}
                      initial={reduced ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={reduced ? transitions.instant : transitions.collapse}
                    >
                      <div className={s.detailsInner}>
                        <img className={s.photo} src={o.photo.src} alt={o.photo.alt} width={240} height={120} />
                        {st && (
                          <div className={s.hours}>
                            <p className={s.hoursLabel}>{st.label}. {st.gap}.</p>
                            <span className={s.track} aria-hidden>
                              <span className={s.window} style={{ left: `${(workingHours[0] / 24) * 100}%`, width: `${((workingHours[1] - workingHours[0]) / 24) * 100}%` }} />
                              <motion.span className={s.elapsed} initial={false} animate={{ scaleX: st.day }} transition={reduced ? transitions.instant : transitions.spring} />
                            </span>
                            <span className={s.ticks} aria-hidden>
                              <span>00:00</span>
                              <span>12:00</span>
                              <span>24:00</span>
                            </span>
                          </div>
                        )}
                        <p className={s.people}>
                          <span className={s.faces}>{o.team.slice(0, 3).map((n) => <img key={n} className={s.face} src={v2Avatar(n)} alt="" width={24} height={24} />)}</span>
                          <span>{o.headcount} people</span>
                        </p>
                        <p className={s.address}>{o.address}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

export default OfficesMap
