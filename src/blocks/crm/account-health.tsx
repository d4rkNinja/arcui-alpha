'use client'
import { RotateCw, Check, CircleAlert, TriangleAlert } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { Gauge } from '../../components/charts/gauge/gauge'
import { Sparkline } from '../../components/charts/sparkline/sparkline'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Badge, type BadgeTone } from '../../components/data-display/badge/badge'
import { Progress } from '../../components/feedback/progress/progress'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { accountLogo, sourceMarks } from './account-health-art'
import s from './account-health.module.css'

export type AccountHealthStatus = 'good' | 'watch' | 'risk'

export interface AccountHealthAccount {
  /** Account name. */
  name: string
  /** Plan name, such as Enterprise. */
  plan: string
  /** Yearly value, already formatted. */
  arr: string
  /** Logo, about 32px. A sample mark is drawn when omitted. */
  logo?: ReactNode
  /** First day of the current agreement. */
  termStart: Date | string
  /** Day the agreement renews. */
  renewalDate: Date | string
}

export interface AccountHealthSignal {
  /** Stable key shared across periods. */
  id: string
  /** Reading name. */
  label: string
  /** One short line of evidence. */
  detail?: string
  /** Headline value. */
  value: string
  /** How this reading looks. */
  status: AccountHealthStatus
  /** Sparkline points, oldest first. */
  trend?: number[]
  /** Small mark for where the reading comes from. */
  source?: ReactNode
  /** Names the source for screen readers. */
  sourceLabel?: string
}

export interface AccountHealthAction {
  /** Button label. */
  label: string
  /** The recommendation as a sentence. */
  title: string
  /** Why, in a few words. */
  reason: string
  /** Shown once the action has run. */
  doneLabel?: string
}

export interface AccountHealthPeriod {
  /** Period id. */
  id: string
  /** Segment label, such as 30d. */
  label: string
  /** Words for the score change, such as 30 days. */
  spanLabel: string
  /** Score from 0 to 100. */
  score: number
  /** Score at the start of the period. */
  previousScore: number
  /** Readings, five or fewer. */
  signals: AccountHealthSignal[]
  /** Summary used when no summarize handler is given. */
  summary: string
  /** Recommended next step. */
  action: AccountHealthAction
}

export interface AccountHealthInput {
  account: AccountHealthAccount
  period: AccountHealthPeriod
}

const mark = (id: string) => <span className={s.markIcon} aria-hidden="true" dangerouslySetInnerHTML={{ __html: sourceMarks[id] ?? '' }} />

const sampleAccount: AccountHealthAccount = { name: 'Northwind', plan: 'Enterprise', arr: '$184,000 ARR', termStart: '2026-05-02', renewalDate: '2027-05-02' }

const signalSet = (trends: number[][], values: string[], statuses: AccountHealthStatus[], details: string[]): AccountHealthSignal[] => {
  const base = [
    { id: 'usage', label: 'Product usage', source: mark('usage'), sourceLabel: 'From product analytics' },
    { id: 'seats', label: 'Seat use', source: mark('seats'), sourceLabel: 'From sign in records' },
    { id: 'tickets', label: 'Support tickets', source: mark('tickets'), sourceLabel: 'From the help desk' },
    { id: 'nps', label: 'Survey score', source: mark('nps'), sourceLabel: 'From customer surveys' },
    { id: 'invoice', label: 'Invoices', source: mark('invoice'), sourceLabel: 'From billing' },
  ]
  return base.map((b, i) => ({ ...b, value: values[i], status: statuses[i], trend: trends[i], detail: details[i] }))
}

const samplePeriods: AccountHealthPeriod[] = [
  {
    id: '30d', label: '30d', spanLabel: '30 days', score: 62, previousScore: 71,
    signals: signalSet(
      [[84, 82, 80, 74, 69, 64, 61], [86, 87, 87, 88, 88, 89, 89], [6, 7, 7, 9, 11, 13, 14], [41, 40, 38, 36, 34, 33, 32], [1, 1, 1, 1, 1, 1, 1]],
      ['61%', '89%', '14 open', '+32', 'Paid'],
      ['risk', 'good', 'risk', 'watch', 'good'],
      ['Reports opened 18% less', '188 of 212 seats active', '3 urgent, all on exports', 'Was +41 last quarter', 'Paid Mar 1, net 30'],
    ),
    summary: 'Report use fell 18% over the month while three urgent export tickets stayed open. Seats and billing are healthy, so the risk is the reporting workflow and not the relationship as a whole.',
    action: { label: 'Schedule review', title: 'Schedule a business review with Northwind', reason: 'Export issues are blocking their monthly reports', doneLabel: 'Review booked for Thu, Mar 25, 10:00' },
  },
  {
    id: '90d', label: '90d', spanLabel: '90 days', score: 62, previousScore: 78,
    signals: signalSet(
      [[88, 90, 89, 86, 81, 70, 61], [78, 80, 83, 85, 87, 88, 89], [4, 5, 4, 6, 8, 11, 14], [44, 43, 41, 41, 37, 34, 32], [1, 1, 1, 1, 1, 1, 1]],
      ['61%', '89%', '14 open', '+32', 'Paid'],
      ['risk', 'good', 'risk', 'watch', 'good'],
      ['Down from 88% in December', 'Up from 78% in December', 'More than tripled since January', 'Sliding for two quarters', 'Three paid on time'],
    ),
    summary: 'Over three months usage and survey scores slid together while ticket volume more than tripled. Seat use kept rising, so people still sign in but get less done. Fix exports before the renewal talk.',
    action: { label: 'Schedule review', title: 'Schedule a business review with Northwind', reason: 'Usage has declined for three months', doneLabel: 'Review booked for Thu, Mar 25, 10:00' },
  },
]

const thresholds = [
  { from: 0, tone: 'danger' as const, label: 'At risk' },
  { from: 50, tone: 'warning' as const, label: 'Watch' },
  { from: 75, tone: 'success' as const, label: 'Healthy' },
]
const statusMeta: Record<AccountHealthStatus, { text: string; tone: BadgeTone; line: 'success' | 'warning' | 'danger'; Icon: typeof Check }> = {
  good: { text: 'Good', tone: 'success', line: 'success', Icon: Check },
  watch: { text: 'Watch', tone: 'warning', line: 'warning', Icon: CircleAlert },
  risk: { text: 'At risk', tone: 'danger', line: 'danger', Icon: TriangleAlert },
}
const DAY = 86_400_000
const time = (value: Date | string) => (typeof value === 'string' ? Date.parse(value.length === 10 ? `${value}T00:00:00Z` : value) : value.getTime())
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

const CHUNK_SIZES = [4, 5, 3, 6]
function toChunks(text: string) {
  const words = text.split(' ')
  const out: string[] = []
  let i = 0
  let c = 0
  while (i < words.length) {
    const size = CHUNK_SIZES[c++ % CHUNK_SIZES.length]
    const part = words.slice(i, i + size).join(' ')
    i += size
    out.push(i < words.length ? `${part} ` : part)
  }
  return out
}

/** A customer success card: a health score gauge and renewal countdown, five sourced signals with trend lines, a written risk summary and one recommended next step. */
export function AccountHealth({
  account = sampleAccount,
  periods = samplePeriods,
  period,
  defaultPeriod,
  onPeriodChange,
  summarize,
  onAction,
  model = { name: 'Sample model' },
  asOf = '2027-03-16',
  className,
}: {
  /** The account: name, plan, yearly value, logo and dates. */
  account?: AccountHealthAccount
  /** One entry per time range. Keep the same number of trend points in each. */
  periods?: AccountHealthPeriod[]
  /** Controlled period id. Pair with onPeriodChange. */
  period?: string
  /** Period shown first when uncontrolled. */
  defaultPeriod?: string
  /** Called when another time range is picked. */
  onPeriodChange?: (period: string) => void
  /** Writes the summary. Aborted when the period changes or the summary is rewritten. Simulated when omitted. */
  summarize?: (input: AccountHealthInput, signal: AbortSignal) => Promise<string>
  /** Runs the recommended step. Reject to show a retry. Simulated when omitted. */
  onAction?: (action: AccountHealthAction, input: AccountHealthInput, signal: AbortSignal) => Promise<void> | void
  /** The assistant credited on the summary. */
  model?: { name: string; mark?: ReactNode }
  /** The day the renewal countdown counts from. The sample uses Mar 16, 2027. */
  asOf?: Date | string
  /** Extra class on the card. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const headingId = useId()
  const [internal, setInternal] = useState(defaultPeriod ?? periods[0].id)
  const activeId = period ?? internal
  const current = periods.find((p) => p.id === activeId) ?? periods[0]
  const pick = (id: string) => {
    if (period === undefined) setInternal(id)
    onPeriodChange?.(id)
  }

  const delta = current.score - current.previousScore
  const renewal = time(account.renewalDate)
  const daysLeft = Math.max(0, Math.round((renewal - time(asOf)) / DAY))
  const term = Math.max(0, Math.min(1, (time(asOf) - time(account.termStart)) / (renewal - time(account.termStart) || 1)))

  /* Summary: think, then stream in small chunks. */
  const [runKey, setRunKey] = useState(0)
  const [phase, setPhase] = useState<'thinking' | 'ready' | 'error'>('thinking')
  const [text, setText] = useState('')
  const [count, setCount] = useState(0)
  const chunks = useMemo(() => toChunks(text), [text])
  const visible = reduced ? chunks.length : count
  useEffect(() => {
    const controller = new AbortController()
    let timer = 0
    const input: AccountHealthInput = { account, period: current }
    setPhase('thinking')
    setCount(0)
    const work = summarize ? summarize(input, controller.signal) : Promise.resolve(current.summary)
    const wait = new Promise<void>((resolve) => {
      timer = window.setTimeout(resolve, reduced ? 0 : 900)
    })
    Promise.all([work, wait])
      .then(([result]) => {
        if (controller.signal.aborted) return
        setText(result)
        setPhase('ready')
      })
      .catch(() => {
        if (!controller.signal.aborted) setPhase('error')
      })
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
    // account and summarize are intentionally read once per run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current.id, runKey, reduced])
  const streaming = phase === 'ready' && visible < chunks.length
  useInterval(() => setCount((c) => c + 1), streaming && !reduced ? 34 : null)
  const summaryDone = phase === 'ready' && !streaming

  /* Recommended step. */
  const [action, setAction] = useState<'idle' | 'pending' | 'done' | 'error'>('idle')
  const actionCtl = useRef<AbortController | null>(null)
  useEffect(() => {
    setAction('idle')
    return () => actionCtl.current?.abort()
  }, [current.id])
  const runAction = async () => {
    actionCtl.current?.abort()
    const controller = new AbortController()
    actionCtl.current = controller
    setAction('pending')
    try {
      if (onAction) await onAction(current.action, { account, period: current }, controller.signal)
      else await new Promise<void>((resolve) => window.setTimeout(resolve, reduced ? 0 : 700))
      if (!controller.signal.aborted) setAction('done')
    } catch {
      if (!controller.signal.aborted) setAction('error')
    }
  }

  const live =
    action === 'done' ? `${current.action.doneLabel ?? 'Done'}${onAction ? '' : '. Simulated, nothing was booked.'}` : action === 'error' ? 'The step failed. Try again.' : summaryDone ? 'Summary written' : ''

  return (
    <div className={s.root} data-house="">
      <section className={cx(s.card, className)} aria-labelledby={headingId}>
        <header className={s.head}>
          <span className={s.logo} aria-hidden="true">{account.logo ?? <span className={s.logoArt} dangerouslySetInnerHTML={{ __html: accountLogo }} />}</span>
          <div className={s.identity}>
            <h3 id={headingId} className={s.name}>{account.name}</h3>
            <p className={s.muted}>{account.plan} · {account.arr}</p>
          </div>
          <SegmentedControl label="Look back" value={current.id} onValueChange={pick} options={periods.map((p) => ({ value: p.id, label: p.label }))} />
        </header>

        <div className={s.lead}>
          <div className={s.gauge}>
            <Gauge value={current.score} label="Health score" unit="" thresholds={thresholds} change={{ value: delta, text: `${delta < 0 ? 'Down' : 'Up'} ${Math.abs(delta)} points in ${current.spanLabel}` }} />
          </div>
          <div className={s.renewal}>
            <p className={s.days}><span className={s.daysNum}><AnimatedCounter value={daysLeft} animateOnView /></span> days to renewal</p>
            <Progress value={Math.round(term * 100)} label={`Renews ${dateFormat.format(renewal)}`} />
          </div>
        </div>

        <ul className={s.signals} aria-label="Signals behind the score">
          {current.signals.map((sig) => {
            const meta = statusMeta[sig.status]
            return (
              <li key={sig.id} className={s.signal}>
                <span className={s.source} role={sig.sourceLabel ? 'img' : undefined} aria-label={sig.sourceLabel}>{sig.source}</span>
                <span className={s.signalText}>
                  <span className={s.signalName}>{sig.label}</span>
                  {sig.detail && <span className={s.muted}>{sig.detail}</span>}
                </span>
                <span className={s.spark}>
                  {sig.trend && <Sparkline data={sig.trend} label={`${sig.label} trend`} tone={meta.line} width={72} height={28} area={false} interactive={false} caption={false} />}
                </span>
                <span className={s.value}>{sig.value}</span>
                <span className={s.status}><Badge tone={meta.tone} icon={<meta.Icon size={iconSize.sm} aria-hidden="true" />}>{meta.text}</Badge></span>
              </li>
            )
          })}
        </ul>

        <div className={s.summary} aria-busy={!summaryDone && phase !== 'error'}>
          <div className={s.summaryHead}>
            <h4 className={s.blockTitle}>Risk summary</h4>
            <span className={s.model}>
              {model.mark}
              Drafted by {model.name}
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Rewrite summary" disabled={phase === 'thinking' || streaming} onClick={() => setRunKey((k) => k + 1)}>
                <RotateCw className={s.regen} size={iconSize.sm} aria-hidden="true" data-spin={phase === 'thinking' || streaming || undefined} />
              </Button>
            </span>
          </div>
          <div className={s.summaryBody}>
            {/* The finished text is laid out invisibly first, so streaming never moves the action below. */}
            <p className={s.ghost} aria-hidden="true">{current.summary}</p>
            <p>
              {phase === 'error' ? (
                <>The summary did not load. <Button type="button" variant="ghost" size="sm" onClick={() => setRunKey((k) => k + 1)}>Try again</Button></>
              ) : phase === 'thinking' ? (
                <span className={s.thinking}><span /><span /></span>
              ) : (
                chunks.slice(0, visible).map((chunk, i) => <span key={`${runKey}-${i}`} className={reduced ? undefined : s.chunk}>{chunk}</span>)
              )}
            </p>
          </div>
        </div>

        <div className={s.action}>
          <div className={s.actionText}>
            <p className={s.actionTitle}>{current.action.title}</p>
            <p className={s.muted}>{action === 'done' ? `${current.action.doneLabel ?? 'Done'}${onAction ? '' : '. Sample, nothing was booked.'}` : current.action.reason}</p>
          </div>
          <Button onClick={action === 'done' ? undefined : runAction} status={action === 'done' ? 'success' : action === 'pending' ? 'loading' : action === 'error' ? 'error' : undefined} successLabel="Booked">
            {current.action.label}
          </Button>
        </div>
        <span className={s.srOnly} role="status" aria-live="polite">{live}</span>
      </section>
    </div>
  )
}
