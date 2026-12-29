'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { cities, landPath, MAP_H, MAP_W, mapPoint } from './live-count-art'
import styles from './live-count.module.css'

export interface LivePage {
  /** The page path, such as /pricing. */
  path: string
  /** People on it now. */
  visitors: number
}
export interface LiveVisitorPing {
  id: string
  /** Latitude, drawn between 80 north and 55 south. */
  lat: number
  /** Longitude. */
  lon: number
  /** "event" draws a larger dot. */
  kind?: 'visit' | 'event'
}
export interface LiveVisitorEvent {
  id: string
  /** What happened, such as Signed up. */
  label: string
  /** The city it happened in. */
  city: string
  /** Two letter country code, shown beside the row. */
  country: string
  /** When it happened, in milliseconds (Date.now() scale for real data). */
  at: number
  lat?: number
  lon?: number
  /** Replaces the country code mark. */
  flag?: ReactNode
}
export type LiveConnection = 'live' | 'connecting' | 'reconnecting'

export interface LiveCountProps {
  /** People online right now. Leave it out to play the simulated site. */
  count?: number
  /** Pages with people on them. The card sorts them and draws bars scaled to the busiest. */
  pages?: LivePage[]
  /** Visitors as dots on the map. New ids ping in, removed ids fade out. */
  visitors?: LiveVisitorPing[]
  /** Recent sign ups and upgrades, newest first. */
  events?: LiveVisitorEvent[]
  /** The feed's state. */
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
  /** How many activity rows to list. */
  maxEvents?: number
  /** Accessible name of the card. */
  title?: string
  /** Extra class on the card. */
  className?: string
}

const CountryMark = ({ code, flag }: { code: string; flag?: ReactNode }) => (
  <span className={styles.country} aria-hidden="true">{flag ?? code.toUpperCase()}</span>
)

const pagePaths = ['/pricing', '/docs/quickstart', '/', '/blog/release-notes', '/changelog']
const basePages = [33, 27, 21, 12, 8]
const actions = ['Signed up', 'Upgraded to Pro', 'Signed up', 'Upgraded to Team', 'Started a trial']
const ping = (id: string, i: number, kind: 'visit' | 'event' = 'visit'): LiveVisitorPing => ({ id, lat: cities[i % cities.length].lat, lon: cities[i % cities.length].lon, kind })
const entry = (id: string, i: number, action: string, at: number): LiveVisitorEvent => ({ id, label: action, at, ...cities[i % cities.length] })
const initialPings: LiveVisitorPing[] = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ping(`i${i}`, i, i === 2 ? 'event' : 'visit'))
const initialEvents: LiveVisitorEvent[] = [entry('e0', 2, 'Upgraded to Team', 0), entry('e1', 3, 'Upgraded to Pro', -5000), entry('e2', 0, 'Signed up', -9000), entry('e3', 1, 'Upgraded to Pro', -21000)]

interface Stream { count: number; pages: LivePage[]; visitors: LiveVisitorPing[]; events: LiveVisitorEvent[]; now: number }

/** The simulated site behind the default demo: about 130 people, an arrival every 900ms and an activity line every 3.6s. Nothing is fetched or tracked. */
export function useLiveVisitorsSimulation(active = true): Stream {
  const [n, setN] = useState(0)
  const [pings, setPings] = useState(initialPings)
  const [events, setEvents] = useState(initialEvents)
  useInterval(() => {
    const next = n + 1
    setN(next)
    setPings((p) => [...p, ping(`v${next}`, next * 5)].slice(-12))
    if (next % 4 === 0) {
      const city = next / 4 + 3
      setEvents((e) => [entry(`e${next}`, city, actions[(next / 4) % actions.length], next * 900), ...e].slice(0, 8))
      setPings((p) => [...p, ping(`x${next}`, city, 'event')].slice(-12))
    }
  }, active ? 900 : null)
  const count = Math.round(129 + 7 * Math.sin(n / 3.1) + 4 * Math.sin(n / 1.7))
  const pages = pagePaths.map((path, i) => ({ path, visitors: Math.round(basePages[i] + 4 * Math.sin(n / (2 + i * 0.9)) + (i === 1 ? 5 * Math.sin(n / 5) : 0)) }))
  return { count, pages, visitors: pings, events, now: n * 900 }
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

/** A realtime visitors card: the count rolls digit by digit, arrivals ping in on a dotted world map, the top pages reorder with bars, and sign ups and upgrades tick in. Simulated unless you pass data. */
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
  maxEvents = 3,
  title = 'Visitors right now',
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
    setStatus(next ? 'Live updates paused' : 'Live updates running again')
  }

  const sorted = useMemo(() => [...data.pages].sort((a, b) => b.visitors - a.visitors).slice(0, maxPages), [data.pages, maxPages])
  const top = Math.max(1, ...sorted.map((p) => p.visitors))
  const shownEvents = data.events.slice(0, maxEvents)
  const newest = data.events.find((e) => e.lat !== undefined && e.lon !== undefined && data.now - e.at < 2000)
  const connecting = connection === 'connecting'
  const state = paused ? 'Paused' : connecting ? 'Connecting' : connection === 'reconnecting' ? 'Reconnecting' : 'Live'
  const animate = !reduced && !paused && visible && connection === 'live'
  const tagPoint = newest && newest.lat !== undefined && newest.lon !== undefined ? mapPoint(newest.lat, newest.lon) : null

  return (
    <section ref={root} data-house className={cx(styles.card, className)} aria-label={title}>
      <header className={styles.head}>
        <span className={styles.status} data-state={paused ? 'paused' : connection}>
          <span className={cx(styles.dot, animate && styles.pulse)} aria-hidden="true" />
          <motion.span key={state} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}>{state}</motion.span>
        </span>
        <div className={styles.headTools}>
          {simulated ? <span>Sample data</span> : null}
          {hidePause ? null : (
            <Button variant="ghost" size="sm" iconOnly aria-pressed={paused} aria-label={paused ? 'Resume live updates' : 'Pause live updates'} title={paused ? 'Resume live updates' : 'Pause live updates'} onClick={togglePause}>
              {paused ? <Play size={iconSize.md} aria-hidden="true" /> : <Pause size={iconSize.md} aria-hidden="true" />}
            </Button>
          )}
        </div>
      </header>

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

      <div className={styles.map} aria-hidden="true">
        <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} className={styles.mapSvg}>
          <path d={landPath} className={styles.land} strokeWidth="0.5" strokeLinecap="round" fill="none" />
          <AnimatePresence initial={false}>
            {(connecting ? [] : data.visitors).map((v) => {
              const { x, y } = mapPoint(v.lat, v.lon)
              return (
                <motion.g key={v.id} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.exit }} transition={transitions.enter}>
                  {animate ? <circle cx={x} cy={y} r="0.9" strokeWidth="0.25" className={styles.ring} /> : null}
                  <circle cx={x} cy={y} r={v.kind === 'event' ? 0.8 : 0.55} className={styles.pin} />
                </motion.g>
              )
            })}
          </AnimatePresence>
        </svg>
        <AnimatePresence>
          {newest && tagPoint ? (
            <motion.span
              key={newest.id}
              className={styles.tag}
              style={{ left: `clamp(15%, ${(tagPoint.x / MAP_W) * 100}%, 85%)`, top: `${(tagPoint.y / MAP_H) * 100}%` }}
              initial={reduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={transitions.enter}
            >
              <CountryMark code={newest.country} flag={newest.flag} />
              {newest.city}
            </motion.span>
          ) : null}
        </AnimatePresence>
      </div>

      <div className={styles.section}>
        <div className={styles.colHead}><h4 className={styles.colTitle}>Top pages</h4><span>Visitors</span></div>
        <ul className={styles.pages} aria-label="Top pages">
          {connecting
            ? Array.from({ length: maxPages }, (_, i) => <li key={i} className={styles.pageRow}><span className={styles.skeletonBar} aria-hidden="true" /></li>)
            : sorted.map((p) => (
                <motion.li key={p.path} layout={reduced ? false : 'position'} transition={transitions.layout} className={styles.pageRow}>
                  <motion.span className={styles.fill} aria-hidden="true" initial={false} animate={{ width: `${(p.visitors / top) * 100}%` }} transition={reduced ? transitions.instant : transitions.layout} />
                  <span className={styles.path}>{p.path}</span>
                  <span className={styles.num}><InlineCounter value={p.visitors} /></span>
                </motion.li>
              ))}
        </ul>
        {!connecting && sorted.length === 0 && <p className={styles.empty}>Nobody is on the site right now.</p>}
      </div>

      <div className={styles.section}>
        <div className={styles.colHead}><h4 className={styles.colTitle}>Just now</h4><span>Activity</span></div>
        <ul className={styles.events} aria-label="Latest activity">
          {connecting
            ? Array.from({ length: maxEvents }, (_, i) => <li key={i} className={styles.eventRow}><span className={styles.skeletonBar} aria-hidden="true" /></li>)
            : (
              <AnimatePresence initial={false} mode="popLayout">
                {shownEvents.map((e) => (
                  <motion.li key={e.id} layout={reduced ? false : 'position'} initial={reduced ? false : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: transitions.exit }} transition={transitions.layout} className={styles.eventRow}>
                    <span className={styles.srOnly}>{e.label}, {e.city}, {e.country}, {agoWords(data.now - e.at)}</span>
                    <span className={styles.eventVisual} aria-hidden="true">
                      <CountryMark code={e.country} flag={e.flag} />
                      <span className={styles.eventText}><span>{e.label}</span> <span className={styles.city}>{e.city}</span></span>
                    </span>
                    <span className={styles.time} aria-hidden="true">{ago(data.now - e.at)}</span>
                  </motion.li>
                ))}
              </AnimatePresence>
            )}
        </ul>
        {!connecting && shownEvents.length === 0 && <p className={styles.empty}>No sign ups or upgrades yet.</p>}
      </div>
      <span className={styles.srOnly} role="status" aria-live="polite">{status}</span>
    </section>
  )
}
