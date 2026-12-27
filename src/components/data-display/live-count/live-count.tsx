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
import { areaGlyphs, areaNames, fallbackGlyph, FLOOR_H, FLOOR_W, floorHolds, floorMats, floorOutline, floorPoint, floorWalls, spot } from './live-count-art'
import styles from './live-count.module.css'

export interface LivePage {
  /** The wall or area name, such as Slab wall. */
  path: string
  /** Climbers on it. */
  visitors: number
}
export interface LiveVisitorPing {
  id: string
  /** Floor plan row. Read as latitude: 80 is the top of the plan and -60 the bottom. */
  lat: number
  /** Floor plan column. Read as longitude: -180 is the left edge and 180 the right. */
  lon: number
  /** "event" draws a stronger ring. */
  kind?: 'visit' | 'event'
}
export interface LiveVisitorEvent {
  id: string
  /** What the climber did, such as Sent a project. */
  label: string
  /** Where on the floor it happened. */
  city: string
  /** Area code. The default ticker draws a small mark for SL, RF, AR, KD and TB. */
  country: string
  /** When it happened, in milliseconds (Date.now() scale for real data). */
  at: number
  lat?: number
  lon?: number
  /** Replaces the drawn area mark. */
  flag?: ReactNode
}
export type LiveConnection = 'live' | 'connecting' | 'reconnecting'

export interface LiveCountProps {
  /** Climbers in the gym right now. Leave it out to play the simulated floor. */
  count?: number
  /** Walls with climbers on them. The card sorts them and draws meters scaled to the busiest. */
  pages?: LivePage[]
  /** Climbers as dots on the floor plan. New ids ping in, removed ids fade out. */
  visitors?: LiveVisitorPing[]
  /** Recent sends and check ins, newest first. */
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
  /** How many walls to list. */
  maxPages?: number
  /** How many ticker rows to list. */
  maxEvents?: number
  /** Accessible name of the card. */
  title?: string
  /** Extra class on the card. */
  className?: string
}

const AreaGlyph = ({ code }: { code: string }) => (
  <svg className={styles.glyph} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    {(areaGlyphs[code.toUpperCase()] ?? fallbackGlyph).map((d) => <path key={d} d={d} />)}
  </svg>
)

const mats: Array<[string, number, number]> = [
  ['Slab mat', 90, 70], ['Slab mat', 150, 96], ['Roof cave', 300, 62], ['Roof cave', 350, 88], ['Arete corner', 500, 60],
  ['Arete corner', 520, 100], ['Training board', 200, 164], ['Training board', 330, 170], ['Training board', 420, 158], ['Slab mat', 70, 100],
]
const upcoming: Array<[string, string, string, number, number]> = [
  ['Checked in', 'Slab mat', 'SL', 90, 70], ['Sent a project', 'Roof cave', 'RF', 300, 62], ['Flashed a route', 'Arete corner', 'AR', 500, 60],
  ['Checked in', 'Training board', 'TB', 300, 170], ['Sent a project', 'Kids wall', 'KD', 540, 120], ['Flashed a route', 'Slab mat', 'SL', 150, 96], ['Checked in', 'Roof cave', 'RF', 350, 88],
]
const pagePaths = ['Slab wall', 'Roof cave', 'Arete corner', 'Kids wall', 'Training board']
const basePages = [15, 11, 8, 5, 4]

const at = (x: number, y: number) => spot(x, y)
const initialPings: LiveVisitorPing[] = [
  { id: 'i0', ...at(90, 70), kind: 'event' }, { id: 'i1', ...at(300, 62), kind: 'visit' }, { id: 'i2', ...at(500, 60), kind: 'visit' },
  { id: 'i3', ...at(200, 164), kind: 'event' }, { id: 'i4', ...at(330, 170), kind: 'visit' }, { id: 'i5', ...at(520, 100), kind: 'visit' },
]
const initialEvents: LiveVisitorEvent[] = [
  { id: 'e0', label: 'Checked in', city: 'Slab mat', country: 'SL', at: 0, ...at(90, 70) },
  { id: 'e1', label: 'Flashed a route', city: 'Roof cave', country: 'RF', at: 0 },
  { id: 'e2', label: 'Sent a project', city: 'Arete corner', country: 'AR', at: -7000 },
  { id: 'e3', label: 'Checked in', city: 'Training board', country: 'TB', at: -20000 },
]

interface Stream { count: number; pages: LivePage[]; visitors: LiveVisitorPing[]; events: LiveVisitorEvent[]; now: number }

/** The simulated floor behind the default demo: about 41 climbers, an arrival every 600ms and a ticker line every 2.4s. Nothing is fetched or tracked. */
export function useLiveVisitorsSimulation(active = true): Stream {
  const [n, setN] = useState(0)
  const [pings, setPings] = useState(initialPings)
  const [events, setEvents] = useState(initialEvents)
  useInterval(() => {
    const next = n + 1
    setN(next)
    const [, x, y] = mats[next % mats.length]
    const jitter = ((next * 7) % 5) * 3
    setPings((p) => [...p, { id: `v${next}`, ...spot(x + jitter, y + ((next * 3) % 5) * 2), kind: 'visit' as const }].slice(-9))
    if (next % 4 === 0) {
      const [label, city, country, ex, ey] = upcoming[(next / 4 - 1) % upcoming.length]
      setEvents((e) => [{ id: `e${next}`, label, city, country, at: next * 600, ...spot(ex, ey) }, ...e].slice(0, 6))
      setPings((p) => [...p, { id: `x${next}`, ...spot(ex, ey), kind: 'event' as const }].slice(-9))
    }
  }, active ? 600 : null)
  const count = Math.round(41 + 5 * Math.sin(n / 3.1) + 3 * Math.sin(n / 1.7))
  const pages = pagePaths.map((path, i) => ({ path, visitors: Math.round(basePages[i] + 2 * Math.sin(n / (2 + i * 0.9)) + (i === 1 ? Math.sin(n / 5) : 0)) }))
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

/** A live floor card for a climbing gym: a status chip, a rolling headcount, a ledger of the busiest walls with meters, a floor plan with arrival pings and a ticker of sends. Simulated unless you pass data. */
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
  label = (n) => (n === 1 ? 'climber on the walls' : 'climbers on the walls'),
  maxPages = 4,
  maxEvents = 4,
  title = 'Climbers on the floor',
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
    setStatus(next ? 'Floor counts paused' : 'Floor counts running again')
  }

  const sorted = useMemo(() => [...data.pages].sort((a, b) => b.visitors - a.visitors).slice(0, maxPages), [data.pages, maxPages])
  const top = Math.max(1, ...sorted.map((p) => p.visitors))
  const shownEvents = data.events.slice(0, maxEvents)
  const newest = data.events.find((e) => e.lat !== undefined && e.lon !== undefined && data.now - e.at < 2000)
  const connecting = connection === 'connecting'
  const state = paused ? 'Paused' : connecting ? 'Connecting' : connection === 'reconnecting' ? 'Reconnecting' : 'Live'
  const dotClass = paused ? styles.dotIdle : connection === 'reconnecting' ? styles.dotWarn : styles.dotLive
  const animate = !reduced && !paused && visible && connection === 'live'
  const tagPoint = newest && newest.lat !== undefined && newest.lon !== undefined ? floorPoint(newest.lat, newest.lon) : null

  return (
    <section ref={root} data-house className={cx(styles.card, className)} aria-label={title}>
      <header className={styles.band}>
        <h3 className={styles.bandTitle}>{title}</h3>
        <div className={styles.headTools}>
          {simulated ? <span className={styles.sample}>Sample counts</span> : null}
          {hidePause ? null : (
            <button type="button" className={styles.pause} aria-pressed={paused} aria-label={paused ? 'Resume floor counts' : 'Pause floor counts'} title={paused ? 'Resume floor counts' : 'Pause floor counts'} onClick={togglePause}>
              {paused ? <Play size={iconSize.sm} aria-hidden="true" /> : <Pause size={iconSize.sm} aria-hidden="true" />}
            </button>
          )}
        </div>
      </header>

      <div className={styles.body}>
        <div className={styles.side}>
          <div className={styles.headline}>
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
          <div className={styles.colHead}><h4 className={styles.colTitle}>Busiest walls</h4><span>Climbers</span></div>
          <ul className={styles.pages} aria-label="Busiest walls">
            {connecting
              ? Array.from({ length: maxPages }, (_, i) => <li key={i} className={styles.pageRow}><span className={styles.skeletonBar} aria-hidden="true" /></li>)
              : sorted.map((p) => (
                  <motion.li key={p.path} layout={!reduced} transition={transitions.layout} className={styles.pageRow}>
                    <span className={styles.path}>{p.path}</span>
                    <span className={styles.track} aria-hidden="true">
                      <motion.span className={styles.fill} initial={false} animate={{ width: `${(p.visitors / top) * 100}%` }} transition={reduced ? transitions.instant : transitions.layout} />
                    </span>
                    <span className={styles.num}>{p.visitors}</span>
                  </motion.li>
                ))}
          </ul>
        </div>

        <div className={styles.plan}>
          <div className={styles.planInner} aria-hidden="true">
            <svg viewBox={`0 0 ${FLOOR_W} ${FLOOR_H}`} className={styles.planSvg} preserveAspectRatio="xMidYMid meet">
              <path d={floorOutline} className={styles.outline} />
              {floorMats.map((d) => <path key={d} d={d} className={styles.mat} />)}
              {floorWalls.map((w) => <path key={w.code} d={w.d} className={styles.wall} />)}
              <path d={floorHolds} className={styles.holds} />
              <AnimatePresence initial={false}>
                {data.visitors.map((v) => {
                  const { x, y } = floorPoint(v.lat, v.lon)
                  return (
                    <motion.g key={v.id} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.exit }} transition={transitions.enter}>
                      {animate ? <circle cx={x} cy={y} r="4" className={cx(styles.ring, v.kind === 'event' && styles.ringStrong)} /> : v.kind === 'event' ? <circle cx={x} cy={y} r="5" className={styles.ringStatic} /> : null}
                      <circle cx={x} cy={y} r={v.kind === 'event' ? 3 : 2.4} className={styles.pin} />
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
                  style={{ left: `${(tagPoint.x / FLOOR_W) * 100}%`, top: `${(tagPoint.y / FLOOR_H) * 100}%` }}
                  initial={reduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={transitions.enter}
                >
                  {newest.flag ?? <AreaGlyph code={newest.country} />}
                  {newest.city}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <div className={styles.ticker}>
        <div className={styles.colHead}><h4 className={styles.colTitle}>Latest on the mats</h4><span>When</span></div>
        <ul className={styles.events} aria-label="Latest on the mats">
          {connecting
            ? Array.from({ length: maxEvents }, (_, i) => <li key={i} className={styles.eventRow}><span className={styles.skeletonBar} aria-hidden="true" /></li>)
            : (
              <AnimatePresence initial={false}>
                {shownEvents.map((e) => (
                  <motion.li key={e.id} layout={!reduced} initial={reduced ? false : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.layout} className={styles.eventRow}>
                    <span className={styles.srOnly}>{e.label}, {e.city}, {areaNames[e.country] ?? e.country}, {agoWords(data.now - e.at)}</span>
                    <span className={styles.eventVisual} aria-hidden="true">
                      {e.flag ?? <AreaGlyph code={e.country} />}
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
      <span className={styles.srOnly} role="status" aria-live="polite">{status}</span>
    </section>
  )
}
