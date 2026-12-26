'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Check, ChevronDown, CircleAlert, CircleX, ExternalLink, RefreshCw, TriangleAlert } from 'lucide-react'
import { collapse } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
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
  /** The providers to show. Leave it out to play the built in sample. */
  providers?: ProviderStatusItem[]
  /** Fetches fresh status on the countdown and the refresh button. Return the new providers, or update `providers` yourself. Throw to show the error state. */
  onRefresh?: (signal: AbortSignal) => Promise<ProviderStatusItem[] | void>
  /** Milliseconds between automatic checks. Null turns auto refresh off. The sample uses 8000. */
  refreshInterval?: number | null
  /** Shows skeleton rows with the same row height. */
  loading?: boolean
  /** An error to show in the header, such as a failed first load. */
  error?: string | null
  /** Card title. */
  title?: string
  /** Which provider's incident is open (controlled). */
  expandedId?: string | null
  /** The incident open on first render when uncontrolled. */
  defaultExpandedId?: string | null
  /** Called when an incident row is opened or closed. */
  onExpandedChange?: (id: string | null) => void
  /** Called by the Status page link in an open incident. */
  onOpenIncident?: (provider: ProviderStatusItem, incident: ProviderIncident) => void
  /** A quiet line under the list. */
  footnote?: ReactNode
  /** A one-off message for screen readers. */
  notice?: string
  /** Class on the root element. */
  className?: string
}

/* Marks: small original glyphs, mono ones follow currentColor. */
type MarkProps = { title?: string }
const Glyph = ({ title, children }: MarkProps & { children: ReactNode }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>{children}</svg>
)
export const AnthropicMark = ({ title }: MarkProps) => <Glyph title={title}><path d="M2 13.5 7 2.5h2L14 13.5h-2.2l-1-2.4H5.2l-1 2.4zm3.9-4.3h4.2L8 4.4z" fill="currentColor" /></Glyph>
export const OpenaiMark = ({ title }: MarkProps) => <Glyph title={title}><g fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"><path d="M8 1.8l5.4 3.1v6.2L8 14.2l-5.4-3.1V4.9z" /><path d="M8 1.8v12.4M2.6 4.9l10.8 6.2M13.4 4.9L2.6 11.1" opacity=".55" /></g></Glyph>
export const GeminiColorMark = ({ title }: MarkProps) => <Glyph title={title}><path d="M8 1c.5 3.9 3.1 6.5 7 7-3.9.5-6.5 3.1-7 7-.5-3.9-3.1-6.5-7-7 3.9-.5 6.5-3.1 7-7z" fill="var(--series-1)" /><path d="M8 1c.5 3.9 3.1 6.5 7 7-3.9.5-6.5 3.1-7 7z" fill="var(--series-2)" opacity=".7" /></Glyph>
export const MistralColorMark = ({ title }: MarkProps) => <Glyph title={title}><g><rect x="2" y="3" width="3" height="3" fill="var(--warning)" /><rect x="11" y="3" width="3" height="3" fill="var(--warning)" /><rect x="2" y="6" width="12" height="3" fill="var(--tone-amber)" /><rect x="2" y="9" width="3" height="4" fill="var(--danger)" /><rect x="6.5" y="9" width="3" height="4" fill="var(--danger)" /><rect x="11" y="9" width="3" height="4" fill="var(--danger)" /></g></Glyph>
export const XaiMark = ({ title }: MarkProps) => <Glyph title={title}><path d="M2.5 3.5 11 13M11 3.5 2.5 13M13.5 3 9.5 7.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" fill="none" /></Glyph>
export const AwsMark = ({ title }: MarkProps) => <Glyph title={title}><text x="8" y="8" textAnchor="middle" fontSize="6.5" fill="currentColor" fontFamily="inherit">aws</text><path d="M3 11.2c3 2 7 2 10 0" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /></Glyph>

/* Sample data. Every number is a plausible sample, not a measurement. */
const BASE_DATE = Date.UTC(2026, 10, 10)
const dayString = (back: number) => new Date(BASE_DATE - back * 86_400_000).toISOString().slice(0, 10)
const makeDays = (dips: Array<[number, number]>): ProviderDay[] =>
  Array.from({ length: 30 }, (_, i) => ({ date: dayString(29 - i), uptime: dips.find(([at]) => at === i)?.[1] ?? 100 }))

const history: Record<string, Array<[number, number]>> = {
  anthropic: [[8, 99.5], [17, 99.3]],
  openai: [[7, 95], [20, 99.5], [29, 93.8]],
  gemini: [[16, 99.2], [22, 99.7], [29, 99]],
  mistral: [[3, 99.5], [12, 94.8]],
  xai: [[3, 99.7], [26, 99.7]],
  bedrock: [[19, 99.1]],
}
const T = (hh: number, mm: number) => Date.UTC(2026, 10, 10, hh, mm)
const stageOrder: IncidentUpdate['stage'][] = ['investigating', 'identified', 'monitoring', 'resolved']

/** The sample behind the preview: `check` is how many simulated checks have run. The story loops every 11 checks. */
export function sampleProviders(check = 0): ProviderStatusItem[] {
  const c = ((check % 11) + 11) % 11
  const jitter = (i: number) => ((check * 37 + i * 11) % 23) - 11
  const openaiStage = c < 3 ? 1 : c < 5 ? 2 : c < 7 ? 3 : 4
  const geminiStage = c < 3 ? 1 : c < 5 ? 2 : 3
  const mistralStage = c < 8 ? 0 : c < 10 ? 1 : 2
  const openaiUpdates: IncidentUpdate[] = [
    { stage: 'investigating', at: T(14, 2), message: 'We are seeing elevated 5xx errors on the Responses API for GPT-6.1 Sol. GPT-6 Luna is not affected.' },
    { stage: 'identified', at: T(14, 24), message: 'The cause is a saturated serving cluster. Traffic is moving to spare capacity.' },
    { stage: 'monitoring', at: T(14, 51), message: 'Error rates are back to normal. We are watching for new failures.' },
    { stage: 'resolved', at: T(15, 20), message: 'This incident is resolved.' },
  ]
  const geminiUpdates: IncidentUpdate[] = [
    { stage: 'investigating', at: T(13, 40), message: 'Responses from Gemini 4 Argon are slower than usual for some regions.' },
    { stage: 'monitoring', at: T(14, 30), message: 'A fix is rolling out. Latency is coming down.' },
    { stage: 'resolved', at: T(15, 5), message: 'Latency is back to normal.' },
  ]
  const mistralUpdates: IncidentUpdate[] = [
    { stage: 'investigating', at: T(15, 40), message: 'Some requests to Mistral Large 4 are timing out.' },
    { stage: 'resolved', at: T(16, 2), message: 'Timeouts have stopped after a restart.' },
  ]
  const days = (id: string, status: ProviderHealth): ProviderDay[] => {
    const list = makeDays(history[id])
    if (id === 'openai' && c >= 7) list[29] = { ...list[29], uptime: 99.4 }
    if (id === 'gemini' && c >= 5) list[29] = { ...list[29], uptime: 100 }
    if (status !== 'operational' && id === 'mistral') list[29] = { ...list[29], uptime: status === 'outage' ? 97 : 99.5 }
    return list
  }
  const mistralStatus: ProviderHealth = mistralStage === 1 ? 'degraded' : 'operational'
  return [
    { id: 'anthropic', name: 'Anthropic', mark: <AnthropicMark />, detail: 'Claude Opus 5.5, Claude Sonnet 5.5', status: 'operational', latencyMs: 412 + jitter(0), days: days('anthropic', 'operational') },
    {
      id: 'openai', name: 'OpenAI', mark: <OpenaiMark />, detail: 'GPT-6.1 Sol, GPT-6 Luna', status: c < 5 ? 'outage' : c < 7 ? 'degraded' : 'operational', latencyMs: c < 5 ? 2140 + jitter(1) * 6 : c < 7 ? 1180 + jitter(1) : 436 + jitter(1), days: days('openai', 'operational'),
      incident: { id: 'inc-openai', title: 'Elevated error rates on GPT-6.1 Sol', updates: openaiUpdates.slice(0, openaiStage), url: '#openai-status' },
    },
    {
      id: 'gemini', name: 'Google Gemini', mark: <GeminiColorMark />, detail: 'Gemini 4 Argon, Gemini 4 Flash', status: c < 5 ? 'degraded' : 'operational', latencyMs: c < 5 ? 1380 + jitter(2) : 402 + jitter(2), days: days('gemini', 'operational'),
      incident: { id: 'inc-gemini', title: 'Slower responses on Gemini 4 Argon', updates: geminiUpdates.slice(0, geminiStage), url: '#gemini-status' },
    },
    {
      id: 'mistral', name: 'Mistral AI', mark: <MistralColorMark />, detail: 'Mistral Large 4', status: mistralStatus, latencyMs: mistralStage === 1 ? 1260 + jitter(3) : 367 + jitter(3), days: days('mistral', mistralStatus),
      incident: mistralStage > 0 ? { id: 'inc-mistral', title: 'Intermittent timeouts on Mistral Large 4', updates: mistralUpdates.slice(0, mistralStage), url: '#mistral-status' } : undefined,
    },
    { id: 'xai', name: 'xAI', mark: <XaiMark />, detail: 'Grok 4.7', status: 'operational', latencyMs: 448 + jitter(4), days: days('xai', 'operational') },
    { id: 'bedrock', name: 'Amazon Bedrock', mark: <AwsMark />, detail: 'Claude Sonnet 5.5, Nova 3 Pro', status: 'operational', latencyMs: 543 + jitter(5), days: days('bedrock', 'operational') },
  ]
}

/* Formatting and derivation. */
const healthLabel: Record<ProviderHealth, string> = { operational: 'Operational', degraded: 'Degraded', outage: 'Outage' }
const stageLabel: Record<IncidentUpdate['stage'], string> = { investigating: 'Investigating', identified: 'Identified', monitoring: 'Monitoring', resolved: 'Resolved' }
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
const SAMPLE_ERROR = 'Couldn\u2019t reach the status feeds. Showing the last results.'

/** A status card for AI providers: health, p50 latency, a 30 day uptime bar with a tooltip per day, expandable incidents and a visible recheck countdown. */
export function ServiceStatus({
  providers: given, onRefresh, refreshInterval, loading = false, error = null, title = 'AI providers', expandedId, defaultExpandedId, onExpandedChange, onOpenIncident, footnote, notice, className,
}: ServiceStatusProps) {
  const reduced = useReducedMotion()
  const isSample = !given
  const interval = refreshInterval === undefined ? (isSample ? SAMPLE_INTERVAL : 30_000) : refreshInterval
  const canRefresh = Boolean(onRefresh) || isSample
  const [fetched, setFetched] = useState<ProviderStatusItem[] | null>(null)
  const [sampleCheck, setSampleCheck] = useState(0)
  const providers = fetched ?? given ?? sampleProviders(sampleCheck)
  useEffect(() => setFetched(null), [given])

  const [inner, setInner] = useState<string | null>(defaultExpandedId === undefined ? (isSample ? 'openai' : null) : defaultExpandedId)
  const open = expandedId === undefined ? inner : expandedId
  const toggle = (id: string) => { const next = open === id ? null : id; if (expandedId === undefined) setInner(next); onExpandedChange?.(next) }

  const [checking, setChecking] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [left, setLeft] = useState(interval ? Math.round(interval / 1000) : 0)
  const [cycle, setCycle] = useState(0)
  const [visible, setVisible] = useState(true)
  const [live, setLive] = useState('')
  const [tip, setTip] = useState<{ id: string; i: number; x: number; y: number } | null>(null)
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
    setLive('Checking providers')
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
      setLive(sample ? 'Providers updated. Simulated, no requests were sent.' : 'Providers updated')
    } catch (e) {
      if (c.signal.aborted) return
      const message = e instanceof Error && e.message ? e.message : 'Couldn\u2019t reach the status feeds. Showing the last results.'
      setErr(message)
      setLeft(Math.min(every ? Math.round(every / 1000) : 10, 10))
      setLive(`Refresh failed. ${message}`)
    } finally {
      if (!c.signal.aborted) { busy.current = false; setChecking(false); setCycle((x) => x + 1) }
    }
  }, [reduced])

  const counting = canRefresh && interval !== null && !checking && visible && !loading
  useInterval(() => {
    if (left <= 1) { setLeft(0); void check() } else setLeft(left - 1)
  }, counting ? 1000 : null)

  /* Day tooltip: one shared element positioned on demand. */
  const showTip = (id: string, i: number, bar: HTMLElement) => {
    const root = rootRef.current
    const tick = bar.children[i] as HTMLElement | undefined
    if (!root || !tick) return
    const o = root.getBoundingClientRect()
    const r = tick.getBoundingClientRect()
    const x = Math.min(Math.max(r.left - o.left + r.width / 2, 80), o.width - 80)
    setTip({ id, i, x, y: r.top - o.top - 8 })
  }
  const pointerDay = (e: PointerEvent<HTMLElement>, id: string) => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.max(0, Math.min(29, Math.floor(((e.clientX - r.left) / r.width) * 30)))
    showTip(id, i, e.currentTarget)
  }
  const keyDay = (e: KeyboardEvent<HTMLElement>, id: string) => {
    const cur = tip?.id === id ? tip.i : 29
    const next = e.key === 'ArrowLeft' ? cur - 1 : e.key === 'ArrowRight' ? cur + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? 29 : null
    if (e.key === 'Escape') { setTip(null); return }
    if (next === null) return
    e.preventDefault()
    const i = Math.max(0, Math.min(29, next))
    showTip(id, i, e.currentTarget)
    const p = providers.find((x) => x.id === id)
    const d = normalize(p?.days)[i]
    setLive(`${dayName(d.date, i === 29)}: ${d.uptime === null ? 'no data' : `${d.uptime}% uptime, ${healthLabel[dayHealth(d) === 'none' ? 'operational' : (dayHealth(d) as ProviderHealth)].toLowerCase()}`}`)
  }

  const counts = { outage: 0, degraded: 0, operational: 0 }
  for (const p of providers) counts[p.status] += 1
  const worst: ProviderHealth = counts.outage ? 'outage' : counts.degraded ? 'degraded' : 'operational'
  const summary = [counts.outage && `${counts.outage} ${counts.outage === 1 ? 'outage' : 'outages'}`, counts.degraded && `${counts.degraded} degraded`, counts.operational && `${counts.operational} operational`].filter(Boolean).join(' · ')
  const message = error ?? err
  const tipDay = tip ? normalize(providers.find((p) => p.id === tip.id)?.days)[tip.i] : null
  const tipHealth = tipDay ? dayHealth(tipDay) : null
  const drain = interval ? `${err ? Math.min(Math.round(interval / 1000), 10) : Math.round(interval / 1000)}s` : '0s'

  return (
    <section ref={rootRef} className={cx(s.root, className)} aria-labelledby={`${uid}-t`} aria-busy={checking || loading}>
      <header className={s.head}>
        <div className={s.titleBlock}>
          <h3 id={`${uid}-t`} className={s.title}>{title}</h3>
          <div className={s.summary} data-tone={message ? 'danger' : undefined}>
            <Fade id={message ? 'err' : summary}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                {message ? <CircleAlert size={14} aria-hidden="true" /> : <span style={{ display: 'inline-flex', color: `var(--${worst === 'operational' ? 'success' : worst === 'degraded' ? 'warning' : 'danger'})` }}><HealthIcon h={worst} /></span>}
                {message ?? (loading ? 'Checking providers' : summary)}
              </span>
            </Fade>
          </div>
        </div>
        {canRefresh && (
          <div className={s.tools} data-paused={!visible} data-tone={err ? 'danger' : undefined}>
            <Fade id={checking ? 'checking' : err ? 'retry' : interval === null ? 'manual' : 'in'}>
              {checking ? <span className={s.shimmer}>Checking</span> : interval === null ? null : <span>{err ? 'Retry' : 'Refresh'} in {left}s</span>}
            </Fade>
            {!checking && interval !== null && (
              <svg key={cycle} className={s.ring} viewBox="0 0 16 16" aria-hidden="true" style={{ '--drain': drain } as never}>
                <circle className={s.ringTrack} cx="8" cy="8" r="6" />
                <circle className={s.ringFill} cx="8" cy="8" r="6" />
              </svg>
            )}
            <button type="button" className={s.iconBtn} aria-label="Refresh now" disabled={checking} onClick={() => void check()}>
              <RefreshCw size={14} className={checking ? s.spin : undefined} aria-hidden="true" />
            </button>
          </div>
        )}
      </header>

      <div className={s.cols} aria-hidden="true"><span>Provider</span><span>Status</span><span>p50</span><span>Last 30 days</span><span /><span /></div>

      {loading ? (
        <ul className={s.list} aria-label="Loading providers">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className={s.item}><div className={s.rowGrid}><span className={s.skeleton} style={{ width: '70%' }} /><span className={s.skeleton} /><span className={s.skeleton} /><span className={s.skeleton} /><span className={s.skeleton} /><span /></div></li>
          ))}
        </ul>
      ) : (
        <ul className={s.list} aria-label="Providers">
          {providers.map((p) => {
            const days = normalize(p.days)
            const pct = average(days)
            const inc = p.incident
            const isOpen = Boolean(inc) && open === p.id
            const panelId = `${uid}-${p.id}-panel`
            const out = days.filter((d) => dayHealth(d) === 'outage').length
            const deg = days.filter((d) => dayHealth(d) === 'degraded').length
            const started = inc?.updates.length ? clock(inc.updates[0].at) : ''
            return (
              <li key={p.id} className={s.item} data-open={isOpen} data-has-incident={Boolean(inc)}>
                <div className={s.rowWrap}>
                  {inc && <button type="button" className={s.hit} aria-expanded={isOpen} aria-controls={panelId} aria-label={`${p.name}, ${healthLabel[p.status]}, ${inc.title}`} onClick={() => toggle(p.id)} />}
                  <div className={s.rowGrid}>
                    <div className={s.who}>
                      <span className={s.mark} aria-hidden="true">{p.mark}</span>
                      <span className={s.names}><span className={s.name}>{p.name}</span>{p.detail && <span className={s.detail}>{p.detail}</span>}</span>
                    </div>
                    <span className={s.stateCell}>
                      <Fade id={p.status}><span className={s.state} data-health={p.status}><HealthIcon h={p.status} />{healthLabel[p.status]}</span></Fade>
                    </span>
                    <span className={s.latency}><Fade id={latency(p.latencyMs)}>{latency(p.latencyMs)}</Fade></span>
                    <div
                      className={s.bar}
                      role="group"
                      tabIndex={0}
                      data-active={tip?.id === p.id}
                      aria-label={`${p.name}, last 30 days: ${pctText(pct)} uptime, ${out} outage ${out === 1 ? 'day' : 'days'}, ${deg} degraded ${deg === 1 ? 'day' : 'days'}. Use the arrow keys to inspect each day.`}
                      onPointerMove={(e) => pointerDay(e, p.id)}
                      onPointerDown={(e) => pointerDay(e, p.id)}
                      onPointerLeave={() => setTip(null)}
                      onFocus={(e) => showTip(p.id, 29, e.currentTarget)}
                      onBlur={() => setTip(null)}
                      onKeyDown={(e) => keyDay(e, p.id)}
                    >
                      {days.map((d, i) => <span key={i} className={s.tick} data-h={dayHealth(d)} data-on={tip?.id === p.id && tip.i === i} />)}
                    </div>
                    <span className={s.pct}><Fade id={pctText(pct)}>{pctText(pct)}</Fade></span>
                    <span className={s.chev}>{inc && <ChevronDown size={16} aria-hidden="true" />}</span>
                  </div>
                </div>
                <AnimatePresence initial={false}>
                  {isOpen && inc && (
                    <motion.div id={panelId} className={s.panel} {...collapse} transition={reduced ? { duration: 0 } : collapse.transition}>
                      <div className={s.panelIn}>
                        <div className={s.panelHead}>
                          <div>
                            <h4 className={s.incTitle}>{inc.title}</h4>
                            {started && <p className={s.started}>Started {started}</p>}
                          </div>
                          {(onOpenIncident || isSample) ? (
                            <button type="button" className={s.link} onClick={() => { if (onOpenIncident) onOpenIncident(p, inc); else setLive('Simulated, no requests were sent') }}>Status page <ExternalLink size={13} aria-hidden="true" /></button>
                          ) : inc.url ? (
                            <a className={s.link} href={inc.url} target="_blank" rel="noreferrer">Status page <ExternalLink size={13} aria-hidden="true" /></a>
                          ) : null}
                        </div>
                        <ol className={s.updates} aria-label="Incident updates">
                          <AnimatePresence initial={false}>
                            {[...inc.updates].sort((a, b) => stageOrder.indexOf(b.stage) - stageOrder.indexOf(a.stage)).map((u) => (
                              <motion.li key={u.stage} className={s.update} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : duration.standard, ease: [...easing.enter] }}>
                                <span className={s.dot} data-stage={u.stage} aria-hidden="true" />
                                <div><span className={s.stage}>{stageLabel[u.stage]}</span><span className={s.when}>{clock(u.at)}</span><p className={s.msg}>{u.message}</p></div>
                              </motion.li>
                            ))}
                          </AnimatePresence>
                        </ol>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            )
          })}
        </ul>
      )}

      {(footnote ?? (isSample ? 'Simulated uptime over 30 days.' : null)) && <p className={s.foot}>{footnote ?? 'Simulated uptime over 30 days.'}</p>}

      {tip && tipDay && (
        <div className={s.tip} style={{ left: tip.x, top: tip.y }} aria-hidden="true">
          <strong>{dayName(tipDay.date, tip.i === 29)}</strong>
          {tipDay.uptime === null ? 'No data' : `${tipDay.uptime.toFixed(2)}% uptime, ${healthLabel[tipHealth === 'none' || !tipHealth ? 'operational' : tipHealth].toLowerCase()}`}
          {tipDay.note && <div>{tipDay.note}</div>}
        </div>
      )}
      <div className={s.sr} role="status" aria-live="polite">{live}</div>
    </section>
  )
}
