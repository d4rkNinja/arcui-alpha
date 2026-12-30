'use client'
import { Select } from '../../inputs/select/select'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Brain, Check, FileText, Image as ImageIcon, Mic, Type, Video, Wrench, Copy } from 'lucide-react'
import { useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { fade, transitions } from '../../../design-system/motion/presets'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { InlineCounter } from '../../kit/kit'
import { miniGlyphs } from './model-spec-art'
import styles from './model-spec.module.css'

export type ModelSpecShape = 'burst' | 'bloom' | 'ring' | 'star' | 'slash'
export type ModelSpecModality = 'text' | 'image' | 'pdf' | 'audio' | 'video' | 'tools' | 'reasoning'
export interface ModelSpecModel {
  id: string
  name: string
  provider: string
  /** Custom mark. Without it a tile mosaic is drawn from `shape`. */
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
  /** Which pictured mark to draw. */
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
export const sampleModels: Record<'atlas' | 'mini' | 'meridian' | 'nova' | 'swift', ModelSpecModel> = {
  atlas: { id: 'atlas-3', name: 'Atlas 3', provider: 'Northwind', summary: 'Long running agents and code changes.', modalities: ['text', 'image', 'pdf', 'tools', 'reasoning'], contextWindow: 750_000, maxOutput: 96_000, knowledgeCutoff: '2026-08', pricing: { input: 3.6, output: 18.5, cachedInput: 0.45 }, scores: { code: 86.3, reasoning: 91.1, tools: 68.9 }, shape: 'burst', color: 'var(--tone-teal)' },
  mini: { id: 'atlas-3-mini', name: 'Atlas 3 Mini', provider: 'Northwind', summary: 'Quick, low cost answers for chat.', modalities: ['text', 'image', 'tools'], contextWindow: 500_000, maxOutput: 48_000, knowledgeCutoff: '2026-08', pricing: { input: 1.4, output: 7.5, cachedInput: 0.17 }, scores: { code: 77.8, reasoning: 79.5, tools: 52.4 }, shape: 'bloom', color: 'var(--tone-sky)' },
  meridian: { id: 'meridian-6', name: 'Meridian 6', provider: 'Fernhill', summary: 'Careful work across text and speech.', modalities: ['text', 'image', 'pdf', 'audio', 'tools', 'reasoning'], contextWindow: 320_000, maxOutput: 80_000, knowledgeCutoff: '2026-01', pricing: { input: 4.8, output: 24, cachedInput: 0.6 }, scores: { code: 88.7, reasoning: 84.2, tools: 61 }, shape: 'ring', color: 'var(--tone-amber)' },
  nova: { id: 'nova-pro-3', name: 'Nova Pro 3', provider: 'Cobalt Labs', summary: 'Very long documents, audio and video.', modalities: ['text', 'image', 'pdf', 'audio', 'video', 'tools'], contextWindow: 1_500_000, maxOutput: 40_000, knowledgeCutoff: '2026-03', pricing: { input: 2.1, output: 11.5, cachedInput: 0.21 }, scores: { code: 80.1, reasoning: 83.6, tools: 57.2 }, shape: 'star', color: 'var(--tone-violet)' },
  swift: { id: 'swift-1-7', name: 'Swift 1.7', provider: 'Juniper', summary: 'Fast replies for interactive tools.', modalities: ['text', 'tools', 'reasoning'], contextWindow: 128_000, maxOutput: 24_000, knowledgeCutoff: '2025-11', pricing: { input: 2.9, output: 12.4, cachedInput: 0.5 }, scores: { code: 66.9, reasoning: 72.3, tools: 41.8 }, shape: 'slash', color: 'var(--tone-rose)' },
}
export const sampleBenchmarks: ModelSpecBenchmark[] = [
  { id: 'code', name: 'Code tasks', shortName: 'Code', description: 'repository tasks solved' },
  { id: 'reasoning', name: 'Reasoning', description: 'multi step questions answered correctly' },
  { id: 'tools', name: 'Tool use', description: 'tasks finished with the right tool calls' },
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

/* Tile mosaic ------------------------------------------------------------ */
const N = 12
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

/** Pool tile mosaic: tiles light up and shrink in a wave as the shape changes. */
function TileMark({ shape, color, loading }: { shape: ModelSpecShape; color: string; loading: boolean }) {
  const w = useMemo(() => weights(loading ? 'ring' : shape), [shape, loading])
  return (
    <svg className={styles.tiles} data-loading={loading || undefined} viewBox={`0 0 ${N * 6} ${N * 6}`} aria-hidden="true" style={{ color }}>
      {w.map((v, k) => {
        const i = k % N
        const j = Math.floor(k / N)
        const on = v > 0.08
        return (
          <rect
            key={k}
            className={styles.tile}
            x={i * 6 + 0.8}
            y={j * 6 + 0.8}
            width="4.4"
            height="4.4"
            rx="0.8"
            style={{ transform: `scale(${on ? 0.3 + 0.7 * v : 0.3})`, opacity: on ? 1 : 0, ['--d' as string]: (i + j) / (N * 2) }}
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
    <svg className={cx(styles.mini, styles.glyph)} width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      {miniGlyphs[shape].map((d) => <path key={d} d={d} />)}
    </svg>
  )
}

const modalityIcons: Record<ModelSpecModality, { label: string; icon: ReactNode }> = {
  text: { label: 'Text', icon: <Type size={iconSize.sm} aria-hidden="true" /> },
  image: { label: 'Images', icon: <ImageIcon size={iconSize.sm} aria-hidden="true" /> },
  pdf: { label: 'PDF', icon: <FileText size={iconSize.sm} aria-hidden="true" /> },
  audio: { label: 'Audio', icon: <Mic size={iconSize.sm} aria-hidden="true" /> },
  video: { label: 'Video', icon: <Video size={iconSize.sm} aria-hidden="true" /> },
  tools: { label: 'Tools', icon: <Wrench size={iconSize.sm} aria-hidden="true" /> },
  reasoning: { label: 'Reasoning', icon: <Brain size={iconSize.sm} aria-hidden="true" /> },
}

function useControlled<T>(value: T | undefined, initial: T, notify?: (v: T) => void) {
  const [inner, setInner] = useState(initial)
  const current = value ?? inner
  return [current, (next: T) => { if (value === undefined) setInner(next); notify?.(next) }] as const
}

export interface ModelSpecProps {
  /** The model the sheet describes. */
  model?: ModelSpecModel
  /** Other models, listed under every score and pickable in the compare view. */
  rivals?: ModelSpecModel[]
  /** Benchmarks in order, one bar each. */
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
  /** Shows a skeleton and an idling mosaic. */
  loading?: boolean
  /** Replaces the body with an error message. */
  error?: string
  /** Adds a Retry button to the error state. */
  onRetry?: () => void
  /** Called after Copy model id writes the id. */
  onCopyId?: (id: string) => void
  /** Adds a primary select button beside the prices. */
  onSelect?: (model: ModelSpecModel) => void
  /** Shows the select button as Selected. */
  selected?: boolean
  /** Label for the select button. */
  selectLabel?: string
  /** Class on the root element. */
  className?: string
}

/** A model details card: the provider mark sweeps between models, limits and prices roll in place, a token slider estimates the monthly cost, and benchmarks sit on one line per test or side by side with one rival. */
export function ModelSpec({
  model = sampleModels.atlas,
  rivals = [sampleModels.mini, sampleModels.meridian, sampleModels.nova, sampleModels.swift],
  benchmarks = sampleBenchmarks,
  view: viewProp,
  defaultView = 'details',
  onViewChange,
  compareWith: compareProp,
  defaultCompareWith,
  onCompareWithChange,
  defaultMonthlyTokens = 25_000_000,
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
  const scored = benchmarks.filter((b) => model.scores?.[b.id] !== undefined)
  const comparing = view === 'compare' && !!rival
  const shape = model.shape ?? 'burst'
  const color = model.color ?? 'var(--foreground)'
  const modalities = new Set(model.modalities ?? [])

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

  const head = (
    <header className={styles.head}>
      <div className={styles.markBox}>{model.mark ?? <TileMark shape={shape} color={color} loading={loading} />}</div>
      <div className={styles.titleBox}>
        <h2 className={styles.name}>{model.name}</h2>
        <p className={styles.sub}>
          <span className={styles.provider}>{model.provider}</span>
          {model.summary && <span className={styles.muted}> {model.summary}</span>}
        </p>
      </div>
    </header>
  )

  if (error) {
    return (
      <article data-house="" className={cx(styles.card, className)} aria-label={`${model.name} details`}>
        {head}
        <div className={styles.error} role="alert">
          <p>{error}</p>
          {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Retry</Button>}
        </div>
      </article>
    )
  }

  return (
    <article data-house="" className={cx(styles.card, className)} aria-label={`${model.name} details`} aria-busy={loading || undefined}>
      {head}

      <ul className={styles.modalities} aria-label="Inputs handled">
        <AnimatePresence initial={false} mode="popLayout">
          {all.map((m) => (modalities.has(m) ? (
            <motion.li key={m} layout={reduced ? false : 'position'} {...(reduced ? {} : fade)}>
              {modalityIcons[m].icon}
              <span>{modalityIcons[m].label}</span>
            </motion.li>
          ) : <li key={m} className={styles.srOnly}>{modalityIcons[m].label}, not supported</li>))}
        </AnimatePresence>
      </ul>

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

      <section className={styles.hero} aria-label="Monthly estimate">
        <p className={styles.bill}>
          <span className={styles.billValue}>{cost === undefined ? <span className={styles.unlisted}>Not listed</span> : <InlineCounter value={Math.round(cost)} prefix={symbol} />}</span>
          <span className={styles.muted}>per month</span>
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
        <dl className={styles.priceList}>
          <div><dt>Input per 1M</dt><dd>{price(model.pricing?.input)}</dd></div>
          <div><dt>Output per 1M</dt><dd>{price(model.pricing?.output)}</dd></div>
          {model.pricing?.cachedInput !== undefined && <div><dt>Cached per 1M</dt><dd>{price(model.pricing.cachedInput)}</dd></div>}
        </dl>
        {onSelect && (
          <Button aria-pressed={selected} onClick={() => onSelect(model)}>
            {selected ? <Check size={iconSize.md} aria-hidden="true" /> : null}
            {selected ? 'Selected' : selectLabel}
          </Button>
        )}
      </section>

      <div className={styles.views}>
        <SegmentedControl label={`${model.name} views`} value={comparing ? 'compare' : 'details'} onValueChange={(v) => { if (v === 'details' || (pool.length && !loading)) setView(v as ModelSpecView) }} options={[{ value: 'details', label: 'Benchmarks' }, { value: 'compare', label: 'Side by side' }]} />
        {sample && <span className={styles.muted}>Sample data</span>}
      </div>
      <div className={styles.layers}>
        <div className={styles.layer} data-hidden={comparing || undefined} inert={comparing || undefined} aria-hidden={comparing || undefined}>
          {loading ? (
            <div className={styles.skeleton} aria-hidden="true">
              <span /><span /><span />
            </div>
          ) : (
            <>
              {scored.length > 0 && (
                <section className={styles.bench} aria-label="Benchmarks">
                  {scored.map((b) => {
                    const own = model.scores?.[b.id] ?? 0
                    const others = pool.filter((m) => m.scores?.[b.id] !== undefined)
                    const all = [own, ...others.map((m) => m.scores?.[b.id] ?? 0)]
                    const lo = Math.min(...all)
                    const span = Math.max(...all) - lo || 1
                    const at = (v: number) => (v - lo) / span
                    const hot = hover ? others.find((m) => m.id === hover) : undefined
                    const label = b.shortName ?? b.name
                    return (
                      <div key={b.id} className={styles.row} title={b.description}>
                        <span className={styles.rowLabel}>{label}</span>
                        <div className={styles.track}>
                          <ul className={styles.others} aria-label={`Other models on ${label}`}>
                            {others.map((m) => (
                              <li key={m.id} style={{ '--at': at(m.scores?.[b.id] ?? 0) } as CSSProperties}>
                                <button
                                  type="button"
                                  className={styles.other}
                                  data-on={hover === m.id || undefined}
                                  onPointerEnter={() => setHover(m.id)}
                                  onPointerLeave={() => setHover(null)}
                                  onFocus={() => setHover(m.id)}
                                  onBlur={() => setHover(null)}
                                  onClick={() => pick(m.id)}
                                >
                                  <MiniMark model={m} size={14} />
                                  <span className={styles.srOnly}>{m.name} {(m.scores?.[b.id] ?? 0).toFixed(1)} on {label}. Open side by side</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                          <motion.span className={styles.slide} aria-hidden="true" initial={false} animate={{ x: `${at(own) * 100}%` }} transition={reduced ? transitions.instant : transitions.morph}>
                            <span className={styles.own}>
                              <MiniMark model={model} size={16} />
                            </span>
                          </motion.span>
                        </div>
                        <span className={styles.score}>
                          {hot ? (hot.scores?.[b.id] ?? 0).toFixed(1) : <InlineCounter value={own} decimals={1} />}
                        </span>
                      </div>
                    )
                  })}
                  <p className={styles.legend} aria-live="polite">{hover ? pool.find((m) => m.id === hover)?.name : `${model.name} is ringed. Choose another mark to compare.`}</p>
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

      <footer className={styles.idRow}>
        <code className={styles.id}>{model.id}</code>
        <Button variant="secondary" size="sm" status={copied ? 'success' : 'idle'} successLabel="Copied" onClick={() => void copy()}>
          <Copy size={iconSize.sm} aria-hidden="true" />Copy model id
        </Button>
      </footer>
    </article>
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
        <Select id={`${uid}-rival`} variant="inline" label={`Compare ${model.name} with`} value={rival.id} onValueChange={onPick}
          options={pool.map(m => ({ value: m.id, label: m.name }))} />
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
      {sample && <p className={cx(styles.muted, styles.sampleNote)}>Sample prices and scores, not a quote.</p>}
    </div>
  )
}

const demoOrder = [
  { value: 'atlas', label: 'Atlas' },
  { value: 'mini', label: 'Mini' },
  { value: 'meridian', label: 'Meridian' },
  { value: 'nova', label: 'Nova' },
] as const

/** The preview: the card with a switch between four sample models. */
export function ModelSpecDemo() {
  const [key, setKey] = useState<keyof typeof sampleModels>('atlas')
  const model = sampleModels[key]
  const rivals = Object.values(sampleModels).filter((m) => m.id !== model.id)
  return (
    <div className={styles.demo}>
      <ModelSpec model={model} rivals={rivals} />
      <SegmentedControl label="Model" value={key} onValueChange={(v) => setKey(v as keyof typeof sampleModels)} options={demoOrder.map((o) => ({ value: o.value, label: o.label }))} />
    </div>
  )
}
