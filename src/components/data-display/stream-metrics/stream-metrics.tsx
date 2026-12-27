'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Copy, LoaderCircle, OctagonAlert, Square, Stethoscope } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx, seeded } from '../../../utilities/cx'
import styles from './stream-metrics.module.css'

export type StreamStatus = 'idle' | 'waiting' | 'streaming' | 'done' | 'stopped' | 'error'

export type StreamUsage = {
  /** Input tokens, cached tokens included. */
  inputTokens?: number
  /** Input tokens served from the prompt cache. */
  cachedTokens?: number
  /** Output tokens so far. */
  outputTokens?: number
  /** Reasoning tokens, billed at the output rate. */
  reasoningTokens?: number
  /** Milliseconds until the first token. */
  ttftMs?: number
  /** Total milliseconds from request to last token. */
  durationMs?: number
  /** Overrides the derived speed. */
  tokensPerSecond?: number
  /** Overrides the derived cost. */
  costUsd?: number
}

export type StreamPricing = {
  /** USD per million input tokens. */
  input: number
  /** USD per million cached input tokens. Defaults to the input rate. */
  cachedInput?: number
  /** USD per million output tokens. */
  output: number
}

export type StreamMetricsProps = {
  /** The model that wrote the reply. */
  model?: { name: string; id?: string }
  /** Where the reply is. */
  status?: StreamStatus
  /** Token counts and timings. */
  usage?: StreamUsage
  /** USD per million tokens. Adds the rate and cost columns to the breakdown. */
  pricing?: StreamPricing
  /** Speed readings in tokens per second, oldest first, drawn as the speed trace. */
  speedSamples?: number[]
  /** Reason shown when status is error. */
  error?: string
  /** Shows Retry in the error row. */
  onRetry?: () => void
  /** card is a two column ledger with a speed trace. inline is one quiet line under a message. */
  variant?: 'card' | 'inline'
  /** Opens the breakdown on first render. */
  defaultExpanded?: boolean
  /** Called when the breakdown is opened or closed. */
  onExpandedChange?: (expanded: boolean) => void
  /** Footnote under the breakdown. */
  note?: ReactNode
  /** Class on the root element. */
  className?: string
}

const sampleUsage: StreamUsage = { inputTokens: 5210, cachedTokens: 3840, outputTokens: 412, reasoningTokens: 180, ttftMs: 820, durationMs: 4300 }
const samplePricing: StreamPricing = { input: 3, cachedInput: 0.3, output: 15 }
const rand = seeded(7)
const sampleSpeeds = Array.from({ length: 24 }, (_, i) => 88 + Math.round(rand() * 16) + Math.min(i, 9))

const nf = new Intl.NumberFormat('en-US')
const seconds = (ms: number) => `${(ms / 1000).toFixed(2)}s`
const usd = (n: number) => `$${n.toFixed(4)}`

/** Glide a number toward its target. Reduced motion snaps. */
function useGlide(target: number) {
  const reduced = useReducedMotion()
  const [value, setValue] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    if (reduced) return
    const start = from.current
    const ms = duration.standard * 1000
    let t0 = 0
    let raf = 0
    const tick = (t: number) => {
      if (!t0) t0 = t
      const p = Math.min(1, (t - t0) / ms)
      const next = start + (target - start) * (1 - (1 - p) ** 3)
      from.current = next
      setValue(next)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, reduced])
  return reduced ? target : value
}

function Glide({ value, format }: { value: number; format: (n: number) => string }) {
  return <span className={styles.num}>{format(useGlide(value))}</span>
}

/** The speed trace: a line over a hairline grid, with the latest reading marked. */
function Trace({ data }: { data: number[] }) {
  const reduced = useReducedMotion()
  const w = 200
  const h = 60
  const pts = data.length > 1 ? data : [0, 0]
  const lo = Math.min(...pts)
  const hi = Math.max(...pts)
  const span = hi - lo || 1
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * (w - 6) + 3, h - 6 - ((v - lo) / span) * (h - 12)] as const)
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const last = xy[xy.length - 1]
  return (
    <svg className={styles.trace} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={`M0 ${h / 4} H${w} M0 ${h / 2} H${w} M0 ${(h * 3) / 4} H${w}`} className={styles.grid} />
      <motion.path d={d} fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: duration.considered, ease: easing.enter }} />
      <circle cx={last[0]} cy={last[1]} r="2.5" fill="var(--accent)" />
    </svg>
  )
}

function StatusChip({ status, usage }: { status: StreamStatus; usage: StreamUsage }) {
  const reduced = useReducedMotion()
  const end = usage.durationMs ?? 0
  const label = status === 'waiting' ? 'Waiting' : status === 'streaming' ? 'Writing' : status === 'done' ? `Done in ${seconds(end)}` : status === 'stopped' ? `Stopped at ${seconds(end)}` : status === 'error' ? 'Failed' : 'Idle'
  const icon =
    status === 'done' ? (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><motion.path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: duration.considered, ease: easing.enter }} /></svg>
    ) : status === 'stopped' ? <Square size={iconSize.xs} aria-hidden="true" /> : status === 'error' ? <OctagonAlert size={iconSize.sm} aria-hidden="true" /> : status === 'idle' ? null : <LoaderCircle size={iconSize.sm} className={styles.spin} aria-hidden="true" />
  return (
    <span className={cx(styles.chip, styles[status])}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={label} className={styles.chipInner} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: duration.fast, ease: easing.standard }}>
          {icon}
          {label}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/**
 * A readout for one reply the centre's assistant wrote, such as a discharge summary draft. The card is a two column ledger: the wait,
 * the speed, the tokens written and the cost on the left, a speed trace on the right, and a breakdown that opens along the bottom.
 * The inline variant is one quiet line. Sample data.
 */
export function StreamMetrics({
  model = { name: 'Heron 3 Medium', id: 'heron-3-medium' },
  status = 'done',
  usage = sampleUsage,
  pricing = samplePricing,
  speedSamples = sampleSpeeds,
  error,
  onRetry,
  variant = 'card',
  defaultExpanded = false,
  onExpandedChange,
  note = 'Sample figures from a drafted discharge summary. Nothing was billed.',
  className,
}: StreamMetricsProps) {
  const reduced = useReducedMotion()
  const [open, setOpen] = useState(defaultExpanded)
  const [copied, setCopied] = useState(false)
  const later = useTimeout()
  const panelId = useId()
  const live = status === 'waiting' || status === 'streaming'
  const out = usage.outputTokens ?? 0
  const reasoning = usage.reasoningTokens ?? 0
  const input = usage.inputTokens ?? 0
  const cached = Math.min(usage.cachedTokens ?? 0, input)
  const fresh = input - cached
  const ttft = usage.ttftMs
  const end = usage.durationMs
  const speed = usage.tokensPerSecond ?? (ttft !== undefined && end && end > ttft ? out / ((end - ttft) / 1000) : speedSamples[speedSamples.length - 1] ?? 0)
  const peak = speedSamples.length ? Math.max(...speedSamples) : 0
  const costs = pricing
    ? {
        input: (fresh * pricing.input) / 1e6,
        cached: (cached * (pricing.cachedInput ?? pricing.input)) / 1e6,
        output: (out * pricing.output) / 1e6,
        reasoning: (reasoning * pricing.output) / 1e6,
      }
    : null
  const cost = usage.costUsd ?? (costs ? costs.input + costs.cached + costs.output + costs.reasoning : 0)
  const total = fresh + cached + out + reasoning
  const gen = ttft !== undefined && end ? Math.max(0, end - ttft) : 0
  const whole = (ttft ?? 0) + gen
  const showRate = Boolean(pricing) && usage.costUsd === undefined
  const toggle = () => {
    const next = !open
    setOpen(next)
    onExpandedChange?.(next)
  }
  const copy = () => {
    const json = JSON.stringify({ model: model.id ?? model.name, status, usage, cost }, null, 2)
    void navigator.clipboard?.writeText(json).catch(() => undefined)
    setCopied(true)
    later(() => setCopied(false), 1600)
  }
  const summary = status === 'done' ? `${model.name} finished in ${seconds(end ?? 0)}: ${out} tokens written at ${Math.round(speed)} tokens per second, ${usd(cost)}` : status === 'stopped' ? `${model.name} was stopped at ${seconds(end ?? 0)}` : status === 'error' ? `${model.name} failed${error ? `: ${error}` : ''}` : ''
  const toggleLabel = open ? 'Hide breakdown' : 'Show breakdown'

  const stats: { label: string; value: ReactNode }[] = [
    { label: 'Wait', value: ttft === undefined ? <span className={styles.muted}>{live ? 'Waiting' : 'None'}</span> : <Glide value={ttft} format={(n) => `${Math.round(n)}ms`} /> },
    { label: 'Speed', value: <span><Glide value={speed} format={(n) => String(Math.round(n))} /> <span className={styles.unit}>tok/s</span></span> },
    { label: 'Tokens written', value: <Glide value={out} format={(n) => nf.format(Math.round(n))} /> },
    { label: 'Cost', value: <Glide value={cost} format={usd} /> },
  ]

  const lane = (label: string, from: number, length: number, value: string, tone: 'wait' | 'write') => (
    <div className={styles.lane}>
      <span className={styles.laneLabel}>{label}</span>
      <span className={styles.laneTrack} aria-hidden="true">
        <motion.span className={styles.laneFill} data-tone={tone} style={{ marginInlineStart: `${(from / whole) * 100}%`, width: `${Math.max(1, (length / whole) * 100)}%` }} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={reduced ? transitions.instant : transitions.chart} />
      </span>
      <b className={styles.laneValue}>{value}</b>
    </div>
  )

  const details = (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={panelId} className={styles.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
          <div className={styles.details}>
            {gen > 0 && ttft !== undefined && (
              <div className={styles.timeline} role="group" aria-label="Where the time went">
                {lane('Wait', 0, ttft, `${Math.round(ttft)}ms`, 'wait')}
                {lane('Writing', ttft, gen, seconds(gen), 'write')}
                <p className={styles.lapse}>Whole reply <b>{seconds(whole)}</b></p>
              </div>
            )}
            <table className={styles.table}>
              <caption className={styles.sr}>Tokens and cost by kind</caption>
              <thead>
                <tr><th scope="col">Kind</th><th scope="col" className={styles.r}>Tokens</th>{showRate && <th scope="col" className={cx(styles.r, styles.rate)}>Rate</th>}{costs && <th scope="col" className={styles.r}>Cost</th>}</tr>
              </thead>
              <tbody>
                {[
                  ['New input', fresh, pricing?.input, costs?.input],
                  ['Reused input', cached, pricing?.cachedInput ?? pricing?.input, costs?.cached],
                  ['Written', out, pricing?.output, costs?.output],
                  ['Thinking', reasoning, pricing?.output, costs?.reasoning],
                ].map(([name, tokens, rate, c]) => (
                  <tr key={String(name)}>
                    <th scope="row">{name}</th>
                    <td className={styles.r}>{nf.format(Number(tokens))}</td>
                    {showRate && <td className={cx(styles.r, styles.rate, styles.muted)}>${Number(rate).toFixed(2)}/M</td>}
                    {costs && <td className={styles.r}>{usd(Number(c))}</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><th scope="row">All</th><td className={styles.r}>{nf.format(total)}</td>{showRate && <td className={styles.rate} />}{costs && <td className={styles.r}>{usd(cost)}</td>}</tr>
              </tfoot>
            </table>
            <div className={styles.foot}>
              <span className={styles.muted}>{note}</span>
              <button type="button" className={styles.icon} onClick={copy} aria-label={copied ? 'Copied stats' : 'Copy stats as JSON'}>
                {copied ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  if (variant === 'inline') {
    return (
      <div className={cx(styles.inlineRoot, className)} role="group" aria-label={`${model.name} stats`} data-house="">
        <p className={styles.inline}>
          {ttft !== undefined && <span>{Math.round(ttft)}ms wait</span>}
          <span>{Math.round(speed)} tok/s</span>
          <span>{nf.format(out)} tokens written</span>
          <span>{usd(cost)}</span>
          <button type="button" className={styles.link} aria-expanded={open} aria-controls={panelId} onClick={toggle}>{toggleLabel}</button>
        </p>
        <span role="status" className={styles.sr}>{summary}</span>
        {details}
      </div>
    )
  }

  return (
    <section className={cx(styles.root, className)} role="group" aria-label={`${model.name} stats`} data-house="">
      <header className={styles.head}>
        <Stethoscope size={iconSize.md} aria-hidden="true" className={styles.mark} />
        <span className={styles.name}>{model.name}</span>
        <StatusChip status={status} usage={usage} />
      </header>
      <div className={styles.ledger}>
        <dl className={styles.stats}>
          {stats.map((s) => (
            <div key={s.label} className={styles.line}>
              <dt>{s.label}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>
        <figure className={styles.traceBox}>
          <figcaption className={styles.traceCaption}>
            <span>Speed while writing</span>
            <span className={styles.muted}>peak {Math.round(peak)} tok/s</span>
          </figcaption>
          <Trace data={speedSamples} />
        </figure>
      </div>
      <AnimatePresence initial={false}>
        {status === 'error' && (
          <motion.div className={styles.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
            <div className={styles.errorRow}>
              <span>{error ?? 'The reply did not come through.'}</span>
              {onRetry && <button type="button" className={styles.link} onClick={onRetry}>Retry</button>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <span role="status" className={styles.sr}>{summary}</span>
      {details}
      <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={panelId} onClick={toggle}>
        <span>{toggleLabel}</span>
        <ChevronDown size={iconSize.md} aria-hidden="true" className={cx(styles.chev, open && styles.chevOpen)} />
      </button>
    </section>
  )
}

/** The readout with a Replay stream button that plays a reply being written: it waits, counts up, then settles. */
export function StreamMetricsDemo() {
  const reduced = useReducedMotion()
  const [run, setRun] = useState<{ status: StreamStatus; out: number; ms: number; speeds: number[] } | null>(null)
  const noise = useRef(seeded(11))
  const target = sampleUsage.outputTokens ?? 412
  const ttft = sampleUsage.ttftMs ?? 820
  const total = sampleUsage.durationMs ?? 4300
  useInterval(() => {
    setRun((r) => {
      if (!r) return r
      const ms = r.ms + 80
      if (ms < ttft) return { ...r, ms }
      if (r.out >= target) return { status: 'done', out: target, ms: total, speeds: r.speeds }
      const step = Math.round(7 + noise.current() * 4)
      const out = Math.min(target, r.out + step)
      const speeds = [...r.speeds, Math.round((step / 0.08) * 0.28 + (r.speeds[r.speeds.length - 1] ?? 100) * 0.72)].slice(-48)
      return { status: 'streaming', out, ms, speeds }
    })
  }, run && run.status !== 'done' ? 80 : null)
  const replay = () => setRun(reduced ? null : { status: 'waiting', out: 0, ms: 0, speeds: [100] })
  const live = run
  const usage: StreamUsage = live ? { ...sampleUsage, outputTokens: live.out, reasoningTokens: live.status === 'done' ? sampleUsage.reasoningTokens : 0, ttftMs: live.ms >= ttft ? ttft : undefined, durationMs: live.status === 'done' ? total : live.ms } : sampleUsage
  return (
    <div className={styles.demo} data-house="">
      <StreamMetrics status={live ? live.status : 'done'} usage={usage} speedSamples={live ? live.speeds : sampleSpeeds} />
      <button type="button" className={styles.replay} onClick={replay}>Replay stream</button>
    </div>
  )
}
