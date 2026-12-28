'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { Check, CircleAlert, CircleX, ExternalLink, RefreshCw, TriangleAlert, X } from 'lucide-react'
import { fade, sheet } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { CalenderMark, DryerMark, PulpMark, TypeHallMark, WetPressMark, WinderMark } from './service-status-art'
import s from './service-status.module.css'

export type ProviderHealth = 'operational' | 'degraded' | 'outage'
export type ProviderDay = { date: string; uptime: number | null; status?: ProviderHealth; note?: string }
export type IncidentUpdate = { stage: 'investigating' | 'identified' | 'monitoring' | 'resolved'; at: Date | number | string; message: string }
export type ProviderIncident = { id: string; title: string; updates: IncidentUpdate[]; url?: string }
export type ProviderStatusItem = {
  id: string
  name: string
  mark?: ReactNode
  detail?: string
  status: ProviderHealth
  latencyMs: number
  days?: ProviderDay[]
  incident?: ProviderIncident
}

export type ServiceStatusProps = {
  /** The mill sections to show as cards. Leave it out to play the built in sample. */
  providers?: ProviderStatusItem[]
  /** Reads fresh status on the countdown and the refresh button. Return the new sections, or update `providers` yourself. Throw to show the error state. */
  onRefresh?: (signal: AbortSignal) => Promise<ProviderStatusItem[] | void>
  /** Milliseconds between automatic readings. Null turns auto refresh off. The sample uses 8000. */
  refreshInterval?: number | null
  /** Shows skeleton cards with the same height. */
  loading?: boolean
  /** An error to show beside the counts, such as a failed first load. */
  error?: string | null
  /** Panel title. */
  title?: string
  /** Which section's incident drawer is open (controlled). */
  expandedId?: string | null
  /** The incident drawer open on first render when uncontrolled. */
  defaultExpandedId?: string | null
  /** Called when an incident drawer is opened or closed. */
  onExpandedChange?: (id: string | null) => void
  /** Called by the Shift log button in an open incident drawer. */
  onOpenIncident?: (provider: ProviderStatusItem, incident: ProviderIncident) => void
  /** A quiet line under the cards. */
  footnote?: ReactNode
  /** A one-off message for screen readers. */
  notice?: string
  /** Class on the root element. */
  className?: string
}

/* Marks: small original glyphs that follow currentColor. The old export names stay so imports keep working. */
export const AnthropicMark = PulpMark
export const OpenaiMark = WetPressMark
export const GeminiColorMark = DryerMark
export const MistralColorMark = CalenderMark
export const XaiMark = WinderMark
export const AwsMark = TypeHallMark

/* Sample data. Every number is a plausible sample, not a measurement. */
const BASE_DATE = Date.UTC(2026, 11, 27)
const dayString = (back: number) => new Date(BASE_DATE - back * 86_400_000).toISOString().slice(0, 10)
const makeDays = (dips: Array<[number, number]>): ProviderDay[] =>
  Array.from({ length: 30 }, (_, i) => ({ date: dayString(29 - i), uptime: dips.find(([at]) => at === i)?.[1] ?? 100 }))

const history: Record<string, Array<[number, number]>> = {
  pulp: [[5, 99.6], [21, 99.4]],
  wetpress: [[11, 98.2], [24, 99.5]],
  dryer: [[2, 99.8], [14, 96.5], [27, 99.3]],
  calender: [[9, 99.5]],
  winder: [[18, 94.1]],
  hall: [[7, 99.2], [25, 99.8]],
}
const T = (hh: number, mm: number) => Date.UTC(2026, 11, 27, hh, mm)
const stageOrder: IncidentUpdate['stage'][] = ['investigating', 'identified', 'monitoring', 'resolved']

/** The sample behind the preview: `check` is how many simulated readings have run. The story loops every 11 readings. */
export function sampleProviders(check = 0): ProviderStatusItem[] {
  const c = ((check % 11) + 11) % 11
  const jitter = (i: number) => ((check * 29 + i * 13) % 19) - 9
  const calStage = c < 3 ? 1 : c < 5 ? 2 : c < 7 ? 3 : 4
  const dryStage = c < 4 ? 1 : c < 6 ? 2 : 3
  const winStage = c < 7 ? 0 : c < 9 ? 1 : c < 11 ? 2 : 0
  const calUpdates: IncidentUpdate[] = [
    { stage: 'investigating', at: T(5, 32), message: 'A bearing on nip roll B is running hot. The stack is slowed to half speed while the crew checks it.' },
    { stage: 'identified', at: T(6, 10), message: 'The grease feed to that bearing was blocked. The line is being flushed.' },
    { stage: 'monitoring', at: T(6, 58), message: 'Fresh grease is flowing and the bearing temperature is falling.' },
    { stage: 'resolved', at: T(7, 40), message: 'Bearing temperature is normal and the stack is back at full speed.' },
  ]
  const dryUpdates: IncidentUpdate[] = [
    { stage: 'investigating', at: T(4, 50), message: 'Steam pressure on cans 9 to 12 is drifting low and the sheet is leaving slightly damp.' },
    { stage: 'monitoring', at: T(5, 45), message: 'A trap valve was reset and pressure is holding.' },
    { stage: 'resolved', at: T(6, 20), message: 'Sheet moisture is back in range.' },
  ]
  const winUpdates: IncidentUpdate[] = [
    { stage: 'investigating', at: T(8, 14), message: 'Cardboard cores for reel 7 ran out and the winder is waiting for more.' },
    { stage: 'resolved', at: T(8, 52), message: 'A pallet of cores arrived and winding resumed.' },
  ]
  const calStatus: ProviderHealth = c < 3 ? 'outage' : c < 6 ? 'degraded' : 'operational'
  const winStatus: ProviderHealth = winStage === 1 ? 'degraded' : 'operational'
  const days = (id: string): ProviderDay[] => {
    const list = makeDays(history[id])
    if (id === 'calender') list[29] = { ...list[29], uptime: c < 3 ? 91.4 : c < 7 ? 98.6 : 99.7 }
    if (id === 'dryer' && c >= 6) list[29] = { ...list[29], uptime: 100 }
    return list
  }
  return [
    { id: 'pulp', name: 'Pulp intake', mark: <PulpMark />, detail: 'Chip yard, digester 2', status: 'operational', latencyMs: 276 + jitter(0), days: days('pulp') },
    { id: 'wetpress', name: 'Wet press', mark: <WetPressMark />, detail: 'Felt line 3, couch roll', status: 'operational', latencyMs: 331 + jitter(1), days: days('wetpress') },
    {
      id: 'dryer', name: 'Dryer section', mark: <DryerMark />, detail: 'Steam cans 1 to 24', status: c < 4 ? 'degraded' : 'operational', latencyMs: c < 4 ? 960 + jitter(2) * 4 : 294 + jitter(2), days: days('dryer'),
      incident: { id: 'inc-dryer', title: 'Low steam pressure on cans 9 to 12', updates: dryUpdates.slice(0, dryStage), url: '#dryer-log' },
    },
    {
      id: 'calender', name: 'Calender stack', mark: <CalenderMark />, detail: 'Nip rolls A and B', status: calStatus, latencyMs: c < 3 ? 1840 + jitter(3) * 5 : c < 6 ? 820 + jitter(3) * 2 : 318 + jitter(3), days: days('calender'),
      incident: { id: 'inc-calender', title: 'Hot bearing on nip roll B', updates: calUpdates.slice(0, calStage), url: '#calender-log' },
    },
    {
      id: 'winder', name: 'Cutter and winder', mark: <WinderMark />, detail: 'Reel 7', status: winStatus, latencyMs: winStage === 1 ? 740 + jitter(4) : 352 + jitter(4), days: days('winder'),
      incident: winStage > 0 ? { id: 'inc-winder', title: 'Reel 7 waiting for cores', updates: winUpdates.slice(0, winStage), url: '#winder-log' } : undefined,
    },
    { id: 'hall', name: 'Letterpress hall', mark: <TypeHallMark />, detail: 'Platen presses 1 to 4', status: 'operational', latencyMs: 387 + jitter(5), days: days('hall') },
  ]
}

/* Formatting and derivation. */
const healthLabel: Record<ProviderHealth, string> = { operational: 'Running', degraded: 'Slow', outage: 'Stopped' }
const stageLabel: Record<IncidentUpdate['stage'], string> = { investigating: 'Looking into it', identified: 'Cause found', monitoring: 'Watching', resolved: 'Resolved' }
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const two = (n: number) => String(n).padStart(2, '0')
const latency = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`)
const clock = (at: Date | number | string) => (typeof at === 'string' ? at : (() => { const d = new Date(at); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())} UTC` })())
const dayHealth = (d: ProviderDay): ProviderHealth | 'none' => (d.uptime === null ? 'none' : d.status ?? (d.uptime < 99 ? 'outage' : d.uptime < 99.9 ? 'degraded' : 'operational'))
const dayName = (date: string, today: boolean) => {
  if (today) return 'Today'
  const [, m, d] = date.split('-').map(Number)
  return `${months[(m || 1) - 1]} ${d}`
}
const normalize = (days: ProviderDay[] = []) => {
  const last = days.slice(-30)
  const pad: ProviderDay[] = Array.from({ length: 30 - last.length }, () => ({ date: '', uptime: null }))
  return [...pad, ...last]
}
const average = (days: ProviderDay[]) => {
  const real = days.filter((d) => d.uptime !== null)
  return real.length ? real.reduce((a, d) => a + (d.uptime ?? 0), 0) / real.length : null
}
const pctText = (v: number | null) => (v === null ? '–' : `${v.toFixed(2)}%`)
const dayText = (d: ProviderDay, today: boolean) => {
  const h = dayHealth(d)
  return `${dayName(d.date, today)}: ${d.uptime === null ? 'no data' : `${d.uptime.toFixed(2)}% up, ${healthLabel[h === 'none' ? 'operational' : h].toLowerCase()}`}${d.note ? `. ${d.note}` : ''}`
}

const HealthIcon = ({ h, size = 14 }: { h: ProviderHealth; size?: number }) =>
  h === 'operational' ? <Check size={size} aria-hidden="true" /> : h === 'degraded' ? <TriangleAlert size={size} aria-hidden="true" /> : <CircleX size={size} aria-hidden="true" />

/** Crossfades a value in a reserved cell: out fast, in with a small rise. */
function Fade({ id, children, className }: { id: string | number; children: ReactNode; className?: string }) {
  const reduced = useReducedMotion()
  return (
    <span className={cx(s.cell, className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={id} className={s.cellIn} initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0, transition: { duration: reduced ? 0 : duration.standard, ease: [...easing.enter] } }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }}>
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => { window.clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')) }, { once: true })
  })

const SAMPLE_INTERVAL = 8000
const SAMPLE_ERROR = 'The sensor feeds did not answer. Showing the last readings.'

/** A board of section cards for the mill floor. A count rail at the side tallies stopped, slow and running sections. Each card shows health, uptime, reading lag and a 30 day track read out day by day. A section with a report opens it in a separate drawer with a stage rail and a note log. A linear countdown leads to the next reading. */
export function ServiceStatus({
  providers: given, onRefresh, refreshInterval, loading = false, error = null, title = 'Mill sections', expandedId, defaultExpandedId, onExpandedChange, onOpenIncident, footnote, notice, className,
}: ServiceStatusProps) {
  const reduced = useReducedMotion()
  const isSample = !given
  const interval = refreshInterval === undefined ? (isSample ? SAMPLE_INTERVAL : 30_000) : refreshInterval
  const canRefresh = Boolean(onRefresh) || isSample
  const [fetched, setFetched] = useState<ProviderStatusItem[] | null>(null)
  const [sampleCheck, setSampleCheck] = useState(0)
  const providers = fetched ?? given ?? sampleProviders(sampleCheck)
  useEffect(() => setFetched(null), [given])

  const [inner, setInner] = useState<string | null>(defaultExpandedId === undefined ? null : defaultExpandedId)
  const open = expandedId === undefined ? inner : expandedId
  const triggers = useRef<Record<string, HTMLButtonElement | null>>({})
  const closeBtn = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<string | null>(null)
  const setOpen = (next: string | null) => { if (expandedId === undefined) setInner(next); onExpandedChange?.(next) }
  const openReport = (id: string) => { returnTo.current = id; setOpen(id) }
  const closeReport = () => {
    const id = open
    setOpen(null)
    if (id) window.requestAnimationFrame(() => triggers.current[id]?.focus())
  }

  const [checking, setChecking] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [left, setLeft] = useState(interval ? Math.round(interval / 1000) : 0)
  const [cycle, setCycle] = useState(0)
  const [visible, setVisible] = useState(true)
  const [live, setLive] = useState('')
  const [tip, setTip] = useState<{ id: string; i: number } | null>(null)
  const rootRef = useRef<HTMLElement>(null)
  const ctrl = useRef<AbortController | null>(null)
  const busy = useRef(false)
  const cfg = useRef({ onRefresh, interval, isSample, sampleCheck })
  useEffect(() => { cfg.current = { onRefresh, interval, isSample, sampleCheck } })
  const uid = useId()

  useEffect(() => {
    const node = rootRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    io.observe(node)
    return () => io.disconnect()
  }, [])
  useEffect(() => () => ctrl.current?.abort(), [])
  useEffect(() => { if (notice) setLive(notice) }, [notice])

  const openProvider = providers.find((p) => p.id === open && p.incident)
  const drawerShown = Boolean(openProvider)
  useEffect(() => {
    if (drawerShown && returnTo.current) closeBtn.current?.focus()
  }, [drawerShown])

  const check = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    ctrl.current?.abort()
    const c = new AbortController()
    ctrl.current = c
    const { onRefresh: refresh, interval: every, isSample: sample, sampleCheck: n } = cfg.current
    setChecking(true)
    setLive('Reading the sensors')
    try {
      if (refresh) {
        const next = (await refresh(c.signal)) as ProviderStatusItem[] | undefined
        if (next) setFetched(next)
      } else if (sample) {
        await wait(reduced ? 200 : 900, c.signal)
        if ((n + 1) % 11 === 6) throw new Error(SAMPLE_ERROR)
        setSampleCheck(n + 1)
      }
      setErr(null)
      setLeft(every ? Math.round(every / 1000) : 0)
      setLive(sample ? 'Readings updated. Simulated, no sensors were read.' : 'Readings updated')
    } catch (e) {
      if (c.signal.aborted) return
      const message = e instanceof Error && e.message ? e.message : 'The sensor feeds did not answer. Showing the last readings.'
      setErr(message)
      setLeft(Math.min(every ? Math.round(every / 1000) : 10, 10))
      setLive(`Reading failed. ${message}`)
    } finally {
      if (!c.signal.aborted) { busy.current = false; setChecking(false); setCycle((x) => x + 1) }
    }
  }, [reduced])

  const counting = canRefresh && interval !== null && !checking && visible && !loading
  useInterval(() => {
    if (left <= 1) { setLeft(0); void check() } else setLeft(left - 1)
  }, counting ? 1000 : null)

  /* Day readout: one line under the card that holds the pointer or focus. */
  const pointerDay = (e: PointerEvent<HTMLElement>, id: string) => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.max(0, Math.min(29, Math.floor(((e.clientX - r.left) / r.width) * 30)))
    setTip({ id, i })
  }
  const keyDay = (e: KeyboardEvent<HTMLElement>, id: string) => {
    const cur = tip?.id === id ? tip.i : 29
    const next = e.key === 'ArrowLeft' ? cur - 1 : e.key === 'ArrowRight' ? cur + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? 29 : null
    if (e.key === 'Escape') { setTip(null); return }
    if (next === null) return
    e.preventDefault()
    const i = Math.max(0, Math.min(29, next))
    setTip({ id, i })
    const p = providers.find((x) => x.id === id)
    setLive(dayText(normalize(p?.days)[i], i === 29))
  }

  const counts = { outage: 0, degraded: 0, operational: 0 }
  for (const p of providers) counts[p.status] += 1
  const rail: Array<{ h: ProviderHealth; label: string }> = [{ h: 'outage', label: 'Stopped' }, { h: 'degraded', label: 'Slow' }, { h: 'operational', label: 'Running' }]
  const message = error ?? err
  const drain = interval ? `${err ? Math.min(Math.round(interval / 1000), 10) : Math.round(interval / 1000)}s` : '0s'
  const drawerMotion = reduced ? fade : sheet('right')

  return (
    <section ref={rootRef} data-house="" className={cx(s.root, className)} aria-labelledby={`${uid}-t`} aria-busy={checking || loading}>
      <header className={s.head}>
        <h3 id={`${uid}-t`} className={s.title}>{title}</h3>
        {canRefresh && (
          <div className={s.tools} data-tone={err ? 'danger' : undefined}>
            <Fade id={checking ? 'checking' : err ? 'retry' : interval === null ? 'manual' : 'in'}>
              {checking ? <span className={s.reading}>Reading</span> : interval === null ? null : <span>{err ? 'Retry' : 'Next reading'} in {left}s</span>}
            </Fade>
            <button type="button" className={s.iconBtn} aria-label="Read sensors now" disabled={checking} onClick={() => void check()}>
              <RefreshCw size={iconSize.sm} className={checking ? s.spin : undefined} aria-hidden="true" />
            </button>
          </div>
        )}
      </header>
      {canRefresh && interval !== null && (
        <div className={s.track} data-paused={!visible} data-busy={checking} aria-hidden="true">
          {!checking && <span key={cycle} className={s.drain} style={{ '--drain': drain } as never} />}
        </div>
      )}

      <div className={s.body}>
        <aside className={s.rail} aria-label="Section counts">
          <ul className={s.counts}>
            {rail.map((r) => (
              <li key={r.h} className={s.count} data-health={r.h} data-zero={counts[r.h] === 0}>
                <span className={s.countNum}><Fade id={counts[r.h]}>{loading ? '–' : counts[r.h]}</Fade></span>
                <span className={s.countLabel}><HealthIcon h={r.h} size={iconSize.xs} />{r.label}</span>
              </li>
            ))}
          </ul>
          <AnimatePresence initial={false}>
            {message && (
              <motion.p key="err" className={s.railErr} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : duration.standard }}>
                <CircleAlert size={iconSize.sm} aria-hidden="true" />{message}
              </motion.p>
            )}
          </AnimatePresence>
        </aside>

        {loading ? (
          <ul className={s.cards} aria-label="Loading sections">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className={s.card}><span className={s.skeleton} data-w="wide" /><span className={s.skeleton} /><span className={s.skeleton} data-w="track" /></li>
            ))}
          </ul>
        ) : (
          <ul className={s.cards} aria-label="Sections">
            {providers.length === 0 ? <li className={s.empty}>No sections are being watched yet.</li> : providers.map((p) => {
              const days = normalize(p.days)
              const pct = average(days)
              const inc = p.incident
              const isOpen = Boolean(inc) && open === p.id
              const out = days.filter((d) => dayHealth(d) === 'outage').length
              const deg = days.filter((d) => dayHealth(d) === 'degraded').length
              const resolved = inc?.updates.some((u) => u.stage === 'resolved')
              const shown = tip?.id === p.id ? tip.i : null
              return (
                <li key={p.id} className={s.card} data-health={p.status} data-open={isOpen}>
                  <div className={s.cardTop}>
                    <span className={s.mark} aria-hidden="true">{p.mark}</span>
                    <span className={s.names}><span className={s.name}>{p.name}</span>{p.detail && <span className={s.detail}>{p.detail}</span>}</span>
                    <Fade id={p.status}><span className={s.state} data-health={p.status}><HealthIcon h={p.status} />{healthLabel[p.status]}</span></Fade>
                  </div>
                  <dl className={s.stats}>
                    <div><dt>Uptime</dt><dd><Fade id={pctText(pct)}>{pctText(pct)}</Fade></dd></div>
                    <div><dt>Lag</dt><dd><Fade id={latency(p.latencyMs)}>{latency(p.latencyMs)}</Fade></dd></div>
                  </dl>
                  <div
                    className={s.bar}
                    role="group"
                    tabIndex={0}
                    data-active={shown !== null}
                    aria-label={`${p.name}, past month: ${pctText(pct)} uptime, ${out} stopped ${out === 1 ? 'day' : 'days'}, ${deg} slow ${deg === 1 ? 'day' : 'days'}. Use the arrow keys to inspect each day.`}
                    onPointerMove={(e) => pointerDay(e, p.id)}
                    onPointerDown={(e) => pointerDay(e, p.id)}
                    onPointerLeave={() => setTip(null)}
                    onFocus={() => setTip({ id: p.id, i: 29 })}
                    onBlur={() => setTip(null)}
                    onKeyDown={(e) => keyDay(e, p.id)}
                  >
                    {days.map((d, i) => <span key={i} className={s.tick} data-h={dayHealth(d)} data-on={shown === i} />)}
                  </div>
                  <span className={s.readout} aria-hidden="true">{shown !== null ? dayText(days[shown], shown === 29) : 'Past 30 days'}</span>
                  {inc ? (
                    <button
                      type="button"
                      ref={(el) => { triggers.current[p.id] = el }}
                      className={s.reportBtn}
                      aria-haspopup="dialog"
                      aria-expanded={isOpen}
                      aria-controls={`${uid}-drawer`}
                      aria-label={`${resolved ? 'View report' : 'Open report'}: ${p.name}, ${inc.title}`}
                      onClick={() => (isOpen ? closeReport() : openReport(p.id))}
                    >
                      <span className={s.reportDot} data-resolved={resolved} aria-hidden="true" />
                      <span className={s.reportText}>{resolved ? 'View report' : 'Open report'}</span>
                    </button>
                  ) : (
                    <span className={s.quiet}>No open report</span>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        <AnimatePresence initial={false}>
          {openProvider?.incident && (
            <motion.div key="scrim" className={s.scrim} aria-hidden="true" onClick={closeReport} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : duration.standard }} />
          )}
          {openProvider?.incident && (
            <motion.aside
              key="drawer"
              id={`${uid}-drawer`}
              data-house=""
              className={s.drawer}
              role="dialog"
              aria-label={`${openProvider.name} report`}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeReport() } }}
              {...drawerMotion}
            >
              <DrawerBody provider={openProvider} incident={openProvider.incident} closeRef={closeBtn} onClose={closeReport} onShiftLog={() => { if (onOpenIncident && openProvider.incident) onOpenIncident(openProvider, openProvider.incident); else setLive('Simulated, no log was opened') }} sample={isSample} reduced={reduced} hasHandler={Boolean(onOpenIncident)} />
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {(footnote ?? (isSample ? 'Simulated readings over 30 days.' : null)) && <p className={s.foot}>{footnote ?? 'Simulated readings over 30 days.'}</p>}

      <div className={s.sr} role="status" aria-live="polite">{live}</div>
    </section>
  )
}

function DrawerBody({ provider, incident, closeRef, onClose, onShiftLog, sample, reduced, hasHandler }: {
  provider: ProviderStatusItem
  incident: ProviderIncident
  closeRef: RefObject<HTMLButtonElement | null>
  onClose: () => void
  onShiftLog: () => void
  sample: boolean
  reduced: boolean
  hasHandler: boolean
}) {
  const ups = [...incident.updates].sort((a, b) => stageOrder.indexOf(a.stage) - stageOrder.indexOf(b.stage))
  const latest = ups[ups.length - 1]
  const reached = latest ? stageOrder.indexOf(latest.stage) : -1
  const started = ups.length ? clock(ups[0].at) : ''
  return (
    <>
      <div className={s.drawerHead}>
        <span className={s.drawerWho}><span className={s.mark} aria-hidden="true">{provider.mark}</span>{provider.name}</span>
        <button ref={closeRef} type="button" className={s.iconBtn} aria-label="Close report" onClick={onClose}><X size={iconSize.sm} aria-hidden="true" /></button>
      </div>
      <div className={s.drawerScroll}>
        <h4 className={s.incTitle}>{incident.title}</h4>
        {started && <p className={s.started}>Started {started}</p>}
        <ol className={s.stages} aria-label="Report stage">
          {stageOrder.map((st, i) => (
            <li key={st} className={s.stageItem} data-reached={i <= reached} aria-current={i === reached ? 'step' : undefined}>
              <span className={s.stageBar} />
              <span className={s.stageName}>{stageLabel[st]}</span>
            </li>
          ))}
        </ol>
        {latest && (
          <div className={s.latest}>
            <span className={s.latestStage}>{stageLabel[latest.stage]} · {clock(latest.at)}</span>
            <p className={s.latestMsg}>{latest.message}</p>
          </div>
        )}
        <h5 className={s.logHead}>Notes in order</h5>
        <ol className={s.notes} aria-label="Notes in order">
          <AnimatePresence initial={false}>
            {ups.map((u) => (
              <motion.li key={u.stage} className={s.note} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : duration.standard, ease: [...easing.enter] }}>
                <span className={s.noteTime}>{clock(u.at)}</span>
                <span className={s.noteBody}><b>{stageLabel[u.stage]}</b> {u.message}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      </div>
      <div className={s.drawerFoot}>
        {(hasHandler || sample) ? (
          <button type="button" className={s.link} onClick={onShiftLog}>Shift log <ExternalLink size={iconSize.sm} aria-hidden="true" /></button>
        ) : incident.url ? (
          <a className={s.link} href={incident.url} target="_blank" rel="noreferrer">Shift log <ExternalLink size={iconSize.sm} aria-hidden="true" /></a>
        ) : null}
      </div>
    </>
  )
}

export { ServiceStatusDemo } from './service-status-demo'
