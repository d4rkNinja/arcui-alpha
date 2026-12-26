'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Copy, Hexagon, LoaderCircle, OctagonAlert, Square } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { duration } from '../../../design-system/tokens/tokens'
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
  /** The model that answered. */
  model?: { name: string; id?: string }
  /** Where the response is. */
  status?: StreamStatus
  /** Token counts and timings. */
  usage?: StreamUsage
  /** USD per million tokens. Enables the rate and cost columns. */
  pricing?: StreamPricing
  /** Speed readings in tokens per second, oldest first, for the sparkline. */
  speedSamples?: number[]
  /** Reason shown when status is error. */
  error?: string
  /** Shows Retry in the error row. */
  onRetry?: () => void
  /** card is a bordered strip. inline is one quiet line under a message. */
  variant?: 'card' | 'inline'
  /** Opens the breakdown on first render. */
  defaultExpanded?: boolean
  /** Called when Details is pressed. */
  onExpandedChange?: (expanded: boolean) => void
  /** Footnote under the breakdown. */
  note?: ReactNode
  /** Class on the root element. */
  className?: string
}

const sampleUsage: StreamUsage = { inputTokens: 3948, cachedTokens: 2560, outputTokens: 318, reasoningTokens: 224, ttftMs: 690, durationMs: 3600 }
const samplePricing: StreamPricing = { input: 2.5, cachedInput: 0.25, output: 12 }
const rand = seeded(7)
const sampleSpeeds = Array.from({ length: 24 }, (_, i) => 92 + Math.round(rand() * 14) + Math.min(i, 8))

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

function Spark({ data }: { data: number[] }) {
  const reduced = useReducedMotion()
  const w = 52
  const h = 18
  const pts = data.length > 1 ? data : [0, 0]
  const lo = Math.min(...pts)
  const hi = Math.max(...pts)
  const span = hi - lo || 1
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * (w - 3) + 1, h - 3 - ((v - lo) / span) * (h - 6)] as const)
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const last = xy[xy.length - 1]
  return (
    <svg className={styles.spark} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <motion.path d={d} fill="none" stroke="var(--link-accent)" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: duration.considered * 2 }} />
      <circle cx={last[0]} cy={last[1]} r="1.6" fill="var(--link-accent)" />
    </svg>
  )
}

function StatusChip({ status, usage }: { status: StreamStatus; usage: StreamUsage }) {
  const reduced = useReducedMotion()
  const end = usage.durationMs ?? 0
  const label = status === 'waiting' ? 'Waiting' : status === 'streaming' ? 'Streaming' : status === 'done' ? `Done in ${seconds(end)}` : status === 'stopped' ? `Stopped at ${seconds(end)}` : status === 'error' ? 'Failed' : 'Idle'
  const icon =
    status === 'done' ? (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><motion.path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: duration.considered }} /></svg>
    ) : status === 'stopped' ? <Square size={11} aria-hidden="true" /> : status === 'error' ? <OctagonAlert size={13} aria-hidden="true" /> : status === 'idle' ? null : <LoaderCircle size={13} className={styles.spin} aria-hidden="true" />
  return (
    <span className={cx(styles.chip, styles[status])}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={label} className={styles.chipInner} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: duration.fast }}>
          {icon}
          {label}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** A live stats strip for one LLM response: first token, speed, output tokens and cost, opening into a latency and token breakdown. Sample data. */
export function StreamMetrics({
  model = { name: 'GPT-6.1 Sol', id: 'gpt-6-1-sol' },
  status = 'done',
  usage = sampleUsage,
  pricing = samplePricing,
  speedSamples = sampleSpeeds,
  error,
  onRetry,
  variant = 'card',
  defaultExpanded = false,
  onExpandedChange,
  note = 'Simulated usage and rates',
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
  const summary = status === 'done' ? `${model.name} done in ${seconds(end ?? 0)}, ${out} output tokens at ${Math.round(speed)} tokens per second, ${usd(cost)}` : status === 'stopped' ? `${model.name} stopped at ${seconds(end ?? 0)}` : status === 'error' ? `${model.name} failed${error ? `: ${error}` : ''}` : ''

  const stats: { label: string; value: ReactNode }[] = [
    { label: 'First token', value: ttft === undefined ? <span className={styles.muted}>{live ? 'Waiting' : 'None'}</span> : <Glide value={ttft} format={(n) => `${Math.round(n)}ms`} /> },
    {
      label: 'Speed',
      value: (
        <span className={styles.speed}>
          <span><Glide value={speed} format={(n) => String(Math.round(n))} /> <span className={styles.unit}>tok/s</span></span>
          <Spark data={speedSamples} />
        </span>
      ),
    },
    { label: 'Output tokens', value: <Glide value={out} format={(n) => nf.format(Math.round(n))} /> },
    { label: 'Cost', value: <Glide value={cost} format={usd} /> },
  ]

  const details = (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={panelId} className={styles.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
          <div className={styles.details}>
            {gen > 0 && ttft !== undefined && (
              <>
                <div className={styles.bar} aria-hidden="true">
                  <span className={styles.barFirst} style={{ flexGrow: ttft }} />
                  <span className={styles.barGen} style={{ flexGrow: gen }} />
                </div>
                <p className={styles.legend}>
                  <span><i className={styles.dotFirst} />First token <b>{Math.round(ttft)}ms</b></span>
                  <span><i className={styles.dotGen} />Generation <b>{seconds(gen)}</b></span>
                  <span>Total <b>{seconds(ttft + gen)}</b></span>
                </p>
              </>
            )}
            <table className={styles.table}>
              <caption className={styles.sr}>Token usage and cost</caption>
              <thead>
                <tr><th scope="col">Type</th><th scope="col" className={styles.r}>Tokens</th>{showRate && <th scope="col" className={cx(styles.r, styles.rate)}>Rate</th>}{costs && <th scope="col" className={styles.r}>Cost</th>}</tr>
              </thead>
              <tbody>
                {[
                  ['Input', fresh, pricing?.input, costs?.input],
                  ['Cached input', cached, pricing?.cachedInput ?? pricing?.input, costs?.cached],
                  ['Output', out, pricing?.output, costs?.output],
                  ['Reasoning', reasoning, pricing?.output, costs?.reasoning],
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
                <tr><th scope="row">Total</th><td className={styles.r}>{nf.format(total)}</td>{showRate && <td className={styles.rate} />}{costs && <td className={styles.r}>{usd(cost)}</td>}</tr>
              </tfoot>
            </table>
            <div className={styles.foot}>
              <span className={styles.muted}>{note}</span>
              <button type="button" className={styles.icon} onClick={copy} aria-label={copied ? 'Copied stats' : 'Copy stats as JSON'}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  if (variant === 'inline') {
    return (
      <div className={cx(styles.inlineRoot, className)} role="group" aria-label={`${model.name} stats`}>
        <p className={styles.inline}>
          {ttft !== undefined && <span>{Math.round(ttft)}ms to first token</span>}
          <span>{Math.round(speed)} tok/s</span>
          <span>{nf.format(out)} tokens</span>
          <span>{usd(cost)}</span>
          <button type="button" className={styles.link} aria-expanded={open} aria-controls={panelId} onClick={toggle}>Details</button>
        </p>
        <span role="status" className={styles.sr}>{summary}</span>
        {details}
      </div>
    )
  }

  return (
    <section className={cx(styles.root, className)} role="group" aria-label={`${model.name} stats`}>
      <header className={styles.head}>
        <Hexagon size={16} aria-hidden="true" className={styles.mark} />
        <span className={styles.name}>{model.name}</span>
        <StatusChip status={status} usage={usage} />
        <button type="button" className={styles.details_btn} aria-expanded={open} aria-controls={panelId} aria-label={open ? 'Hide details' : 'Show details'} onClick={toggle}>
          <span className={styles.detailsText}>Details</span>
          <ChevronDown size={15} aria-hidden="true" className={cx(styles.chev, open && styles.chevOpen)} />
        </button>
      </header>
      <dl className={styles.stats}>
        {stats.map((s) => (
          <div key={s.label} className={styles.cell}>
            <dt>{s.label}</dt>
            <dd>{s.value}</dd>
          </div>
        ))}
      </dl>
      <AnimatePresence initial={false}>
        {status === 'error' && (
          <motion.div className={styles.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
            <div className={styles.errorRow}>
              <span>{error ?? 'The request failed.'}</span>
              {onRetry && <button type="button" className={styles.link} onClick={onRetry}>Retry</button>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <span role="status" className={styles.sr}>{summary}</span>
      {details}
    </section>
  )
}

/** Preview with a Replay button that simulates a stream: waits, counts up, settles. */
export function StreamMetricsDemo() {
  const reduced = useReducedMotion()
  const [run, setRun] = useState<{ status: StreamStatus; out: number; ms: number; speeds: number[] } | null>(null)
  const noise = useRef(seeded(11))
  const target = sampleUsage.outputTokens ?? 318
  const ttft = sampleUsage.ttftMs ?? 690
  const total = sampleUsage.durationMs ?? 3600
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
    <div className={styles.demo}>
      <StreamMetrics status={live ? live.status : 'done'} usage={usage} speedSamples={live ? live.speeds : sampleSpeeds} />
      <button type="button" className={styles.replay} onClick={replay}>Replay stream</button>
    </div>
  )
}
