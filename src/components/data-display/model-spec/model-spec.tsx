'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Brain, Check, FileText, Image as ImageIcon, Mic, Type, Video, Wrench, Copy } from 'lucide-react'
import { useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { fade } from '../../../design-system/motion/presets'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { InlineCounter } from '../../kit/kit'
import styles from './model-spec.module.css'

export type ModelSpecShape = 'burst' | 'bloom' | 'ring' | 'star' | 'slash'
export type ModelSpecModality = 'text' | 'image' | 'pdf' | 'audio' | 'video' | 'tools' | 'reasoning'
export interface ModelSpecModel {
  id: string
  name: string
  provider: string
  /** Custom mark. Without it a generic mark is drawn from `shape`. */
  mark?: ReactNode
  summary?: string
  modalities?: ModelSpecModality[]
  /** Token count. 1_000_000 reads as 1M. */
  contextWindow?: number
  maxOutput?: number
  /** ISO month such as "2026-03". Any other string is shown as is. */
  knowledgeCutoff?: string
  /** Dollars per million tokens. */
  pricing?: { input: number; output: number; cachedInput?: number }
  /** Benchmark id to score. */
  scores?: Record<string, number>
  /** Which generic mark to draw. */
  shape?: ModelSpecShape
  /** CSS color for the mark. */
  color?: string
}
export type Model = ModelSpecModel
export interface ModelSpecBenchmark {
  id: string
  name: string
  shortName?: string
  description?: string
  /** Full score. Default 100. */
  max?: number
  unit?: string
}
export type ModelSpecView = 'details' | 'compare'

const all: ModelSpecModality[] = ['text', 'image', 'pdf', 'audio', 'video', 'tools', 'reasoning']
export const sampleModels: Record<'opus' | 'sonnet' | 'gpt' | 'gemini' | 'grok', ModelSpecModel> = {
  opus: { id: 'claude-opus-5-5', name: 'Opus 5.5', provider: 'Anthropic', summary: 'Long-running agents and research.', modalities: ['text', 'image', 'pdf', 'tools', 'reasoning'], contextWindow: 1_000_000, maxOutput: 128_000, knowledgeCutoff: '2026-03', pricing: { input: 5, output: 25, cachedInput: 0.5 }, scores: { swe: 86.4, gpqa: 89.2, terminal: 68.3 }, shape: 'burst', color: 'color-mix(in oklab, var(--tone-amber) 45%, var(--tone-rose))' },
  sonnet: { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', provider: 'Anthropic', summary: 'Balanced for everyday coding and analysis.', modalities: ['text', 'image', 'pdf', 'tools', 'reasoning'], contextWindow: 1_000_000, maxOutput: 64_000, knowledgeCutoff: '2026-03', pricing: { input: 3, output: 15, cachedInput: 0.3 }, scores: { swe: 62.2, gpqa: 68.7, terminal: 32.7 }, shape: 'bloom', color: 'color-mix(in oklab, var(--tone-amber) 45%, var(--tone-rose))' },
  gpt: { id: 'gpt-6-1-sol', name: 'GPT 6.1 Sol', provider: 'OpenAI', summary: 'General purpose with strong tool use.', modalities: ['text', 'image', 'pdf', 'audio', 'tools', 'reasoning'], contextWindow: 400_000, maxOutput: 128_000, knowledgeCutoff: '2026-01', pricing: { input: 4, output: 20, cachedInput: 0.4 }, scores: { swe: 74, gpqa: 94, terminal: 44.7 }, shape: 'ring', color: 'var(--foreground)' },
  gemini: { id: 'gemini-4-argon', name: 'Gemini 4 Argon', provider: 'Google', summary: 'Very long context across every modality.', modalities: ['text', 'image', 'pdf', 'audio', 'video', 'tools', 'reasoning'], contextWindow: 2_000_000, maxOutput: 64_000, knowledgeCutoff: '2026-02', pricing: { input: 2.5, output: 15, cachedInput: 0.25 }, scores: { swe: 66.4, gpqa: 84.9, terminal: 28.5 }, shape: 'star', color: 'var(--tone-sky)' },
  grok: { id: 'grok-4-7', name: 'Grok 4.7', provider: 'xAI', summary: 'Fast reasoning with live search.', modalities: ['text', 'image', 'tools', 'reasoning'], contextWindow: 256_000, maxOutput: 32_000, knowledgeCutoff: '2025-12', pricing: { input: 3, output: 15, cachedInput: 0.75 }, scores: { swe: 56.7, gpqa: 79, terminal: 10.6 }, shape: 'slash', color: 'var(--text-secondary)' },
}
export const sampleBenchmarks: ModelSpecBenchmark[] = [
  { id: 'swe', name: 'SWE-bench Verified', shortName: 'SWE-bench', description: 'real GitHub issues resolved' },
  { id: 'gpqa', name: 'GPQA Diamond', shortName: 'GPQA', description: 'graduate level science questions' },
  { id: 'terminal', name: 'Terminal-Bench 2.0', shortName: 'Terminal-Bench', description: 'command line tasks completed' },
]

const stops = [1e6, 5e6, 10e6, 25e6, 50e6, 100e6, 250e6, 500e6, 1e9]
const tokenText = (n?: number) => {
  if (n === undefined) return 'Not listed'
  if (n >= 1e9) return `${n / 1e9}B`
  if (n >= 1e6) return `${Number((n / 1e6).toFixed(1))}M`
  if (n >= 1e3) return `${Number((n / 1e3).toFixed(1))}K`
  return String(n)
}
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const cutoffText = (v?: string) => {
  if (!v) return 'Not listed'
  const m = /^(\d{4})-(\d{2})$/.exec(v)
  return m ? `${months[Number(m[2]) - 1]} ${m[1]}` : v
}
const SPAN = 60

/* Dot matrix ------------------------------------------------------------- */
const N = 22
const smooth = (edge: number, width: number) => Math.min(1, Math.max(0, edge / width))
function weight(shape: ModelSpecShape, x: number, y: number) {
  const r = Math.hypot(x, y)
  const a = Math.atan2(y, x)
  if (shape === 'burst') return smooth(0.3 + 0.7 * Math.pow(Math.abs(Math.cos(a * 6)), 3) - r, 0.3)
  if (shape === 'bloom') return smooth(0.3 + 0.62 * Math.pow(Math.abs(Math.cos(a * 4)), 3) - r, 0.3)
  if (shape === 'ring') return smooth(0.2 - Math.abs(r - 0.6 + 0.16 * Math.cos(a * 3)), 0.1)
  if (shape === 'star') return smooth(1 - (Math.pow(Math.abs(x), 0.6) + Math.pow(Math.abs(y), 0.6)), 0.25)
  return Math.max(smooth(0.2 - Math.abs(r - 0.7), 0.1), smooth(0.13 - Math.abs(x + y), 0.08) * smooth(0.9 - r, 0.1))
}
const cache = new Map<ModelSpecShape, number[]>()
function weights(shape: ModelSpecShape) {
  const hit = cache.get(shape)
  if (hit) return hit
  const out: number[] = []
  for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1) out.push(weight(shape, ((i + 0.5) / N) * 2 - 1, ((j + 0.5) / N) * 2 - 1))
  cache.set(shape, out)
  return out
}

function DotMark({ shape, color, loading }: { shape: ModelSpecShape; color: string; loading: boolean }) {
  const w = useMemo(() => weights(loading ? 'ring' : shape), [shape, loading])
  return (
    <svg className={styles.dots} data-loading={loading || undefined} viewBox={`0 0 ${N * 5} ${N * 5}`} aria-hidden="true" style={{ color }}>
      {w.map((v, k) => {
        const i = k % N
        const j = Math.floor(k / N)
        const on = v > 0.08
        return (
          <circle
            key={k}
            className={styles.dot}
            cx={i * 5 + 2.5}
            cy={j * 5 + 2.5}
            r="2.1"
            style={{ transform: `scale(${on ? 0.25 + 0.75 * v : 0.3})`, opacity: on ? 1 : 0, ['--d' as string]: (i + j) / (N * 2) }}
          />
        )
      })}
    </svg>
  )
}

function MiniMark({ model, size = 16 }: { model: ModelSpecModel; size?: number }) {
  if (model.mark) return <span className={styles.mini} style={{ width: size, height: size }}>{model.mark}</span>
  const shape = model.shape ?? 'burst'
  return (
    <svg className={styles.mini} width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style={{ color: model.color ?? 'var(--foreground)' }}>
      {(shape === 'burst' || shape === 'bloom') && [0, 45, 90, 135].map((a) => <line key={a} x1="8" y1={shape === 'burst' ? 1.5 : 3} x2="8" y2={shape === 'burst' ? 14.5 : 13} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" transform={`rotate(${a} 8 8)`} />)}
      {shape === 'star' && <path d="M8 1.5c.6 3.6 2.9 5.9 6.5 6.5-3.6.6-5.9 2.9-6.5 6.5-.6-3.6-2.9-5.9-6.5-6.5C5.1 7.4 7.4 5.1 8 1.5z" fill="currentColor" />}
      {shape === 'ring' && <><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.4" /><circle cx="8" cy="8" r="2" fill="none" stroke="currentColor" strokeWidth="1.4" /></>}
      {shape === 'slash' && <><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M4 12 12 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></>}
    </svg>
  )
}

const modalityIcons: Record<ModelSpecModality, { label: string; icon: ReactNode }> = {
  text: { label: 'Text', icon: <Type size={16} aria-hidden="true" /> },
  image: { label: 'Image', icon: <ImageIcon size={16} aria-hidden="true" /> },
  pdf: { label: 'PDF', icon: <FileText size={16} aria-hidden="true" /> },
  audio: { label: 'Audio', icon: <Mic size={16} aria-hidden="true" /> },
  video: { label: 'Video', icon: <Video size={16} aria-hidden="true" /> },
  tools: { label: 'Tools', icon: <Wrench size={16} aria-hidden="true" /> },
  reasoning: { label: 'Reasoning', icon: <Brain size={16} aria-hidden="true" /> },
}

function useControlled<T>(value: T | undefined, initial: T, notify?: (v: T) => void) {
  const [inner, setInner] = useState(initial)
  const current = value ?? inner
  return [current, (next: T) => { if (value === undefined) setInner(next); notify?.(next) }] as const
}

export interface ModelSpecProps {
  /** The model the card describes. */
  model?: ModelSpecModel
  /** Other models, marked on every benchmark and pickable in the compare view. */
  rivals?: ModelSpecModel[]
  /** Benchmarks in order, one rail each. */
  benchmarks?: ModelSpecBenchmark[]
  /** Controlled view. */
  view?: ModelSpecView
  /** Starting view when uncontrolled. */
  defaultView?: ModelSpecView
  /** Called when the view changes. */
  onViewChange?: (view: ModelSpecView) => void
  /** Controlled id of the rival in the compare view. */
  compareWith?: string
  /** Starting rival when uncontrolled. */
  defaultCompareWith?: string
  /** Called when a rival is picked. */
  onCompareWithChange?: (id: string) => void
  /** Monthly token volume the estimator starts at. */
  defaultMonthlyTokens?: number
  /** Called with the new volume as the slider moves. */
  onMonthlyTokensChange?: (tokens: number) => void
  /** Share of the volume billed at the input price. */
  inputShare?: number
  /** ISO 4217 currency for prices. */
  currency?: string
  /** Labels prices and scores as sample data. */
  sample?: boolean
  /** Shows a skeleton and an idling disc. */
  loading?: boolean
  /** Replaces the body with an error message. */
  error?: string
  /** Adds a Retry button to the error state. */
  onRetry?: () => void
  /** Called after Copy model id writes the id. */
  onCopyId?: (id: string) => void
  /** Adds a primary select button to the footer. */
  onSelect?: (model: ModelSpecModel) => void
  /** Shows the select button as Selected. */
  selected?: boolean
  /** Label for the select button. */
  selectLabel?: string
  /** Class on the root element. */
  className?: string
}

/** A model details card: the mark morphs between models, figures roll, a slider estimates monthly cost, benchmarks sit on rails. */
export function ModelSpec({
  model = sampleModels.opus,
  rivals = [sampleModels.sonnet, sampleModels.gpt, sampleModels.gemini, sampleModels.grok],
  benchmarks = sampleBenchmarks,
  view: viewProp,
  defaultView = 'details',
  onViewChange,
  compareWith: compareProp,
  defaultCompareWith,
  onCompareWithChange,
  defaultMonthlyTokens = 100_000_000,
  onMonthlyTokensChange,
  inputShare = 0.75,
  currency = 'USD',
  sample = true,
  loading = false,
  error,
  onRetry,
  onCopyId,
  onSelect,
  selected = false,
  selectLabel = 'Use model',
  className,
}: ModelSpecProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const pool = rivals.filter((r) => r.id !== model.id)
  const [view, setView] = useControlled<ModelSpecView>(viewProp, defaultView, onViewChange)
  const [rivalId, setRivalId] = useControlled<string>(compareProp, defaultCompareWith ?? pool[0]?.id ?? '', onCompareWithChange)
  const rival = pool.find((r) => r.id === rivalId) ?? pool[0]
  const [stop, setStop] = useState(() => {
    const nearest = stops.reduce((best, s, i) => (Math.abs(s - defaultMonthlyTokens) < Math.abs(stops[best] - defaultMonthlyTokens) ? i : best), 0)
    return nearest
  })
  const [hover, setHover] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const symbol = new Intl.NumberFormat('en-US', { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? '$'
  const volume = stops[stop]
  const monthly = (m: ModelSpecModel) => (m.pricing ? (volume * (inputShare * m.pricing.input + (1 - inputShare) * m.pricing.output)) / 1e6 : undefined)
  const cost = monthly(model)
  const active = hover ? (pool.find((r) => r.id === hover) ?? model) : model
  const scored = benchmarks.filter((b) => model.scores?.[b.id] !== undefined)
  const comparing = view === 'compare' && !!rival
  const shape = model.shape ?? 'burst'
  const color = model.color ?? 'var(--foreground)'

  const copy = async () => {
    try {
      await navigator.clipboard?.writeText(model.id)
    } catch {
      /* clipboard may be unavailable; the id is still reported */
    }
    onCopyId?.(model.id)
    setCopied(true)
    later(() => setCopied(false), 1600)
  }

  const pick = (id: string) => {
    setRivalId(id)
    setView('compare')
  }

  const price = (v: number | undefined, digits = 2) => (v === undefined ? <span className={styles.unlisted}>Not listed</span> : <InlineCounter value={v} prefix={symbol} decimals={digits} />)

  if (error) {
    return (
      <article className={cx(styles.card, className)} aria-label={`${model.name} details`}>
        <Header model={model} shape={shape} color={color} loading={false} view={view} setView={setView} canCompare={false} uid={uid} />
        <div className={styles.error} role="alert">
          <p>{error}</p>
          {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Retry</Button>}
        </div>
      </article>
    )
  }

  return (
    <article className={cx(styles.card, className)} aria-label={`${model.name} details`} aria-busy={loading || undefined}>
      <Header model={model} shape={shape} color={color} loading={loading} view={view} setView={setView} canCompare={pool.length > 0 && !loading} uid={uid} />

      <div className={styles.layers}>
        <div className={styles.layer} data-hidden={comparing || undefined} inert={comparing || undefined} aria-hidden={comparing || undefined}>
          {loading ? (
            <div className={styles.skeleton} aria-hidden="true">
              <span /><span /><span />
            </div>
          ) : (
            <>
              <dl className={styles.facts}>
                {[
                  ['Context', tokenText(model.contextWindow)],
                  ['Max output', tokenText(model.maxOutput)],
                  ['Knowledge', cutoffText(model.knowledgeCutoff)],
                ].map(([k, v]) => (
                  <div key={k} className={styles.fact}>
                    <dt>{k}</dt>
                    <dd>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span key={`${model.id}-${v}`} className={styles.factValue} {...(reduced ? {} : fade)}>{v}</motion.span>
                      </AnimatePresence>
                    </dd>
                  </div>
                ))}
              </dl>

              <div className={styles.cost}>
                <p className={styles.bill}>
                  <span className={styles.billValue}>{cost === undefined ? <span className={styles.unlisted}>Not listed</span> : <InlineCounter value={Math.round(cost)} prefix={symbol} />}</span>
                  <span className={styles.per}>/mo</span>
                </p>
                <div className={styles.volume}>
                  <div className={styles.volumeHead}>
                    <label htmlFor={`${uid}-volume`}>Monthly volume</label>
                    <span className={styles.muted}>{tokenText(volume)} tokens</span>
                  </div>
                  <input
                    id={`${uid}-volume`}
                    className={styles.slider}
                    type="range"
                    min={0}
                    max={stops.length - 1}
                    step={1}
                    value={stop}
                    aria-valuetext={`${tokenText(volume)} tokens per month`}
                    style={{ ['--fill' as string]: `${(stop / (stops.length - 1)) * 100}%` }}
                    onChange={(e) => {
                      const next = Number(e.target.value)
                      setStop(next)
                      onMonthlyTokensChange?.(stops[next])
                    }}
                  />
                </div>
                <div className={styles.prices}>
                  <dl className={styles.priceList}>
                    <div><dt>Input</dt><dd>{price(model.pricing?.input)}</dd></div>
                    <div><dt>Output</dt><dd>{price(model.pricing?.output)}</dd></div>
                    {model.pricing?.cachedInput !== undefined && <div><dt>Cached</dt><dd>{price(model.pricing.cachedInput)}</dd></div>}
                  </dl>
                  <p className={styles.unit}>per 1M tokens</p>
                </div>
              </div>

              {scored.length > 0 && (
                <section className={styles.bench} aria-label="Benchmarks">
                  <div className={styles.benchHead}>
                    <h3>Benchmarks{sample && <span className={styles.muted}> Sample data</span>}</h3>
                    <span className={styles.activeName}>{active.name}</span>
                  </div>
                  {scored.map((b) => {
                    const entries = [model, ...pool].filter((m) => m.scores?.[b.id] !== undefined)
                    const best = Math.max(...entries.map((m) => m.scores?.[b.id] ?? 0))
                    const span = (b.max ?? 100) * (SPAN / 100)
                    const shown = active.scores?.[b.id]
                    return (
                      <div key={b.id} className={styles.rail} title={`${b.name}${b.description ? `: ${b.description}` : ''}`}>
                        <span className={styles.railLabel}>{b.shortName ?? b.name}</span>
                        <span className={styles.track}>
                          <span className={styles.line} aria-hidden="true" />
                          {[...entries].sort((x, y) => (x.id === model.id ? 1 : y.id === model.id ? -1 : 0)).map((m) => {
                            const s = m.scores?.[b.id] ?? 0
                            const p = Math.min(1, Math.max(0, 1 - (best - s) / span))
                            const own = m.id === model.id
                            const style = { ['--p' as string]: p } as CSSProperties
                            const inner = <MiniMark model={m} size={own ? 16 : 14} />
                            return own ? (
                              <span key={m.id} className={cx(styles.markWrap, styles.own)} style={style} data-ring="">{inner}<span className={styles.srOnly}>{m.name}: {s.toFixed(1)}</span></span>
                            ) : (
                              <button
                                key={m.id}
                                type="button"
                                className={styles.markWrap}
                                style={style}
                                data-ring={hover === m.id ? '' : undefined}
                                aria-label={`${m.name}: ${s.toFixed(1)} on ${b.shortName ?? b.name}. Compare`}
                                onPointerEnter={() => setHover(m.id)}
                                onPointerLeave={() => setHover(null)}
                                onFocus={() => setHover(m.id)}
                                onBlur={() => setHover(null)}
                                onClick={() => pick(m.id)}
                              >
                                {inner}
                              </button>
                            )
                          })}
                        </span>
                        <span className={styles.score}>{shown === undefined ? '\u2013' : <InlineCounter value={shown} decimals={1} />}</span>
                      </div>
                    )
                  })}
                </section>
              )}
            </>
          )}
        </div>

        <div className={styles.layer} data-hidden={!comparing || undefined} inert={!comparing || undefined} aria-hidden={!comparing || undefined}>
          {rival && (
            <Compare
              model={model}
              rival={rival}
              pool={pool}
              benchmarks={scored}
              onPick={setRivalId}
              symbol={symbol}
              monthly={monthly}
              sample={sample}
              uid={uid}
            />
          )}
        </div>
      </div>

      <footer className={styles.footer}>
        <code className={styles.id}>{model.id}</code>
        <span className={styles.footActions}>
          <Button variant="secondary" onClick={copy} aria-live="polite">
            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy model id'}
          </Button>
          {onSelect && (
            <Button aria-pressed={selected} onClick={() => onSelect(model)}>
              {selected ? <Check size={16} aria-hidden="true" /> : null}
              {selected ? 'Selected' : selectLabel}
            </Button>
          )}
        </span>
      </footer>
    </article>
  )
}

function Header({ model, shape, color, loading, view, setView, canCompare, uid }: { model: ModelSpecModel; shape: ModelSpecShape; color: string; loading: boolean; view: ModelSpecView; setView: (v: ModelSpecView) => void; canCompare: boolean; uid: string }) {
  const on = view === 'compare'
  const modalities = new Set(model.modalities ?? [])
  return (
    <header className={styles.header}>
      <div className={styles.markBox}>{model.mark ?? <DotMark shape={shape} color={color} loading={loading} />}</div>
      <div className={styles.titleBox}>
        <h2 className={styles.name}>{model.name}</h2>
        <p className={styles.sub}>
          <span className={styles.provider}>{model.provider}</span>
          {model.summary && <span className={styles.muted}> {model.summary}</span>}
        </p>
        <ul className={styles.modalities} aria-label="Modalities">
          {all.map((m) => (
            <li key={m} data-on={modalities.has(m) || undefined} title={`${modalityIcons[m].label}: ${modalities.has(m) ? 'supported' : 'not supported'}`}>
              {modalityIcons[m].icon}
              <span className={styles.srOnly}>{modalityIcons[m].label}: {modalities.has(m) ? 'supported' : 'not supported'}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className={styles.toggleBox}>
        <button type="button" id={`${uid}-compare`} role="switch" aria-checked={on} className={styles.switch} disabled={!canCompare && !on} onClick={() => setView(on ? 'details' : 'compare')}>
          <span className={styles.thumb} />
        </button>
        <label htmlFor={`${uid}-compare`} className={styles.toggleLabel}>Compare</label>
      </div>
    </header>
  )
}

function Compare({ model, rival, pool, benchmarks, onPick, symbol, monthly, sample, uid }: { model: ModelSpecModel; rival: ModelSpecModel; pool: ModelSpecModel[]; benchmarks: ModelSpecBenchmark[]; onPick: (id: string) => void; symbol: string; monthly: (m: ModelSpecModel) => number | undefined; sample: boolean; uid: string }) {
  type Row = { label: string; a?: number | string; b?: number | string; text: (v: number | string | undefined) => string; kind: 'size' | 'price' | 'score' | 'date' }
  const money = (v: number | string | undefined) => (typeof v === 'number' ? `${symbol}${v.toFixed(v < 100 && v % 1 ? 2 : 0)}` : 'Not listed')
  const rows: Row[] = [
    { label: 'Context', a: model.contextWindow, b: rival.contextWindow, text: (v) => tokenText(v as number | undefined), kind: 'size' },
    { label: 'Max output', a: model.maxOutput, b: rival.maxOutput, text: (v) => tokenText(v as number | undefined), kind: 'size' },
    { label: 'Knowledge', a: model.knowledgeCutoff, b: rival.knowledgeCutoff, text: (v) => cutoffText(v as string | undefined), kind: 'date' },
    { label: 'Input price', a: model.pricing?.input, b: rival.pricing?.input, text: money, kind: 'price' },
    { label: 'Output price', a: model.pricing?.output, b: rival.pricing?.output, text: money, kind: 'price' },
    { label: 'Monthly cost', a: monthly(model), b: monthly(rival), text: (v) => (typeof v === 'number' ? `${symbol}${Math.round(v).toLocaleString('en-US')}` : 'Not listed'), kind: 'price' },
    ...benchmarks.map((b): Row => ({ label: b.shortName ?? b.name, a: model.scores?.[b.id], b: rival.scores?.[b.id], text: (v) => (typeof v === 'number' ? v.toFixed(1) : 'Not listed'), kind: 'score' })),
  ]
  const verdict = (r: Row): { win: 'a' | 'b' | null; margin: string } => {
    if (r.kind === 'date') {
      if (typeof r.a !== 'string' || typeof r.b !== 'string' || r.a === r.b) return { win: null, margin: '' }
      return { win: r.a > r.b ? 'a' : 'b', margin: '' }
    }
    if (typeof r.a !== 'number' || typeof r.b !== 'number' || r.a === r.b) return { win: null, margin: '' }
    const lower = r.kind === 'price'
    const aWins = lower ? r.a < r.b : r.a > r.b
    const hi = Math.max(r.a, r.b)
    const lo = Math.min(r.a, r.b)
    if (r.kind === 'score') return { win: aWins ? 'a' : 'b', margin: `+${(hi - lo).toFixed(1)}` }
    if (r.kind === 'size') return { win: aWins ? 'a' : 'b', margin: hi / lo >= 2 ? `${Number((hi / lo).toFixed(1))}x` : `+${Math.round((hi / lo - 1) * 100)}%` }
    return { win: aWins ? 'a' : 'b', margin: `\u2212${Math.round((1 - lo / hi) * 100)}%` }
  }
  return (
    <div className={styles.compare}>
      <div className={styles.compareHead}>
        <label htmlFor={`${uid}-rival`} className={styles.muted}>Compare {model.name} with</label>
        <select id={`${uid}-rival`} className={styles.select} value={rival.id} onChange={(e) => onPick(e.target.value)}>
          {pool.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <table className={styles.table}>
        <caption className={styles.srOnly}>{model.name} compared with {rival.name}</caption>
        <thead>
          <tr><th scope="col"><span className={styles.srOnly}>Measure</span></th><th scope="col">{model.name}</th><th scope="col">{rival.name}</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const v = verdict(r)
            return (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                <td data-win={v.win === 'a' || undefined}>{r.text(r.a)}{v.win === 'a' && v.margin && <span className={styles.margin}>{v.margin}</span>}</td>
                <td data-win={v.win === 'b' || undefined}>{r.text(r.b)}{v.win === 'b' && v.margin && <span className={styles.margin}>{v.margin}</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {sample && <p className={cx(styles.muted, styles.sampleNote)}>Prices and scores are sample data.</p>}
    </div>
  )
}

const demoOrder = [
  { value: 'opus', label: 'Opus' },
  { value: 'sonnet', label: 'Sonnet' },
  { value: 'gpt', label: 'GPT' },
  { value: 'gemini', label: 'Gemini' },
] as const

/** The preview: the card with a switch between four models. */
export function ModelSpecDemo() {
  const [key, setKey] = useState<keyof typeof sampleModels>('opus')
  const model = sampleModels[key]
  const rivals = Object.values(sampleModels).filter((m) => m.id !== model.id)
  return (
    <div className={styles.demo}>
      <SegmentedControl label="Model" value={key} onValueChange={(v) => setKey(v as keyof typeof sampleModels)} options={demoOrder.map((o) => ({ value: o.value, label: o.label }))} />
      <ModelSpec model={model} rivals={rivals} />
    </div>
  )
}
