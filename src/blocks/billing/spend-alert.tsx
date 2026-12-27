'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, LayoutGroup, motion, useInView } from 'motion/react'
import { AlertTriangle, Check, ChevronDown, Mail } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { Switch } from '../../components/inputs/switch/switch'
import { clerkMark, dutyPhoneMark, lampWarnMark, signalLampMark } from './spend-alert-art'
import s from './spend-alert.module.css'

export type SpendAlertChannel = 'email' | 'slack' | 'pagerduty'

export interface SpendAlertSettings {
  /** Monthly budget. */
  budget: number
  /** Alert line as a percent of the budget, 10 to 100. */
  threshold: number
  /** Which channels receive the alert: email, depot chat and duty phone. */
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

const defaultPeriod: SpendAlertPeriod = { label: 'June', short: 'Jun', day: 19, days: 30, resetsOn: 'Jul 1' }
const defaultSettings: SpendAlertSettings = { budget: 4200, threshold: 75, channels: { email: true, slack: true, pagerduty: false }, hardStop: false }
const defaultDestinations: Record<SpendAlertChannel, string> = { email: 'accounts@hollowbrook-trams.example', slack: '#line-control', pagerduty: 'On-call controller' }
const MIN = 10
const MAX = 100

const same = (a: SpendAlertSettings, b: SpendAlertSettings) => a.budget === b.budget && a.threshold === b.threshold && a.hardStop === b.hardStop && (Object.keys(a.channels) as SpendAlertChannel[]).every((k) => a.channels[k] === b.channels[k])

/** A traction power budget panel that leads with the line control message and the usage gauge, offers the alert line as a row of steps, lists each channel in a table, and keeps the budget and the pause switch under it. */
export function SpendAlert({
  title = 'Power spend watch',
  project = 'Hollowbrook Tramway',
  scope = 'Overhead line power',
  spend = 3184.6,
  forecast,
  period = defaultPeriod,
  currency = 'GBP',
  defaultValue,
  markers = [50, 65, 75, 90, 100],
  destinations,
  appName = 'Line clerk',
  lastSaved = 'Last changed Jun 2 by Ivo Strand',
  onChange,
  onSave,
  onSendTest,
  className,
}: {
  /** Panel title. */
  title?: string
  /** Line or site the budget applies to. */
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
  /** Percent steps offered in the alert line selector. The starting threshold is always offered too. */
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
  /** Extra class on the panel. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const laterReveal = useTimeout()
  const uid = useId()
  const root = useRef<HTMLElement>(null)
  const stepRefs = useRef<(HTMLButtonElement | null)[]>([])
  const ctl = useRef<AbortController | null>(null)
  const inView = useInView(root, { once: true, amount: 0.2 })
  const run = inView || typeof IntersectionObserver === 'undefined'
  const dest = { ...defaultDestinations, ...destinations }
  const start: SpendAlertSettings = { ...defaultSettings, ...defaultValue, channels: { ...defaultSettings.channels, ...defaultValue?.channels } }

  const [settings, setSettings] = useState(start)
  const [saved, setSaved] = useState(start)
  const [budgetText, setBudgetText] = useState(() => start.budget.toLocaleString('en-US'))
  const [reveal, setReveal] = useState<'hidden' | 'reveal' | 'ready'>('hidden')
  const [busy, setBusy] = useState<'' | 'save' | 'test'>('')
  const [result, setResult] = useState<'' | 'saved' | 'tested' | 'error'>('')
  const [wash, setWash] = useState(0)
  const [announce, setAnnounce] = useState('')
  const [previewOpen, setPreviewOpen] = useState(true)
  const [firstThreshold] = useState(start.threshold)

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

  const money = (n: number, digits = 0) => new Intl.NumberFormat('en-GB', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n)
  const symbol = new Intl.NumberFormat('en-GB', { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? '£'
  const projected = forecast ?? (spend / Math.max(1, period.day)) * period.days
  const { budget, threshold, channels, hardStop } = settings
  const validBudget = budget > 0
  const thresholdAmount = (budget * threshold) / 100
  const used = validBudget ? (spend / budget) * 100 : 0
  const dirty = !same(settings, saved)
  const forecastBy = `${money(projected)} by ${period.short} ${period.days}`
  const daysLeft = period.days - period.day + 1
  const room = Math.max(0, thresholdAmount - spend)
  const steps = useMemo(() => Array.from(new Set([...markers, firstThreshold])).filter((m) => m >= MIN && m <= MAX).sort((a, b) => a - b), [markers, firstThreshold])

  const status = !validBudget || budget < spend
    ? { label: 'Over budget', tone: 'danger' as const, Icon: AlertTriangle }
    : spend >= thresholdAmount
      ? { label: 'Alert raised', tone: 'warning' as const, Icon: AlertTriangle }
      : projected >= thresholdAmount
        ? { label: 'Likely to alert', tone: 'warning' as const, Icon: AlertTriangle }
        : { label: 'Within budget', tone: 'success' as const, Icon: Check }

  const update = (patch: Partial<SpendAlertSettings>) => {
    const next = { ...settings, ...patch }
    setSettings(next)
    setResult('')
    onChange?.(next)
  }
  const setChannel = (key: SpendAlertChannel, on: boolean) => update({ channels: { ...channels, [key]: on } })

  /* Stepped alert line: a radio group with a roving tab stop. */
  const stepIndex = Math.max(0, steps.indexOf(threshold))
  const stepKey = (e: KeyboardEvent, i: number) => {
    let to = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = Math.min(steps.length - 1, i + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = Math.max(0, i - 1)
    else if (e.key === 'Home') to = 0
    else if (e.key === 'End') to = steps.length - 1
    if (to < 0) return
    e.preventDefault()
    update({ threshold: steps[to] })
    stepRefs.current[to]?.focus()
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
      setAnnounce('The alert settings did not save.')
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
      setAnnounce('The test alert did not go out.')
    }
    setBusy('')
  }

  const channelRows: { key: SpendAlertChannel; name: string; detail: string; fires: string; icon: ReactNode }[] = [
    { key: 'email', name: 'Email', detail: dest.email, fires: `${threshold}%`, icon: <Mail size={iconSize.md} aria-hidden="true" /> },
    { key: 'slack', name: 'Depot chat', detail: dest.slack, fires: `${threshold}%`, icon: <img src={signalLampMark} alt="" width="16" height="16" /> },
    { key: 'pagerduty', name: 'Duty phone', detail: dest.pagerduty, fires: '100%', icon: <img src={dutyPhoneMark} alt="" width="16" height="16" /> },
  ]

  const also = [channels.email && `emailed ${dest.email}`, channels.pagerduty && `rung ${dest.pagerduty} at 100%`].filter(Boolean)
  const footerText = result === 'error' ? 'Nothing was saved. Try again.' : result === 'tested' ? 'Test alert sent' : result === 'saved' ? 'Saved just now' : dirty ? 'Changes not saved yet' : lastSaved
  const helper = !validBudget ? `Enter a budget above ${money(0)}.` : budget < spend ? `The budget is below the ${money(spend, 2)} spent so far.` : `Counting restarts ${period.resetsOn}, ${daysLeft} days away`
  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: reduced ? transitions.instant : transitions.enter }

  const gaugeStyle = { '--spent': Math.min(1, used / 100), '--forecast': validBudget ? Math.min(1, projected / budget) : 0, '--t': threshold / 100 } as CSSProperties
  const badBudget = !validBudget || budget < spend

  return (
    <section ref={root} data-house className={cx(s.root, className)} aria-labelledby={`${uid}-title`}>
      <header className={s.band}>
        <div className={s.grow}>
          <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
          <p className={cx(s.sub, s.truncate)}>{project} · {scope} in {period.label}</p>
        </div>
        <span className={s.pill} data-tone={status.tone}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={status.label} className={s.pillInner} {...fade}><status.Icon size={iconSize.xs} aria-hidden="true" />{status.label}</motion.span>
          </AnimatePresence>
        </span>
      </header>

      <section className={s.lead} aria-labelledby={`${uid}-msg`}>
        <div className={s.leadHead}>
          <h4 className={s.sectionTitle} id={`${uid}-msg`}>What the line control will read</h4>
          <button type="button" className={s.disclose} aria-expanded={previewOpen} aria-controls={`${uid}-preview`} onClick={() => setPreviewOpen((o) => !o)}>
            <ChevronDown className={s.chevron} size={iconSize.md} aria-hidden="true" />
            {previewOpen ? 'Hide the message' : 'Show the message'}
          </button>
        </div>
        <AnimatePresence initial={false}>
          {previewOpen && (
            <motion.div id={`${uid}-preview`} className={s.fold} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
              <div className={s.preview} key={wash} data-wash={wash > 0 || undefined}>
                <AnimatePresence mode="popLayout" initial={false}>
                  {channels.slack ? (
                    <motion.div key="on" className={s.message} {...fade}>
                      <span className={s.appIcon}><img src={clerkMark} alt="" width="22" height="22" /></span>
                      <div className={s.msgBody}>
                        <p className={s.msgHead}><strong>{appName}</strong><span className={s.appBadge}>Bot</span><span className={s.time}>07:40 to {dest.slack}</span></p>
                        <p className={s.msgTitle}><img src={lampWarnMark} alt="" width="14" height="14" />{scope} reached {threshold}% of budget</p>
                        <div className={s.attachment}>
                          <div><span className={s.attLabel}>Spent at that line</span><span className={s.attValue}>{money(thresholdAmount)} of {money(budget)}</span></div>
                          <div><span className={s.attLabel}>On course for</span><span className={s.attValue}>{forecastBy}</span></div>
                        </div>
                        {also.length > 0 && <p className={s.also}>Also {also.join(' and ')}</p>}
                      </div>
                    </motion.div>
                  ) : (
                    <motion.p key="off" className={s.off} {...fade}>Depot chat is switched off in the table below. Switch it on to read the message here.</motion.p>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className={s.gaugeBlock} style={gaugeStyle}>
          <div className={s.gaugeHead}>
            <span className={s.sectionTitle}>Budget used</span>
            <span className={s.gaugeValue}>{Math.round(used)}% of {money(budget)}</span>
          </div>
          <div className={s.gauge} data-state={reduced ? 'ready' : reveal} role="img" aria-label={`${Math.round(used)}% of the budget spent, ${money(spend, 2)}. The alert line is at ${threshold}%.`}>
            <span className={cx(s.band2, s.forecastBand)} />
            <span className={cx(s.band2, s.spentBand)} />
            <span className={s.line} />
          </div>
          <dl className={s.figures}>
            <div className={s.figure}><dt><i className={cx(s.swatch, s.swatchSpent)} />Spent</dt><dd>{money(spend, 2)}</dd></div>
            <div className={s.figure}><dt><i className={cx(s.swatch, s.swatchForecast)} />On course for</dt><dd>{forecastBy}</dd></div>
            <div className={s.figure}><dt>Room before the line</dt><dd>{money(room)}</dd></div>
          </dl>
        </div>
      </section>

      <section className={s.block} aria-labelledby={`${uid}-alert`}>
        <h4 className={s.sectionTitle} id={`${uid}-alert`}>Raise the alert when spend reaches</h4>
        <LayoutGroup id={`${uid}-steps`}>
          <div className={s.steps} role="radiogroup" aria-labelledby={`${uid}-alert`}>
            {steps.map((m, i) => {
              const on = m === threshold
              return (
                <button
                  key={m}
                  ref={(n) => { stepRefs.current[i] = n }}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={i === stepIndex ? 0 : -1}
                  className={s.step}
                  data-on={on || undefined}
                  onClick={() => update({ threshold: m })}
                  onKeyDown={(e) => stepKey(e, i)}
                >
                  {on && <motion.span layoutId="step-mark" className={s.stepMark} transition={reduced ? transitions.instant : transitions.layout} />}
                  <span className={s.stepPct}>{m}%</span>
                  <span className={s.stepAmt}>{money((budget * m) / 100)}</span>
                </button>
              )
            })}
          </div>
        </LayoutGroup>
      </section>

      <section className={s.block} aria-labelledby={`${uid}-who`}>
        <h4 className={s.sectionTitle} id={`${uid}-who`}>Who is told</h4>
        <table className={s.table}>
          <thead>
            <tr><th scope="col">Channel</th><th scope="col" className={s.numCol}>Fires at</th><th scope="col" className={s.switchCol}><span className={s.srOnly}>Switch</span></th></tr>
          </thead>
          <tbody>
            {channelRows.map((c) => (
              <tr key={c.key}>
                <th scope="row">
                  <div className={s.channelCell}>
                    <span className={s.channelIcon}>{c.icon}</span>
                    <span className={s.channelText}><span className={s.chName}>{c.name}</span><span className={cx(s.chDetail, s.truncate)}>{c.detail}</span></span>
                  </div>
                </th>
                <td className={s.numCol}>{c.fires}</td>
                <td className={s.switchCol}><Switch aria-label={`${c.name} ${c.detail}`} checked={channels[c.key]} onCheckedChange={(on) => setChannel(c.key, on)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={cx(s.block, s.limits)} aria-label="Limits">
        <div className={s.limit}>
          <label className={s.sectionTitle} htmlFor={`${uid}-budget`}>Budget for the month</label>
          <div className={s.budget} data-invalid={badBudget || undefined}>
            <span aria-hidden="true">{symbol}</span>
            <input id={`${uid}-budget`} className={s.budgetInput} inputMode="decimal" autoComplete="off" value={budgetText} aria-invalid={badBudget || undefined} aria-describedby={`${uid}-helper`} onChange={(e) => commitBudget(e.target.value)} onBlur={() => setBudgetText(validBudget ? budget.toLocaleString('en-US') : '')} onKeyDown={budgetKey} />
            <span className={s.currency} aria-hidden="true">{currency}</span>
          </div>
          <div className={cx(s.hint, s.helper)} id={`${uid}-helper`}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={helper} className={cx(s.truncate, badBudget && s.invalid)} {...fade}>{helper}</motion.span>
            </AnimatePresence>
          </div>
        </div>
        <div className={s.limit}>
          <div className={s.limitRow}>
            <span className={s.sectionTitle} id={`${uid}-hard`}>Pause paid runs at 100%</span>
            <Switch aria-labelledby={`${uid}-hard`} checked={hardStop} onCheckedChange={(on) => update({ hardStop: on })} />
          </div>
          <div className={cx(s.hint, s.helper)}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={String(hardStop)} className={s.truncate} {...fade}>{hardStop ? 'Paid runs stop when the budget is reached' : 'Paid runs keep going past the budget'}</motion.span>
            </AnimatePresence>
          </div>
        </div>
      </section>

      <footer className={s.footer}>
        <span className={s.footNote} data-error={result === 'error' || undefined}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={footerText} className={s.truncate} {...fade}>{footerText}</motion.span>
          </AnimatePresence>
        </span>
        <div className={s.actions}>
          <Button size="sm" variant="secondary" loading={busy === 'test'} disabled={busy === 'save' || !validBudget} onClick={() => void sendTest()}>Send a test alert</Button>
          <Button size="sm" loading={busy === 'save'} disabled={!dirty || !validBudget || busy === 'test'} onClick={() => void save()}>Save</Button>
        </div>
        <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
      </footer>
    </section>
  )
}
