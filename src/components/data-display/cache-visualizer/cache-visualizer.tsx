'use client'
import { AnimatePresence, animate, motion } from 'motion/react'
import { Pencil, Pause, Play, RotateCcw, SkipForward, Split, Zap } from 'lucide-react'
import { useEffect, useRef, useState, Fragment, type CSSProperties, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { fade, transitions } from '../../../design-system/motion/presets'
import { duration, easing, stagger } from '../../../design-system/tokens/tokens'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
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
  { id: 'tools', label: 'Tools', tokens: 3800 },
  { id: 'system', label: 'System prompt', tokens: 2400 },
  { id: 'documents', label: 'Documents', tokens: 36200 },
  { id: 'conversation', label: 'Conversation', tokens: 6000 },
]
const defaultRequests: PromptCacheRequest[] = [
  { message: 'Which refunds are still pending this week?', tokens: 180 },
  { message: 'Draft a reply to Northwind about their late refund', tokens: 240, gap: 42 },
  { message: 'Summarize ticket 48213 and the attached invoice', tokens: 410, gap: 35 },
  { message: 'Which customers asked about SSO in October?', tokens: 150, gap: 51 },
]
const defaultModel: PromptCacheModel = { name: 'Claude Sonnet 5.5', inputPrice: 2, cacheWritePrice: 2.5, cacheReadPrice: 0.2 }
const tones = ['var(--series-1)', 'var(--tone-violet)', 'var(--tone-teal)', 'var(--tone-amber)']
const defaultFirstToken = ({ processed, cached }: { processed: number; cached: number }) => 0.42 + processed / 40000 + cached / 500000

const tokensText = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K` : String(Math.round(n)))
const dollars = (n: number, digits = 4) => `$${n.toFixed(digits)}`
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function Asterisk() {
  return (
    <svg className={styles.mark} width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      {[0, 45, 90, 135].map((a) => (
        <line key={a} x1="8" y1="1.5" x2="8" y2="14.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" transform={`rotate(${a} 8 8)`} />
      ))}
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
      duration: duration.considered * 2,
      ease: easing.enter,
      onUpdate: (v) => {
        last.current = v
        setShown(v)
      },
    })
    return () => controls.stop()
  }, [value, reduced])
  return <span className={styles.num}>{format(shown)}</span>
}

function Bar({ segments, request, result, reduced }: { segments: PromptCacheSegment[]; request: number; result: PromptCacheResult; reduced: boolean }) {
  const processedFrom = result.kind === 'write' ? 0 : result.kind === 'partial' ? (result.breakAt ?? 0) : segments.length
  return (
    <div className={styles.bar} aria-hidden="true">
      {[...segments.map((s, i) => ({ key: s.id, grow: Math.sqrt(s.tokens), color: s.color ?? tones[i % tones.length] })), { key: 'message', grow: Math.sqrt(request), color: 'var(--text-secondary)' }].map((seg, i) => {
        const isMessage = i === segments.length
        const fromCache = !isMessage && i < processedFrom
        const style = { '--c': seg.color, flexGrow: seg.grow, flexBasis: 0 } as CSSProperties
        return (
          <Fragment key={seg.key}>
            {result.kind === 'partial' && i === processedFrom && !isMessage && i > 0 ? <span className={styles.break} /> : null}
            <motion.span
              className={cx(styles.seg, isMessage && styles.segMessage)}
              data-cache={fromCache ? '' : undefined}
              style={{ ...style, transformOrigin: 'left' }}
              initial={reduced ? false : fromCache ? { opacity: 0 } : { opacity: 0, scaleX: 0 }}
              animate={{ opacity: 1, scaleX: 1 }}
              transition={reduced ? { duration: 0 } : { duration: duration.considered, ease: easing.enter, delay: fromCache ? i * stagger.item : i * stagger.line * 1.5 }}
            />
          </Fragment>
        )
      })}
    </div>
  )
}

export interface PromptCacheProps {
  /** The stable prefix in prompt order. */
  segments?: PromptCacheSegment[]
  /** One to four requests per round. */
  requests?: PromptCacheRequest[]
  /** The model line and the prices behind every cost. */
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
  /** Called when a request finishes. */
  onRequest?: (result: PromptCacheResult) => void
  /** Called when the cache expires. */
  onExpire?: () => void
  /** Class on the root element. */
  className?: string
}

/** An explainer for prompt caching: requests stack up, the prefix is written once, later requests read it and pay a fraction. */
export function PromptCache({
  segments = defaultSegments,
  requests = defaultRequests,
  model = defaultModel,
  ttl = 300,
  changeSegment = 'system',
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
    write: { label: 'Cache write', icon: <Pencil size={14} aria-hidden="true" />, tone: 'write' },
    hit: { label: 'Cache hit', icon: <Zap size={14} aria-hidden="true" />, tone: 'hit' },
    partial: { label: 'Partial hit', icon: <Split size={14} aria-hidden="true" />, tone: 'partial' },
  } as const

  let note = 'Send a request to see what the cache saves.'
  if (armed) note = `Edited the ${changeLabel}. The next request matches the cache only up to it.`
  else if (expired) note = `The cache expired after ${ttl >= 60 ? `${Math.round(ttl / 60)} minutes` : `${ttl} seconds`}. The next request writes it again.`
  else if (last) {
    const price = model.inputPrice ? model.cacheReadPrice / model.inputPrice : 0
    const wprice = model.inputPrice ? model.cacheWritePrice / model.inputPrice : 0
    const fmtX = (x: number) => String(Number(x.toFixed(2)))
    if (last.kind === 'hit') note = `Read ${tokensText(last.cachedTokens)} tokens at ${fmtX(price)}x the price and processed ${tokensText(last.processedTokens)} new tokens.`
    else if (last.kind === 'write') note = `Wrote ${tokensText(last.writtenTokens)} tokens to the cache at ${fmtX(wprice)}x the price and processed ${tokensText(last.processedTokens - last.writtenTokens)} new tokens.`
    else note = `The cache matched up to ${segments[last.breakAt ?? 0]?.label.toLowerCase()}. Read ${tokensText(last.cachedTokens)} tokens, rewrote ${tokensText(last.writtenTokens)} and processed ${tokensText(last.processedTokens - last.writtenTokens)} new tokens.`
  }

  const ring = 14
  const circumference = 2 * Math.PI * ring
  const cacheLabel = !last ? 'Empty' : expired ? 'Expired' : `Expires in ${clock(Math.ceil(remaining))}`

  return (
    <section ref={root} className={cx(styles.root, className)} aria-label="Prompt cache">
      <header className={styles.head}>
        <div className={styles.headText}>
          <h3 className={styles.title}>Prompt cache</h3>
          <p className={styles.sub}>
            <span className={styles.modelMark}>{model.mark ?? <Asterisk />}</span>
            <span>{model.name}</span>
            <span aria-hidden="true">&bull;</span>
            <span>{ttl % 60 === 0 ? `${ttl / 60} minute cache` : `${ttl} second cache`}</span>
          </p>
        </div>
        <div className={styles.controls}>
          <Button variant="secondary" iconOnly aria-label={playing ? 'Pause' : 'Play'} aria-pressed={playing} onClick={() => setPlaying(!playing)}>
            {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          </Button>
          <Button variant="secondary" iconOnly aria-label={n >= rounds.length ? 'Expire the cache' : 'Send next request'} onClick={step}>
            <SkipForward size={16} aria-hidden="true" />
          </Button>
          <Button variant="secondary" iconOnly aria-label="Start over" onClick={reset}>
            <RotateCcw size={16} aria-hidden="true" />
          </Button>
        </div>
      </header>

      <ul className={styles.legend} aria-label="Prompt segments">
        {segments.map((s, i) => (
          <li key={s.id} style={{ '--c': s.color ?? tones[i % tones.length] } as CSSProperties}>
            <i className={styles.swatch} aria-hidden="true" />
            {s.label} <span className={styles.count}>{tokensText(s.tokens)}</span>
          </li>
        ))}
        <li style={{ '--c': 'var(--text-secondary)' } as CSSProperties}>
          <i className={styles.swatch} aria-hidden="true" />
          New message
        </li>
      </ul>

      <div className={styles.cache}>
        <div className={styles.cacheTop}>
          <svg className={styles.ring} width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r={ring} className={styles.ringTrack} />
            <circle cx="18" cy="18" r={ring} className={styles.ringFill} strokeDasharray={circumference} strokeDashoffset={circumference * (1 - (live ? remaining / ttl : 0))} transform="rotate(-90 18 18)" />
          </svg>
          <div>
            <p className={styles.cacheName}>Cache</p>
            <p className={styles.cacheState} aria-live="off">{cacheLabel}</p>
          </div>
        </div>
        <div className={styles.cacheBar} aria-hidden="true" data-live={live || undefined}>
          {segments.map((s, i) => (
            <motion.span
              key={`${generation}-${s.id}`}
              className={cx(styles.seg)}
              data-cache=""
              style={{ '--c': s.color ?? tones[i % tones.length], flexGrow: Math.sqrt(s.tokens), flexBasis: 0 } as CSSProperties}
              initial={reduced || generation === 0 ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: live ? 1 : 0.35, y: 0 }}
              transition={reduced ? { duration: 0 } : { ...transitions.spring, delay: i * stagger.item }}
            />
          ))}
        </div>
        <p className={styles.cached}>{live ? `${tokensText(prefix)} tokens cached` : 'No tokens cached'}</p>
        <div className={styles.prices}>
          <dl className={styles.priceList}>
            <div><dt>Input</dt><dd>{dollars(model.inputPrice, 2)}</dd></div>
            <div><dt>Cache write</dt><dd>{dollars(model.cacheWritePrice, 2)}</dd></div>
            <div><dt>Cache read</dt><dd>{dollars(model.cacheReadPrice, 2)}</dd></div>
          </dl>
          <p className={styles.per}>Per million tokens</p>
        </div>
      </div>

      <div className={styles.table}>
        <div className={styles.tableHead}>
          <span className={styles.key}>
            <span><i className={cx(styles.swatch, styles.swatchDark)} aria-hidden="true" />Processed</span>
            <span><i className={cx(styles.swatch, styles.swatchPale)} aria-hidden="true" />From cache</span>
          </span>
          <span className={styles.colHead}>Processed</span>
          <span className={styles.colHead}>Input cost</span>
          <span className={styles.colHead}>First token</span>
        </div>
        <ol className={styles.rows}>
          {rounds.map((req, i) => {
            const r = results[i]
            const prev = results[i - 1]
            const k = r ? kinds[r.kind] : null
            return (
              <li key={i} className={styles.rowItem} data-empty={r ? undefined : ''}>
                <div className={styles.main}>
                  <div className={styles.rowTop}>
                    <span className={styles.reqName}>Request {i + 1}{r && <span className={styles.reqTime}>{clock(r.time)}</span>}</span>
                    <AnimatePresence initial={false}>
                      {r && k && (
                        <motion.span key={r.kind} className={styles.kind} data-kind={k.tone} {...(reduced ? {} : fade)}>
                          {k.icon}
                          {k.label}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                  {r ? <Bar segments={segments} request={req.tokens} result={r} reduced={reduced} /> : (
                    <div className={styles.bar} aria-hidden="true">
                      {[...segments.map((s) => s.tokens), req.tokens].map((tk, j) => <span key={j} className={styles.skeleton} style={{ flexGrow: Math.sqrt(tk), flexBasis: 0 }} />)}
                    </div>
                  )}
                </div>
                <span className={styles.cell} data-label="Processed">{r ? <Roll value={r.processedTokens} from={prev?.processedTokens ?? 0} format={tokensText} reduced={reduced} /> : '\u2013'}</span>
                <span className={styles.cell} data-label="Input cost">{r ? <Roll value={r.cost} from={prev?.cost ?? 0} format={(v) => dollars(v)} reduced={reduced} /> : '\u2013'}</span>
                <span className={styles.cell} data-label="First token">{r ? <Roll value={r.firstToken} from={prev?.firstToken ?? 0} format={(v) => `${v.toFixed(2)}s`} reduced={reduced} /> : '\u2013'}</span>
                {r && (
                  <span className={styles.srOnly}>
                    Request {i + 1} at {clock(r.time)}: {kinds[r.kind].label}. Processed {tokensText(r.processedTokens)} tokens, input cost {dollars(r.cost)}, first token {r.firstToken.toFixed(2)} seconds.{r.message ? ` Message: ${r.message}` : ''}
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      </div>

      <div className={styles.noteBox} role="status" aria-live="polite">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p key={note} className={styles.note} {...(reduced ? {} : fade)}>{note}</motion.p>
        </AnimatePresence>
      </div>

      <div className={styles.summary}>
        <div className={styles.stat}>
          <p className={styles.big}>{results.length ? <Roll value={savedPct} format={(v) => `${Math.round(v)}%`} reduced={reduced} /> : '\u2013'}</p>
          <p className={styles.statLabel}>lower input cost</p>
          <p className={styles.statSub}>{results.length ? `${dollars(cost)} vs ${dollars(uncached)} uncached` : 'Waiting for a request'}</p>
        </div>
        <div className={styles.stat}>
          <p className={styles.big}>{hits.length ? <Roll value={speedup} format={(v) => `${v.toFixed(1)}x`} reduced={reduced} /> : '\u2013'}</p>
          <p className={styles.statLabel}>faster first token</p>
          <p className={styles.statSub}>{hits.length ? `${fast.toFixed(2)}s vs ${slow.toFixed(2)}s on cache hits` : 'Waiting for a cache hit'}</p>
        </div>
      </div>

      {changeSegment && breakIndex >= 0 && (
        <button type="button" className={styles.change} aria-pressed={armed} onClick={() => setArmed(!armed)}>
          <Pencil size={14} aria-hidden="true" />
          Change the {changeLabel}
        </button>
      )}
    </section>
  )
}

/** Shows why a shared prompt prefix is cheaper the second time. Illustrative prices. */
export function CacheVisualizer(props: PromptCacheProps) {
  return <PromptCache {...props} />
}
