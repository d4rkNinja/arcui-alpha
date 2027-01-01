'use client'
import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BellOff, Clock, Send } from 'lucide-react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { NumberField } from '../../components/inputs/number-field/number-field'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Select } from '../../components/inputs/select/select'
import { Switch } from '../../components/inputs/switch/switch'
import { DropdownMenu } from '../../components/overlays/dropdown-menu/dropdown-menu'
import { InlineCounter } from '../../components/kit/kit'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, transitions } from '../../design-system/motion/presets'
import { duration, iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { PreviewChart } from './alert-rules-chart'
import {
  STEP_MINUTES,
  evaluate,
  formatDuration,
  formatTime,
  formatValue,
  sampleChannels,
  sampleMetrics,
  sampleOnCall,
  sampleRules,
  sampleTime,
  type AlertChannel,
  type AlertMetric,
  type AlertRule,
  type AlertSeverity,
  type OnCallPerson,
} from './alert-rules-data'
import s from './alert-rules.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

export type { AlertChannel, AlertMetric, AlertRule, OnCallPerson } from './alert-rules-data'

export interface AlertRulesProps {
  /** Rules in the list. Saved edits are kept by the screen and reported through onSave. */
  rules?: AlertRule[]
  /** Metrics a rule can watch, each with seven days of readings taken every 15 minutes. */
  metrics?: AlertMetric[]
  /** Places a rule can notify. */
  channels?: AlertChannel[]
  /** The on-call rotation, primary first. */
  onCall?: OnCallPerson[]
  /** Time of the newest reading, as an ISO date. */
  endsAt?: string
  /** Rule that is open first. */
  defaultRuleId?: string
  /** Stores an edited rule. A returned promise shows progress, and a rejection keeps the draft. */
  onSave?: (rule: AlertRule) => void | Promise<void>
  /** Sends a test notification for the draft. Simulated when not given. */
  onTestAlert?: (rule: AlertRule) => void | Promise<void>
  /** Called when a rule is snoozed, muted or resumed. */
  onSnooze?: (rule: AlertRule) => void
  /** Called when the incident that is firing now is acknowledged. */
  onAcknowledge?: (rule: AlertRule) => void
  /** Extra class on the root. */
  className?: string
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

const windows = [15, 30, 60, 120]
const severities: { value: AlertSeverity; label: string }[] = [
  { value: 'critical', label: 'Critical' },
  { value: 'warning', label: 'Warning' },
  { value: 'info', label: 'Info' },
]
const stateLabel = { firing: 'Firing', normal: 'Normal', snoozed: 'Snoozed', muted: 'Muted' }
type RuleState = keyof typeof stateLabel

const signature = (r: AlertRule) => JSON.stringify([r.metricId, r.direction, r.threshold, r.windowMinutes, r.severity, [...r.channels].sort()])
const summary = (r: AlertRule, metric: AlertMetric) => `${metric.label} ${r.direction} ${formatValue(r.threshold, metric.unit)} for ${formatDuration(r.windowMinutes)}`

function StateMark({ state }: { state: RuleState }) {
  if (state === 'snoozed') return <Clock className={s.stateIcon} size={iconSize.sm} aria-hidden="true" />
  if (state === 'muted') return <BellOff className={s.stateIcon} size={iconSize.sm} aria-hidden="true" />
  return <span className={cx(s.dot, state === 'firing' ? s.dotFiring : s.dotNormal)} aria-hidden="true" />
}

/**
 * Monitoring alert rules with a live seven day preview: change the threshold or window and see where the draft would have
 * fired before saving. Includes routing, the on-call rotation, snooze, test alerts and incident history.
 */
/** Rebuilds when rules arrive or go away, because drafts and selection are seeded from them. */
export function AlertRules(props: AlertRulesProps) {
  return <RuleBook key={props.rules?.length === 0 ? 'blank' : 'data'} {...props} />
}

function RuleBook({ status = 'ready', onRetry,
  rules = sampleRules,
  metrics = sampleMetrics,
  channels = sampleChannels,
  onCall = sampleOnCall,
  endsAt = '2026-03-12T14:00:00Z',
  defaultRuleId,
  onSave,
  onTestAlert,
  onSnooze,
  onAcknowledge,
  className,
}: AlertRulesProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const settleSave = useTimeout()
  const settleTest = useTimeout()
  const [saved, setSaved] = useState(rules)
  const [drafts, setDrafts] = useState<Record<string, AlertRule>>({})
  const [selected, setSelected] = useState(defaultRuleId ?? rules[0]?.id)
  const [saving, setSaving] = useState<ButtonStatus>('idle')
  const [testing, setTesting] = useState<ButtonStatus>('idle')
  const [testNote, setTestNote] = useState('')
  const [acked, setAcked] = useState<string[]>([])
  const [focus, setFocus] = useState<{ start: number; end: number } | null>(null)

  const metricOf = (r: AlertRule) => metrics.find((m) => m.id === r.metricId) ?? metrics[0]
  const stateOf = (r: AlertRule): RuleState => {
    if (r.muted) return 'muted'
    if (r.snoozed) return 'snoozed'
    const samples = metricOf(r).samples
    const last = evaluate(samples, r.direction, r.threshold, r.windowMinutes).at(-1)
    return last?.fires && last.end === samples.length ? 'firing' : 'normal'
  }

  const current = saved.find((r) => r.id === selected) ?? saved[0]
  const rule = current ? drafts[current.id] ?? current : undefined
  const metric = rule ? metricOf(rule) : undefined
  const breaches = useMemo(() => (rule && metric ? evaluate(metric.samples, rule.direction, rule.threshold, rule.windowMinutes) : []), [rule, metric])
  if (!current || !rule || !metric) return (
    <section data-house="" className={cx(s.root, className)} aria-label="Alert rules">
      <header className={s.head}><h2 className={s.heading}>Alert rules</h2></header>
      <BlockState status={status} blank onRetry={onRetry} subject="alert rules" emptyTitle="No alert rules yet" emptyDescription="Rules appear here once a metric has a threshold." />
    </section>
  )

  const dirty = signature(rule) !== signature(current)
  const fired = breaches.filter((b) => b.fires)
  const brief = breaches.length - fired.length
  const beyond = fired.reduce((sum, b) => sum + (b.end - b.start) * STEP_MINUTES, 0)
  const savedMetric = metricOf(current)
  const history = evaluate(savedMetric.samples, current.direction, current.threshold, current.windowMinutes).filter((b) => b.fires).reverse()
  const savedCount = history.length
  const state = stateOf(current)
  const firingCount = saved.filter((r) => stateOf(r) === 'firing').length
  const targets = channels.filter((c) => rule.channels.includes(c.id))
  const pages = targets.some((c) => c.pagesOnCall)

  const edit = (patch: Partial<AlertRule>) => {
    setSaving('idle')
    setTestNote('')
    setDrafts((d) => ({ ...d, [current.id]: { ...rule, ...patch } }))
  }
  const discard = () => {
    setSaving('idle')
    setDrafts(({ [current.id]: _gone, ...rest }) => rest)
  }
  const open = (id: string) => {
    setSelected(id)
    setSaving('idle')
    setTesting('idle')
    setTestNote('')
    setFocus(null)
  }
  const pause = () => new Promise<void>((resolve) => later(resolve, duration.considered * 1000 * 2))
  const save = async () => {
    const next = rule
    setSaving('loading')
    try {
      await (onSave ? onSave(next) : pause())
    } catch {
      setSaving('error')
      return
    }
    setSaved((list) => list.map((r) => (r.id === next.id ? next : r)))
    setDrafts(({ [next.id]: _gone, ...rest }) => rest)
    setSaving('success')
    // The confirmation stays long enough to read, then the bar folds away.
    settleSave(() => setSaving('idle'), duration.considered * 1000 * 6)
  }
  const test = async () => {
    setTestNote('')
    if (!targets.length) {
      setTesting('error')
      setTestNote('Turn on at least one channel to send a test.')
      return
    }
    setTesting('loading')
    try {
      await (onTestAlert ? onTestAlert(rule) : pause())
    } catch {
      setTesting('error')
      setTestNote('The test alert did not go out. Try again.')
      return
    }
    setTesting('success')
    settleTest(() => setTesting('idle'), duration.considered * 1000 * 6)
    setTestNote(`${onTestAlert ? 'Test alert sent to' : 'Sample test, nothing was sent. It would reach'} ${targets.map((c) => c.target).join(', ')}.`)
  }
  const quiet = (patch: Pick<AlertRule, 'snoozed' | 'muted'>) => {
    const next = { ...current, ...patch }
    setSaved((list) => list.map((r) => (r.id === next.id ? next : r)))
    if (drafts[current.id]) setDrafts((d) => ({ ...d, [current.id]: { ...d[current.id], ...patch } }))
    onSnooze?.(next)
  }
  const snoozeItems = [
    ...['For 30 minutes', 'For 4 hours', 'Until tomorrow'].map((label) => ({ label, onSelect: () => quiet({ snoozed: true, muted: false }) })),
    ...(current.snoozed || current.muted
      ? [{ label: 'Resume alerts', separatorBefore: true, onSelect: () => quiet({ snoozed: false, muted: false }) }]
      : [{ label: 'Mute until resumed', separatorBefore: true, onSelect: () => quiet({ muted: true, snoozed: false }) }]),
  ]

  return (
    <section data-house="" className={cx(s.root, className)} aria-label="Alert rules">
      <header className={s.head}>
        <h2 className={s.heading}>Alert rules</h2>
        {status === 'ready' && <p className={s.muted}>{saved.length} rules, <InlineCounter value={firingCount} /> firing</p>}
      </header>

      <BlockState status={status} onRetry={onRetry} subject="alert rules">
      <div className={s.layout}>
        <nav className={s.rules} aria-label="Rules">
          <ElasticIndicator selector='[aria-current="true"]' className={s.pill} />
          <GlideHighlight hover="button" className={s.glide} />
          <ul>
            {saved.map((r) => {
              const st = stateOf(r)
              return (
                <li key={r.id}>
                  {/* reuse-ok: a two line rule row that selects the editor beside it */}
                  <button type="button" className={s.rule} aria-current={r.id === current.id ? 'true' : undefined} onClick={() => open(r.id)}>
                    <StateMark state={st} />
                    <span className={s.ruleText}>
                      <span className={s.ruleName}>{r.name}</span>
                      <span className={s.ruleSummary}>{summary(r, metricOf(r))}</span>
                    </span>
                    <span className={cx(s.ruleState, st === 'firing' && s.danger)}>{stateLabel[st]}{drafts[r.id] && signature(drafts[r.id]) !== signature(r) ? ', edited' : ''}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        <motion.div key={current.id} className={s.detail} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? transitions.instant : transitions.enter}>
          <div className={s.titleRow}>
            <div className={s.titleText}>
              <h3 className={s.title}>{current.name}</h3>
              <p className={s.titleMeta}>
                <span className={cx(s.titleState, state === 'firing' && s.danger)}><StateMark state={state} /> {stateLabel[state]}</span>
                <span className={s.mono}>{current.service}</span>
              </p>
            </div>
            <div className={s.titleActions}>
              <DropdownMenu label={current.muted ? 'Muted' : current.snoozed ? 'Snoozed' : 'Snooze'} icon={<Clock size={iconSize.md} aria-hidden="true" />} items={snoozeItems} />
              <Button type="button" variant="secondary" status={testing} successLabel="Test sent" errorLabel="Not sent" onClick={test}>
                <Send size={iconSize.md} aria-hidden="true" /> Send test alert
              </Button>
            </div>
          </div>
          <p className={s.testNote} role="status">{testNote}</p>

          <div className={s.preview}>
            <div className={s.previewHead}>
              <p className={s.fires}>
                <span className={s.count}><InlineCounter value={fired.length} /></span>
                <span className={s.countLabel}>{fired.length === 1 ? 'time' : 'times'} this rule would have fired in the last 7 days</span>
              </p>
              <p className={s.muted}>
                {fired.length ? `${formatDuration(beyond)} past the threshold` : 'Never past the threshold long enough'}
                {brief > 0 && `, ${brief} shorter ${brief === 1 ? 'breach' : 'breaches'} ignored`}
              </p>
            </div>
            <PreviewChart
              samples={metric.samples}
              breaches={breaches}
              threshold={rule.threshold}
              direction={rule.direction}
              unit={metric.unit}
              step={metric.step}
              min={metric.min}
              max={metric.max}
              endsAt={endsAt}
              focus={focus}
              onThreshold={(threshold) => edit({ threshold })}
            />
            <ul className={s.legend}>
              <li><span className={s.keyFired} aria-hidden="true" /> Would fire</li>
              <li><span className={s.keyBrief} aria-hidden="true" /> Shorter than the window</li>
            </ul>
          </div>

          <AnimatePresence initial={false}>
            {(dirty || saving === 'success') && (
              <motion.div key="save" className={s.saveWrap} {...(reduced ? { exit: { opacity: 0, transition: transitions.instant } } : collapse)}>
                <div className={s.save}>
                  <p className={s.saveText}>
                    {saving === 'error' ? <span className={s.danger}>The rule was not saved. Your changes are still here.</span> : dirty ? `Unsaved. The saved rule fired ${savedCount} ${savedCount === 1 ? 'time' : 'times'}, this one ${fired.length}.` : 'Rule saved.'}
                  </p>
                  {dirty && <Button type="button" variant="ghost" size="sm" onClick={discard}>Discard</Button>}
                  <Button type="button" size="sm" status={saving} successLabel="Saved" errorLabel="Try again" disabled={!dirty && saving !== 'success'} onClick={save}>Save rule</Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className={s.settings}>
            <div className={s.group}>
              <h4 className={s.groupTitle}>Condition</h4>
              <Select label="Metric" value={rule.metricId} options={metrics.map((m) => ({ value: m.id, label: m.label }))} onValueChange={(id) => {
                const next = metrics.find((m) => m.id === id)
                if (!next) return
                // A new metric needs a threshold on its own scale: start just past most of its readings.
                const sorted = [...next.samples].sort((a, b) => a - b)
                const quantile = sorted[Math.floor(sorted.length * (rule.direction === 'above' ? 0.97 : 0.03))]
                edit({ metricId: id, threshold: id === current.metricId ? current.threshold : Number((Math.round(quantile / next.step) * next.step).toFixed(4)) })
              }} />
              <div className={s.pair}>
                <div className={s.field}>
                  <span className={s.label} aria-hidden="true">Fires when</span>
                  <SegmentedControl label="Fires when" value={rule.direction} onValueChange={(v) => edit({ direction: v as AlertRule['direction'] })} options={[{ value: 'above', label: 'Above' }, { value: 'below', label: 'Below' }]} />
                </div>
                <NumberField label={`Threshold, ${metric.unit}`} value={rule.threshold} min={metric.min} max={metric.max} step={metric.step} formatOptions={{ maximumFractionDigits: 2 }} onValueChange={(threshold) => edit({ threshold })} />
              </div>
              <div className={s.field}>
                <span className={s.label} aria-hidden="true">For at least</span>
                <SegmentedControl label="For at least" fullWidth value={String(rule.windowMinutes)} onValueChange={(v) => edit({ windowMinutes: Number(v) })} options={windows.map((w) => ({ value: String(w), label: formatDuration(w) }))} />
              </div>
              <div className={s.field}>
                <span className={s.label} aria-hidden="true">Severity</span>
                <SegmentedControl label="Severity" fullWidth value={rule.severity} onValueChange={(v) => edit({ severity: v as AlertSeverity })} options={severities} />
              </div>
            </div>

            <div className={s.group}>
              <h4 className={s.groupTitle}>Notify</h4>
              <ul className={s.channels}>
                {channels.map((c) => (
                  <li key={c.id}>
                    <Switch className={s.switch} label={c.name} description={c.target} labelPosition="start" checked={rule.channels.includes(c.id)} onCheckedChange={(on) => edit({ channels: on ? [...rule.channels, c.id] : rule.channels.filter((id) => id !== c.id) })} />
                  </li>
                ))}
              </ul>
              <h4 className={s.groupTitle}>On call</h4>
              <p className={s.muted}>{pages ? 'Paging reaches the primary first.' : 'Paging is off, so nobody is paged.'}</p>
              <ul className={cx(s.people, !pages && s.idle)}>
                {onCall.map((p) => (
                  <li key={p.name}>
                    <img className={s.face} src={v2Avatar(p.name)} alt="" />
                    <span className={s.person}>
                      <span>{p.name}</span>
                      <span className={s.muted}>{p.role}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className={s.group}>
            <h4 className={s.groupTitle}>Incident history</h4>
            {history.length === 0 ? (
              <p className={s.muted}>The saved rule has not fired in the last 7 days.</p>
            ) : (
              <ul className={s.history}>
                {history.slice(0, 5).map((b) => {
                  const n = savedMetric.samples.length
                  const ongoing = b.end === n
                  const key = `${current.id}:${b.start}`
                  const length = formatDuration((b.end - b.start) * STEP_MINUTES)
                  const when = formatTime(sampleTime(endsAt, b.start, n))
                  const show = () => setFocus({ start: b.start, end: b.end })
                  return (
                    <li key={b.start} onPointerEnter={show} onPointerLeave={() => setFocus(null)} onFocus={show} onBlur={() => setFocus(null)}>
                      <span className={cx(s.dot, ongoing ? s.dotFiring : s.dotPast)} aria-hidden="true" />
                      <span className={s.incident} tabIndex={0}>
                        <span className={s.incidentTitle}>{ongoing ? `Firing for ${length}` : `Resolved after ${length}`}</span>
                        <span className={s.muted}>{when}, peak {formatValue(b.peak, savedMetric.unit)}</span>
                      </span>
                      {ongoing && (acked.includes(key)
                        ? <span className={s.acked}>Acknowledged by you</span>
                        : <Button type="button" variant="secondary" size="sm" onClick={() => { setAcked((a) => [...a, key]); onAcknowledge?.(current) }}>Acknowledge</Button>)}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </motion.div>
      </div>
      </BlockState>
    </section>
  )
}

export default AlertRules
