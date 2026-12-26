'use client'
import { animate, motion, useInView, useMotionValue, useTransform } from 'motion/react'
import { Activity, ArrowDownRight, ArrowUpRight, Check, CircleAlert, CircleDashed, CircleDot, CreditCard, LifeBuoy, MessageCircle, Sparkles, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { duration, easing, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import s from './account-health.module.css'

export type AccountHealthStatus = 'good' | 'watch' | 'risk'

export interface AccountHealthAccount {
  /** Customer name. */
  name: string
  /** Plan label, such as Enterprise. */
  plan: string
  /** Annual recurring revenue, already formatted. */
  arr: string
  /** Logo, about 24px. A generic mark is drawn when omitted. */
  logo?: ReactNode
  /** First day of the current term. */
  termStart: Date | string
  /** Renewal date. */
  renewalDate: Date | string
}

export interface AccountHealthSignal {
  /** Stable key shared across periods. */
  id: string
  /** Signal name. */
  label: string
  /** One short line of evidence. */
  detail?: string
  /** Headline value. */
  value: string
  /** Health of this signal. */
  status: AccountHealthStatus
  /** Sparkline points, oldest first. */
  trend?: number[]
  /** The source's small mark. */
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
  /** Signals, five or fewer. */
  signals: AccountHealthSignal[]
  /** Risk summary used when no summarize handler is given. */
  summary: string
  /** Recommended next step. */
  action: AccountHealthAction
}

export interface AccountHealthInput {
  account: AccountHealthAccount
  period: AccountHealthPeriod
}

const mark = (Icon: LucideIcon, tone: string) => <Icon size={14} aria-hidden="true" style={{ color: `var(--${tone})` }} />

const logoMark = (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <circle cx="12" cy="12" r="11" fill="currentColor" />
    <g stroke="var(--surface)" strokeWidth="1.6" strokeLinecap="round">
      <path d="M5 15 15 5M5 19 19 5M8 21 21 8M12 22 22 12" />
    </g>
  </svg>
)

const sampleAccount: AccountHealthAccount = { name: 'Linear', plan: 'Enterprise', arr: '$184,000', termStart: '2025-12-13', renewalDate: '2026-12-13' }

const signalSet = (trends: number[][], values: string[], statuses: AccountHealthStatus[], details: string[]): AccountHealthSignal[] => {
  const base = [
    { id: 'usage', label: 'Product usage', source: mark(Activity, 'tone-amber'), sourceLabel: 'From Product analytics' },
    { id: 'seats', label: 'Seat utilization', source: mark(CircleDot, 'tone-sky'), sourceLabel: 'From Identity provider' },
    { id: 'tickets', label: 'Support tickets', source: mark(LifeBuoy, 'text-secondary'), sourceLabel: 'From Helpdesk' },
    { id: 'nps', label: 'NPS', source: mark(MessageCircle, 'link-accent'), sourceLabel: 'From Survey tool' },
    { id: 'invoice', label: 'Invoice status', source: mark(CreditCard, 'tone-violet'), sourceLabel: 'From Billing' },
  ]
  return base.map((b, i) => ({ ...b, value: values[i], status: statuses[i], trend: trends[i], detail: details[i] }))
}

const samplePeriods: AccountHealthPeriod[] = [
  {
    id: '30d', label: '30d', spanLabel: '30 days', score: 62, previousScore: 71,
    signals: signalSet(
      [[58, 57, 59, 55, 52, 48, 44], [60, 61, 64, 63, 68, 70, 74], [4, 5, 5, 7, 8, 10, 14], [41, 40, 38, 37, 36, 34, 32], [9, 7, 8, 6, 7, 5, 4]],
      ['61%', '89%', '14 open', '+32', 'Paid'],
      ['risk', 'good', 'risk', 'watch', 'good'],
      ['Analytics down 18%', '188 of 212 seats active', '3 P1 on CSV exports', 'Was +41 last quarter', 'Paid Oct 1, net 30'],
    ),
    summary: 'Analytics usage fell 18%. Three critical export issues remain open.',
    action: { label: 'Schedule QBR', title: 'Schedule a QBR with Linear', reason: 'Usage dropped 18% in Analytics', doneLabel: 'Invite drafted for Tue, Nov 3, 10:00' },
  },
  {
    id: '90d', label: '90d', spanLabel: '90 days', score: 62, previousScore: 74,
    signals: signalSet(
      [[72, 70, 67, 64, 60, 55, 44], [52, 56, 61, 66, 69, 72, 74], [2, 3, 5, 6, 9, 11, 14], [48, 46, 43, 40, 37, 35, 32], [3, 5, 4, 6, 5, 4, 4]],
      ['61%', '89%', '14 open', '+32', 'Paid'],
      ['risk', 'good', 'risk', 'watch', 'good'],
      ['Analytics down 31%', '188 of 212 seats active', '6 P1 in 90 days', 'Was +48 two quarters ago', 'Paid Oct 1, net 30'],
    ),
    summary: 'Analytics usage has fallen for three months and export tickets keep rising. Seats are healthy, so the team still values the product.',
    action: { label: 'Schedule QBR', title: 'Schedule a QBR with Linear', reason: 'Usage dropped 31% in 90 days', doneLabel: 'Invite drafted for Tue, Nov 3, 10:00' },
  },
]

const band = (score: number) => (score >= 75 ? { label: 'Healthy', tone: 'good' } : score >= 50 ? { label: 'Needs attention', tone: 'watch' } : { label: 'At risk', tone: 'risk' })
const statusText: Record<AccountHealthStatus, string> = { good: 'Good', watch: 'Watch', risk: 'At risk' }

const DAY = 86_400_000
const time = (value: Date | string) => (typeof value === 'string' ? Date.parse(value.length === 10 ? `${value}T00:00:00Z` : value) : value.getTime())
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

/** Normalises a series into SVG y coordinates for a 64 by 24 box. */
const WIDTH = 64
const HEIGHT = 24
const PAD = 4
function normalise(points: number[]) {
  const min = Math.min(...points)
  const span = Math.max(...points) - min || 1
  return points.map((p) => HEIGHT - PAD - ((p - min) / span) * (HEIGHT - PAD * 2))
}
const toPath = (ys: number[]) => ys.map((y, i) => `${i ? 'L' : 'M'}${((i / Math.max(1, ys.length - 1)) * (WIDTH - PAD * 2) + PAD * 0.5).toFixed(2)} ${y.toFixed(2)}`).join(' ')
const endX = (n: number) => (n > 1 ? WIDTH - PAD * 1.5 : PAD)

function Spark({ points, index, run }: { points: number[]; index: number; run: boolean }) {
  const reduced = useReducedMotion()
  const line = useRef<SVGPathElement>(null)
  const dot = useRef<SVGCircleElement>(null)
  const shown = useRef<number[] | null>(null)
  const drawn = useRef(false)
  const target = useMemo(() => normalise(points), [points])
  useEffect(() => {
    const p = line.current
    const d = dot.current
    if (!p || !d) return
    const apply = (ys: number[]) => {
      p.setAttribute('d', toPath(ys))
      d.setAttribute('cy', String(ys[ys.length - 1]))
      d.setAttribute('cx', String(endX(ys.length)))
      shown.current = ys
    }
    if (!run) {
      apply(target)
      p.style.strokeDasharray = '0 1'
      d.style.opacity = '0'
      return
    }
    if (!drawn.current) {
      apply(target)
      if (reduced) {
        p.style.strokeDasharray = 'none'
        d.style.opacity = '1'
        drawn.current = true
        return
      }
      const controls = animate(0, 1, {
        delay: index * stagger.item,
        duration: duration.considered * 2,
        ease: easing.enter,
        onUpdate: (v) => {
          p.style.strokeDasharray = `${v} 1`
          d.style.opacity = v > 0.92 ? '1' : '0'
        },
        onComplete: () => {
          p.style.strokeDasharray = 'none'
          d.style.opacity = '1'
          drawn.current = true
        },
      })
      return () => controls.stop()
    }
    const from = shown.current ?? target
    if (reduced || from.length !== target.length) {
      apply(target)
      return
    }
    const controls = animate(0, 1, { duration: duration.considered, ease: easing.standard, onUpdate: (t) => apply(from.map((y, i) => y + (target[i] - y) * t)) })
    return () => controls.stop()
  }, [target, run, reduced, index])
  return (
    <svg className={s.spark} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width={WIDTH} height={HEIGHT} aria-hidden="true" focusable="false">
      <path ref={line} pathLength={1} fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle ref={dot} r="2.5" fill="var(--accent)" />
    </svg>
  )
}

function Gauge({ score, run, label }: { score: number; run: boolean; label: string }) {
  const reduced = useReducedMotion()
  const n = useMotionValue(0)
  const shown = useTransform(n, (v) => Math.round(v))
  const arc = useTransform(n, (v) => v / 100)
  useEffect(() => {
    if (!run) return
    if (reduced) {
      n.set(score)
      return
    }
    const controls = animate(n, score, { duration: duration.considered * 2, ease: easing.enter })
    return () => controls.stop()
  }, [run, score, reduced, n])
  return (
    <div className={s.gauge} role="img" aria-label={label}>
      <svg viewBox="0 0 112 62" width="104" height="58" aria-hidden="true" focusable="false">
        <path d="M 8 56 A 48 48 0 0 1 104 56" fill="none" stroke="var(--surface-muted)" strokeWidth="12" strokeLinecap="round" />
        <motion.path d="M 8 56 A 48 48 0 0 1 104 56" fill="none" stroke="var(--accent)" strokeWidth="12" strokeLinecap="round" style={{ pathLength: arc }} />
      </svg>
      <motion.span className={s.score} aria-hidden="true">{shown}</motion.span>
    </div>
  )
}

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

/** A customer success card: score gauge, renewal countdown, sourced signals with sparklines, an AI risk summary and one next step. */
export function AccountHealth({
  account = sampleAccount,
  periods = samplePeriods,
  period,
  defaultPeriod,
  onPeriodChange,
  summarize,
  onAction,
  model = { name: 'Claude Sonnet 5.5' },
  asOf = '2026-10-27',
  className,
}: {
  /** The customer: name, plan, ARR, logo and term dates. */
  account?: AccountHealthAccount
  /** One entry per time range. Keep the same number of trend points in each. */
  periods?: AccountHealthPeriod[]
  /** Controlled period id. Pair with onPeriodChange. */
  period?: string
  /** Period shown first when uncontrolled. */
  defaultPeriod?: string
  /** Called when another time range is picked. */
  onPeriodChange?: (period: string) => void
  /** Writes the risk summary. Aborted when the period changes or the summary is regenerated. Simulated when omitted. */
  summarize?: (input: AccountHealthInput, signal: AbortSignal) => Promise<string>
  /** Runs the recommended action. Reject to show a retry. Simulated when omitted. */
  onAction?: (action: AccountHealthAction, input: AccountHealthInput, signal: AbortSignal) => Promise<void> | void
  /** The model credited on the summary. */
  model?: { name: string; mark?: ReactNode }
  /** The date the renewal countdown counts from. The sample uses Oct 27, 2026. */
  asOf?: Date | string
  /** Extra class on the card. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const headingId = useId()
  const root = useRef<HTMLDivElement>(null)
  const inView = useInView(root, { once: true, amount: 0.25 })
  const run = inView || typeof IntersectionObserver === 'undefined'
  const [internal, setInternal] = useState(defaultPeriod ?? periods[0].id)
  const activeId = period ?? internal
  const current = periods.find((p) => p.id === activeId) ?? periods[0]
  const pick = (id: string) => {
    if (period === undefined) setInternal(id)
    onPeriodChange?.(id)
  }

  const delta = current.score - current.previousScore
  const status = band(current.score)
  const renewal = time(account.renewalDate)
  const daysLeft = Math.max(0, Math.round((renewal - time(asOf)) / DAY))
  const term = Math.max(0, Math.min(1, (time(asOf) - time(account.termStart)) / (renewal - time(account.termStart) || 1)))

  /* Risk summary: think, then stream in small chunks. */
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

  /* Recommended action. */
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
    action === 'done' ? `${current.action.doneLabel ?? 'Done'}${onAction ? '' : '. Simulated, no invite was sent.'}` : action === 'error' ? 'The action failed. Try again.' : summaryDone ? 'Risk summary ready' : ''

  return (
    <div className={s.root} ref={root}>
      <section className={cx(s.card, className)} aria-labelledby={headingId}>
        <header className={s.header}>
          <span className={s.logo} aria-hidden="true">{account.logo ?? logoMark}</span>
          <div className={s.grow}>
            <h3 id={headingId} className={s.name}>{account.name}</h3>
            <p className={s.sub}>{account.plan} · {account.arr} ARR</p>
          </div>
          <SegmentedControl label="Time range" value={current.id} onValueChange={pick} options={periods.map((p) => ({ value: p.id, label: p.label }))} />
        </header>

        <div className={s.overview}>
          <div className={s.scoreBlock}>
            <Gauge score={current.score} run={run} label={`Health score ${current.score} out of 100, ${status.label}`} />
            <div className={s.scoreText}>
              <span className={s.band} data-status={status.tone}><CircleAlert size={12} aria-hidden="true" />{status.label}</span>
              <span className={s.delta}>
                {delta < 0 ? <ArrowDownRight size={12} aria-hidden="true" /> : <ArrowUpRight size={12} aria-hidden="true" />}
                <span className={s.truncate}>{delta < 0 ? 'Down' : 'Up'} {Math.abs(delta)} pts in {current.spanLabel}</span>
              </span>
            </div>
          </div>
          <div className={s.renewal}>
            <p className={s.renewDate}>Renews {dateFormat.format(renewal)}</p>
            <div className={s.term} aria-hidden="true">
              <motion.div className={s.termFill} initial={{ scaleX: 0 }} animate={{ scaleX: run ? term : 0 }} transition={reduced ? { duration: 0 } : { duration: duration.considered * 2, ease: easing.enter }} />
            </div>
            <p className={s.days}><span className={s.daysNum}>{daysLeft}</span> days left</p>
          </div>
        </div>

        <ul className={s.signals} aria-label="Health signals">
          {current.signals.map((sig, i) => (
            <li key={sig.id} className={s.signal}>
              <span className={s.source} role={sig.sourceLabel ? 'img' : undefined} aria-label={sig.sourceLabel}>{sig.source}</span>
              <span className={s.signalText}>
                <span className={cx(s.signalName, s.truncate)}>{sig.label}</span>
                {sig.detail && <span className={cx(s.signalDetail, s.truncate)}>{sig.detail}</span>}
              </span>
              {sig.trend && <Spark points={sig.trend} index={i} run={run} />}
              <span className={s.value}>{sig.value}</span>
              <span className={s.status} data-status={sig.status}>
                {sig.status === 'good' ? <Check size={12} aria-hidden="true" /> : <CircleAlert size={12} aria-hidden="true" />}
                {statusText[sig.status]}
              </span>
            </li>
          ))}
        </ul>

        <div className={s.summary} aria-busy={!summaryDone && phase !== 'error'}>
          <div className={s.summaryHead}>
            <span className={s.summaryLabel} data-thinking={phase === 'thinking' || undefined}>
              <Sparkles size={14} aria-hidden="true" style={{ color: 'var(--tone-rose)' }} />
              Risk summary
            </span>
            <span className={s.model}>
              {model.mark}
              {model.name}
              <button type="button" className={s.regen} aria-label="Regenerate summary" disabled={phase === 'thinking' || streaming} onClick={() => setRunKey((k) => k + 1)}>
                <CircleDashed size={16} aria-hidden="true" data-spin={phase === 'thinking' || streaming || undefined} />
              </button>
            </span>
          </div>
          <p className={s.summaryText}>
            {phase === 'error' ? (
              <>The summary could not be written. <button type="button" className={s.retry} onClick={() => setRunKey((k) => k + 1)}>Try again</button></>
            ) : (
              chunks.slice(0, visible).map((chunk, i) => <span key={`${runKey}-${i}`} className={reduced ? undefined : s.chunk}>{chunk}</span>)
            )}
            {phase === 'thinking' && <span className={s.placeholder} aria-hidden="true" />}
          </p>
        </div>

        <div className={s.action} data-ready={summaryDone || undefined} inert={!summaryDone}>
          <div className={s.grow}>
            <p className={s.actionTitle}>{current.action.title}</p>
            <p className={s.sub}>{action === 'done' ? current.action.doneLabel ?? current.action.reason : current.action.reason}</p>
          </div>
          <Button onClick={runAction} loading={action === 'pending'} disabled={action === 'done'} variant={action === 'error' ? 'danger' : 'primary'}>
            {action === 'done' ? 'Scheduled' : action === 'error' ? 'Retry' : current.action.label}
          </Button>
        </div>
        <span className={s.srOnly} role="status" aria-live="polite">{live}</span>
      </section>
    </div>
  )
}
