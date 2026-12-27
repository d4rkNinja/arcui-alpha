'use client'
import { animate, motion, useInView, useMotionValue, useTransform } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, Check, CircleAlert, RotateCw } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { iconSize, duration, easing, stagger } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { agencyLogo, sourceMarks } from './account-health-art'
import s from './account-health.module.css'

export type AccountHealthStatus = 'good' | 'watch' | 'risk'

export interface AccountHealthAccount {
  /** Partner agency name. */
  name: string
  /** Agreement type, such as Weekly partner. */
  plan: string
  /** Yearly volume under the agreement, already formatted. */
  arr: string
  /** Logo, about 24px. A crate mark is drawn when omitted. */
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

const sampleAccount: AccountHealthAccount = { name: 'Larkfield Community Fridge', plan: 'Weekly partner', arr: '1,240 pallets', termStart: '2026-09-14', renewalDate: '2027-09-13' }

const signalSet = (trends: number[][], values: string[], statuses: AccountHealthStatus[], details: string[]): AccountHealthSignal[] => {
  const base = [
    { id: 'punctual', label: 'Collections kept', source: mark('punctual'), sourceLabel: 'From the dock scheduler' },
    { id: 'crates', label: 'Pallet swaps balanced', source: mark('crates'), sourceLabel: 'From the pallet tally' },
    { id: 'coldchain', label: 'Chilled loads in range', source: mark('coldchain'), sourceLabel: 'From the temperature logger' },
    { id: 'surplus', label: 'Waste after receipt', source: mark('surplus'), sourceLabel: 'From the stock sheet' },
    { id: 'paperwork', label: 'Forms filed in time', source: mark('paperwork'), sourceLabel: 'From the filing tray' },
  ]
  return base.map((b, i) => ({ ...b, value: values[i], status: statuses[i], trend: trends[i], detail: details[i] }))
}

const samplePeriods: AccountHealthPeriod[] = [
  {
    id: '30d', label: '30d', spanLabel: '30 days', score: 54, previousScore: 49,
    signals: signalSet(
      [[88, 84, 80, 71, 66, 61, 56], [62, 65, 70, 74, 79, 84, 88], [97, 98, 99, 98, 99, 99, 99], [7, 6, 6, 5, 5, 4, 4], [3, 3, 2, 2, 2, 2, 2]],
      ['9 of 16', '88%', '99%', '4.2%', '2 open'],
      ['risk', 'watch', 'good', 'watch', 'good'],
      ['Seven collections were missed or moved', 'Back on balance after a rough start', 'One reading out of range all month', 'Falling, still above the 3% aim', 'Both are still inside the window'],
    ),
    summary: 'Missed collections drag this score down: seven of sixteen slots were skipped or moved. Pallet swaps and chilled loads have recovered, and waste is shrinking, so the weak spot is the pickup rota.',
    action: { label: 'Book a rota review', title: 'Book a pickup rota review with Larkfield', reason: 'Seven collections missed this month', doneLabel: 'Review booked for Thu, Mar 25, 08:30' },
  },
  {
    id: '90d', label: '90d', spanLabel: '90 days', score: 54, previousScore: 66,
    signals: signalSet(
      [[96, 94, 91, 87, 78, 66, 56], [90, 84, 77, 72, 74, 82, 88], [95, 96, 97, 98, 98, 99, 99], [3, 4, 5, 7, 6, 5, 4], [1, 1, 2, 3, 3, 2, 2]],
      ['9 of 16', '88%', '99%', '4.2%', '2 open'],
      ['risk', 'watch', 'good', 'watch', 'good'],
      ['Down from 15 of 16 in December', 'Dipped in January, now recovering', 'Climbing for three months', 'Peaked in January, easing since', 'Never more than three open'],
    ),
    summary: 'Over three months the partner went from near perfect collections to about half. Cold chain checks improved the whole way, so this looks like a staffing gap on their side, not a loss of interest.',
    action: { label: 'Book a rota review', title: 'Book a pickup rota review with Larkfield', reason: 'Collections fell every month since December', doneLabel: 'Review booked for Thu, Mar 25, 08:30' },
  },
]

const band = (score: number) => (score >= 75 ? { label: 'Steady', tone: 'good' } : score >= 50 ? { label: 'Check in soon', tone: 'watch' } : { label: 'Step in now', tone: 'risk' })
const statusText: Record<AccountHealthStatus, string> = { good: 'On course', watch: 'Keep an eye', risk: 'Needs action' }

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

/** A flat score track split into at risk, check-in and steady zones, with a marker that slides to the score. */
function ScoreTrack({ score, run, label }: { score: number; run: boolean; label: string }) {
  const reduced = useReducedMotion()
  const n = useMotionValue(0)
  const shown = useTransform(n, (v) => Math.round(v))
  const left = useTransform(n, (v) => `${v}%`)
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
    <div className={s.scoreTrack} role="img" aria-label={label}>
      <motion.span className={s.score} aria-hidden="true">{shown}</motion.span>
      <div className={s.zones} aria-hidden="true">
        <span data-zone="risk" />
        <span data-zone="watch" />
        <span data-zone="good" />
        <motion.span className={s.marker} style={{ left }} />
      </div>
      <div className={s.scale} aria-hidden="true"><span>0</span><span>50</span><span>75</span><span>100</span></div>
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

/** A partner agency check-in for a food bank warehouse. One band leads with the standing score beside the streamed written summary and the recommended next step, small tiles show each reading with its trend line, and a slim strip at the bottom counts down the agreement. */
export function AccountHealth({
  account = sampleAccount,
  periods = samplePeriods,
  period,
  defaultPeriod,
  onPeriodChange,
  summarize,
  onAction,
  model = { name: 'Tally-3 assistant' },
  asOf = '2027-03-16',
  className,
}: {
  /** The partner agency: name, agreement, yearly volume, logo and dates. */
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
  /** The day the agreement countdown counts from. The sample uses Mar 16, 2027. */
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
    <div className={s.root} ref={root} data-house="">
      <section className={cx(s.card, className)} aria-labelledby={headingId}>
        <header className={s.head}>
          <span className={s.logo} aria-hidden="true">{account.logo ?? <span className={s.logoArt} dangerouslySetInnerHTML={{ __html: agencyLogo }} />}</span>
          <div className={s.grow}>
            <h3 id={headingId} className={s.name}>{account.name}</h3>
            <p className={s.sub}>{account.plan} · {account.arr} a year</p>
          </div>
          <SegmentedControl label="Look back" value={current.id} onValueChange={pick} options={periods.map((p) => ({ value: p.id, label: p.label }))} />
        </header>

        <div className={s.lead}>
          <div className={s.standing}>
            <h4 className={s.blockTitle}>Partner standing</h4>
            <ScoreTrack score={current.score} run={run} label={`Standing ${current.score} out of 100, ${status.label}`} />
            <div className={s.scoreText}>
              <span className={s.tone} data-status={status.tone}><CircleAlert size={iconSize.xs} aria-hidden="true" />{status.label}</span>
              <span className={s.delta}>
                {delta < 0 ? <ArrowDownRight size={iconSize.xs} aria-hidden="true" /> : <ArrowUpRight size={iconSize.xs} aria-hidden="true" />}
                <span>Moved {delta < 0 ? 'down' : 'up'} {Math.abs(delta)} points over {current.spanLabel}</span>
              </span>
            </div>
          </div>
          <div className={s.brief}>
          <div className={s.summary} aria-busy={!summaryDone && phase !== 'error'}>
            <div className={s.summaryHead}>
              <span className={s.summaryLabel} data-thinking={phase === 'thinking' || undefined}>What is behind the score</span>
              <span className={s.model}>
                {model.mark}
                Drafted by {model.name}
                <Button type="button" variant="ghost" size="xs" iconOnly className={s.regen} aria-label="Rewrite summary" disabled={phase === 'thinking' || streaming} onClick={() => setRunKey((k) => k + 1)}>
                  <RotateCw size={iconSize.sm} aria-hidden="true" data-spin={phase === 'thinking' || streaming || undefined} />
                </Button>
              </span>
            </div>
            <p className={s.summaryText}>
              {phase === 'error' ? (
                <>The summary did not load. <Button type="button" variant="ghost" size="xs" className={s.retry} onClick={() => setRunKey((k) => k + 1)}>Try again</Button></>
              ) : (
                chunks.slice(0, visible).map((chunk, i) => <span key={`${runKey}-${i}`} className={reduced ? undefined : s.chunk}>{chunk}</span>)
              )}
              {phase === 'thinking' && <span className={s.placeholder} aria-hidden="true" />}
            </p>
          </div>
          <div className={s.action} data-ready={summaryDone || undefined} inert={!summaryDone}>
            <p className={s.actionTitle}>{current.action.title}</p>
            <p className={s.sub}>{action === 'done' ? current.action.doneLabel ?? current.action.reason : current.action.reason}</p>
            <Button onClick={runAction} loading={action === 'pending'} disabled={action === 'done'} variant={action === 'error' ? 'danger' : 'primary'}>
              {action === 'done' ? 'Booked' : action === 'error' ? 'Retry' : current.action.label}
            </Button>
          </div>
        </div>
        </div>

        <ul className={s.tiles} aria-label="Readings for this partner">
          {current.signals.map((sig, i) => (
            <li key={sig.id} className={s.tile} data-status={sig.status}>
              <div className={s.tileHead}>
                <span className={s.source} role={sig.sourceLabel ? 'img' : undefined} aria-label={sig.sourceLabel}>{sig.source}</span>
                <span className={s.signalName}>{sig.label}</span>
              </div>
              <div className={s.tileMain}>
                <span className={s.value}>{sig.value}</span>
                {sig.trend && <Spark points={sig.trend} index={i} run={run} />}
              </div>
              <span className={s.status} data-status={sig.status}>
                {sig.status === 'good' ? <Check size={iconSize.xs} aria-hidden="true" /> : <CircleAlert size={iconSize.xs} aria-hidden="true" />}
                {statusText[sig.status]}
              </span>
              {sig.detail && <span className={s.signalDetail}>{sig.detail}</span>}
            </li>
          ))}
        </ul>

        <div className={s.agreement}>
          <p className={s.days}><span className={s.daysNum}>{daysLeft}</span> days left on the agreement, renews {dateFormat.format(renewal)}</p>
          <div className={s.term} aria-hidden="true">
            <motion.div className={s.termFill} initial={{ scaleX: 0 }} animate={{ scaleX: run ? term : 0 }} transition={reduced ? transitions.instant : { duration: duration.considered * 2, ease: easing.enter }} />
          </div>
        </div>
        <span className={s.srOnly} role="status" aria-live="polite">{live}</span>
      </section>
    </div>
  )
}
