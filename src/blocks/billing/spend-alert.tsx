'use client'
import { AnimatePresence, motion, useInView } from 'motion/react'
import { AlertTriangle, Check, Hash, Mail } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { Switch } from '../../components/inputs/switch/switch'
import s from './spend-alert.module.css'

export type SpendAlertChannel = 'email' | 'slack' | 'pagerduty'

export interface SpendAlertSettings {
  /** Monthly budget. */
  budget: number
  /** Alert line as a percent of the budget, 10 to 100. */
  threshold: number
  /** Which channels receive the alert. */
  channels: Record<SpendAlertChannel, boolean>
  /** Stop serving at the budget. */
  hardStop: boolean
}

export interface SpendAlertPeriod {
  /** Month name, such as October. */
  label: string
  /** Short month name, such as Oct. */
  short: string
  /** Day of the month today. */
  day: number
  /** Days in the period. */
  days: number
  /** When the budget resets, such as Nov 1. */
  resetsOn: string
}

const defaultPeriod: SpendAlertPeriod = { label: 'October', short: 'Oct', day: 27, days: 31, resetsOn: 'Nov 1' }
const defaultSettings: SpendAlertSettings = { budget: 5000, threshold: 80, channels: { email: true, slack: true, pagerduty: false }, hardStop: false }
const defaultDestinations: Record<SpendAlertChannel, string> = { email: 'finance@acme.com', slack: '#eng-spend', pagerduty: 'Platform on-call' }
const MIN = 10
const MAX = 100

const same = (a: SpendAlertSettings, b: SpendAlertSettings) => a.budget === b.budget && a.threshold === b.threshold && a.hardStop === b.hardStop && (Object.keys(a.channels) as SpendAlertChannel[]).every((k) => a.channels[k] === b.channels[k])

function PagerGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <text x="8" y="13" textAnchor="middle" fontSize="15" fontWeight="500" fill="var(--success)" fontFamily="var(--font-body)">P</text>
    </svg>
  )
}

function AppGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path d="M5 19v-6a7 7 0 0 1 14 0v6M9 19v-6a3 3 0 0 1 6 0v6" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

/** Budget and spend alert settings: the threshold is set on the live spend bar, with channels, a hard stop and a preview of the Slack message. */
export function SpendAlert({
  title = 'Spend alerts',
  project = 'Production',
  scope = 'Model API usage',
  spend = 3412.8,
  forecast,
  period = defaultPeriod,
  currency = 'USD',
  defaultValue,
  markers = [50, 80, 100],
  destinations,
  appName = 'Acme Billing',
  lastSaved = 'Last edited Oct 24 by Maya Chen',
  onChange,
  onSave,
  onSendTest,
  className,
}: {
  /** Card title. */
  title?: string
  /** Project or workspace the budget applies to. */
  project?: string
  /** What is being metered. */
  scope?: string
  /** Spend so far this period. */
  spend?: number
  /** Projected spend at period end. Projected linearly from spend when omitted. */
  forecast?: number
  /** Billing period used for the forecast and the reset copy. */
  period?: SpendAlertPeriod
  /** ISO 4217 currency code. */
  currency?: string
  /** Initial settings. Missing fields fall back to the sample. */
  defaultValue?: Partial<SpendAlertSettings>
  /** Threshold markers on the bar. */
  markers?: number[]
  /** Where each channel delivers. */
  destinations?: Partial<Record<SpendAlertChannel, string>>
  /** Sender name in the Slack preview. */
  appName?: string
  /** Footer copy while nothing has changed. */
  lastSaved?: string
  /** Called on every edit. */
  onChange?: (settings: SpendAlertSettings) => void
  /** Persists the settings. Reject to show the error state. Simulated when omitted. */
  onSave?: (settings: SpendAlertSettings, signal: AbortSignal) => Promise<void>
  /** Sends a test alert to the enabled channels. Simulated when omitted. */
  onSendTest?: (settings: SpendAlertSettings, signal: AbortSignal) => Promise<void>
  /** Extra class on the card. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const laterReveal = useTimeout()
  const uid = useId()
  const root = useRef<HTMLElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const ctl = useRef<AbortController | null>(null)
  const inView = useInView(root, { once: true, amount: 0.2 })
  const run = inView || typeof IntersectionObserver === 'undefined'
  const dest = { ...defaultDestinations, ...destinations }
  const start: SpendAlertSettings = { ...defaultSettings, ...defaultValue, channels: { ...defaultSettings.channels, ...defaultValue?.channels } }

  const [settings, setSettings] = useState(start)
  const [saved, setSaved] = useState(start)
  const [budgetText, setBudgetText] = useState(() => start.budget.toLocaleString('en-US'))
  const [dragging, setDragging] = useState(false)
  const [reveal, setReveal] = useState<'hidden' | 'reveal' | 'ready'>('hidden')
  const [busy, setBusy] = useState<'' | 'save' | 'test'>('')
  const [result, setResult] = useState<'' | 'saved' | 'tested' | 'error'>('')
  const [wash, setWash] = useState(0)
  const [announce, setAnnounce] = useState('')

  useEffect(() => () => ctl.current?.abort(), [])
  useEffect(() => {
    if (!run || reveal !== 'hidden') return
    if (reduced) {
      setReveal('ready')
      return
    }
    setReveal('reveal')
    laterReveal(() => setReveal('ready'), 800)
  }, [run, reveal, reduced, laterReveal])

  const money = (n: number, digits = 0) => new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n)
  const symbol = new Intl.NumberFormat('en-US', { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? '$'
  const projected = forecast ?? (spend / Math.max(1, period.day)) * period.days
  const { budget, threshold, channels, hardStop } = settings
  const validBudget = budget > 0
  const thresholdAmount = (budget * threshold) / 100
  const used = validBudget ? (spend / budget) * 100 : 0
  const dirty = !same(settings, saved)
  const forecastBy = `${money(projected)} by ${period.short} ${period.days}`
  const daysLeft = period.days - period.day + 1

  const status = !validBudget || budget < spend
    ? { label: 'Over budget', tone: 'danger' as const, Icon: AlertTriangle }
    : spend >= thresholdAmount
      ? { label: 'Alert sent', tone: 'warning' as const, Icon: AlertTriangle }
      : projected >= thresholdAmount
        ? { label: 'Will alert', tone: 'warning' as const, Icon: AlertTriangle }
        : { label: 'On track', tone: 'success' as const, Icon: Check }

  const update = (patch: Partial<SpendAlertSettings>) => {
    const next = { ...settings, ...patch }
    setSettings(next)
    setResult('')
    onChange?.(next)
  }
  const setChannel = (key: SpendAlertChannel, on: boolean) => update({ channels: { ...channels, [key]: on } })

  /* Threshold slider. */
  const place = (clientX: number, snap: boolean) => {
    const box = rail.current?.getBoundingClientRect()
    if (!box || !box.width) return
    let next = Math.round(((clientX - box.left) / box.width) * 100)
    if (snap) {
      const near = markers.find((m) => Math.abs(m - next) <= 2)
      if (near !== undefined) next = near
    }
    next = Math.max(MIN, Math.min(MAX, next))
    if (next !== threshold) update({ threshold: next })
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    place(e.clientX, true)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging) place(e.clientX, true)
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    setDragging(false)
  }
  const sorted = [...markers].sort((a, b) => a - b)
  const sliderKey = (e: KeyboardEvent) => {
    const big = e.shiftKey ? 10 : 1
    let next: number | null = null
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = threshold + big
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = threshold - big
    else if (e.key === 'Home') next = MIN
    else if (e.key === 'End') next = MAX
    else if (e.key === 'PageUp') next = sorted.find((m) => m > threshold) ?? MAX
    else if (e.key === 'PageDown') next = [...sorted].reverse().find((m) => m < threshold) ?? MIN
    if (next === null) return
    e.preventDefault()
    update({ threshold: Math.max(MIN, Math.min(MAX, next)) })
  }

  /* Budget field. */
  const commitBudget = (text: string) => {
    const n = Number.parseFloat(text.replace(/[^0-9.]/g, ''))
    setBudgetText(text)
    update({ budget: Number.isFinite(n) ? n : 0 })
  }
  const budgetKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const step = (e.shiftKey ? 1000 : 100) * (e.key === 'ArrowUp' ? 1 : -1)
    const n = Math.max(0, budget + step)
    setBudgetText(n.toLocaleString('en-US'))
    update({ budget: n })
  }

  /* Actions. */
  const begin = () => {
    ctl.current?.abort()
    const c = new AbortController()
    ctl.current = c
    return c
  }
  const save = async () => {
    if (!dirty || !validBudget || busy) return
    const c = begin()
    setBusy('save')
    try {
      if (onSave) await onSave(settings, c.signal)
      else await new Promise<void>((resolve) => later(resolve, reduced ? 0 : 700))
      if (c.signal.aborted) return
      setSaved(settings)
      setResult('saved')
      setAnnounce(onSave ? 'Alert settings saved.' : 'Alert settings saved. Simulated, nothing was sent.')
    } catch {
      if (c.signal.aborted) return
      setResult('error')
      setAnnounce('Alert settings were not saved.')
    }
    setBusy('')
  }
  const sendTest = async () => {
    if (busy) return
    const c = begin()
    setBusy('test')
    try {
      if (onSendTest) await onSendTest(settings, c.signal)
      else await new Promise<void>((resolve) => later(resolve, reduced ? 0 : 700))
      if (c.signal.aborted) return
      setResult('tested')
      setWash((n) => n + 1)
      setAnnounce(onSendTest ? 'Test alert sent.' : 'Test alert sent. Simulated, nothing was sent.')
    } catch {
      if (c.signal.aborted) return
      setResult('error')
      setAnnounce('The test alert was not sent.')
    }
    setBusy('')
  }

  const channelRows: { key: SpendAlertChannel; name: string; detail: string; icon: ReactNode }[] = [
    { key: 'email', name: 'Email', detail: dest.email, icon: <Mail size={16} aria-hidden="true" /> },
    { key: 'slack', name: 'Slack', detail: dest.slack, icon: <Hash size={16} aria-hidden="true" style={{ color: 'var(--tone-orchid)' }} /> },
    { key: 'pagerduty', name: 'PagerDuty', detail: `${dest.pagerduty} at 100%`, icon: <PagerGlyph /> },
  ]

  const also = [channels.email && `emailed ${dest.email}`, channels.pagerduty && `paged ${dest.pagerduty} at 100%`].filter(Boolean)
  const footerText = result === 'error' ? 'Not saved. Try again.' : result === 'tested' ? 'Test alert sent' : result === 'saved' ? 'Saved just now' : dirty ? 'Unsaved changes' : lastSaved
  const helper = !validBudget ? `Enter a budget above ${money(0)}.` : budget < spend ? `Budget is below the ${money(spend, 2)} spent so far.` : `Resets ${period.resetsOn}, in ${daysLeft} days`
  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: reduced ? { duration: 0 } : transitions.enter }

  const railStyle = { '--spent': Math.min(1, used / 100), '--forecast': validBudget ? Math.min(1, projected / budget) : 0, '--t': threshold / 100 } as CSSProperties

  return (
    <section ref={root} className={cx(s.card, className)} aria-labelledby={`${uid}-title`}>
      <header className={cx(s.section, s.headerRow)}>
        <div className={s.grow}>
          <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
          <p className={cx(s.sub, s.truncate)}>{project} · {scope} in {period.label}</p>
        </div>
        <span className={s.pill} data-tone={status.tone}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={status.label} className={s.pillInner} {...fade}><status.Icon size={12} aria-hidden="true" />{status.label}</motion.span>
          </AnimatePresence>
        </span>
      </header>

      <div className={cx(s.section, s.headerRow)}>
        <div className={s.grow}>
          <label className={s.rowTitle} htmlFor={`${uid}-budget`}>Monthly budget</label>
          <div className={cx(s.sub, s.helper)} id={`${uid}-helper`}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={helper} className={cx(s.truncate, (!validBudget || budget < spend) && s.invalid)} {...fade}>{helper}</motion.span>
            </AnimatePresence>
          </div>
        </div>
        <div className={s.budget} data-invalid={!validBudget || budget < spend || undefined}>
          <span aria-hidden="true">{symbol}</span>
          <input id={`${uid}-budget`} className={s.budgetInput} inputMode="decimal" autoComplete="off" value={budgetText} aria-invalid={!validBudget || budget < spend || undefined} aria-describedby={`${uid}-helper`} onChange={(e) => commitBudget(e.target.value)} onBlur={() => setBudgetText(validBudget ? budget.toLocaleString('en-US') : '')} onKeyDown={budgetKey} />
          <span className={s.currency} aria-hidden="true">{currency}</span>
        </div>
      </div>

      <div className={s.section}>
        <div className={s.headerRow}>
          <span className={s.rowTitle} id={`${uid}-alert`}>Alert at</span>
          <span className={s.readout}><strong>{threshold}%</strong> · {money(thresholdAmount)}</span>
        </div>
        <div className={s.sliderWrap} style={railStyle}>
          <div
            ref={rail}
            className={s.rail}
            data-state={reduced ? 'ready' : reveal}
            data-dragging={dragging || undefined}
            role="slider"
            tabIndex={0}
            aria-labelledby={`${uid}-alert`}
            aria-valuemin={MIN}
            aria-valuemax={MAX}
            aria-valuenow={threshold}
            aria-valuetext={`${threshold}% of budget, ${money(thresholdAmount)}`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onKeyDown={sliderKey}
          >
            <span className={s.track} aria-hidden="true">
              <span className={cx(s.fill, s.forecastFill)} />
              <span className={cx(s.fill, s.spentFill)} />
              {markers.filter((m) => m < 100).map((m) => <span key={m} className={s.tick} style={{ left: `${m}%` }} />)}
            </span>
            <span className={s.thumb} aria-hidden="true" />
          </div>
          <div className={s.marks} aria-hidden="true">
            {markers.map((m) => <span key={m} className={s.mark} data-active={m === threshold || undefined} data-end={m >= 95 || undefined} style={{ left: `${m}%` }}>{m}%</span>)}
          </div>
        </div>
        <div className={s.legend}>
          <span className={s.legendItem}><i className={cx(s.swatch, s.swatchSpent)} />Spent {money(spend, 2)}</span>
          <span className={s.legendItem}><i className={cx(s.swatch, s.swatchForecast)} />Forecast {forecastBy}</span>
          <span className={s.used}>{Math.round(used)}% used</span>
        </div>
      </div>

      <div className={s.section}>
        <p className={s.rowTitle}>Notify</p>
        <ul className={s.channels}>
          {channelRows.map((c) => (
            <li key={c.key} className={s.channel}>
              <span className={s.channelIcon}>{c.icon}</span>
              <span className={cx(s.channelName, s.truncate)}><span className={s.chName}>{c.name}</span> <span className={s.chDetail}>{c.detail}</span></span>
              <Switch aria-label={`${c.name} alerts to ${c.detail}`} checked={channels[c.key]} onCheckedChange={(on) => setChannel(c.key, on)} />
            </li>
          ))}
        </ul>
      </div>

      <div className={cx(s.section, s.headerRow)}>
        <div className={s.grow}>
          <p className={s.rowTitle} id={`${uid}-hard`}>Hard stop at 100%</p>
          <div className={cx(s.sub, s.helper)}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={String(hardStop)} className={s.truncate} {...fade}>{hardStop ? 'Stop serving requests at the budget' : 'Keep serving past the budget'}</motion.span>
            </AnimatePresence>
          </div>
        </div>
        <Switch aria-labelledby={`${uid}-hard`} checked={hardStop} onCheckedChange={(on) => update({ hardStop: on })} />
      </div>

      <div className={s.section}>
        <div className={s.headerRow}>
          <p className={s.rowTitle}>Slack preview</p>
          {channels.slack && <span className={s.channelTag}><Hash size={14} aria-hidden="true" style={{ color: 'var(--tone-orchid)' }} />{dest.slack}</span>}
        </div>
        <div className={s.preview} key={wash} data-wash={wash > 0 || undefined}>
          <AnimatePresence mode="popLayout" initial={false}>
            {channels.slack ? (
              <motion.div key="on" className={s.message} {...fade}>
                <span className={s.appIcon}><AppGlyph /></span>
                <div className={s.msgBody}>
                  <p className={s.msgHead}><strong>{appName}</strong><span className={s.appBadge}>App</span><span className={s.time}>9:41 AM</span></p>
                  <p className={s.msgTitle}><AlertTriangle size={14} aria-hidden="true" style={{ color: 'var(--warning)' }} />{project} passed {threshold}% of budget</p>
                  <div className={s.attachment}>
                    <div><span className={s.attLabel}>Used</span><span className={s.attValue}>{money(thresholdAmount)} of {money(budget)}</span></div>
                    <div><span className={s.attLabel}>Forecast</span><span className={s.attValue}>{forecastBy}</span></div>
                  </div>
                  {also.length > 0 && <p className={s.also}>Also {also.join(' and ')}</p>}
                </div>
              </motion.div>
            ) : (
              <motion.p key="off" className={s.off} {...fade}>Slack alerts are off. Turn Slack on to preview the message.</motion.p>
            )}
          </AnimatePresence>
        </div>
      </div>

      <footer className={cx(s.section, s.footer)}>
        <span className={s.footNote} data-error={result === 'error' || undefined}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={footerText} className={s.truncate} {...fade}>{footerText}</motion.span>
          </AnimatePresence>
        </span>
        <div className={s.actions}>
          <Button variant="secondary" loading={busy === 'test'} disabled={busy === 'save' || !validBudget} onClick={() => void sendTest()}>Send test</Button>
          <Button loading={busy === 'save'} disabled={!dirty || !validBudget || busy === 'test'} onClick={() => void save()}>Save</Button>
        </div>
        <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
      </footer>
    </section>
  )
}
