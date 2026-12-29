'use client'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Moon, Sun } from 'lucide-react'
import { worldLand, WORLD } from '../marketing/stats-band/stats-band-world'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { AvatarGroup } from '../../components/data-display/avatar-group/avatar-group'
import { Badge } from '../../components/data-display/badge/badge'
import { ToggleGroup } from '../../components/inputs/toggle-group/toggle-group'
import { swap, transitions } from '../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { clamp, cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cityArt } from './offices-map-art'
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
  /** Names shown as faces on the office card. */
  team: string[]
  photo: { src: string; alt: string }
  /** Where the city name sits beside its pin. */
  labelSide?: 'left' | 'right' | 'top' | 'bottom'
}

export interface OfficesMapProps {
  /** Offices with city, country, position, time zone, address, headcount, team faces and picture. */
  offices?: Office[]
  /** Heading. */
  title?: string
  /** Line under the heading. */
  description?: string
  /** Controlled id of the office on the card. Leave out for uncontrolled use. */
  activeOfficeId?: string | null
  /** Called when an office is chosen or the card is dismissed. */
  onActiveOfficeChange?: (id: string | null) => void
  /** Local office hours, start inclusive and end exclusive. Weekends count as closed. */
  workingHours?: [number, number]
  /** Sends arcs between open offices on a loop while the map is in view. */
  autoplay?: boolean
  /** Extra class on the section. */
  className?: string
}

export const sampleOffices: Office[] = [
  { id: 'san-francisco', city: 'San Francisco', country: 'United States', lat: 37.77, lon: -122.42, timeZone: 'America/Los_Angeles', address: '500 Example Street, Floor 4', headcount: 38, team: ['Priya Raman', 'Mateo Alvarez', 'Owen Marsh'], photo: { src: cityArt('bridge'), alt: 'Illustration of a red suspension bridge' }, labelSide: 'bottom' },
  { id: 'toronto', city: 'Toronto', country: 'Canada', lat: 43.65, lon: -79.38, timeZone: 'America/Toronto', address: '80 Sample Avenue', headcount: 17, team: ['Hana Kobayashi', 'Daniel Okafor', 'Sofia Lindqvist'], photo: { src: cityArt('needle'), alt: 'Illustration of a skyline with a tall needle tower' }, labelSide: 'top' },
  { id: 'lisbon', city: 'Lisbon', country: 'Portugal', lat: 38.72, lon: -9.14, timeZone: 'Europe/Lisbon', address: 'Rua do Exemplo 41', headcount: 22, team: ['Beatriz Costa', 'Jonas Weber', 'Amara Diallo'], photo: { src: cityArt('tram'), alt: 'Illustration of a yellow tram on a hill' }, labelSide: 'bottom' },
  { id: 'london', city: 'London', country: 'United Kingdom', lat: 51.51, lon: -0.13, timeZone: 'Europe/London', address: '6 Placeholder Yard', headcount: 31, team: ['Fenella Osei', 'Hugo Brennan', 'Sanaa Petrov'], photo: { src: cityArt('clock'), alt: 'Illustration of a clock tower' }, labelSide: 'left' },
  { id: 'stockholm', city: 'Stockholm', country: 'Sweden', lat: 59.33, lon: 18.07, timeZone: 'Europe/Stockholm', address: 'Exempelgatan 8', headcount: 12, team: ['Linnea Berg', 'Mohan Iyer', 'Tove Karlsson'], photo: { src: cityArt('gables'), alt: 'Illustration of gabled houses by the water' }, labelSide: 'right' },
  { id: 'nairobi', city: 'Nairobi', country: 'Kenya', lat: -1.29, lon: 36.82, timeZone: 'Africa/Nairobi', address: '31 Sample Lane', headcount: 14, team: ['Wanjiru Kamau', 'Dario Mbatha', 'Hester Quill'], photo: { src: cityArt('acacia'), alt: 'Illustration of acacia trees below a skyline' }, labelSide: 'bottom' },
  { id: 'bengaluru', city: 'Bengaluru', country: 'India', lat: 12.97, lon: 77.59, timeZone: 'Asia/Kolkata', address: '9 Example Road, Indiranagar', headcount: 26, team: ['Kavya Rao', 'Arjun Mehta', 'Pia Nair'], photo: { src: cityArt('towers'), alt: 'Illustration of office towers and a palm' }, labelSide: 'bottom' },
  { id: 'melbourne', city: 'Melbourne', country: 'Australia', lat: -37.81, lon: 144.96, timeZone: 'Australia/Melbourne', address: '77 Placeholder Road', headcount: 9, team: ['Aroha Walker', 'Isidore Bangura', 'Dagny Pereira'], photo: { src: cityArt('dome'), alt: 'Illustration of a domed station building' }, labelSide: 'left' },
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
}
function statusOf(o: Office, now: Date, hours: [number, number]): Status {
  const z = zone(now, o.timeZone)
  const open = !z.weekend && z.hour >= hours[0] && z.hour < hours[1]
  const label = open ? `Open until ${pad(hours[1])}:00` : z.weekend ? 'Closed for the weekend' : z.hour < hours[0] ? `Opens at ${pad(hours[0])}:00` : 'Closed for the day'
  const diff = z.offset - -now.getTimezoneOffset()
  const abs = Math.abs(diff)
  const span = `${Math.floor(abs / 60)}h${abs % 60 ? ` ${abs % 60}m` : ''}`
  return { time: `${pad(z.hour)}:${pad(z.minute)}`, open, night: z.hour < 6 || z.hour >= 18, label, gap: diff === 0 ? 'Same time as you' : `${span} ${diff < 0 ? 'behind' : 'ahead of'} you` }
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
      {paths.map((d, k) => (d ? <path key={k} d={d} fillOpacity={0.24 + (0.5 * k) / (LEVELS - 1)} /> : null))}
    </svg>
  )
}

interface Arc {
  key: number
  from: number
  to: number
}

/** A dotted world map shaded by daylight, with pulsing offices, arcs between them and a card that glides from city to city with local time and team. */
export function OfficesMap({
  offices = sampleOffices,
  title = 'Our offices',
  description = 'Choose a city to meet the local team.',
  activeOfficeId,
  onActiveOfficeChange,
  workingHours = defaultHours,
  autoplay = true,
  className,
}: OfficesMapProps) {
  const reduced = useReducedMotion()
  const root = useRef<HTMLElement>(null)
  const markers = useRef(new Map<string, HTMLButtonElement>())
  const [inner, setInner] = useState<string | null>(offices[0]?.id ?? null)
  const active = activeOfficeId !== undefined ? activeOfficeId : inner
  const [now, setNow] = useState<Date | null>(null)
  const [visible, setVisible] = useState(false)
  const [arcs, setArcs] = useState<Arc[]>([])
  const [hover, setHover] = useState<string | null>(null)
  /** Which way the card travels: east is 1, west is -1. */
  const [heading, setHeading] = useState<1 | -1>(1)
  const seq = useRef(0)
  const cursor = useRef(0)

  useEffect(() => setNow(new Date()), [])
  useInterval(() => setNow(new Date()), 30000)
  useEffect(() => {
    const node = root.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    io.observe(node)
    return () => io.disconnect()
  }, [])

  const office = offices.find((o) => o.id === active)
  const choose = (id: string | null) => {
    if (id === active) return
    const next = offices.find((o) => o.id === id)
    if (next && office) setHeading(next.lon >= office.lon ? 1 : -1)
    if (activeOfficeId === undefined) setInner(id)
    onActiveOfficeChange?.(id)
  }
  const statuses = useMemo(() => (now ? offices.map((o) => statusOf(o, now, workingHours)) : null), [offices, now, workingHours])
  const openCount = statuses ? statuses.filter((x) => x.open).length : 0
  const sorted = useMemo(() => [...offices].sort((a, b) => a.lon - b.lon), [offices])
  const status = office && statuses ? statuses[offices.indexOf(office)] : null

  useInterval(() => {
    const open = offices.map((_, i) => i).filter((i) => statuses?.[i]?.open)
    if (open.length < 2) return
    const from = open[cursor.current % open.length]
    const to = open[(cursor.current + 1 + Math.floor(cursor.current / open.length)) % open.length]
    cursor.current++
    if (from !== to) setArcs((a) => [...a.slice(-8), { key: ++seq.current, from, to }])
  }, autoplay && visible && !reduced ? 2400 : null)

  const point = (o: Office) => project(o.lon, o.lat)
  const arcPath = (a: Office, b: Office) => {
    const p = point(a)
    const q = point(b)
    const dx = q.x - p.x
    const dy = (q.y - p.y) / ASPECT
    const lift = Math.hypot(dx, dy) * 0.3
    return `M${p.x.toFixed(2)} ${(p.y / ASPECT).toFixed(2)} Q${((p.x + q.x) / 2).toFixed(2)} ${((p.y + q.y) / 2 / ASPECT - lift).toFixed(2)} ${q.x.toFixed(2)} ${(q.y / ASPECT).toFixed(2)}`
  }

  const move = (e: KeyboardEvent, id: string) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      choose(null)
      return
    }
    const i = sorted.findIndex((o) => o.id === id)
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? sorted.length - 1 : null
    if (next === null || next < 0 || next >= sorted.length) return
    e.preventDefault()
    choose(sorted[next].id)
    markers.current.get(sorted[next].id)?.focus()
  }

  const from = hover && hover !== active ? offices.find((o) => o.id === hover) : null

  return (
    <section data-house="" ref={root} className={cx(s.root, className)} aria-label={title}>
      <header className={s.head}>
        <div className={s.heading}>
          <h2 className={s.title}>{title}</h2>
          <p className={s.desc}>{description}</p>
        </div>
        <span role="status" aria-live="polite">
          <Badge tone={openCount ? 'success' : 'neutral'} size="lg" dot>{statuses ? `${openCount} of ${offices.length} open now` : `${offices.length} offices`}</Badge>
        </span>
      </header>

      <div className={s.map} style={{ aspectRatio: ASPECT }}>
        <Land now={now} />
        <svg className={s.arcs} viewBox={`0 0 100 ${(100 / ASPECT).toFixed(2)}`} aria-hidden>
          <AnimatePresence>
            {arcs.map((a) => (
              <motion.path
                key={a.key}
                d={arcPath(offices[a.from], offices[a.to])}
                className={s.arc}
                initial={{ pathLength: 0, pathOffset: 0, opacity: 1 }}
                animate={{ pathLength: [0, 1, 0], pathOffset: [0, 0, 1], opacity: 0.7 }}
                transition={{ duration: duration.considered * 8, times: [0, 0.5, 1], ease: easing.enter }}
                onAnimationComplete={() => setArcs((all) => all.filter((x) => x.key !== a.key))}
              />
            ))}
            {!reduced && from && office && (
              <motion.path key={`${from.id}-${office.id}`} d={arcPath(office, from)} className={s.arc} initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter} />
            )}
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
              className={s.marker}
              data-on={on || undefined}
              data-open={open || undefined}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
              aria-label={`${o.city}, ${o.country}${statuses ? `, ${statuses[i].time} local time, ${open ? 'open' : 'closed'}` : ''}`}
              aria-pressed={on}
              tabIndex={on || (!office && o.id === sorted[0].id) ? 0 : -1}
              onClick={() => choose(o.id)}
              onFocus={() => choose(o.id)}
              onPointerEnter={() => setHover(o.id)}
              onPointerLeave={() => setHover(null)}
              onKeyDown={(e) => move(e, o.id)}
            >
              <span className={s.dot} aria-hidden />
              <span className={cx(s.label, s[`side-${o.labelSide ?? 'right'}`])} aria-hidden>{o.city}</span>
            </button>
          )
        })}
      </div>

      <ToggleGroup label="Office" value={active} onValueChange={choose} className={s.cities}>
        {offices.map((o) => (
          <ToggleGroup.Item key={o.id} value={o.id} onPointerEnter={() => setHover(o.id)} onPointerLeave={() => setHover(null)}>{o.city}</ToggleGroup.Item>
        ))}
      </ToggleGroup>

      <div className={s.card} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); choose(null) } }}>
        <AnimatePresence mode="popLayout" initial={false} custom={heading}>
          {office ? (
            <motion.article
              key={office.id}
              className={s.office}
              aria-label={`${office.city} office`}
              {...(reduced ? {} : swap(heading))}
              initial={reduced ? false : { opacity: 0, x: `calc(var(--distance-lg) * ${heading})` }}
              animate={{ opacity: 1, x: 0, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, transition: transitions.instant }}
              transition={reduced ? transitions.instant : transitions.enter}
            >
              <img className={s.photo} src={office.photo.src} alt={office.photo.alt} />
              <div className={s.info}>
                <div className={s.place}>
                  <div>
                    <h3 className={s.city}>{office.city}</h3>
                    <p className={s.muted}>{office.country}</p>
                  </div>
                  {status && (
                    <p className={s.time}>
                      {status.night ? <Moon size={iconSize.md} aria-hidden /> : <Sun size={iconSize.md} aria-hidden />}
                      <time>{status.time}</time>
                    </p>
                  )}
                </div>
                {status && (
                  <p className={s.hours}>
                    <Badge tone={status.open ? 'success' : 'neutral'} dot>{status.label}</Badge>
                    <span className={s.muted}>{status.gap}</span>
                  </p>
                )}
                <div className={s.people}>
                  <AvatarGroup size="sm" max={3} label={`${office.city} team`} members={office.team.map((name) => ({ name, src: v2Avatar(name) }))} />
                  <span>{office.headcount} people</span>
                </div>
                <div className={s.address}>
                  <span className={s.muted}>{office.address}</span>
                  <CopyButton value={`${office.address}, ${office.city}, ${office.country}`} label="Copy address" iconOnly variant="plain" />
                </div>
              </div>
            </motion.article>
          ) : (
            <motion.p key="none" className={s.none} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>Choose a city to see its office.</motion.p>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}

export default OfficesMap
