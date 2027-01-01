'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Check, ChevronDown, CircleAlert, CircleX, ExternalLink, RefreshCw, TriangleAlert } from 'lucide-react'
import { collapse, fade, transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { ApiMark, AuthMark, DashboardMark, DatabaseMark, MailMark, WebhookMark } from './service-status-art'
import { AnimatedCounter } from '../animated-counter/animated-counter'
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
  /** The services to show as rows. Leave it out to play the built in sample. */
  providers?: ProviderStatusItem[]
  /** Reads fresh status on the countdown and the refresh button. Return the new services, or update `providers` yourself. Throw to show the error state. */
  onRefresh?: (signal: AbortSignal) => Promise<ProviderStatusItem[] | void>
  /** Milliseconds between automatic readings. Null turns auto refresh off. The sample uses 8000. */
  refreshInterval?: number | null
  /** Shows skeleton rows. */
  loading?: boolean
  /** An error to show beside the counts, such as a failed first load. */
  error?: string | null
  /** Panel title. */
  title?: string
  /** Which service's incident is expanded (controlled). */
  expandedId?: string | null
  /** The report expanded on first render when uncontrolled. */
  defaultExpandedId?: string | null
  /** Called when a report is expanded or collapsed. */
  onExpandedChange?: (id: string | null) => void
  /** Called by the incident log button in an expanded incident. */
  onOpenIncident?: (provider: ProviderStatusItem, incident: ProviderIncident) => void
  /** A quiet line under the list. */
  footnote?: ReactNode
  /** A one-off message for screen readers. */
  notice?: string
  /** Class on the root element. */
  className?: string
}

/* Marks: small line glyphs that follow currentColor. The older export names stay so imports keep working. */
export const AnthropicMark = ApiMark
export const OpenaiMark = DashboardMark
export const GeminiColorMark = AuthMark
export const MistralColorMark = DatabaseMark
export const XaiMark = WebhookMark
export const AwsMark = MailMark

/* Sample data. Every number is a plausible sample, not a measurement. */
const BASE_DATE = Date.UTC(2026, 11, 27)
const dayString = (back: number) => new Date(BASE_DATE - back * 86_400_000).toISOString().slice(0, 10)
const makeDays = (dips: Array<[number, number]>): ProviderDay[] =>
  Array.from({ length: 30 }, (_, i) => ({ date: dayString(29 - i), uptime: dips.find(([at]) => at === i)?.[1] ?? 100 }))

const history: Record<string, Array<[number, number]>> = {
  api: [[5, 99.6], [21, 99.4]],
  dashboard: [[11, 98.2], [24, 99.5]],
  database: [[2, 99.8], [14, 96.5], [27, 99.3]],
  webhooks: [[9, 99.5]],
  email: [[18, 94.1]],
  auth: [[7, 99.2], [25, 99.8]],
}
const T = (hh: number, mm: number) => Date.UTC(2026, 11, 27, hh, mm)
const stageOrder: IncidentUpdate['stage'][] = ['investigating', 'identified', 'monitoring', 'resolved']

/** The sample behind the preview: `check` is how many simulated checks have run. The story loops every 11 checks. */
export function sampleProviders(check = 0): ProviderStatusItem[] {
  const c = ((check % 11) + 11) % 11
  const jitter = (i: number) => ((check * 29 + i * 13) % 19) - 9
  const hookStage = c < 3 ? 1 : c < 5 ? 2 : c < 7 ? 3 : 4
  const dbStage = c < 4 ? 1 : c < 6 ? 2 : 3
  const mailStage = c < 7 ? 0 : c < 9 ? 1 : c < 11 ? 2 : 0
  const hookUpdates: IncidentUpdate[] = [
    { stage: 'investigating', at: T(5, 32), message: 'Deliveries are timing out in one region. Events are queued and will be retried.' },
    { stage: 'identified', at: T(6, 10), message: 'A worker pool ran out of connections after a deploy. We are rolling it back.' },
    { stage: 'monitoring', at: T(6, 58), message: 'The rollback is complete and the queue is draining.' },
    { stage: 'resolved', at: T(7, 40), message: 'All queued events were delivered.' },
  ]
  const dbUpdates: IncidentUpdate[] = [
    { stage: 'investigating', at: T(4, 50), message: 'Read queries are slower than usual on one replica.' },
    { stage: 'monitoring', at: T(5, 45), message: 'The replica was replaced and latency is falling.' },
    { stage: 'resolved', at: T(6, 20), message: 'Read latency is back to normal.' },
  ]
  const mailUpdates: IncidentUpdate[] = [
    { stage: 'investigating', at: T(8, 14), message: 'Receipts are arriving a few minutes late.' },
    { stage: 'resolved', at: T(8, 52), message: 'The mail queue has cleared.' },
  ]
  const hookStatus: ProviderHealth = c < 3 ? 'outage' : c < 6 ? 'degraded' : 'operational'
  const mailStatus: ProviderHealth = mailStage === 1 ? 'degraded' : 'operational'
  const days = (id: string): ProviderDay[] => {
    const list = makeDays(history[id])
    if (id === 'webhooks') list[29] = { ...list[29], uptime: c < 3 ? 91.4 : c < 7 ? 98.6 : 99.7 }
    if (id === 'database' && c >= 6) list[29] = { ...list[29], uptime: 100 }
    return list
  }
  return [
    { id: 'api', name: 'Public API', mark: <ApiMark />, detail: 'REST and GraphQL', status: 'operational', latencyMs: 126 + jitter(0), days: days('api') },
    { id: 'dashboard', name: 'Web dashboard', mark: <DashboardMark />, detail: 'The signed in app', status: 'operational', latencyMs: 231 + jitter(1), days: days('dashboard') },
    {
      id: 'database', name: 'Database', mark: <DatabaseMark />, detail: 'Primary and two replicas', status: c < 4 ? 'degraded' : 'operational', latencyMs: c < 4 ? 960 + jitter(2) * 4 : 48 + jitter(2), days: days('database'),
      incident: { id: 'inc-database', title: 'Slow reads on one replica', updates: dbUpdates.slice(0, dbStage), url: '#database-incident' },
    },
    {
      id: 'webhooks', name: 'Webhooks', mark: <WebhookMark />, detail: 'Event delivery', status: hookStatus, latencyMs: c < 3 ? 1840 + jitter(3) * 5 : c < 6 ? 820 + jitter(3) * 2 : 184 + jitter(3), days: days('webhooks'),
      incident: { id: 'inc-webhooks', title: 'Webhook deliveries are failing', updates: hookUpdates.slice(0, hookStage), url: '#webhooks-incident' },
    },
    {
      id: 'email', name: 'Email delivery', mark: <MailMark />, detail: 'Receipts and invites', status: mailStatus, latencyMs: mailStage === 1 ? 740 + jitter(4) : 312 + jitter(4), days: days('email'),
      incident: mailStage > 0 ? { id: 'inc-email', title: 'Receipts are delayed', updates: mailUpdates.slice(0, mailStage), url: '#email-incident' } : undefined,
    },
    { id: 'auth', name: 'Sign in', mark: <AuthMark />, detail: 'Passwords and single sign-on', status: 'operational', latencyMs: 187 + jitter(5), days: days('auth') },
  ]
}

/* Formatting and derivation. */
const healthLabel: Record<ProviderHealth, string> = { operational: 'Operational', degraded: 'Degraded', outage: 'Outage' }
const stageLabel: Record<IncidentUpdate['stage'], string> = { investigating: 'Investigating', identified: 'Identified', monitoring: 'Monitoring', resolved: 'Resolved' }
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const two = (n: number) => String(n).padStart(2, '0')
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

/** Swaps a value in a reserved cell: the old one leaves first, then the new one rises in, so two labels are never read on top of each other. */
function Fade({ id, children, className }: { id: string | number; children: ReactNode; className?: string }) {
  const reduced = useReducedMotion()
  return (
    <span className={cx(s.cell, className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={id} className={s.cellIn} initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0, transition: { duration: reduced ? 0 : duration.fast, delay: reduced ? 0 : duration.instant, ease: [...easing.enter] } }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.instant } }}>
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
const SAMPLE_ERROR = 'The status check did not answer. Showing the last results.'

/** A list of services with their health, response time and a 30 day uptime track that reads out day by day. A row with an incident expands in place to its updates, newest first. */
export function ServiceStatus({
  providers: given, onRefresh, refreshInterval, loading = false, error = null, title = 'Service status', expandedId, defaultExpandedId, onExpandedChange, onOpenIncident, footnote, notice, className,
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
  const setOpen = (next: string | null) => { if (expandedId === undefined) setInner(next); onExpandedChange?.(next) }
  const closeReport = () => {
    const id = open
    setOpen(null)
    if (id) triggers.current[id]?.focus()
  }

  const [checking, setChecking] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [left, setLeft] = useState(interval ? Math.round(interval / 1000) : 0)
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

  const check = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    ctrl.current?.abort()
    const c = new AbortController()
    ctrl.current = c
    const { onRefresh: refresh, interval: every, isSample: sample, sampleCheck: n } = cfg.current
    setChecking(true)
    setLive('Checking the services')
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
      setLive(sample ? 'Status updated. Simulated, nothing was requested.' : 'Status updated')
    } catch (e) {
      if (c.signal.aborted) return
      const message = e instanceof Error && e.message ? e.message : SAMPLE_ERROR
      setErr(message)
      setLeft(Math.min(every ? Math.round(every / 1000) : 10, 10))
      setLive(`Check failed. ${message}`)
    } finally {
      if (!c.signal.aborted) { busy.current = false; setChecking(false) }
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
  const rail: Array<{ h: ProviderHealth; label: string }> = [{ h: 'outage', label: 'outage' }, { h: 'degraded', label: 'degraded' }, { h: 'operational', label: 'operational' }]
  const message = error ?? err
  const worst: ProviderHealth = counts.outage ? 'outage' : counts.degraded ? 'degraded' : 'operational'
  const period = interval ? Math.max(1, Math.round(interval / 1000)) : 1

  return (
    <section ref={rootRef} data-house="" className={cx(s.root, className)} aria-labelledby={`${uid}-t`} aria-busy={checking || loading}>
      <header className={s.head}>
        <div className={s.heading}>
          <h3 id={`${uid}-t`} className={s.title}>{title}</h3>
          {!loading && providers.length > 0 && (
            <div className={s.summary} data-health={worst}>
              <Fade id={worst}><HealthIcon h={worst} size={iconSize.md} /></Fade>
              <ul className={s.counts} aria-label="Service counts">
                {rail.filter((r) => counts[r.h] > 0).map((r) => (
                  <li key={r.h}><Fade id={counts[r.h]}>{counts[r.h]}</Fade> {r.label}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {canRefresh && (
          <div className={s.tools} data-tone={err ? 'danger' : undefined}>
            <span className={s.next}>
              <Fade id={checking ? 'checking' : err ? 'retry' : interval === null ? 'manual' : 'in'}>
                {checking ? <span>Checking</span> : interval === null ? null : <span>{err ? 'Retry' : 'Next'} in {left}s</span>}
              </Fade>
            </span>
            <button type="button" className={s.iconBtn} aria-label="Check status now" disabled={checking} onClick={() => void check()}>
              {interval !== null && (
                <svg className={s.ring} viewBox="0 0 36 36" aria-hidden="true">
                  <circle cx="18" cy="18" r="16" pathLength={1} strokeDasharray="1" strokeDashoffset={checking ? 1 : 1 - left / period} />
                </svg>
              )}
              <RefreshCw size={iconSize.md} className={checking ? s.spin : undefined} aria-hidden="true" />
            </button>
          </div>
        )}
      </header>

      <AnimatePresence initial={false}>
        {message && (
          <motion.p key="err" className={s.error} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <CircleAlert size={iconSize.md} aria-hidden="true" />{message}
          </motion.p>
        )}
      </AnimatePresence>

      {loading ? (
        <ul className={s.rows} aria-label="Loading services">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className={cx(s.row, s.loading)}><span className={s.skeleton} data-w="wide" /><span className={s.skeleton} data-w="track" /></li>
          ))}
        </ul>
      ) : (
        <ul className={s.rows} aria-label="Services">
          {providers.length === 0 ? <li className={s.empty}>No services are being watched yet.</li> : providers.map((p) => {
            const days = normalize(p.days)
            const pct = average(days)
            const inc = p.incident
            const isOpen = Boolean(inc) && open === p.id
            const out = days.filter((d) => dayHealth(d) === 'outage').length
            const deg = days.filter((d) => dayHealth(d) === 'degraded').length
            const resolved = inc?.updates.some((u) => u.stage === 'resolved')
            const shown = tip?.id === p.id ? tip.i : null
            const summary = (
              <>
                <span className={s.mark} aria-hidden="true">{p.mark}</span>
                <span className={s.names}>
                  <span className={s.name}>{p.name}</span>
                  {p.detail && <span className={s.detail}>{p.detail}</span>}
                </span>
                <span className={s.figures}>
                  <Fade id={p.status}><span className={s.state} data-health={p.status}><HealthIcon h={p.status} />{healthLabel[p.status]}</span></Fade>
                  <span className={s.latency}><AnimatedCounter value={Math.round(p.latencyMs)} suffix=" ms" /></span>
                </span>
              </>
            )
            return (
              <li key={p.id} className={s.row} data-health={p.status} data-open={isOpen}>
                {inc ? (
                  <button
                    type="button"
                    ref={(el) => { triggers.current[p.id] = el }}
                    className={cx(s.rowHead, s.rowButton)}
                    aria-expanded={isOpen}
                    aria-controls={isOpen ? `${uid}-${p.id}` : undefined}
                    aria-description={`${isOpen ? 'Close incident' : resolved ? 'View incident' : 'Open incident'}: ${inc.title}`}
                    onClick={() => setOpen(isOpen ? null : p.id)}
                  >
                    {summary}
                    <ChevronDown size={iconSize.md} className={s.chevron} aria-hidden="true" />
                  </button>
                ) : (
                  <div className={s.rowHead}>{summary}<span className={s.chevron} aria-hidden="true" /></div>
                )}
                <div className={s.history}>
                  <div className={s.track}>
                    <div
                      className={s.bar}
                      role="group"
                      tabIndex={0}
                      data-active={shown !== null}
                      aria-label={`${p.name}, past month: ${pctText(pct)} uptime, ${out} outage ${out === 1 ? 'day' : 'days'}, ${deg} degraded ${deg === 1 ? 'day' : 'days'}. Use the arrow keys to inspect each day.`}
                      onPointerMove={(e) => pointerDay(e, p.id)}
                      onPointerDown={(e) => pointerDay(e, p.id)}
                      onPointerLeave={() => setTip(null)}
                      onFocus={() => setTip({ id: p.id, i: 29 })}
                      onBlur={() => setTip(null)}
                      onKeyDown={(e) => keyDay(e, p.id)}
                    >
                      {days.map((d, i) => <span key={i} className={s.tick} data-h={dayHealth(d)} data-on={shown === i} />)}
                    </div>
                    <AnimatePresence>
                      {shown !== null && (
                        <motion.span
                          key="tip"
                          aria-hidden="true"
                          className={s.tipRail}
                          initial={{ opacity: 0, x: `${((shown + 0.5) / 30) * 100}%` }}
                          animate={{ opacity: 1, x: `${((shown + 0.5) / 30) * 100}%` }}
                          exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }}
                          transition={reduced ? { duration: 0 } : transitions.glide}
                        >
                          <span className={s.tip} style={{ translate: `-${((shown + 0.5) / 30) * 100}% 0` }}>{dayText(days[shown], shown === 29)}</span>
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                  <span className={s.uptime}>{pctText(pct)}</span>
                </div>
                <AnimatePresence initial={false}>
                  {isOpen && inc && (
                    <motion.div
                      key="report"
                      id={`${uid}-${p.id}`}
                      className={s.clip}
                      role="region"
                      aria-label={`${p.name} incident`}
                      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeReport() } }}
                      {...(reduced ? fade : collapse)}
                    >
                      <Report incident={inc} onShiftLog={() => { if (onOpenIncident) onOpenIncident(p, inc); else setLive('Simulated, no log was opened') }} sample={isSample} hasHandler={Boolean(onOpenIncident)} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            )
          })}
        </ul>
      )}

      {(footnote ?? (isSample ? 'Simulated uptime over the last 30 days.' : null)) && <p className={s.foot}>{footnote ?? 'Simulated uptime over the last 30 days.'}</p>}

      <div className={s.sr} role="status" aria-live="polite">{live}</div>
    </section>
  )
}

function Report({ incident, onShiftLog, sample, hasHandler }: {
  incident: ProviderIncident
  onShiftLog: () => void
  sample: boolean
  hasHandler: boolean
}) {
  const ups = [...incident.updates].sort((a, b) => stageOrder.indexOf(b.stage) - stageOrder.indexOf(a.stage))
  const first = ups[ups.length - 1]
  return (
    <div className={s.report}>
      <h4 className={s.incTitle}>{incident.title}</h4>
      {first && <p className={s.started}>Started {clock(first.at)}</p>}
      <ol className={s.notes} aria-label="Incident updates, newest first">
        {ups.map((u, i) => (
          <li key={u.stage} className={s.note} aria-current={i === 0 ? 'step' : undefined}>
            <span className={s.noteStage}>{stageLabel[u.stage]} <time>{clock(u.at)}</time></span>
            <p className={s.noteBody}>{u.message}</p>
          </li>
        ))}
      </ol>
      {(hasHandler || sample) ? (
        <button type="button" className={s.link} onClick={onShiftLog}>Incident log <ExternalLink size={iconSize.sm} aria-hidden="true" /></button>
      ) : incident.url ? (
        <a className={s.link} href={incident.url} target="_blank" rel="noreferrer">Incident log <ExternalLink size={iconSize.sm} aria-hidden="true" /></a>
      ) : null}
    </div>
  )
}

export { ServiceStatusDemo } from './service-status-demo'
