'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Slider } from '../../inputs/slider/slider'
import { Switch } from '../../inputs/switch/switch'
import { InlineCounter } from '../../kit/kit'
import { ProviderMark, type ProviderMarkId } from './model-marks'
import styles from './usage-estimator.module.css'

/** A model with prices in US dollars per 1M tokens. */
export interface LlmModelPrice {
  id: string
  name: string
  provider: string
  /** A 16px mark. */
  mark?: ReactNode
  input: number
  output: number
  /** Price of cache reads. Without it cached tokens bill at the input price. */
  cachedInput?: number
}
export interface LlmUsage {
  inputTokens: number
  outputTokens: number
  requestsPerDay: number
  cached: boolean
}
export interface LlmUsagePreset {
  id: string
  label: string
  usage: LlmUsage
}

export const llmCostPresets: LlmUsagePreset[] = [
  { id: 'chat', label: 'Chat', usage: { inputTokens: 2000, outputTokens: 400, requestsPerDay: 10000, cached: false } },
  { id: 'rag', label: 'RAG', usage: { inputTokens: 16000, outputTokens: 500, requestsPerDay: 5000, cached: true } },
  { id: 'agent', label: 'Agent', usage: { inputTokens: 32000, outputTokens: 3000, requestsPerDay: 2000, cached: true } },
  { id: 'batch', label: 'Batch', usage: { inputTokens: 4000, outputTokens: 800, requestsPerDay: 50000, cached: false } },
]

const mark = (id: ProviderMarkId) => <ProviderMark id={id} />
/** Sample prices for illustration. */
export const llmCostSampleModels: LlmModelPrice[] = [
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', provider: 'Anthropic', mark: mark('anthropic'), input: 5, cachedInput: 0.5, output: 25 },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', provider: 'Anthropic', mark: mark('anthropic'), input: 3, cachedInput: 0.3, output: 15 },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', provider: 'Anthropic', mark: mark('anthropic'), input: 1, cachedInput: 0.1, output: 5 },
  { id: 'gpt-6-1-sol', name: 'GPT-6.1 Sol', provider: 'OpenAI', mark: mark('openai'), input: 2.5, cachedInput: 0.25, output: 20 },
  { id: 'gpt-6-luna', name: 'GPT-6 Luna', provider: 'OpenAI', mark: mark('openai'), input: 0.25, cachedInput: 0.025, output: 3 },
  { id: 'gemini-4-argon', name: 'Gemini 4 Argon', provider: 'Google', mark: mark('google'), input: 2.5, cachedInput: 0.25, output: 10.4 },
  { id: 'gemini-3-8-flash', name: 'Gemini 3.8 Flash', provider: 'Google', mark: mark('google'), input: 0.3, cachedInput: 0.049, output: 3 },
  { id: 'deepseek-v4-1-flash', name: 'DeepSeek V4.1 Flash', provider: 'DeepSeek', mark: mark('deepseek'), input: 0.17, cachedInput: 0.017, output: 1.25 },
]

/** Monthly cost of a workload, in dollars. `perRequest` is the cost of one call. */
export function computeLlmCost(model: LlmModelPrice, usage: LlmUsage, options: { cacheHitRate?: number; daysPerMonth?: number } = {}) {
  const { cacheHitRate = 0.6, daysPerMonth = 30 } = options
  const requests = usage.requestsPerDay * daysPerMonth
  const hit = usage.cached ? Math.min(1, Math.max(0, cacheHitRate)) : 0
  const inputTokens = requests * usage.inputTokens
  const input = ((inputTokens * (1 - hit)) / 1e6) * model.input
  const cachedInput = ((inputTokens * hit) / 1e6) * (model.cachedInput ?? model.input)
  const output = ((requests * usage.outputTokens) / 1e6) * model.output
  const total = input + cachedInput + output
  return { input, cachedInput, output, total, perRequest: requests ? total / requests : 0 }
}

const inputStops = [250, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 128000, 200000]
const outputStops = [100, 200, 400, 500, 800, 1000, 2000, 3000, 4000, 8000, 16000]
const requestStops = [100, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 500000, 1000000]
const nearest = (stops: number[], value: number) => stops.reduce((best, stop, i) => (Math.abs(stop - value) < Math.abs((stops[best] ?? 0) - value) ? i : best), 0)
const count = (n: number) => n.toLocaleString('en-US')
const price = (n: number) => `$${n.toFixed(n < 0.1 ? 3 : 2)}`
const same = (a: LlmUsage, b: LlmUsage) => a.inputTokens === b.inputTokens && a.outputTokens === b.outputTokens && a.requestsPerDay === b.requestsPerDay && a.cached === b.cached

export interface UsageEstimatorProps {
  /** Models to compare. An empty list shows the empty state. */
  models?: LlmModelPrice[]
  /** Controlled workload. Pair with onUsageChange. */
  usage?: LlmUsage
  /** Starting workload when uncontrolled. Defaults to the RAG preset. */
  defaultUsage?: LlmUsage
  /** Called on every slider step, preset and cache toggle with the whole workload. */
  onUsageChange?: (usage: LlmUsage) => void
  /** Controlled id of the selected model. */
  selected?: string
  /** Starting selection when uncontrolled. Defaults to the second model. */
  defaultSelected?: string
  /** Called when someone picks a row by pointer or keyboard. */
  onSelectedChange?: (id: string, model: LlmModelPrice) => void
  /** Workload shortcuts shown as a segmented control. Pass false to hide the row. */
  presets?: LlmUsagePreset[] | false
  /** Share of input tokens billed at the cached rate while Cached input is on, from 0 to 1. */
  cacheHitRate?: number
  /** Days in a billing month. */
  daysPerMonth?: number
  /** Shows placeholder rows and disables the controls while prices load. */
  loading?: boolean
  /** Shows "Prices did not load" with this reason in place of the list. */
  error?: string
  /** Adds a Try again button to the error state. */
  onRetry?: () => void
  /** Heading of the panel. */
  title?: string
  /** Line under the heading. Say where your prices come from and when they were checked. */
  description?: string
  /** Fine print at the bottom of the panel. */
  note?: string
  /** Class on the root section. */
  className?: string
}

/**
 * A pricing calculator for LLM workloads. Pick a workload or drag the sliders and the models re-rank by monthly cost: bars glide,
 * prices roll, rows move to their new rank. Picking a row selects that model for the total and the breakdown. Prices are samples.
 */
export function UsageEstimator({
  models = llmCostSampleModels,
  usage,
  defaultUsage,
  onUsageChange,
  selected,
  defaultSelected,
  onSelectedChange,
  presets = llmCostPresets,
  cacheHitRate = 0.6,
  daysPerMonth = 30,
  loading = false,
  error,
  onRetry,
  title = 'Estimated monthly cost',
  description = 'Sample prices · October 2026',
  note,
  className,
}: UsageEstimatorProps) {
  const reduced = useReducedMotion()
  const [innerUsage, setInnerUsage] = useState<LlmUsage>(defaultUsage ?? llmCostPresets[1]!.usage)
  const [innerSelected, setInnerSelected] = useState(defaultSelected ?? models[1]?.id ?? models[0]?.id ?? '')
  const list = useRef<HTMLDivElement>(null)
  const current = usage ?? innerUsage

  const ranked = useMemo(
    () => models.map((model) => ({ model, cost: computeLlmCost(model, current, { cacheHitRate, daysPerMonth }) })).sort((a, b) => a.cost.total - b.cost.total),
    [models, current, cacheHitRate, daysPerMonth],
  )
  const max = Math.max(...ranked.map((r) => r.cost.total), 1)
  const wanted = selected ?? innerSelected
  const active = ranked.find((r) => r.model.id === wanted) ?? ranked[0]
  const matched = presets === false ? undefined : presets.find((p) => same(p.usage, current))
  const hasList = !loading && !error && ranked.length > 0

  const update = (next: LlmUsage) => {
    if (usage === undefined) setInnerUsage(next)
    onUsageChange?.(next)
  }
  const pick = (id: string) => {
    const model = models.find((m) => m.id === id)
    if (!model) return
    if (selected === undefined) setInnerSelected(id)
    onSelectedChange?.(id, model)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!active) return
    const at = ranked.findIndex((r) => r.model.id === active.model.id)
    let next = at
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = Math.min(ranked.length - 1, at + 1)
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = Math.max(0, at - 1)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = ranked.length - 1
    else return
    event.preventDefault()
    const target = ranked[next]
    if (!target) return
    pick(target.model.id)
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(target.model.id)}"]`)?.focus())
  }
  const fade = { duration: reduced ? duration.instant : duration.standard, ease: easing.standard }
  const swap = { duration: reduced ? duration.instant : duration.fast, ease: easing.standard }
  const [status, setStatus] = useState('')
  const settle = useTimeout()
  const statusText = active && hasList ? `${active.model.name}: ${price(active.cost.total)} per month, rank ${ranked.findIndex((r) => r.model.id === active.model.id) + 1} of ${ranked.length}. Sample prices calculated in your browser.` : ''
  useEffect(() => {
    settle(() => setStatus(statusText), 450)
  }, [statusText, settle])

  return (
    <section className={[styles.card, className].filter(Boolean).join(' ')} aria-label={title} aria-busy={loading || undefined}>
      <header className={styles.head}>
        <div className={styles.titles}>
          <h3 className={styles.title}>{title}</h3>
          <p className={styles.muted}>{description}</p>
        </div>
        <div className={styles.total}>
          <span className={styles.big}>{active && !loading && !error ? <InlineCounter value={active.cost.total} prefix="$" label={`${price(active.cost.total)} per month`} /> : <span className={styles.dash}>$0</span>}</span>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p key={active?.model.id ?? 'none'} className={styles.muted} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={swap}>
              {active ? `${active.model.name} per month` : 'per month'}
            </motion.p>
          </AnimatePresence>
        </div>
      </header>

      <div className={styles.controls} inert={loading || undefined}>
        {presets !== false && (
          <div className={styles.presets}>
            <SegmentedControl
              label="Workload"
              value={matched?.id ?? 'custom'}
              onValueChange={(id) => {
                const preset = presets.find((p) => p.id === id)
                if (preset) update(preset.usage)
              }}
              options={[...presets.map((p) => ({ value: p.id, label: p.label })), { value: 'custom', label: 'Custom' }]}
            />
          </div>
        )}
        <div className={styles.sliders}>
          <Slider label="Input tokens" min={0} max={inputStops.length - 1} step={1} bubble={false} value={nearest(inputStops, current.inputTokens)} format={(i) => count(inputStops[i] ?? 0)} onValueChange={(i) => update({ ...current, inputTokens: inputStops[i] ?? current.inputTokens })} disabled={loading} />
          <Slider label="Output tokens" min={0} max={outputStops.length - 1} step={1} bubble={false} value={nearest(outputStops, current.outputTokens)} format={(i) => count(outputStops[i] ?? 0)} onValueChange={(i) => update({ ...current, outputTokens: outputStops[i] ?? current.outputTokens })} disabled={loading} />
          <Slider label="Requests per day" min={0} max={requestStops.length - 1} step={1} bubble={false} value={nearest(requestStops, current.requestsPerDay)} format={(i) => count(requestStops[i] ?? 0)} onValueChange={(i) => update({ ...current, requestsPerDay: requestStops[i] ?? current.requestsPerDay })} disabled={loading} />
        </div>
        <div className={styles.cache}>
          <Switch label="Cached input" checked={current.cached} onCheckedChange={(cached) => update({ ...current, cached })} disabled={loading} />
          <AnimatePresence initial={false}>
            {current.cached && (
              <motion.span key="rate" className={styles.muted} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
                {Math.round(cacheHitRate * 100)}% cache hits
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className={styles.listHead}>
        <span>Model</span>
        <span>Per month</span>
      </div>

      {loading && (
        <div className={styles.list} role="status" aria-label="Loading prices">
          {Array.from({ length: Math.max(1, Math.min(models.length || 8, 8)) }, (_, i) => (
            <div key={i} className={styles.row} data-skeleton="">
              <span className={styles.name}>
                <span className={styles.bone} />
                <span className={`${styles.bone} ${styles.boneWide}`} />
              </span>
              <span className={styles.track} />
              <span className={`${styles.bone} ${styles.boneEnd}`} />
            </div>
          ))}
        </div>
      )}
      {!loading && error && (
        <div className={styles.state} role="alert">
          <p className={styles.stateTitle}>Prices did not load</p>
          <p className={styles.muted}>{error}</p>
          {onRetry && (
            <button type="button" className={styles.retry} onClick={onRetry}>
              Try again
            </button>
          )}
        </div>
      )}
      {!loading && !error && ranked.length === 0 && (
        <div className={styles.state}>
          <p className={styles.stateTitle}>No models to compare</p>
          <p className={styles.muted}>Add a model with its prices per 1M tokens to see a monthly cost.</p>
        </div>
      )}
      {hasList && (
        <div ref={list} className={styles.list} role="radiogroup" aria-label="Models ranked by monthly cost, lowest first" onKeyDown={onKeyDown}>
          {ranked.map(({ model, cost }) => {
            const on = model.id === active?.model.id
            return (
              <motion.button
                key={model.id}
                layout={reduced ? false : 'position'}
                transition={transitions.layout}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={`${model.name}, ${price(cost.total)} per month`}
                data-id={model.id}
                tabIndex={on ? 0 : -1}
                className={styles.row}
                onClick={() => pick(model.id)}
              >
                <span className={styles.name}>
                  {model.mark ?? <ProviderMark id="openai" />}
                  <span className={styles.modelName}>{model.name}</span>
                </span>
                <span className={styles.track} aria-hidden="true">
                  <motion.span className={styles.bar} data-on={on || undefined} initial={false} animate={{ scaleX: cost.total / max }} transition={reduced ? transitions.instant : transitions.chart} />
                </span>
                <span className={styles.cost} aria-hidden="true">
                  <InlineCounter value={cost.total} prefix="$" label={`${price(cost.total)} per month`} />
                </span>
              </motion.button>
            )
          })}
        </div>
      )}

      {active && hasList && (
        <>
          <dl className={styles.breakdown}>
            {(
              [
                ['Input', active.cost.input, 0],
                ['Cached', active.cost.cachedInput, 0],
                ['Output', active.cost.output, 0],
                ['Per request', active.cost.perRequest, 3],
              ] as const
            ).map(([label, value, decimals]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <InlineCounter value={value} prefix="$" decimals={decimals} label={`${label} ${price(value)}`} />
                </dd>
              </div>
            ))}
          </dl>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p key={active.model.id} className={styles.muted} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={swap}>
              {active.model.name}: {price(active.model.input)} in, {price(active.model.cachedInput ?? active.model.input)} cached, {price(active.model.output)} out per 1M tokens.
            </motion.p>
          </AnimatePresence>
        </>
      )}
      <p className={styles.live} role="status" aria-live="polite">
        {status}
      </p>
      {note && <p className={styles.muted}>{note}</p>}
    </section>
  )
}

/** The calculator with the preview switch from the reference: Ready, Loading, Error and Empty. */
export function UsageEstimatorDemo(props: UsageEstimatorProps) {
  const [state, setState] = useState('ready')
  const later = useTimeout()
  return (
    <div className={styles.demo}>
      <UsageEstimator
        {...props}
        loading={state === 'loading'}
        error={state === 'error' ? 'The price service did not answer. Check your connection and try again.' : undefined}
        models={state === 'empty' ? [] : props.models}
        onRetry={() => {
          setState('loading')
          later(() => setState('ready'), 900)
        }}
      />
      <SegmentedControl
        label="State"
        value={state}
        onValueChange={setState}
        options={[
          { value: 'ready', label: 'Ready' },
          { value: 'loading', label: 'Loading' },
          { value: 'error', label: 'Error' },
          { value: 'empty', label: 'Empty' },
        ]}
      />
    </div>
  )
}
