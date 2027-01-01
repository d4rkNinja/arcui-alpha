'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { ElasticIndicator, GlideHighlight } from '../../../design-system/motion/indicator'
import { Button } from '../../actions/button/button'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Slider } from '../../inputs/slider/slider'
import { Switch } from '../../inputs/switch/switch'
import { InlineCounter } from '../../kit/kit'
import { ProviderMark, type ProviderMarkId } from './model-marks'
import styles from './usage-estimator.module.css'

/** A language model to compare, with prices in US dollars per 1M tokens. */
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

/** Four common workloads. */
export const llmCostPresets: LlmUsagePreset[] = [
  { id: 'chat', label: 'Support chat', usage: { inputTokens: 1200, outputTokens: 350, requestsPerDay: 800, cached: false } },
  { id: 'search', label: 'Docs search', usage: { inputTokens: 12000, outputTokens: 450, requestsPerDay: 3000, cached: true } },
  { id: 'agent', label: 'Coding agent', usage: { inputTokens: 24000, outputTokens: 2500, requestsPerDay: 300, cached: true } },
  { id: 'batch', label: 'Nightly batch', usage: { inputTokens: 3000, outputTokens: 700, requestsPerDay: 40000, cached: false } },
]

const mark = (id: ProviderMarkId) => <ProviderMark id={id} />
/** Sample rates for illustration. The makers and models are invented. */
export const llmCostSampleModels: LlmModelPrice[] = [
  { id: 'atlas-large', name: 'Atlas Large', provider: 'Northwind AI', mark: mark('northwind'), input: 5.5, cachedInput: 0.55, output: 27 },
  { id: 'atlas-medium', name: 'Atlas Medium', provider: 'Northwind AI', mark: mark('northwind'), input: 2.8, cachedInput: 0.28, output: 13 },
  { id: 'atlas-mini', name: 'Atlas Mini', provider: 'Northwind AI', mark: mark('northwind'), input: 0.7, cachedInput: 0.07, output: 3.6 },
  { id: 'corvus-2', name: 'Corvus 2', provider: 'Corvus Labs', mark: mark('corvus'), input: 2, cachedInput: 0.2, output: 8.4 },
  { id: 'corvus-2-mini', name: 'Corvus 2 Mini', provider: 'Corvus Labs', mark: mark('corvus'), input: 0.18, cachedInput: 0.018, output: 1.4 },
  { id: 'pico-flash', name: 'Pico Flash', provider: 'Pico Systems', mark: mark('pico'), input: 0.3, cachedInput: 0.04, output: 2.2 },
  { id: 'pico-nano', name: 'Pico Nano', provider: 'Pico Systems', mark: mark('pico'), input: 0.08, cachedInput: 0.008, output: 0.5 },
  { id: 'summit-pro', name: 'Summit Pro', provider: 'Summit Compute', mark: mark('summit'), input: 3.6, cachedInput: 0.36, output: 16 },
]

/** Monthly cost of a workload, in dollars. `perRequest` is the cost of one call. */
export function computeLlmCost(model: LlmModelPrice, usage: LlmUsage, options: { cacheHitRate?: number; daysPerMonth?: number } = {}) {
  const { cacheHitRate = 0.45, daysPerMonth = 30 } = options
  const requests = usage.requestsPerDay * daysPerMonth
  const hit = usage.cached ? Math.min(1, Math.max(0, cacheHitRate)) : 0
  const inputTokens = requests * usage.inputTokens
  const input = ((inputTokens * (1 - hit)) / 1e6) * model.input
  const cachedInput = ((inputTokens * hit) / 1e6) * (model.cachedInput ?? model.input)
  const output = ((requests * usage.outputTokens) / 1e6) * model.output
  const total = input + cachedInput + output
  return { input, cachedInput, output, total, perRequest: requests ? total / requests : 0 }
}

const inputStops = [250, 500, 1200, 2000, 3000, 6000, 12000, 24000, 48000, 96000, 200000]
const outputStops = [100, 200, 350, 450, 700, 1000, 2000, 2500, 4000, 8000, 16000]
const requestStops = [100, 300, 800, 1500, 3000, 6000, 12000, 40000, 100000, 500000, 1000000]
const nearest = (stops: number[], value: number) => stops.reduce((best, stop, i) => (Math.abs(stop - value) < Math.abs((stops[best] ?? 0) - value) ? i : best), 0)
const count = (n: number) => n.toLocaleString('en-US')
const price = (n: number) => `$${n.toFixed(n < 0.1 ? 3 : 2)}`
const same = (a: LlmUsage, b: LlmUsage) => a.inputTokens === b.inputTokens && a.outputTokens === b.outputTokens && a.requestsPerDay === b.requestsPerDay && a.cached === b.cached

export interface UsageEstimatorProps {
  /** Models to compare. An empty list shows the empty state. */
  models?: LlmModelPrice[]
  /** Controlled workload. Pair with onUsageChange. */
  usage?: LlmUsage
  /** Starting workload when uncontrolled. Defaults to the second preset. */
  defaultUsage?: LlmUsage
  /** Called on every slider step, preset and cache toggle with the whole workload. */
  onUsageChange?: (usage: LlmUsage) => void
  /** Controlled id of the selected model. */
  selected?: string
  /** Starting selection when uncontrolled. Defaults to the second model. */
  defaultSelected?: string
  /** Called when someone picks a row by pointer or keyboard. */
  onSelectedChange?: (id: string, model: LlmModelPrice) => void
  /** Workload shortcuts shown as chips under the sliders. Pass false to hide them. */
  presets?: LlmUsagePreset[] | false
  /** Share of input tokens billed at the cached rate while Reuse stored prompt is on, from 0 to 1. */
  cacheHitRate?: number
  /** Days in a billing month. */
  daysPerMonth?: number
  /** Shows placeholder rows and disables the controls while rates load. */
  loading?: boolean
  /** Shows "Prices did not load" with this reason in place of the list. */
  error?: string
  /** Adds a Try again button to the error state. */
  onRetry?: () => void
  /** Heading of the panel. */
  title?: string
  /** Line beside the heading. Say where your rates come from and when they were checked. */
  description?: string
  /** Fine print at the bottom of the panel. */
  note?: string
  /** Class on the root section. */
  className?: string
}

/**
 * A monthly cost estimate for a language model workload. The selected model's total leads with its split into input, cached input and
 * output. Set the workload beside the ranked list: bars glide, prices roll and rows move to their new rank. Rates are samples.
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
  cacheHitRate = 0.45,
  daysPerMonth = 30,
  loading = false,
  error,
  onRetry,
  title = 'Model cost estimate',
  description = 'Sample rates, worked out in your browser',
  note,
  className,
}: UsageEstimatorProps) {
  const reduced = useReducedMotion()
  const [innerUsage, setInnerUsage] = useState<LlmUsage>(defaultUsage ?? llmCostPresets[1]!.usage)
  const [innerSelected, setInnerSelected] = useState(defaultSelected ?? models[1]?.id ?? models[0]?.id ?? '')
  const list = useRef<HTMLDivElement>(null)
  const groupName = useId()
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
  const statusText = active && hasList ? `${active.model.name}: ${price(active.cost.total)} per month, rank ${ranked.findIndex((r) => r.model.id === active.model.id) + 1} of ${ranked.length}. Sample rates worked out in your browser.` : ''
  useEffect(() => {
    settle(() => setStatus(statusText), 450)
  }, [statusText, settle])

  const figures = active
    ? ([
        ['Input', active.cost.input, 0, 'fresh'],
        ['Cached input', active.cost.cachedInput, 0, 'reused'],
        ['Output', active.cost.output, 0, 'reply'],
        ['Per request', active.cost.perRequest, 3, ''],
      ] as const)
    : []

  const chosen = matched?.id ?? 'custom'

  return (
    <section className={cx(styles.card, className)} aria-label={title} aria-busy={loading || undefined}>
      <header className={styles.head}>
        <div className={styles.titles}>
          <h3 className={styles.title}>{title}</h3>
          <p className={styles.muted}>{description}</p>
        </div>
        <div className={styles.total}>
          {/* A total is only shown when one exists: a $0 while rates load or fail would read as a real answer. */}
          <span className={styles.big} data-none={(!loading && !hasList) || undefined}>
            {active && hasList ? <InlineCounter value={active.cost.total} prefix="$" label={`${price(active.cost.total)} per month`} /> : loading ? <><span className={cx(styles.bone, styles.boneTotal)} aria-hidden="true" /><span className={styles.srOnly}>Loading estimate</span></> : <span className={styles.dash}>No estimate</span>}
          </span>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p key={active?.model.id ?? 'none'} className={styles.muted} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={swap}>
              {active && hasList ? `per month on ${active.model.name}` : 'per month'}
            </motion.p>
          </AnimatePresence>
        </div>
      </header>

      {/* The breakdown keeps its place while loading, so the workload controls do not jump when rates arrive. */}
      {(loading || (active && hasList)) && (
        <dl className={styles.figures}>
          {loading
            ? (['Input', 'Cached input', 'Output', 'Per request'] as const).map((label) => (
                <div key={label} className={styles.figure}>
                  <dt>{label}</dt>
                  <dd><span className={cx(styles.bone, styles.boneFigure)} aria-hidden="true" /></dd>
                </div>
              ))
            : figures.map(([label, value, decimals, part]) => (
                <div key={label} className={styles.figure}>
                  <dt>{part && <i data-part={part} aria-hidden="true" />}{label}</dt>
                  <dd>
                    <InlineCounter value={value} prefix="$" decimals={decimals} label={`${label} ${price(value)}`} />
                  </dd>
                </div>
              ))}
        </dl>
      )}

      <div className={styles.body}>
        <div className={styles.inputs} inert={loading || undefined}>
          <h4 className={styles.srOnly}>Workload</h4>
          {presets !== false && (
            <fieldset className={styles.profiles}>
              <legend className={styles.srOnly}>Start from a workload</legend>
              <div className={styles.chips}>
                <ElasticIndicator selector="[data-checked]" className={styles.pill} />
                {[...presets.map((p) => ({ id: p.id, label: p.label, usage: p.usage as LlmUsage | undefined })), { id: 'custom', label: 'Custom', usage: undefined }].map((p) => (
                  <label key={p.id} className={styles.chip} data-checked={chosen === p.id || undefined}>
                    <input
                      type="radio"
                      name={groupName}
                      className={styles.radio}
                      checked={chosen === p.id}
                      disabled={loading}
                      onChange={() => {
                        if (p.usage) update(p.usage)
                      }}
                    />
                    <span>{p.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <Slider label="Requests per day" min={0} max={requestStops.length - 1} step={1} bubble={false} value={nearest(requestStops, current.requestsPerDay)} format={(i) => count(requestStops[i] ?? 0)} onValueChange={(i) => update({ ...current, requestsPerDay: requestStops[i] ?? current.requestsPerDay })} disabled={loading} />
          <Slider label="Input tokens" min={0} max={inputStops.length - 1} step={1} bubble={false} value={nearest(inputStops, current.inputTokens)} format={(i) => count(inputStops[i] ?? 0)} onValueChange={(i) => update({ ...current, inputTokens: inputStops[i] ?? current.inputTokens })} disabled={loading} />
          <Slider label="Output tokens" min={0} max={outputStops.length - 1} step={1} bubble={false} value={nearest(outputStops, current.outputTokens)} format={(i) => count(outputStops[i] ?? 0)} onValueChange={(i) => update({ ...current, outputTokens: outputStops[i] ?? current.outputTokens })} disabled={loading} />
          <div className={styles.cache}>
            <Switch label="Prompt caching" checked={current.cached} onCheckedChange={(cached) => update({ ...current, cached })} disabled={loading} />
            <AnimatePresence initial={false}>
              {current.cached && (
                <motion.span key="rate" className={styles.muted} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
                  {Math.round(cacheHitRate * 100)}% of input cached
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          {active && hasList && (
            <p className={styles.rates}>
              {active.model.provider} charges {price(active.model.input)} input, {price(active.model.cachedInput ?? active.model.input)} cached and {price(active.model.output)} output per 1M tokens.
            </p>
          )}
        </div>

        <div className={styles.compare}>
          <div className={styles.listHead} aria-hidden="true">
            <span>Model, cheapest first</span>
            <span>Per month</span>
          </div>

          {loading && (
            <div className={styles.list} role="status" aria-label="Loading rates">
              {Array.from({ length: Math.max(1, Math.min(models.length || 8, 8)) }, (_, i) => (
                <div key={i} className={styles.row} data-skeleton="">
                  <span className={cx(styles.bone, styles.boneWide)} />
                  <span className={cx(styles.bone, styles.boneEnd)} />
                  <span className={styles.track} />
                </div>
              ))}
            </div>
          )}
          {!loading && error && (
            <div className={styles.state} role="alert">
              <p className={styles.stateTitle}>Prices did not load</p>
              <p className={styles.muted}>{error}</p>
              {onRetry && (
                <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
                  Try again
                </Button>
              )}
            </div>
          )}
          {!loading && !error && ranked.length === 0 && (
            <div className={styles.state}>
              <p className={styles.stateTitle}>No models to compare</p>
              <p className={styles.muted}>Add a model with its rate per 1M tokens and the comparison fills in.</p>
            </div>
          )}
          {hasList && (
            <div className={styles.listBox}>
              <GlideHighlight hover="[role=radio]" className={styles.highlight} />
              <div ref={list} className={styles.list} role="radiogroup" aria-label="Models by monthly cost, cheapest first" onKeyDown={onKeyDown}>
                {ranked.map(({ model, cost }, index) => {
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
                        <span className={styles.rank} aria-hidden="true">{index + 1}</span>
                        {model.mark ?? <ProviderMark id="northwind" />}
                        <span className={styles.modelName}>{model.name}</span>
                      </span>
                      <span className={styles.cost} aria-hidden="true">
                        <InlineCounter value={cost.total} prefix="$" label={`${price(cost.total)} per month`} />
                      </span>
                      <span className={styles.track} aria-hidden="true">
                        <motion.span className={styles.split} initial={false} animate={{ scaleX: cost.total / max }} transition={reduced ? transitions.instant : transitions.chart}>
                          <span className={styles.part} data-part="fresh" style={{ flexGrow: cost.input }} />
                          <span className={styles.part} data-part="reused" style={{ flexGrow: cost.cachedInput }} />
                          <span className={styles.part} data-part="reply" style={{ flexGrow: cost.output }} />
                        </motion.span>
                      </span>
                    </motion.button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">
        {status}
      </p>
      {note && <p className={cx(styles.muted, styles.note)}>{note}</p>}
    </section>
  )
}

/** The planner with a state switch beside it, so you can see the Ready, Loading, Error and Empty views. */
export function UsageEstimatorDemo(props: UsageEstimatorProps) {
  const [state, setState] = useState('ready')
  const later = useTimeout()
  return (
    <div className={styles.demo}>
      <UsageEstimator
        {...props}
        loading={state === 'loading'}
        error={state === 'error' ? 'The rate service did not answer. Check the connection and try again.' : undefined}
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
