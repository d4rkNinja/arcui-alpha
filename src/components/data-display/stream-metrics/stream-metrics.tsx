'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Copy, LoaderCircle, OctagonAlert, RotateCcw, Sparkles, Square } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx, seeded } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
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
  /** Speed readings in tokens per second, oldest first, drawn over the writing part of the timeline. */
  speedSamples?: number[]
  /** Reason shown when status is error. */
  error?: string
  /** Shows Retry in the error row. */
  onRetry?: () => void
  /** card shows the four figures and a response timeline. inline is one quiet line under a message. */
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
const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`
const usd = (n: number) => `$${n.toFixed(4)}`

/** Glide a number toward its target. Reduced motion snaps. */
function useGlide(target: number) {
  const reduced = useReducedMotion()
  const [value, setValue] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    if (reduced) return
    // A count that drops is a new reply, so it starts over at once instead of counting down.
    const start = Math.min(from.current, target)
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
  return reduced || target < value ? target : value
}

function Glide({ value, format }: { value: number; format: (n: number) => string }) {
  return <span className={styles.num}>{format(useGlide(value))}</span>
}

/**
 * The reply as one time axis: the wait before the first token, then the writing speed as an area. Hover it, or focus it and use
 * the arrow keys, to read a single speed sample.
 */
function Timeline({ samples, wait, total, live }: { samples: number[]; wait: number | undefined; total: number; live: boolean }) {
  const reduced = useReducedMotion()
  const [at, setAt] = useState<number | null>(null)
  const share = wait === undefined ? 1 : total > 0 ? Math.min(1, wait / total) : 0
  const writing = wait !== undefined && samples.length > 1
  const hi = Math.max(1, ...samples) * 1.08
  const lo = Math.min(...samples, hi) * 0.8
  const y = (v: number) => 40 - ((v - lo) / (hi - lo || 1)) * 36
  const line = samples.map((v, i) => `${i ? 'L' : 'M'}${((i / (samples.length - 1)) * 100).toFixed(2)} ${y(v).toFixed(2)}`).join(' ')
  const index = at === null || !writing ? null : Math.min(at, samples.length - 1)
  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    setAt(Math.max(0, Math.min(samples.length - 1, Math.round(((event.clientX - box.left) / box.width) * (samples.length - 1)))))
  }
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const now = index ?? samples.length - 1
    const next = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: samples.length - 1 }[event.key]
    if (event.key === 'Escape') setAt(null)
    if (next === undefined) return
    event.preventDefault()
    setAt(Math.max(0, Math.min(samples.length - 1, next)))
  }
  const position = index === null ? 0 : (index / (samples.length - 1)) * 100

  return (
    <div className={styles.timeline}>
      <div className={styles.plot}>
        <div className={styles.waiting_} style={{ width: `${share * 100}%` }} data-live={(live && wait === undefined) || undefined} />
        {writing && (
          <div
            className={styles.writing}
            tabIndex={0}
            role="slider"
            aria-label="Writing speed over the reply"
            aria-valuemin={1}
            aria-valuemax={samples.length}
            aria-valuenow={(index ?? samples.length - 1) + 1}
            aria-valuetext={`${Math.round(samples[index ?? samples.length - 1])} tokens per second`}
            onPointerMove={pick}
            onPointerDown={pick}
            onPointerLeave={() => setAt(null)}
            onFocus={() => setAt(samples.length - 1)}
            onBlur={() => setAt(null)}
            onKeyDown={onKey}
          >
            <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
              <motion.g initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
                <path className={styles.area} d={`${line} L100 40 L0 40 Z`} />
                <path className={styles.line} d={line} vectorEffect="non-scaling-stroke" />
              </motion.g>
            </svg>
            {index !== null && (
              <>
                <span className={styles.cross} style={{ left: `${position}%` }} aria-hidden="true">
                  <span className={styles.dot} style={{ top: `${(y(samples[index]) / 40) * 100}%` }} />
                </span>
                <span className={styles.tip} style={{ left: `${position}%`, translate: `-${position}% 0` }} aria-hidden="true">
                  {Math.round(samples[index])} tok/s
                </span>
              </>
            )}
          </div>
        )}
      </div>
      <div className={styles.axis}>
        <span><i data-tone="wait" />Wait {wait === undefined ? '' : <b>{Math.round(wait)} ms</b>}</span>
        <span><i data-tone="write" />Writing <b>{wait === undefined ? '' : seconds(Math.max(0, total - wait))}</b></span>
        <span className={styles.total}>Total <b>{seconds(total)}</b></span>
      </div>
    </div>
  )
}

function StatusChip({ status, usage }: { status: StreamStatus; usage: StreamUsage }) {
  const reduced = useReducedMotion()
  const end = usage.durationMs ?? 0
  const label = status === 'waiting' ? 'Waiting' : status === 'streaming' ? 'Streaming' : status === 'done' ? `Done in ${seconds(end)}` : status === 'stopped' ? `Stopped at ${seconds(end)}` : status === 'error' ? 'Failed' : 'Idle'
  const icon =
    status === 'done' ? (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><motion.path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: duration.considered, ease: easing.enter }} /></svg>
    ) : status === 'stopped' ? <Square size={iconSize.xs} aria-hidden="true" /> : status === 'error' ? <OctagonAlert size={iconSize.sm} aria-hidden="true" /> : status === 'idle' ? null : <LoaderCircle size={iconSize.sm} className={styles.spin} aria-hidden="true" />
  return (
    <span className={cx(styles.chip, styles[status])}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={label} className={styles.chipInner} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.instant } }} transition={{ duration: duration.instant, ease: easing.standard }}>
          {icon}
          {label}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/**
 * A readout for one streamed model reply: time to first token, speed, output tokens and cost, then the reply drawn on one time axis
 * with the writing speed, and a cost breakdown that opens underneath. The inline variant is one quiet line under a message. Sample data.
 */
export function StreamMetrics({
  model = { name: 'Atlas 2 Mini', id: 'atlas-2-mini' },
  status = 'done',
  usage = sampleUsage,
  pricing = samplePricing,
  speedSamples = sampleSpeeds,
  error,
  onRetry,
  variant = 'card',
  defaultExpanded = false,
  onExpandedChange,
  note = 'Sample usage and rates. Nothing was billed.',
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
  const whole = Math.max(end ?? 0, ttft ?? 0)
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
  const summary = status === 'done' ? `${model.name} finished in ${seconds(end ?? 0)}: ${out} output tokens at ${Math.round(speed)} tokens per second, ${usd(cost)}` : status === 'stopped' ? `${model.name} was stopped at ${seconds(end ?? 0)}` : status === 'error' ? `${model.name} failed${error ? `: ${error}` : ''}` : ''

  const stats: { label: string; value: ReactNode; unit?: string }[] = [
    { label: 'First token', value: ttft === undefined ? '–' : <Glide value={ttft} format={(n) => nf.format(Math.round(n))} />, unit: ttft === undefined ? undefined : 'ms' },
    { label: 'Speed', value: ttft === undefined && live ? '–' : <Glide value={speed} format={(n) => String(Math.round(n))} />, unit: 'tok/s' },
    { label: 'Output tokens', value: <Glide value={out} format={(n) => nf.format(Math.round(n))} /> },
    { label: 'Cost', value: <Glide value={cost} format={usd} /> },
  ]

  const rows = [
    { name: 'Input', tokens: fresh, rate: pricing?.input, cost: costs?.input, tone: 'input' },
    { name: 'Cached input', tokens: cached, rate: pricing?.cachedInput ?? pricing?.input, cost: costs?.cached, tone: 'cached' },
    { name: 'Output', tokens: out, rate: pricing?.output, cost: costs?.output, tone: 'output' },
    { name: 'Reasoning', tokens: reasoning, rate: pricing?.output, cost: costs?.reasoning, tone: 'reasoning' },
  ]
  const share = (row: (typeof rows)[number]) => (costs && cost > 0 ? (row.cost ?? 0) / cost : total > 0 ? row.tokens / total : 0)

  const details = (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={panelId} className={styles.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
          <div className={styles.details}>
            <div className={styles.split} aria-hidden="true">
              {rows.map((row) => (
                <span key={row.name} data-tone={row.tone} style={{ flexGrow: share(row) }} />
              ))}
            </div>
            <table className={styles.table}>
              <caption className={styles.sr}>Token usage and cost</caption>
              <thead>
                <tr><th scope="col">Type</th><th scope="col" className={styles.r}>Tokens</th>{showRate && <th scope="col" className={cx(styles.r, styles.rate)}>Rate per 1M</th>}{costs && <th scope="col" className={styles.r}>Cost</th>}</tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.name}>
                    <th scope="row"><i data-tone={row.tone} aria-hidden="true" />{row.name}</th>
                    <td className={styles.r}>{nf.format(row.tokens)}</td>
                    {showRate && <td className={cx(styles.r, styles.rate, styles.muted)}>${Number(row.rate).toFixed(2)}</td>}
                    {costs && <td className={styles.r}>{usd(Number(row.cost))}</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><th scope="row">Total</th><td className={styles.r}>{nf.format(total)}</td>{showRate && <td className={styles.rate} />}{costs && <td className={styles.r}>{usd(cost)}</td>}</tr>
              </tfoot>
            </table>
            <div className={styles.foot}>
              <span className={styles.muted}>{note}</span>
              <Button variant="ghost" size="sm" onClick={copy}>
                {copied ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}
                {copied ? 'Copied' : 'Copy JSON'}
              </Button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  const disclosure = (
    <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={toggle}>
      <span>{open ? 'Hide breakdown' : 'Show breakdown'}</span>
      <ChevronDown size={iconSize.md} aria-hidden="true" className={cx(styles.chev, open && styles.chevOpen)} />
    </button>
  )

  if (variant === 'inline') {
    return (
      <div className={cx(styles.inlineRoot, className)} role="group" aria-label={`${model.name} stats`}>
        <p className={styles.inline}>
          {ttft !== undefined && <span>{Math.round(ttft)} ms to first token</span>}
          <span>{Math.round(speed)} tok/s</span>
          <span>{nf.format(out)} output tokens</span>
          <span>{usd(cost)}</span>
        </p>
        {disclosure}
        <span role="status" className={styles.sr}>{summary}</span>
        {details}
      </div>
    )
  }

  return (
    <section className={cx(styles.root, className)} role="group" aria-label={`${model.name} stats`}>
      <header className={styles.head}>
        <span className={styles.mark} aria-hidden="true"><Sparkles size={iconSize.md} /></span>
        <h3 className={styles.name}>{model.name}</h3>
        <StatusChip status={status} usage={usage} />
      </header>
      <dl className={styles.stats}>
        {stats.map((stat) => (
          <div key={stat.label} className={styles.stat}>
            <dt>{stat.label}</dt>
            <dd>
              {stat.value}
              {stat.unit && <span className={styles.unit}>{stat.unit}</span>}
            </dd>
          </div>
        ))}
      </dl>
      <Timeline samples={speedSamples} wait={ttft} total={whole} live={live} />
      <AnimatePresence initial={false}>
        {status === 'error' && (
          <motion.div className={styles.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
            <div className={styles.errorRow} role="alert">
              <span>{error ?? 'The reply did not come through.'}</span>
              {onRetry && (
                <Button variant="secondary" size="sm" onClick={onRetry}>
                  <RotateCcw size={iconSize.sm} aria-hidden="true" />
                  Retry
                </Button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <span role="status" className={styles.sr}>{summary}</span>
      {disclosure}
      {details}
    </section>
  )
}

/** The readout with one button that plays a reply being streamed: it waits, counts up, then settles. */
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
  const usage: StreamUsage = run ? { ...sampleUsage, outputTokens: run.out, reasoningTokens: run.status === 'done' ? sampleUsage.reasoningTokens : 0, ttftMs: run.ms >= ttft ? ttft : undefined, durationMs: run.status === 'done' ? total : run.ms } : sampleUsage
  return (
    <div className={styles.demo}>
      <StreamMetrics status={run ? run.status : 'done'} usage={usage} speedSamples={run ? run.speeds : sampleSpeeds} />
      <Button variant="secondary" onClick={replay}>Replay stream</Button>
    </div>
  )
}
