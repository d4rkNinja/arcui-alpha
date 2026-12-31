'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Pause, PencilLine, Play, RotateCcw, Send, Split, Zap, HardDriveDownload } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { collapse, fade, transitions } from '../../../design-system/motion/presets'
import { duration, iconSize, stagger } from '../../../design-system/tokens/tokens'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { InlineCounter } from '../../kit/kit'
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
  { id: 'tools', label: 'Tool definitions', tokens: 3800 },
  { id: 'system', label: 'System prompt', tokens: 2400 },
  { id: 'docs', label: 'Product docs', tokens: 36200 },
  { id: 'history', label: 'Conversation', tokens: 6000 },
]
const defaultRequests: PromptCacheRequest[] = [
  { message: 'How do I rotate an API key?', tokens: 240 },
  { message: 'Which plan includes audit logs?', tokens: 260, gap: 42 },
  { message: 'Can I export invoices as CSV?', tokens: 340, gap: 61 },
  { message: 'How are webhook retries scheduled?', tokens: 180, gap: 44 },
]
const defaultModel: PromptCacheModel = { name: 'Sample pricing', inputPrice: 2, cacheWritePrice: 2.5, cacheReadPrice: 0.2 }
const tones = ['var(--series-1)', 'var(--tone-violet)', 'var(--tone-teal)', 'var(--tone-amber)']
const defaultFirstToken = ({ processed, cached }: { processed: number; cached: number }) => 0.36 + processed / 38000 + cached / 640000

const tokensText = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K` : String(Math.round(n)))
const dollars = (n: number, digits = 4) => `$${n.toFixed(digits)}`
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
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

export interface PromptCacheProps {
  /** The stable prefix in prompt order. */
  segments?: PromptCacheSegment[]
  /** One to four questions per round. */
  requests?: PromptCacheRequest[]
  /** The name shown beside the prices, and the prices behind every cost. */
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

/** An explainer for prompt caching. The shared prefix is drawn once, each request shows how much of it was read back or stored again, and the money and time saved add up at the top. */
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
  const hits = results.filter((r) => r.kind !== 'write')
  const cost = results.reduce((s, r) => s + r.cost, 0)
  const uncached = results.reduce((s, r) => s + r.uncachedCost, 0)
  const savedPct = uncached ? (1 - cost / uncached) * 100 : 0
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
  const fast = avg(hits.map((r) => r.firstToken))
  const slow = avg(hits.map((r) => r.uncachedFirstToken))
  const speedup = fast ? slow / fast : 0

  const kinds = {
    write: { label: 'Cache write', icon: <HardDriveDownload size={iconSize.sm} aria-hidden="true" /> },
    hit: { label: 'Cache read', icon: <Zap size={iconSize.sm} aria-hidden="true" /> },
    partial: { label: 'Partial read', icon: <Split size={iconSize.sm} aria-hidden="true" /> },
  } as const

  const times2 = (x: number) => String(Number(x.toFixed(2)))
  let note = 'Send a request to see what the cache saves.'
  if (armed) note = `The ${changeLabel} changed. The next request can reuse the cache only up to that part.`
  else if (expired) note = `The cache expired after ${ttl >= 60 ? `${Math.round(ttl / 60)} minutes` : `${ttl} seconds`}. The next request stores the prefix again.`
  else if (last) {
    const read = model.inputPrice ? model.cacheReadPrice / model.inputPrice : 0
    const write = model.inputPrice ? model.cacheWritePrice / model.inputPrice : 0
    if (last.kind === 'hit') note = `Read ${tokensText(last.cachedTokens)} tokens from cache at ${times2(read)}x the price and processed ${tokensText(last.processedTokens)} new ones.`
    else if (last.kind === 'write') note = `Stored ${tokensText(last.writtenTokens)} tokens at ${times2(write)}x the price, so later requests can read them back.`
    else note = `The cache matched up to the ${segments[last.breakAt ?? 0]?.label.toLowerCase()}. ${tokensText(last.cachedTokens)} tokens were read and ${tokensText(last.writtenTokens)} stored again.`
  }

  const cacheLabel = !last ? 'Cache empty' : expired ? 'Cache expired' : `Cached, expires in ${clock(Math.ceil(remaining))}`
  const fill = live && ttl ? remaining / ttl : 0
  const tone = (i: number) => segments[i].color ?? tones[i % tones.length]
  const bar = (result: PromptCacheResult | undefined, fresh: number) => (
    <div className={styles.bar} aria-hidden="true">
      {segments.map((sg, i) => {
        const state = !result ? 'empty' : sg.tokens && segments.slice(0, i + 1).reduce((sum, x) => sum + x.tokens, 0) <= result.cachedTokens ? 'cached' : 'stored'
        return (
          <span key={sg.id} className={styles.part} style={{ '--c': tone(i), flexGrow: Math.sqrt(sg.tokens) } as CSSProperties}>
            <motion.i key={state} className={styles.paint} data-state={state} initial={reduced || !result ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={reduced ? transitions.instant : { ...transitions.spring, delay: i * stagger.item }} />
          </span>
        )
      })}
      <span className={styles.part} style={{ flexGrow: Math.sqrt(Math.max(fresh, 1)) }}><i className={styles.paint} data-state={result ? 'fresh' : 'empty'} /></span>
    </div>
  )

  return (
    <section ref={root} data-house="" className={cx(styles.root, className)} aria-label="Prompt cache">
      <header className={styles.head}>
        <div className={styles.headText}>
          <h3 className={styles.title}>Prompt caching</h3>
          <p className={styles.sub}>The shared prefix is stored once, then read back by later requests.</p>
        </div>
        <div className={styles.transport}>
          <Button variant="ghost" size="sm" iconOnly aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)}>
            {playing ? <Pause size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}
          </Button>
          <Button variant="ghost" size="sm" iconOnly aria-label="Start over" title="Start over" onClick={reset}><RotateCcw size={iconSize.md} aria-hidden="true" /></Button>
        </div>
      </header>

      <div className={styles.savings} role="group" aria-label="Savings so far">
        <p className={styles.stat}>
          <span className={styles.big}>{results.length ? <InlineCounter value={Math.abs(Math.round(savedPct))} suffix="%" label={savedPct < 0 ? 'Extra input cost' : 'Input cost saved'} /> : '0%'}</span>
          <span className={styles.statName}>{savedPct < 0 ? 'higher input cost so far' : 'lower input cost'}</span>
          <span className={styles.statSub}>{dollars(cost)} instead of {dollars(uncached)}</span>
        </p>
        <p className={styles.stat}>
          <span className={styles.big}>{hits.length ? <InlineCounter value={speedup} decimals={1} suffix="x" label="Times faster to first token" /> : '1.0x'}</span>
          <span className={styles.statName}>faster first token</span>
          <span className={styles.statSub}>{hits.length ? `${fast.toFixed(2)}s instead of ${slow.toFixed(2)}s` : 'After the first cache read'}</span>
        </p>
      </div>

      <div className={styles.prefix}>
        <div className={styles.prefixHead}>
          <h4 className={styles.h}>Shared prefix, {tokensText(prefix)} tokens</h4>
          <span className={styles.cacheState} data-live={live || undefined}>{cacheLabel}</span>
        </div>
        <div className={styles.life} aria-hidden="true"><span className={styles.lifeFill} style={{ transform: `scaleX(${fill})` }} /></div>
        <ul className={styles.legend} aria-label="Prefix parts">
          {segments.map((sg, i) => (
            <li key={sg.id} data-changed={(armed && i === breakIndex) || undefined} style={{ '--c': tone(i) } as CSSProperties}>
              <i className={styles.swatch} aria-hidden="true" />
              <span>{sg.label}</span>
              <span className={styles.count}>{tokensText(sg.tokens)}</span>
            </li>
          ))}
        </ul>
      </div>

      <ol className={styles.requests} aria-label="Requests in time order">
        {rounds.map((req, i) => {
          const r = results[i]
          const k = r ? kinds[r.kind] : null
          return (
            <li key={i} className={styles.request} data-kind={r?.kind}>
              <div className={styles.requestTop}>
                <span className={styles.ask}>{req.message ?? `Request ${i + 1}`}</span>
                <AnimatePresence initial={false} mode="popLayout">
                  {r && k ? (
                    <motion.span key={r.kind} className={styles.kind} data-kind={r.kind} {...(reduced ? {} : fade)}>{k.icon}{k.label}</motion.span>
                  ) : <span className={styles.waiting}>Not sent</span>}
                </AnimatePresence>
              </div>
              {bar(r, req.tokens)}
              <AnimatePresence initial={false}>
                {r && (
                  <motion.div className={styles.clip} {...(reduced ? {} : collapse)}>
                    <p className={styles.metrics}>
                      <span>{clock(r.time)}</span>
                      <span>{tokensText(r.processedTokens)} processed</span>
                      <span>{dollars(r.cost)}</span>
                      <span>{r.firstToken.toFixed(2)}s to first token</span>
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          )
        })}
      </ol>
      <p className={styles.key}>
        <span><i data-state="stored" aria-hidden="true" />Written to cache</span>
        <span><i data-state="cached" aria-hidden="true" />Read from cache</span>
        <span><i data-state="fresh" aria-hidden="true" />New message</span>
      </p>

      <div className={styles.noteBox} role="status" aria-live="polite">
        <AnimatePresence mode="popLayout" initial={false}>
          {/* The old sentence leaves before the new one appears, so the two are never read on top of each other. */}
          <motion.p key={note} className={styles.note} {...(reduced ? {} : { ...fade, exit: { opacity: 0, transition: transitions.instant }, transition: { ...transitions.enter, delay: duration.instant } })}>{note}</motion.p>
        </AnimatePresence>
      </div>

      <div className={styles.actions}>
        <Button onClick={step}>
          <Send size={iconSize.sm} aria-hidden="true" />
          {n >= rounds.length ? 'Let the cache expire' : 'Send next request'}
        </Button>
        {changeSegment && breakIndex >= 0 && (
          <Button variant={armed ? 'soft' : 'ghost'} aria-pressed={armed} onClick={() => setArmed(!armed)}>
            <PencilLine size={iconSize.sm} aria-hidden="true" />
            Change the {changeLabel}
          </Button>
        )}
      </div>
      <p className={styles.prices}>{model.name}, per million tokens: input {dollars(model.inputPrice, 2)}, cache write {dollars(model.cacheWritePrice, 2)}, cache read {dollars(model.cacheReadPrice, 2)}.</p>
    </section>
  )
}

/** Shows why a shared prompt prefix is cheaper the second time. Illustrative prices. */
export function CacheVisualizer(props: PromptCacheProps) {
  return <PromptCache {...props} />
}

export { CacheVisualizerDemo } from './cache-visualizer-demo'
