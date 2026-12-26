'use client'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Clock, Moon, Sun } from 'lucide-react'
import { worldLand, WORLD } from '../marketing/stats-band/stats-band-world'
import { transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { art } from '../../utilities/art'
import { clamp, cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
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
  /** Names shown as faces on the card. */
  team: string[]
  photo: { src: string; alt: string }
  /** Where the label sits on wide maps, so close offices do not overlap. */
  labelSide?: 'left' | 'right' | 'top' | 'bottom'
}

export interface OfficesMapProps {
  /** Offices with city, country, position, time zone, address, headcount, team faces and photo. */
  offices?: Office[]
  /** Section heading. */
  title?: string
  /** Line under the heading. */
  description?: string
  /** Controlled id of the office whose card is open. Leave out for uncontrolled use. */
  activeOfficeId?: string | null
  /** Called when an office is hovered, focused, tapped or closed. */
  onActiveOfficeChange?: (id: string | null) => void
  /** Local open hours, start inclusive and end exclusive. Weekends count as closed. */
  workingHours?: [number, number]
  /** Sends arcs between open offices on a loop while the map is in view. */
  autoplay?: boolean
  /** Extra class on the section. */
  className?: string
}

export const sampleOffices: Office[] = [
  { id: 'los-angeles', city: 'Los Angeles', country: 'United States', lat: 34.05, lon: -118.24, timeZone: 'America/Los_Angeles', address: '100 Example Blvd, Floor 12', headcount: 38, team: ['Emma Collins', 'Marcus Johnson', 'Jasmine Brooks'], photo: { src: art.dusk, alt: 'Artwork of a sunset coast' }, labelSide: 'right' },
  { id: 'new-york', city: 'New York', country: 'United States', lat: 40.71, lon: -74.01, timeZone: 'America/New_York', address: '48 Sample Street, Floor 9', headcount: 52, team: ['Olivia Bennett', 'Sofia Ramirez', 'Ryan Sullivan'], photo: { src: art.stone, alt: 'Artwork of a pale stone coast' }, labelSide: 'right' },
  { id: 'london', city: 'London', country: 'United Kingdom', lat: 51.51, lon: -0.13, timeZone: 'Europe/London', address: '7 Placeholder Row, Floor 4', headcount: 44, team: ['Hannah Walsh', 'Chloe Nguyen', 'Ava Mitchell'], photo: { src: art.desk, alt: 'Artwork of a desk with a monitor' }, labelSide: 'top' },
  { id: 'lisbon', city: 'Lisbon', country: 'Portugal', lat: 38.72, lon: -9.14, timeZone: 'Europe/Lisbon', address: 'Rua do Exemplo 10', headcount: 27, team: ['Daniel Kim', 'Jordan Reyes', 'Mateo Alvarez'], photo: { src: art.coast, alt: 'Artwork of a bright coast' }, labelSide: 'left' },
  { id: 'bengaluru', city: 'Bengaluru', country: 'India', lat: 12.97, lon: 77.59, timeZone: 'Asia/Kolkata', address: '22 Sample Park Road', headcount: 61, team: ['Tyler Hayes', 'Andre Williams', 'Nathan Cole'], photo: { src: art.lamp, alt: 'Artwork of a table lamp' }, labelSide: 'bottom' },
  { id: 'singapore', city: 'Singapore', country: 'Singapore', lat: 1.35, lon: 103.82, timeZone: 'Asia/Singapore', address: '3 Example Quay, Level 20', headcount: 33, team: ['Diane Foster', 'Emma Collins', 'Ryan Sullivan'], photo: { src: art.vase, alt: 'Artwork of a blue vase' }, labelSide: 'left' },
  { id: 'tokyo', city: 'Tokyo', country: 'Japan', lat: 35.68, lon: 139.69, timeZone: 'Asia/Tokyo', address: '1-2-3 Sample, Floor 6', headcount: 29, team: ['Chloe Nguyen', 'Mateo Alvarez', 'Jasmine Brooks'], photo: { src: art.mountains, alt: 'Artwork of layered mountains' }, labelSide: 'left' },
  { id: 'sydney', city: 'Sydney', country: 'Australia', lat: -33.87, lon: 151.21, timeZone: 'Australia/Sydney', address: '55 Placeholder Wharf', headcount: 24, team: ['Olivia Bennett', 'Tyler Hayes', 'Sofia Ramirez'], photo: { src: art.throw, alt: 'Artwork of a folded throw' }, labelSide: 'left' },
]

const defaultHours: [number, number] = [9, 18]

/* The map is cropped to the offices: longitude -127 to 159, latitude 66.5 to -43. */
const BOUNDS = { west: -127, east: 159, north: 66.5, south: -43 }
const ASPECT = (BOUNDS.east - BOUNDS.west) / (BOUNDS.north - BOUNDS.south)
const COLS = 160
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

function Land({ now }: { now: Date | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const draw = useMemo(
    () => () => {
      const canvas = ref.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      const ratio = window.devicePixelRatio || 1
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio)
        canvas.height = Math.round(h * ratio)
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = getComputedStyle(canvas).color
      const r = (w / COLS) * 0.3
      for (const d of landDots()) {
        const light = now ? sunHeight(d.lat, d.lon, now) : 0.4
        const t = clamp((light + 0.12) / 0.3, 0, 1)
        ctx.globalAlpha = 0.22 + 0.62 * t * t * (3 - 2 * t)
        ctx.beginPath()
        ctx.arc(d.x * w, d.y * h, r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    },
    [now],
  )
  useEffect(() => {
    draw()
    const canvas = ref.current
    if (!canvas) return
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(draw)
    ro?.observe(canvas)
    const mo = new MutationObserver(() => requestAnimationFrame(draw))
    mo.observe(document.documentElement, { attributes: true })
    return () => {
      ro?.disconnect()
      mo.disconnect()
    }
  }, [draw])
  return <canvas ref={ref} className={s.canvas} aria-hidden />
}

interface Arc {
  key: number
  from: number
  to: number
}

/** A dotted world shaded by daylight, with pulsing offices, local times, arcs between them and a card that glides from city to city. */
export function OfficesMap({
  offices = sampleOffices,
  title = 'Our offices',
  description = 'Select a city to meet the local team.',
  activeOfficeId,
  onActiveOfficeChange,
  workingHours = defaultHours,
  autoplay = true,
  className,
}: OfficesMapProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const root = useRef<HTMLElement>(null)
  const map = useRef<HTMLDivElement>(null)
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
  const cardRef = useRef<HTMLDivElement>(null)
  const [mapSize, setMapSize] = useState({ w: 0, h: 0 })
  const [cardSize, setCardSize] = useState({ w: 320, h: 300 })

  useEffect(() => {
    const m = map.current
    if (!m || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setMapSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(m)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    const c = cardRef.current
    if (!c || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setCardSize({ w: e.target instanceof HTMLElement ? e.target.offsetWidth : 320, h: e.target instanceof HTMLElement ? e.target.offsetHeight : 300 }))
    ro.observe(c)
    return () => ro.disconnect()
  }, [wide, active])

  useEffect(() => setNow(new Date()), [])
  useInterval(() => setNow(new Date()), 30000)
  useEffect(() => {
    const node = root.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => {
      setWide(e.contentRect.width >= 620)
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
  const status = office && statuses ? statuses[idx(office.id)] : null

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

  const activePoint = office ? point(office) : null
  const cardPos = (() => {
    if (!activePoint || !mapSize.w) return { x: 0, y: 0 }
    const px = (activePoint.x / 100) * mapSize.w
    const py = (activePoint.y / 100) * mapSize.h
    const gap = 20
    const x = px + gap + cardSize.w <= mapSize.w ? px + gap : Math.max(0, px - gap - cardSize.w)
    const y = clamp(py - cardSize.h / 2, 0, Math.max(0, mapSize.h - cardSize.h))
    return { x, y }
  })()

  const swap = reduced ? { duration: 0 } : transitions.enter
  const blur = reduced ? 'none' : 'blur(4px)'
  const cardBody = office && status && (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={office.id}
        className={s.cardBody}
        initial={{ opacity: 0, filter: blur }}
        animate={{ opacity: 1, filter: reduced ? 'none' : 'blur(0px)' }}
        exit={{ opacity: 0, filter: blur, transition: reduced ? { duration: 0 } : { duration: duration.instant } }}
        transition={swap}
      >
        <img className={s.photo} src={office.photo.src} alt={office.photo.alt} />
        <div className={s.info}>
          <div className={s.cityRow}>
            <h3 className={s.city}>{office.city}</h3>
            <span className={s.time}>
              {status.night ? <Moon size={14} aria-hidden /> : <Sun size={14} aria-hidden />}
              {status.time}
            </span>
          </div>
          <p className={s.country}>{office.country}</p>
          <p className={s.statusRow}>
            <span className={cx(s.chip, status.open && s.chipOpen)}>{status.label}</span>
            <span className={s.dotSep} aria-hidden>·</span>
            <span className={s.gap}>{status.gap}</span>
          </p>
          <p className={s.people}>
            <span className={s.faces}>{office.team.slice(0, 3).map((n) => <img key={n} className={s.face} src={v2Avatar(n)} alt="" width={24} height={24} />)}</span>
            <span>{office.headcount} people</span>
          </p>
          <p className={s.address}>{office.address}</p>
        </div>
      </motion.div>
    </AnimatePresence>
  )

  return (
    <section ref={root} className={cx(s.root, wide && s.wide, className)} aria-label={title}>
      <header className={s.header}>
        <div>
          <h2 className={s.title}>{title}</h2>
          <p className={s.desc}>{description}</p>
        </div>
        <span className={s.count} role="status" aria-live="polite">
          <Clock size={14} aria-hidden />
          {statuses ? `${openCount} of ${offices.length} open now` : `${offices.length} offices`}
        </span>
      </header>

      <div className={s.mapWrap}>
        <div ref={map} className={s.map} style={{ aspectRatio: ASPECT }}>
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
          {wide && office && (
            <motion.div
              ref={cardRef}
              id={`${uid}-card`}
              role="group"
              aria-label={`${office.city} office`}
              className={cx(s.card, s.floating)}
              initial={false}
              animate={{ x: cardPos.x, y: cardPos.y }}
              transition={reduced ? { duration: 0 } : transitions.spring}
            >
              {cardBody}
            </motion.div>
          )}
          {offices.map((o, i) => {
            const p = point(o)
            const on = o.id === active
            const open = statuses?.[i]?.open
            return (
              <button
                key={o.id}
                ref={(n) => {
                  if (n) markers.current.set(o.id, n)
                  else markers.current.delete(o.id)
                }}
                type="button"
                className={cx(s.marker, on && s.markerOn, open && s.markerOpen)}
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
                aria-label={`${o.city}, ${o.country}${statuses ? `, ${statuses[i].time} local time, ${statuses[i].open ? 'open now' : 'closed'}` : ''}, ${o.headcount} people`}
                aria-expanded={on}
                aria-controls={`${uid}-card`}
                tabIndex={on || (!active && o.id === sorted[0].id) ? 0 : -1}
                onClick={() => choose(o.id)}
                onFocus={() => choose(o.id)}
                onPointerEnter={() => setFan(o.id)}
                onPointerLeave={() => setFan(null)}
                onKeyDown={(e) => move(e, o.id)}
              >
                <span className={s.ring} aria-hidden />
                {wide ? <span className={cx(s.label, s[`side-${o.labelSide ?? 'right'}`])} aria-hidden>{o.city}</span> : null}              </button>
            )
          })}
        </div>
      </div>

      {!wide && (
        <>
          <div className={s.tabs} role="group" aria-label="Choose an office">
            {offices.map((o) => (
              <button key={o.id} type="button" className={cx(s.tab, o.id === active && s.tabOn)} aria-pressed={o.id === active} onClick={() => choose(o.id)}>
                {o.city}
              </button>
            ))}
          </div>
          {office && (
            <div id={`${uid}-card`} role="group" aria-label={`${office.city} office`} className={s.card}>
              {cardBody}
            </div>
          )}
        </>
      )}
    </section>
  )
}

export default OfficesMap
