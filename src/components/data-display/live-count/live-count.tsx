'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import styles from './live-count.module.css'

export interface LivePage {
  path: string
  visitors: number
}
export interface LiveVisitorPing {
  id: string
  lat: number
  lon: number
  /** "event" draws a stronger ring. */
  kind?: 'visit' | 'event'
}
export interface LiveVisitorEvent {
  id: string
  label: string
  city: string
  /** ISO alpha-2 code. */
  country: string
  /** When it happened, in milliseconds (Date.now() scale for real data). */
  at: number
  lat?: number
  lon?: number
  flag?: ReactNode
}
export type LiveConnection = 'live' | 'connecting' | 'reconnecting'

export interface LiveCountProps {
  /** People on the site right now. Leave it out to play the simulated stream. */
  count?: number
  /** Pages with people on them. The card sorts them and draws bars scaled to the busiest. */
  pages?: LivePage[]
  /** Recent arrivals as map dots. New ids ping in, removed ids fade out. */
  visitors?: LiveVisitorPing[]
  /** Recent conversions, newest first. */
  events?: LiveVisitorEvent[]
  /** The stream's state. */
  connection?: LiveConnection
  /** Controls the pause state. While paused the card holds the last snapshot. */
  paused?: boolean
  /** Starts paused when uncontrolled. */
  defaultPaused?: boolean
  /** Called from the pause button. */
  onPausedChange?: (paused: boolean) => void
  /** Hides the pause button. */
  hidePause?: boolean
  /** The words after the number, pluralized from the count. */
  label?: (count: number) => string
  /** How many pages to list. */
  maxPages?: number
  /** How many events to list. */
  maxEvents?: number
  /** Accessible name of the card. */
  title?: string
  /** Extra class on the card. */
  className?: string
}

// Coarse land mask: each row is a latitude band (80N down to 45S in 5.4 degree steps),
// each pair a run of 6 degree longitude cells from 180W.
const land: number[][][] = [
  [[10, 17], [21, 26], [31, 32], [37, 40], [42, 48]],
  [[8, 18], [21, 26], [38, 40], [45, 59]],
  [[3, 19], [22, 26], [32, 36], [37, 59]],
  [[2, 19], [26, 27], [31, 36], [37, 59]],
  [[3, 20], [29, 36], [37, 58]],
  [[5, 21], [29, 30], [31, 57]],
  [[6, 22], [29, 56]],
  [[8, 22], [29, 56]],
  [[8, 22], [29, 40], [41, 55]],
  [[9, 22], [29, 53]],
  [[10, 20], [28, 53]],
  [[11, 19], [27, 52]],
  [[12, 16], [27, 38], [39, 40], [41, 45], [46, 48]],
  [[14, 16], [27, 39], [42, 44], [46, 48], [51, 52]],
  [[16, 21], [28, 39], [43, 43], [46, 48], [51, 51]],
  [[17, 24], [30, 38], [47, 52]],
  [[17, 25], [31, 38], [46, 48], [50, 53]],
  [[17, 26], [31, 39], [47, 49], [53, 56]],
  [[18, 24], [32, 39], [48, 50], [54, 56]],
  [[18, 24], [32, 39], [51, 55]],
  [[19, 24], [33, 39], [41, 41], [49, 56]],
  [[20, 24], [33, 38], [48, 56]],
  [[20, 24], [33, 38], [48, 56]],
  [[20, 23], [34, 36], [49, 54], [58, 58]],
  [[20, 22], [53, 53], [57, 58]],
  [[20, 22], [57, 57]],
]
const MAP_W = 600
const MAP_H = 215
const DOT_GAP = 6.1
const landPath = (() => {
  const out: string[] = []
  for (let y = DOT_GAP / 2; y < MAP_H; y += DOT_GAP) {
    const row = land[Math.min(land.length - 1, Math.floor((y / MAP_H) * land.length))]
    for (let x = DOT_GAP / 2; x < MAP_W; x += DOT_GAP) {
      const col = Math.floor(x / 10)
      if (row.some(([a, b]) => col >= a && col <= b)) out.push(`M${x.toFixed(1)} ${y.toFixed(1)}h.01`)
    }
  }
  return out.join('')
})()
const project = (lat: number, lon: number) => ({ x: ((lon + 180) / 360) * MAP_W, y: ((80 - lat) / 140) * MAP_H })

const countryNames: Record<string, string> = { US: 'United States', GB: 'United Kingdom', DE: 'Germany', FR: 'France', NL: 'Netherlands', SE: 'Sweden', CH: 'Switzerland', JP: 'Japan', IN: 'India', BR: 'Brazil' }

function Flag({ code }: { code: string }) {
  const cc = code.toUpperCase()
  let art: ReactNode
  if (cc === 'NL') art = <><rect width="24" height="6" fill="crimson" /><rect y="6" width="24" height="6" fill="white" /><rect y="12" width="24" height="6" fill="royalblue" /></>
  else if (cc === 'DE') art = <><rect width="24" height="6" fill="black" /><rect y="6" width="24" height="6" fill="crimson" /><rect y="12" width="24" height="6" fill="gold" /></>
  else if (cc === 'FR') art = <><rect width="8" height="18" fill="royalblue" /><rect x="8" width="8" height="18" fill="white" /><rect x="16" width="8" height="18" fill="crimson" /></>
  else if (cc === 'GB') art = <><rect width="24" height="18" fill="navy" /><path d="M0 0 24 18M24 0 0 18" stroke="white" strokeWidth="3.5" /><path d="M0 0 24 18M24 0 0 18" stroke="crimson" strokeWidth="1.4" /><path d="M12 0v18M0 9h24" stroke="white" strokeWidth="6" /><path d="M12 0v18M0 9h24" stroke="crimson" strokeWidth="3.4" /></>
  else if (cc === 'US') art = <><rect width="24" height="18" fill="white" />{[0, 1, 2, 3].map((i) => <rect key={i} y={i * 5.1} width="24" height="2.6" fill="crimson" />)}<rect width="11" height="10" fill="navy" /></>
  else if (cc === 'SE') art = <><rect width="24" height="18" fill="royalblue" /><rect x="7" width="3.5" height="18" fill="gold" /><rect y="7.2" width="24" height="3.6" fill="gold" /></>
  else if (cc === 'CH') art = <><rect width="24" height="18" fill="crimson" /><rect x="10" y="4" width="4" height="10" fill="white" /><rect x="7" y="7" width="10" height="4" fill="white" /></>
  else if (cc === 'JP') art = <><rect width="24" height="18" fill="white" /><circle cx="12" cy="9" r="5" fill="crimson" /></>
  else if (cc === 'IN') art = <><rect width="24" height="6" fill="orange" /><rect y="6" width="24" height="6" fill="white" /><rect y="12" width="24" height="6" fill="green" /><circle cx="12" cy="9" r="1.8" fill="none" stroke="navy" strokeWidth=".8" /></>
  else if (cc === 'BR') art = <><rect width="24" height="18" fill="green" /><path d="M12 2 22 9 12 16 2 9z" fill="gold" /><circle cx="12" cy="9" r="3.4" fill="royalblue" /></>
  else art = <rect width="24" height="18" fill="var(--control-track)" />
  return (
    <svg className={styles.flag} viewBox="0 0 24 18" width="16" height="12" aria-hidden="true">
      <clipPath id={`flag-${cc}`}><rect width="24" height="18" rx="3" /></clipPath>
      <g clipPath={`url(#flag-${cc})`}>{art}</g>
    </svg>
  )
}

const cities: Array<[string, number, number]> = [
  ['Tokyo', 35.7, 139.7], ['Berlin', 52.5, 13.4], ['Mumbai', 19.1, 72.9], ['Toronto', 43.7, -79.4], ['Sydney', -33.9, 151.2],
  ['Lagos', 6.5, 3.4], ['Paris', 48.9, 2.4], ['Seattle', 47.6, -122.3], ['Singapore', 1.3, 103.8], ['Stockholm', 59.3, 18.1], ['Zurich', 47.4, 8.5], ['Austin', 30.3, -97.7],
]
const upcoming: Array<[string, string, string, number, number]> = [
  ['Signed up', 'Tokyo', 'JP', 35.7, 139.7], ['Upgraded to Pro', 'Berlin', 'DE', 52.5, 13.4], ['Signed up', 'Paris', 'FR', 48.9, 2.4],
  ['Signed up', 'Stockholm', 'SE', 59.3, 18.1], ['Upgraded to Pro', 'Zurich', 'CH', 47.4, 8.5], ['Signed up', 'Mumbai', 'IN', 19.1, 72.9], ['Signed up', 'Sao Paulo', 'BR', -23.5, -46.6],
]
const pagePaths = ['/pricing', '/', '/docs/quickstart', '/changelog', '/blog']
const basePages = [31, 25, 23, 13, 11]

const initialPings: LiveVisitorPing[] = [
  { id: 'i0', lat: 37.8, lon: -122.4, kind: 'event' }, { id: 'i1', lat: 40.7, lon: -74, kind: 'visit' }, { id: 'i2', lat: -23.5, lon: -46.6, kind: 'visit' },
  { id: 'i3', lat: 52.4, lon: 4.9, kind: 'event' }, { id: 'i4', lat: 52.2, lon: 5.2, kind: 'visit' }, { id: 'i5', lat: 51.9, lon: 4.4, kind: 'visit' },
]
const initialEvents: LiveVisitorEvent[] = [
  { id: 'e0', label: 'Signed up', city: 'Amsterdam', country: 'NL', at: 0, lat: 52.4, lon: 4.9 },
  { id: 'e1', label: 'Signed up', city: 'London', country: 'GB', at: 0 },
  { id: 'e2', label: 'Signed up', city: 'Berlin', country: 'DE', at: -7000 },
  { id: 'e3', label: 'Upgraded to Pro', city: 'San Francisco', country: 'US', at: -20000 },
]

interface Stream { count: number; pages: LivePage[]; visitors: LiveVisitorPing[]; events: LiveVisitorEvent[]; now: number }

/** The simulated stream behind the default demo: about 127 people, an arrival every 600ms and an event every 2.4s. Nothing is fetched or tracked. */
export function useLiveVisitorsSimulation(active = true): Stream {
  const [n, setN] = useState(0)
  const [pings, setPings] = useState(initialPings)
  const [events, setEvents] = useState(initialEvents)
  useInterval(() => {
    const next = n + 1
    setN(next)
    const [, lat, lon] = cities[next % cities.length]
    setPings((p) => [...p, { id: `v${next}`, lat: lat + ((next * 7) % 5) * 0.3, lon: lon + ((next * 3) % 5) * 0.3, kind: 'visit' as const }].slice(-9))
    if (next % 4 === 0) {
      const [label, city, country, elat, elon] = upcoming[(next / 4 - 1) % upcoming.length]
      setEvents((e) => [{ id: `e${next}`, label, city, country, at: next * 600, lat: elat, lon: elon }, ...e].slice(0, 6))
      setPings((p) => [...p, { id: `x${next}`, lat: elat, lon: elon, kind: 'event' as const }].slice(-9))
    }
  }, active ? 600 : null)
  const count = Math.round(127 + 6 * Math.sin(n / 3.1) + 4 * Math.sin(n / 1.7))
  const pages = pagePaths.map((path, i) => ({ path, visitors: Math.round(basePages[i] + 4 * Math.sin(n / (2 + i * 0.9)) + (i === 1 ? 3 * Math.sin(n / 5) : 0)) }))
  return { count, pages, visitors: pings, events, now: n * 600 }
}

const ago = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 3) return 'now'
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m`
  return `${Math.floor(s / 3600)}h`
}
const agoWords = (ms: number) => {
  const t = ago(ms)
  if (t === 'now') return 'just now'
  const v = parseInt(t, 10)
  return `${v} ${t.endsWith('s') ? 'seconds' : t.endsWith('m') ? 'minutes' : 'hours'} ago`
}

/** A realtime visitors card: a live status, a rolling count, a dotted world map with arrival pings, the top pages and a ticker of signups. Simulated unless you pass data. */
export function LiveCount({
  count,
  pages,
  visitors,
  events,
  connection = 'live',
  paused: pausedProp,
  defaultPaused = false,
  onPausedChange,
  hidePause = false,
  label = (n) => (n === 1 ? 'person online' : 'people online'),
  maxPages = 4,
  maxEvents = 4,
  title = 'Live visitors',
  className,
}: LiveCountProps) {
  const reduced = useReducedMotion()
  const [innerPaused, setInnerPaused] = useState(defaultPaused)
  const paused = pausedProp ?? innerPaused
  const [visible, setVisible] = useState(true)
  const [status, setStatus] = useState('')
  const root = useRef<HTMLElement>(null)
  const simulated = count === undefined
  const run = !paused && visible
  const sim = useLiveVisitorsSimulation(simulated && run)
  const [clock, setClock] = useState(0)
  useInterval(() => setClock(Date.now()), simulated || !run ? null : 1000)
  const live: Stream = simulated ? sim : { count, pages: pages ?? [], visitors: visitors ?? [], events: events ?? [], now: clock || Math.max(0, ...(events ?? []).map((e) => e.at)) }
  const [held, setHeld] = useState<Stream>(live)
  const [wasPaused, setWasPaused] = useState(paused)
  if (wasPaused !== paused) {
    setWasPaused(paused)
    if (paused) setHeld(live)
  }
  const data = paused ? held : live

  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const togglePause = () => {
    const next = !paused
    if (pausedProp === undefined) setInnerPaused(next)
    onPausedChange?.(next)
    setStatus(next ? 'Live updates paused' : 'Live updates resumed')
  }

  const sorted = useMemo(() => [...data.pages].sort((a, b) => b.visitors - a.visitors).slice(0, maxPages), [data.pages, maxPages])
  const top = Math.max(1, ...sorted.map((p) => p.visitors))
  const shownEvents = data.events.slice(0, maxEvents)
  const newest = data.events.find((e) => e.lat !== undefined && e.lon !== undefined && data.now - e.at < 2000)
  const connecting = connection === 'connecting'
  const state = paused ? 'Paused' : connecting ? 'Connecting' : connection === 'reconnecting' ? 'Reconnecting' : 'Live'
  const dotClass = paused ? styles.dotIdle : connection === 'reconnecting' ? styles.dotWarn : styles.dotLive
  const animate = !reduced && !paused && visible && connection === 'live'

  return (
    <section ref={root} className={cx(styles.card, className)} aria-label={title}>
      <header className={styles.head}>
        <div className={styles.headMain}>
          <span className={cx(styles.status, paused && styles.statusIdle, connection === 'reconnecting' && styles.statusWarn)}>
            <span className={cx(styles.dot, dotClass, animate && styles.pulse)} aria-hidden="true" />
            <motion.span key={state} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}>{state}</motion.span>
          </span>
          <p className={styles.countLine}>
            {connecting ? (
              <span className={styles.skeleton} aria-hidden="true" />
            ) : (
              <>
                <span className={styles.count} aria-hidden="true"><InlineCounter value={data.count} /></span>
                <span className={styles.countLabel} aria-hidden="true">{label(data.count)}</span>
                <span className={styles.srOnly}>{data.count} {label(data.count)}</span>
              </>
            )}
          </p>
        </div>
        <div className={styles.headTools}>
          {simulated ? <span className={styles.sample}>Sample data</span> : null}
          {hidePause ? null : (
            <button type="button" className={styles.pause} aria-pressed={paused} aria-label={paused ? 'Resume live updates' : 'Pause live updates'} title={paused ? 'Resume live updates' : 'Pause live updates'} onClick={togglePause}>
              {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
            </button>
          )}
        </div>
      </header>

      <div className={styles.map} aria-hidden="true">
        <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} className={styles.mapSvg} preserveAspectRatio="xMidYMid meet">
          <path d={landPath} className={styles.land} />
          <AnimatePresence initial={false}>
            {data.visitors.map((v) => {
              const { x, y } = project(v.lat, v.lon)
              return (
                <motion.g key={v.id} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: duration.considered * 1.5 } }} transition={transitions.enter}>
                  {animate ? <circle cx={x} cy={y} r="4" className={cx(styles.ring, v.kind === 'event' && styles.ringStrong)} /> : v.kind === 'event' ? <circle cx={x} cy={y} r="5" className={styles.ringStatic} /> : null}
                  <circle cx={x} cy={y} r={v.kind === 'event' ? 2.6 : 2.1} className={styles.pin} />
                </motion.g>
              )
            })}
          </AnimatePresence>
        </svg>
        <AnimatePresence>
          {newest && newest.lat !== undefined && newest.lon !== undefined ? (
            <motion.span
              key={newest.id}
              className={styles.tag}
              style={{ left: `${(project(newest.lat, newest.lon).x / MAP_W) * 100}%`, top: `${(project(newest.lat, newest.lon).y / MAP_H) * 100}%` }}
              initial={reduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={transitions.enter}
            >
              {newest.flag ?? <Flag code={newest.country} />}
              {newest.city}
            </motion.span>
          ) : null}
        </AnimatePresence>
      </div>

      <div className={styles.lists}>
        <div className={styles.col}>
          <div className={styles.colHead}><h3 className={styles.colTitle}>Top pages</h3><span className={styles.colMeta}>Visitors</span></div>
          <ul className={styles.pages} aria-label="Top pages">
            {connecting
              ? Array.from({ length: maxPages }, (_, i) => <li key={i} className={styles.pageRow}><span className={styles.skeletonBar} aria-hidden="true" /></li>)
              : sorted.map((p) => (
                  <motion.li key={p.path} layout={!reduced} transition={transitions.layout} className={styles.pageRow}>
                    <motion.span className={styles.bar} initial={false} animate={{ width: `${(p.visitors / top) * 100}%` }} transition={reduced ? { duration: 0 } : transitions.layout} aria-hidden="true" />
                    <span className={styles.path}>{p.path}</span>
                    <span className={styles.num}>{p.visitors}</span>
                  </motion.li>
                ))}
          </ul>
        </div>
        <div className={styles.col}>
          <div className={styles.colHead}><h3 className={styles.colTitle}>Just now</h3><span className={styles.colMeta}>Activity</span></div>
          <ul className={styles.events} aria-label="Recent activity">
            {connecting
              ? Array.from({ length: maxEvents }, (_, i) => <li key={i} className={styles.eventRow}><span className={styles.skeletonBar} aria-hidden="true" /></li>)
              : (
                <AnimatePresence initial={false}>
                  {shownEvents.map((e) => (
                    <motion.li key={e.id} layout={!reduced} initial={reduced ? false : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.layout} className={styles.eventRow}>
                      <span className={styles.srOnly}>{e.label}, {e.city}, {countryNames[e.country] ?? e.country}, {agoWords(data.now - e.at)}</span>
                      <span className={styles.eventVisual} aria-hidden="true">
                        {e.flag ?? <Flag code={e.country} />}
                        <span className={styles.eventLabel}>{e.label}</span>
                        <span className={styles.city}>{e.city}</span>
                      </span>
                      <span className={styles.time} aria-hidden="true">{ago(data.now - e.at)}</span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              )}
          </ul>
        </div>
      </div>
      <span className={styles.srOnly} role="status" aria-live="polite">{status}</span>
    </section>
  )
}
