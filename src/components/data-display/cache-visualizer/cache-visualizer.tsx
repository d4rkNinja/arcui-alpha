'use client'
import { AnimatePresence, animate, motion } from 'motion/react'
import { ChevronRight, Pencil, Pause, Play, RotateCcw, SkipForward, Split, Zap } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { collapse, fade, transitions } from '../../../design-system/motion/presets'
import { iconSize, stagger } from '../../../design-system/tokens/tokens'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { lighthouseShapes } from './cache-visualizer-art'
import styles from './cache-visualizer.module.css'

export interface PromptCacheSegment {
  id: string
  label: string
  tokens: number
  /** A CSS color, usually a variable. Defaults to the chart tones. */
  color?: string
}
export interface PromptCacheRequest {
  message?: string
  /** Size of the new message, the uncached suffix. */
  tokens: number
  /** Simulated seconds since the previous request. */
  gap?: number
}
export interface PromptCacheModel {
  name: string
  mark?: ReactNode
  /** Dollars per million tokens. */
  inputPrice: number
  cacheWritePrice: number
  cacheReadPrice: number
}
export interface PromptCacheResult {
  index: number
  time: number
  kind: 'write' | 'hit' | 'partial'
  breakAt: number | null
  cachedTokens: number
  writtenTokens: number
  processedTokens: number
  cost: number
  uncachedCost: number
  firstToken: number
  uncachedFirstToken: number
  changed: boolean
  cold: boolean
  message?: string
}

const defaultSegments: PromptCacheSegment[] = [
  { id: 'charts', label: 'Harbour chart notes', tokens: 5200 },
  { id: 'rota', label: 'Instructor rota', tokens: 1800 },
  { id: 'tides', label: 'Tide tables', tokens: 28400 },
  { id: 'log', label: 'Duty log so far', tokens: 7600 },
]
const defaultRequests: PromptCacheRequest[] = [
  { message: 'What time is low water at the quay on Saturday?', tokens: 210 },
  { message: 'Who is rostered on the rescue boat on Sunday morning?', tokens: 260, gap: 28 },
  { message: 'Which evenings this month have a high tide after nine?', tokens: 340, gap: 61 },
  { message: 'Can the junior class launch from the slip at half ebb?', tokens: 180, gap: 44 },
]
const defaultModel: PromptCacheModel = { name: 'Plumb Line 3', inputPrice: 1.8, cacheWritePrice: 2.7, cacheReadPrice: 0.27 }
const tones = ['var(--series-1)', 'var(--tone-violet)', 'var(--tone-teal)', 'var(--tone-amber)']
const defaultFirstToken = ({ processed, cached }: { processed: number; cached: number }) => 0.36 + processed / 52000 + cached / 640000

const tokensText = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K` : String(Math.round(n)))
const dollars = (n: number, digits = 4) => `$${n.toFixed(digits)}`
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function Lighthouse() {
  return (
    <svg className={styles.mark} width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {lighthouseShapes.map((sh) => (sh.kind === 'fill' ? <path key={sh.d} d={sh.d} fill="currentColor" /> : <path key={sh.d} d={sh.d} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />))}
    </svg>
  )
}

interface Ctx {
  segments: PromptCacheSegment[]
  model: PromptCacheModel
  ttl: number
  firstToken: (t: { processed: number; cached: number }) => number
}

/** Pure model of one request against the cache left by the previous one. */
function evaluate(ctx: Ctx, request: PromptCacheRequest, index: number, time: number, prev: PromptCacheResult | undefined, breakIndex: number | null): PromptCacheResult {
  const { segments, model, ttl, firstToken } = ctx
  const prefix = segments.reduce((sum, s) => sum + s.tokens, 0)
  const cold = !prev || time - prev.time >= ttl
  const changed = breakIndex !== null
  let kind: PromptCacheResult['kind'] = 'hit'
  let cached = prefix
  let breakAt: number | null = null
  if (cold || breakIndex === 0) {
    kind = 'write'
    cached = 0
  } else if (breakIndex !== null && breakIndex < segments.length) {
    kind = 'partial'
    breakAt = breakIndex
    cached = segments.slice(0, breakIndex).reduce((sum, s) => sum + s.tokens, 0)
  }
  const written = prefix - cached
  const processed = written + request.tokens
  const per = 1e6
  const cost = (cached * model.cacheReadPrice + written * model.cacheWritePrice + request.tokens * model.inputPrice) / per
  const uncachedCost = ((prefix + request.tokens) * model.inputPrice) / per
  return {
    index,
    time,
    kind,
    breakAt,
    cachedTokens: cached,
    writtenTokens: written,
    processedTokens: processed,
    cost,
    uncachedCost,
    firstToken: firstToken({ processed, cached }),
    uncachedFirstToken: firstToken({ processed: prefix + request.tokens, cached: 0 }),
    changed,
    cold,
    message: request.message,
  }
}

/** Counts a number toward its value, starting from `from` the first time. */
function Roll({ value, from = 0, format, reduced }: { value: number; from?: number; format: (n: number) => string; reduced: boolean }) {
  const last = useRef(reduced ? value : from)
  const [shown, setShown] = useState(last.current)
  useEffect(() => {
    if (reduced) {
      last.current = value
      setShown(value)
      return
    }
    const controls = animate(last.current, value, {
      ...transitions.page,
      onUpdate: (v) => {
        last.current = v
        setShown(v)
      },
    })
    return () => controls.stop()
  }, [value, reduced])
  return <span className={styles.num}>{format(shown)}</span>
}

/** One proportional strip per question: tokens reused, tokens stored again and the new question. */
function Share({ result, request, reduced }: { result: PromptCacheResult; request: number; reduced: boolean }) {
  const parts = [
    { key: 'reused', tokens: result.cachedTokens },
    { key: 'stored', tokens: result.writtenTokens },
    { key: 'fresh', tokens: request },
  ]
  return (
    <motion.div
      className={styles.share}
      aria-hidden="true"
      style={{ transformOrigin: 'left' }}
      initial={reduced ? false : { opacity: 0, scaleX: 0 }}
      animate={{ opacity: 1, scaleX: 1 }}
      transition={reduced ? transitions.instant : transitions.page}
    >
      {parts.filter((p) => p.tokens > 0).map((p) => (
        <span key={p.key} className={styles.part} data-part={p.key} style={{ flexGrow: p.tokens, flexBasis: 0 }} />
      ))}
    </motion.div>
  )
}

export interface PromptCacheProps {
  /** The stable prefix in prompt order. */
  segments?: PromptCacheSegment[]
  /** One to four questions per round. */
  requests?: PromptCacheRequest[]
  /** The assistant line and the prices behind every cost. */
  model?: PromptCacheModel
  /** Seconds the cache lives after its last use. */
  ttl?: number
  /** Id of the segment the change toggle edits. Pass null to hide it. */
  changeSegment?: string | null
  /** Plays on its own while in view. */
  autoPlay?: boolean
  /** Starts a new round after the cache expires. */
  loop?: boolean
  /** Multiplies the pace of the clock. 0 holds still. */
  speed?: number
  /** Seconds to the first output token for a prompt. */
  firstToken?: (tokens: { processed: number; cached: number }) => number
  /** Called when a question finishes. */
  onRequest?: (result: PromptCacheResult) => void
  /** Called when the cache expires. */
  onExpire?: () => void
  /** Class on the root element. */
  className?: string
}

/** An explainer for prefix caching. Three stat cards sit under the header, the questions run down a timeline with one share strip each, a toolbar holds the playback controls, and prefix parts and prices open from a disclosure at the foot. */
export function PromptCache({
  segments = defaultSegments,
  requests = defaultRequests,
  model = defaultModel,
  ttl = 240,
  changeSegment = 'rota',
  autoPlay = true,
  loop = true,
  speed = 1,
  firstToken = defaultFirstToken,
  onRequest,
  onExpire,
  className,
}: PromptCacheProps) {
  const reduced = useReducedMotion()
  const root = useRef<HTMLElement>(null)
  const uid = useId()
  const ctx: Ctx = { segments, model, ttl, firstToken }
  const rounds = requests.slice(0, 4)
  const times = rounds.reduce<number[]>((acc, r, i) => [...acc, i === 0 ? 0 : acc[i - 1] + (r.gap ?? 40)], [])
  const prefix = segments.reduce((sum, s) => sum + s.tokens, 0)

  const [results, setResults] = useState<PromptCacheResult[]>(() => {
    const count = reduced ? rounds.length : Math.min(2, rounds.length)
    const out: PromptCacheResult[] = []
    for (let i = 0; i < count; i += 1) out.push(evaluate(ctx, rounds[i], i, times[i], out[i - 1], null))
    return out
  })
  const [t, setT] = useState(() => (results.length ? results[results.length - 1].time + 11 : 0))
  const [playing, setPlaying] = useState(autoPlay && !reduced)
  const [armed, setArmed] = useState(false)
  const [expired, setExpired] = useState(false)
  const [inView, setInView] = useState(true)
  const [detail, setDetail] = useState(false)
  const sent = useRef(results.length - 1)
  const n = results.length
  const last = results[n - 1]
  const breakIndex = changeSegment ? segments.findIndex((s) => s.id === changeSegment) : -1
  const changeLabel = changeSegment ? (segments.find((s) => s.id === changeSegment)?.label ?? 'segment').toLowerCase() : ''

  useEffect(() => {
    const node = root.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => entry && setInView(entry.isIntersecting))
    io.observe(node)
    return () => io.disconnect()
  }, [])

  const send = (time: number) => {
    if (n >= rounds.length) return
    const result = evaluate(ctx, rounds[n], n, time, last, armed && breakIndex >= 0 ? breakIndex : null)
    sent.current = n
    setResults([...results, result])
    setArmed(false)
    setExpired(false)
    setT((cur) => Math.max(cur, time))
    onRequest?.(result)
  }

  const rate = n >= rounds.length ? 40 : 10
  useInterval(() => setT((cur) => cur + 0.1 * rate * speed), playing && inView && speed > 0 ? 100 : null)

  useEffect(() => {
    if (playing && n < rounds.length && sent.current < n && t >= times[n]) send(times[n])
  })
  useEffect(() => {
    if (last && !expired && t - last.time >= ttl) {
      setExpired(true)
      onExpire?.()
    }
  })
  const reset = () => {
    sent.current = -1
    setResults([])
    setT(0)
    setExpired(false)
    setArmed(false)
    setPlaying(true)
  }
  useEffect(() => {
    if (!(playing && expired && n >= rounds.length)) return
    if (!loop) {
      setPlaying(false)
      return
    }
    const id = window.setTimeout(reset, 1600)
    return () => window.clearTimeout(id)
  }, [playing, expired, n, loop, rounds.length])
  const step = () => {
    if (n < rounds.length) send(Math.max(t, times[n]))
    else if (last) setT(last.time + ttl)
  }

  const remaining = last && !expired ? Math.max(0, ttl - (t - last.time)) : 0
  const live = !!last && !expired
  const generation = results.filter((r) => r.kind !== 'hit').length
  const hits = results.filter((r) => r.kind !== 'write')
  const cost = results.reduce((s, r) => s + r.cost, 0)
  const uncached = results.reduce((s, r) => s + r.uncachedCost, 0)
  const savedPct = uncached ? Math.max(0, (1 - cost / uncached) * 100) : 0
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
  const fast = avg(hits.map((r) => r.firstToken))
  const slow = avg(hits.map((r) => r.uncachedFirstToken))
  const speedup = fast ? slow / fast : 0

  const kinds = {
    write: { label: 'Stored in cache', icon: <Pencil size={iconSize.sm} aria-hidden="true" />, tone: 'write' },
    hit: { label: 'Read from cache', icon: <Zap size={iconSize.sm} aria-hidden="true" />, tone: 'hit' },
    partial: { label: 'Partly reused', icon: <Split size={iconSize.sm} aria-hidden="true" />, tone: 'partial' },
  } as const

  let note = 'Send a question to see what the cache saves.'
  if (armed) note = `The ${changeLabel} changed. The next question reuses the cache only up to that part.`
  else if (expired) note = `The cache ran out after ${ttl >= 60 ? `${Math.round(ttl / 60)} minutes` : `${ttl} seconds`}. The next question stores the prefix again.`
  else if (last) {
    const price = model.inputPrice ? model.cacheReadPrice / model.inputPrice : 0
    const wprice = model.inputPrice ? model.cacheWritePrice / model.inputPrice : 0
    const fmtX = (x: number) => String(Number(x.toFixed(2)))
    if (last.kind === 'hit') note = `Reused ${tokensText(last.cachedTokens)} stored tokens at ${fmtX(price)}x the price. Only ${tokensText(last.processedTokens)} tokens were fresh.`
    else if (last.kind === 'write') note = `Stored ${tokensText(last.writtenTokens)} tokens at ${fmtX(wprice)}x the price, plus ${tokensText(last.processedTokens - last.writtenTokens)} fresh tokens.`
    else note = `The cache matched up to the ${segments[last.breakAt ?? 0]?.label.toLowerCase()}. ${tokensText(last.cachedTokens)} tokens were reused, ${tokensText(last.writtenTokens)} stored again and ${tokensText(last.processedTokens - last.writtenTokens)} were fresh.`
  }

  const cacheLabel = !last ? 'Empty' : expired ? 'Expired' : `Runs out in ${clock(Math.ceil(remaining))}`
  const fill = live && ttl ? remaining / ttl : 0

  return (
    <section ref={root} data-house="" className={cx(styles.root, className)} aria-label="Stored prefix">
      <header className={styles.head}>
        <h3 className={styles.title}>Prefix cache</h3>
        <p className={styles.sub}>
          <span className={styles.modelMark}>{model.mark ?? <Lighthouse />}</span>
          <span>{model.name}</span>
          <span aria-hidden="true">&middot;</span>
          <span>{ttl % 60 === 0 ? `stored for ${ttl / 60} minutes` : `stored for ${ttl} seconds`}</span>
        </p>
      </header>

      <div className={styles.strip} role="group" aria-label="Cache and savings">
        <div className={styles.cell}>
          <h4 className={styles.h}>Cache state</h4>
          <p className={styles.cacheState}>{cacheLabel}</p>
          <div className={styles.life} aria-hidden="true">
            <span className={styles.lifeFill} style={{ transform: `scaleX(${fill})` }} />
          </div>
          <div className={styles.cacheBar} aria-hidden="true" data-live={live || undefined}>
            {segments.map((sg, i) => (
              <motion.span
                key={`${generation}-${sg.id}`}
                className={styles.seg}
                style={{ '--c': sg.color ?? tones[i % tones.length], flexGrow: Math.sqrt(sg.tokens), flexBasis: 0 } as CSSProperties}
                initial={reduced || generation === 0 ? false : { opacity: 0, y: -8 }}
                animate={{ opacity: live ? 1 : 0.35, y: 0 }}
                transition={reduced ? transitions.instant : { ...transitions.spring, delay: i * stagger.item }}
              />
            ))}
          </div>
          <p className={styles.statSub}>{live ? `${tokensText(prefix)} tokens stored` : 'Nothing stored'}</p>
        </div>
        <div className={styles.cell}>
          <h4 className={styles.h}>Spent on input</h4>
          <p className={styles.big}>{results.length ? <Roll value={savedPct} format={(v) => `${Math.round(v)}% less`} reduced={reduced} /> : '\u2013'}</p>
          <p className={styles.statSub}>{results.length ? `${dollars(cost)} against ${dollars(uncached)} with no cache` : 'Waiting for a question'}</p>
        </div>
        <div className={styles.cell}>
          <h4 className={styles.h}>Time to first word</h4>
          <p className={styles.big}>{hits.length ? <Roll value={speedup} format={(v) => `${v.toFixed(1)}x quicker`} reduced={reduced} /> : '\u2013'}</p>
          <p className={styles.statSub}>{hits.length ? `${fast.toFixed(2)}s against ${slow.toFixed(2)}s on cache reads` : 'Waiting for a cache read'}</p>
        </div>
      </div>

      <div className={styles.toolbar} role="toolbar" aria-label="Playback">
        <Button variant="secondary" size="sm" aria-pressed={playing} onClick={() => setPlaying(!playing)}>
          {playing ? <Pause size={iconSize.sm} aria-hidden="true" /> : <Play size={iconSize.sm} aria-hidden="true" />}
          {playing ? 'Pause' : 'Play'}
        </Button>
        <Button variant="secondary" size="sm" onClick={step}>
          <SkipForward size={iconSize.sm} aria-hidden="true" />
          {n >= rounds.length ? 'Let the cache run out' : 'Send next question'}
        </Button>
        <Button variant="secondary" size="sm" onClick={reset}>
          <RotateCcw size={iconSize.sm} aria-hidden="true" />
          Start over
        </Button>
        {changeSegment && breakIndex >= 0 && (
          <button type="button" className={styles.change} aria-pressed={armed} onClick={() => setArmed(!armed)}>
            <Pencil size={iconSize.sm} aria-hidden="true" />
            Change the {changeLabel}
          </button>
        )}
      </div>

      <ol className={styles.timeline} aria-label="Questions in time order">
        {rounds.map((req, i) => {
          const r = results[i]
          const prev = results[i - 1]
          const k = r ? kinds[r.kind] : null
          return (
            <li key={i} className={styles.event} data-empty={r ? undefined : ''} data-kind={r?.kind}>
              <span className={styles.when}>{r ? clock(r.time) : '\u2013'}</span>
              <span className={styles.pin} aria-hidden="true" />
              <div className={styles.eventBody}>
                <div className={styles.eventTop}>
                  <span className={styles.reqName}>Question {i + 1}</span>
                  <AnimatePresence initial={false}>
                    {r && k && (
                      <motion.span key={r.kind} className={styles.kind} data-kind={k.tone} {...(reduced ? {} : fade)}>
                        {k.icon}
                        {k.label}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                <p className={styles.ask}>{r ? (req.message ?? 'No message text') : 'Not sent yet'}</p>
                {r ? <Share result={r} request={req.tokens} reduced={reduced} /> : <div className={styles.share} aria-hidden="true"><span className={styles.part} data-part="empty" style={{ flexGrow: 1 }} /></div>}
                <dl className={styles.metrics}>
                  <div><dt>Fresh tokens</dt><dd>{r ? <Roll value={r.processedTokens} from={prev?.processedTokens ?? 0} format={tokensText} reduced={reduced} /> : '\u2013'}</dd></div>
                  <div><dt>Prompt spend</dt><dd>{r ? <Roll value={r.cost} from={prev?.cost ?? 0} format={(v) => dollars(v)} reduced={reduced} /> : '\u2013'}</dd></div>
                  <div><dt>First word</dt><dd>{r ? <Roll value={r.firstToken} from={prev?.firstToken ?? 0} format={(v) => `${v.toFixed(2)}s`} reduced={reduced} /> : '\u2013'}</dd></div>
                  <div><dt>With no cache</dt><dd>{r ? dollars(r.uncachedCost) : '\u2013'}</dd></div>
                </dl>
                {r && (
                  <span className={styles.srOnly}>
                    Question {i + 1} at {clock(r.time)}: {k?.label}. Fresh tokens {tokensText(r.processedTokens)}, prompt spend {dollars(r.cost)}, first word after {r.firstToken.toFixed(2)} seconds.
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      <p className={styles.key}>
        <span><i className={styles.swatch} data-part="reused" aria-hidden="true" />Reused</span>
        <span><i className={styles.swatch} data-part="stored" aria-hidden="true" />Stored again</span>
        <span><i className={styles.swatch} data-part="fresh" aria-hidden="true" />New question</span>
      </p>
      <div className={styles.noteBox} role="status" aria-live="polite">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p key={note} className={styles.note} {...(reduced ? {} : fade)}>{note}</motion.p>
        </AnimatePresence>
      </div>

      <div className={styles.more}>
        <button type="button" className={styles.disclose} aria-expanded={detail} aria-controls={`${uid}-facts`} onClick={() => setDetail(!detail)}>
          <ChevronRight className={styles.chevron} data-open={detail || undefined} size={iconSize.sm} aria-hidden="true" />
          Prefix parts and prices
        </button>
        <AnimatePresence initial={false}>
          {detail && (
            <motion.div id={`${uid}-facts`} className={styles.clip} {...(reduced ? { initial: false, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0, transition: transitions.instant }, transition: transitions.instant } : collapse)}>
              <div className={styles.facts}>
                <section className={styles.block}>
                  <h4 className={styles.h}>Prefix parts</h4>
                  <ul className={styles.legend} aria-label="Prefix parts">
                    {segments.map((sg, i) => (
                      <li key={sg.id} style={{ '--c': sg.color ?? tones[i % tones.length] } as CSSProperties}>
                        <i className={cx(styles.swatch, styles.swatchSeg)} aria-hidden="true" />
                        <span className={styles.legendName}>{sg.label}</span>
                        <span className={styles.count}>{tokensText(sg.tokens)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
                <section className={styles.block}>
                  <h4 className={styles.h}>Prices per million tokens</h4>
                  <dl className={styles.priceList}>
                    <div><dt>Fresh prompt</dt><dd>{dollars(model.inputPrice, 2)}</dd></div>
                    <div><dt>Store in cache</dt><dd>{dollars(model.cacheWritePrice, 2)}</dd></div>
                    <div><dt>Reuse from cache</dt><dd>{dollars(model.cacheReadPrice, 2)}</dd></div>
                  </dl>
                </section>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}

/** Shows why a shared prompt prefix is cheaper the second time. Illustrative prices. */
export function CacheVisualizer(props: PromptCacheProps) {
  return <PromptCache {...props} />
}

export { CacheVisualizerDemo } from './cache-visualizer-demo'
