'use client'
import { motion } from 'motion/react'
import { Hash, Mail, Siren } from 'lucide-react'
import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { Badge, type BadgeTone } from '../../components/data-display/badge/badge'
import { Input } from '../../components/inputs/input/input'
import { Switch } from '../../components/inputs/switch/switch'
import { Collapse, InlineCounter, Swap } from '../../components/kit/kit'
import { transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { clamp, cx } from '../../utilities/cx'
import s from './spend-alert.module.css'

/** Lets an address or event name wrap between its parts instead of mid-word. */
const breakable = (text: string) => text.split(/(?=[@._])|(?<=\/)/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)

export type SpendAlertChannel = 'email' | 'slack' | 'pagerduty'

export interface SpendAlertSettings {
  /** Monthly budget. */
  budget: number
  /** Alert line as a percent of the budget, 10 to 100. */
  threshold: number
  /** Which channels receive the alert. */
  channels: Record<SpendAlertChannel, boolean>
  /** Pause paid runs at the budget. */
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

const defaultPeriod: SpendAlertPeriod = { label: 'October', short: 'Oct', day: 24, days: 31, resetsOn: 'Nov 1' }
const defaultSettings: SpendAlertSettings = { budget: 5000, threshold: 80, channels: { email: true, slack: true, pagerduty: false }, hardStop: false }
const defaultDestinations: Record<SpendAlertChannel, string> = { email: 'finance@northwind.example', slack: '#eng-spend', pagerduty: 'Platform on-call' }
const MIN = 10
const MAX = 100

const same = (a: SpendAlertSettings, b: SpendAlertSettings) => a.budget === b.budget && a.threshold === b.threshold && a.hardStop === b.hardStop && (Object.keys(a.channels) as SpendAlertChannel[]).every((k) => a.channels[k] === b.channels[k])

/** A budget and alert card: the threshold is dragged on the live spend bar, with forecast, delivery channels, a hard stop and a preview of the chat message. */
export function SpendAlert({
  title = 'Spend alert',
  project = 'Production',
  scope = 'Compute usage',
  spend = 3184.6,
  forecast,
  period = defaultPeriod,
  currency = 'USD',
  defaultValue,
  markers = [50, 80, 100],
  destinations,
  appName = 'Billing',
  lastSaved = 'Last edited Oct 20 by Marit Solheim',
  onChange,
  onSave,
  onSendTest,
  className,
}: {
  /** Card title. */
  title?: string
  /** Project or environment the budget applies to. */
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
  /** Percent presets printed under the spend bar. */
  markers?: number[]
  /** Where each channel delivers. */
  destinations?: Partial<Record<SpendAlertChannel, string>>
  /** Sender name in the chat preview. */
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
  const uid = useId()
  const ctl = useRef<AbortController | null>(null)
  const dest = { ...defaultDestinations, ...destinations }
  const start: SpendAlertSettings = { ...defaultSettings, ...defaultValue, channels: { ...defaultSettings.channels, ...defaultValue?.channels } }

  const [settings, setSettings] = useState(start)
  const [saved, setSaved] = useState(start)
  const [budgetText, setBudgetText] = useState(() => start.budget.toLocaleString('en-US'))
  const [dragging, setDragging] = useState(false)
  const [saving, setSaving] = useState<ButtonStatus>('idle')
  const [testing, setTesting] = useState<ButtonStatus>('idle')
  const [announce, setAnnounce] = useState('')
  useEffect(() => () => ctl.current?.abort(), [])

  const money = (n: number, digits = 0) => new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n)
  const symbol = money(0).replace(/[\d.,\s]/g, '')
  const projected = forecast ?? (spend / Math.max(1, period.day)) * period.days
  const { budget, threshold, channels, hardStop } = settings
  const validBudget = budget > 0
  const coversSpend = budget >= spend
  const line = (budget * threshold) / 100
  const used = validBudget ? spend / budget : 0
  const dirty = !same(settings, saved)
  const forecastBy = `${money(projected)} by ${period.short} ${period.days}`
  const daysLeft = period.days - period.day + 1

  const status: { label: string; tone: BadgeTone } = !validBudget || budget < spend
    ? { label: 'Over budget', tone: 'danger' }
    : spend >= line ? { label: 'Alert raised', tone: 'warning' }
    : projected >= line ? { label: 'Likely to alert', tone: 'warning' }
    : { label: 'On track', tone: 'success' }

  const update = (patch: Partial<SpendAlertSettings>) => {
    const next = { ...settings, ...patch }
    setSettings(next)
    setSaving('idle')
    setTesting('idle')
    onChange?.(next)
  }
  const setThreshold = (value: number) => {
    const next = clamp(Math.round(value), MIN, MAX)
    if (next !== threshold) update({ threshold: next })
  }
  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width) setThreshold(((event.clientX - box.left) / box.width) * 100)
  }
  const onKey = (event: KeyboardEvent) => {
    const to: Record<string, number> = { ArrowRight: threshold + 1, ArrowUp: threshold + 1, ArrowLeft: threshold - 1, ArrowDown: threshold - 1, PageUp: threshold + 10, PageDown: threshold - 10, Home: MIN, End: MAX }
    if (!(event.key in to)) return
    event.preventDefault()
    setThreshold(to[event.key])
  }
  const commitBudget = (text: string) => {
    const n = Number.parseFloat(text.replace(/[^0-9.]/g, ''))
    setBudgetText(text)
    update({ budget: Number.isFinite(n) ? n : 0 })
  }

  const send = async (kind: 'save' | 'test') => {
    const set = kind === 'save' ? setSaving : setTesting
    const handler = kind === 'save' ? onSave : onSendTest
    ctl.current?.abort()
    const controller = new AbortController()
    ctl.current = controller
    set('loading')
    try {
      if (handler) await handler(settings, controller.signal)
      else await new Promise<void>((resolve) => later(resolve, 800))
      if (controller.signal.aborted) return
      set('success')
      if (kind === 'save') setSaved(settings)
      setAnnounce(`${kind === 'save' ? 'Alert settings saved.' : 'Test alert sent.'}${handler ? '' : ' Simulated, nothing was sent.'}`)
    } catch {
      if (controller.signal.aborted) return
      set('error')
      setAnnounce(kind === 'save' ? 'The alert settings did not save.' : 'The test alert did not go out.')
    }
  }

  const rows: { key: SpendAlertChannel; name: string; detail: string; icon: ReactNode }[] = [
    { key: 'email', name: 'Email', detail: dest.email, icon: <Mail size={iconSize.md} aria-hidden="true" /> },
    { key: 'slack', name: 'Slack', detail: dest.slack, icon: <Hash size={iconSize.md} aria-hidden="true" /> },
    { key: 'pagerduty', name: 'PagerDuty', detail: `${dest.pagerduty} at 100%`, icon: <Siren size={iconSize.md} aria-hidden="true" /> },
  ]
  const also = [channels.email && `emailed ${dest.email}`, channels.pagerduty && `paged ${dest.pagerduty} at 100%`].filter(Boolean)
  const footer = saving === 'error' || testing === 'error' ? 'That did not go through. Try again.' : testing === 'success' ? 'Test alert sent. Simulated unless connected.' : saving === 'success' ? 'Saved just now' : dirty ? 'Changes not saved yet' : lastSaved
  const move = dragging || reduced ? transitions.instant : transitions.spring

  return (
    <section className={cx(s.root, className)} aria-labelledby={`${uid}-title`}>
      <header className={s.head}>
        <div className={s.grow}>
          <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
          <p className={s.muted}>{project}, {scope.toLowerCase()} in {period.label}. Sample figures.</p>
        </div>
        <Badge tone={status.tone} dot><Swap id={status.label}>{status.label}</Swap></Badge>
      </header>

      <div>
        <Input
          label="Monthly budget"
          inputMode="decimal"
          autoComplete="off"
          leading={symbol}
          trailing={currency}
          value={budgetText}
          description={!validBudget || budget < spend ? undefined : `Resets ${period.resetsOn}, in ${daysLeft} days`}
          error={!validBudget ? `Enter a budget above ${money(0)}.` : budget < spend ? `The budget is below the ${money(spend, 2)} already spent.` : undefined}
          onChange={(event) => commitBudget(event.target.value)}
          onBlur={() => setBudgetText(validBudget ? budget.toLocaleString('en-US') : '')}
        />
      </div>

      <div className={s.block}>
        <div className={s.row}>
          <span id={`${uid}-alert`} className={s.label}>Alert at</span>
          <p className={s.value}>
            <span className={s.big}><InlineCounter value={threshold} suffix="%" /></span>
            <span className={s.muted}><InlineCounter value={line} prefix={symbol} /></span>
          </p>
        </div>
        {/* reuse-ok: the threshold handle sits on a live spend and forecast bar; Slider draws only its own single fill */}
        <div
          className={s.gauge}
          onPointerDown={(event) => { if (event.button !== 0) return; event.currentTarget.setPointerCapture?.(event.pointerId); setDragging(true); fromPointer(event); event.currentTarget.querySelector<HTMLElement>('[role="slider"]')?.focus({ preventScroll: true }) }}
          onPointerMove={(event) => { if (dragging) fromPointer(event) }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
        >
          <span className={s.track} aria-hidden="true">
            <motion.span className={cx(s.fill, s.forecast)} initial={false} animate={{ scaleX: validBudget ? clamp(projected / budget, 0, 1) : 0 }} transition={move} />
            <motion.span className={cx(s.fill, s.spent)} data-tone={used > 1 ? 'danger' : spend >= line ? 'warning' : undefined} initial={false} animate={{ scaleX: clamp(used, 0, 1) }} transition={move} />
          </span>
          <motion.span className={s.rail} initial={false} animate={{ x: `${threshold}%` }} transition={move}>
            <span className={s.thumb} data-dragging={dragging || undefined} role="slider" tabIndex={0} aria-label="Alert threshold" aria-valuemin={MIN} aria-valuemax={MAX} aria-valuenow={threshold} aria-valuetext={`${threshold} percent, ${money(line)}`} onKeyDown={onKey} />
          </motion.span>
        </div>
        <div className={s.marks}>
          {markers.filter((m) => m >= MIN && m <= MAX).map((m) => (
            <span key={m} style={{ left: `${m}%` }}>
              <Button size="xs" variant="ghost" aria-pressed={m === threshold} onClick={() => setThreshold(m)}>{m}%</Button>
            </span>
          ))}
        </div>
        <dl className={s.legend}>
          <div><dt data-key="spent">Spent</dt><dd>{money(spend, 2)}</dd></div>
          <div><dt data-key="forecast">Forecast</dt><dd>{forecastBy}</dd></div>
          <div><dt>Used</dt><dd><InlineCounter value={Math.round(used * 100)} suffix="%" /></dd></div>
        </dl>
      </div>

      <div className={s.block}>
        <h4 className={s.label}>Notify</h4>
        <ul className={s.channels}>
          {rows.map((c) => (
            <li key={c.key}>
              <span className={s.icon}>{c.icon}</span>
              <span className={s.grow}>
                <span>{c.name}</span>
                <span className={s.detail}>{breakable(c.detail)}</span>
              </span>
              <Switch aria-label={`${c.name}, ${c.detail}`} checked={channels[c.key]} onCheckedChange={(on) => update({ channels: { ...channels, [c.key]: on } })} />
            </li>
          ))}
        </ul>
        <Collapse open={channels.slack}>
          <figure className={s.preview} aria-label="Slack message preview">
            <p><strong>{appName}</strong> <span className={s.muted}>app, to {dest.slack}</span></p>
            <p>{project} passed {threshold}% of budget</p>
            <dl className={s.attachment} data-tone={status.tone}>
              <div><dt>Used</dt><dd>{money(line)} of {money(budget)}</dd></div>
              <div><dt>Forecast</dt><dd>{forecastBy}</dd></div>
            </dl>
            {also.length > 0 && <p className={s.muted}>Also {also.join(' and ')}</p>}
          </figure>
        </Collapse>
      </div>

      <div className={s.row}>
        <div className={s.grow}>
          <span id={`${uid}-hard`} className={s.label}>Hard stop at 100%</span>
          <p className={s.muted}><Swap id={String(hardStop)}>{hardStop ? 'Paid requests stop at the budget' : 'Keep serving past the budget'}</Swap></p>
        </div>
        <Switch aria-labelledby={`${uid}-hard`} checked={hardStop} onCheckedChange={(on) => update({ hardStop: on })} />
      </div>

      <footer className={s.footer}>
        <p className={s.muted}><Swap id={footer}>{footer}</Swap></p>
        <div className={s.actions}>
          <Button variant="secondary" status={testing} successLabel="Sent" errorLabel="Try again" disabled={!validBudget || saving === 'loading'} onClick={() => { if (testing !== 'loading') void send('test') }}>Send test</Button>
          <Button status={saving} successLabel="Saved" errorLabel="Try again" disabled={saving !== 'success' && (!dirty || !validBudget || !coversSpend)} onClick={() => { if (dirty && coversSpend && saving !== 'loading') void send('save') }}>Save</Button>
        </div>
      </footer>
      <span className={s.srOnly} role="status">{announce}</span>
    </section>
  )
}
