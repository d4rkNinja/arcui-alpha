'use client'
import { motion } from 'motion/react'
import { Aperture, Asterisk, Check, Eye, EyeOff, Sparkle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx, seeded } from '../../../utilities/cx'
import s from './model-benchmark.module.css'

export type RaceModel = { id: string; name: string; mark: ReactNode; color?: string }
export type RaceToken = { text: string; at: number }
export type RaceAnswer = { status: 'waiting' | 'streaming' | 'done' | 'error'; tokens: RaceToken[]; error?: string }

const markIcon = (Icon: typeof Asterisk) => <Icon size={16} aria-hidden="true" />
const sampleModels: RaceModel[] = [
  { id: 'claude', name: 'Claude Opus 5.5', mark: <span style={{ color: 'var(--tone-rose)', display: 'grid' }}>{markIcon(Asterisk)}</span>, color: 'color-mix(in oklab, var(--warning) 80%, var(--danger))' },
  { id: 'gpt', name: 'GPT-6.1 Sol', mark: <span style={{ color: 'var(--foreground)', display: 'grid' }}>{markIcon(Aperture)}</span>, color: 'var(--success)' },
  { id: 'gemini', name: 'Gemini 4 Argon', mark: <span style={{ color: 'var(--link-accent)', display: 'grid' }}>{markIcon(Sparkle)}</span>, color: 'var(--link-accent)' },
]
type Script = { prompt: string; texts: Record<string, string>; times: Record<string, [number, number]> }
const scripts: Script[] = [
  {
    prompt: 'Reply to Nora, her order came two days late',
    texts: {
      claude: 'Hi Nora, this one is on us. Our Reno warehouse packed your order two days late, so I refunded the $14.95 shipping.',
      gpt: 'Hi Nora, sorry for the wait. A carrier delay held up your package. Here is 10% off your next order: NORA10.',
      gemini: 'Hi Nora, I am sorry your order was late. Would you like a $15 credit or a refund of the shipping cost?',
    },
    times: { claude: [0.8, 2.9], gpt: [1.4, 3.5], gemini: [0.45, 1.6] },
  },
  {
    prompt: 'Write a one line status update for the 2.8 release',
    texts: {
      claude: 'Release 2.8 is on track for Thursday, with two checkout fixes still in review.',
      gpt: 'Version 2.8 ships Thursday if the two open checkout fixes pass review today.',
      gemini: 'The 2.8 release is on schedule, pending review of two checkout fixes.',
    },
    times: { claude: [0.7, 2.2], gpt: [1.1, 2.6], gemini: [0.5, 1.5] },
  },
  {
    prompt: 'Explain proration to a new support agent',
    texts: {
      claude: 'Proration charges a customer only for the days they used. If they upgrade on day ten, they pay the difference for the rest of the month.',
      gpt: 'When a plan changes mid cycle, we credit the unused days on the old plan and bill the remaining days on the new one.',
      gemini: 'Proration splits a bill by days used. A mid month upgrade credits the old plan and charges the new plan for what is left.',
    },
    times: { claude: [0.9, 3.4], gpt: [1.3, 3.1], gemini: [0.6, 2.4] },
  },
]

const hash = (t: string) => Array.from(t).reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 5)
function buildAnswers(script: Script): Record<string, RaceAnswer> {
  const out: Record<string, RaceAnswer> = {}
  for (const [id, text] of Object.entries(script.texts)) {
    const words = text.match(/\S+\s*/g) ?? []
    const [from, to] = script.times[id]
    const rnd = seeded(hash(id + text))
    const ats = words.map((_, k) => from + (to - from) * (words.length < 2 ? 0 : k / (words.length - 1)) + (k && k < words.length - 1 ? (rnd() - 0.5) * ((to - from) / words.length) * 0.8 : 0))
    ats.sort((a, b) => a - b)
    out[id] = { status: 'done', tokens: words.map((w, k) => ({ text: w, at: +ats[k].toFixed(3) })) }
  }
  return out
}

const sampleWins: Record<string, number> = { claude: 6, gpt: 3, gemini: 5 }
const fmtT = (t: number) => `${t.toFixed(1)}s`

/** Props for the model race. */
export type ModelBenchmarkProps = {
  /** What was asked. Defaults to the sample prompt for the current round. */
  prompt?: string
  /** Two to four models. */
  models?: RaceModel[]
  /** Answers by model id. Leave out to play the built in simulated race. */
  answers?: Record<string, RaceAnswer>
  /** Change it with every prompt. Clears the kept answer and, in blind mode, shuffles the models. */
  round?: string | number
  /** The kept model, controlled. */
  kept?: string | null
  /** The kept model at first render when uncontrolled. */
  defaultKept?: string | null
  /** Called when an answer is kept, or null when that is taken back. */
  onKeep?: (id: string | null) => void
  /** Wins by model id, the kept answer included. */
  wins?: Record<string, number>
  /** Hides marks, names, colours and wins until an answer is kept. Controlled. */
  blind?: boolean
  /** Blind mode at first render when uncontrolled. */
  defaultBlind?: boolean
  /** Called when blind mode is switched. */
  onBlindChange?: (blind: boolean) => void
  /** Shows Retry on a model that failed. */
  onRetry?: (id: string) => void
  /** Starts the next prompt. Leave it out for no button, except in the built in race. */
  onNext?: () => void
  /** Shortest time axis in seconds. It grows when a model needs longer. */
  span?: number
  /** Lines reserved for each answer. */
  lines?: number
  /** Extra class on the card. */
  className?: string
  /** Inline styles. */
  style?: CSSProperties
}

/** One prompt to several models: a live race of tokens, the answers side by side, and you keep the best one. Sample answers. */
export function ModelBenchmark({ prompt, models = sampleModels, answers, round, kept, defaultKept = null, onKeep, wins, blind, defaultBlind = false, onBlindChange, onRetry, onNext, span = 3, lines = 6, className, style }: ModelBenchmarkProps) {
  const reduced = useReducedMotion()
  const simulated = !answers
  const [simRound, setSimRound] = useState(0)
  const roundKey = round ?? simRound
  const script = scripts[simRound % scripts.length]
  const sim = useMemo(() => buildAnswers(script), [script])
  const data = answers ?? sim
  const [t, setT] = useState(99)
  const [innerKept, setInnerKept] = useState<string | null>(defaultKept)
  const [innerBlind, setInnerBlind] = useState(defaultBlind)
  const [scrub, setScrub] = useState<number | null>(null)
  const [seenRound, setSeenRound] = useState(roundKey)
  const plot = useRef<HTMLDivElement>(null)
  const keptId = kept !== undefined ? kept : innerKept
  const isBlind = blind ?? innerBlind

  if (seenRound !== roundKey) { setSeenRound(roundKey); setInnerKept(null) }
  useEffect(() => { if (reduced) setT(99) }, [reduced])

  const maxAt = Math.max(0, ...Object.values(data).flatMap((a) => a.tokens.map((k) => k.at)))
  useInterval(() => setT((v) => v + 0.05), simulated && t < maxAt + 0.2 && !reduced ? 50 : null)
  const view = scrub ?? (simulated ? t : Infinity)
  const domain = Math.max(span, Math.ceil(maxAt + 0.001))

  const order = useMemo(() => {
    if (!isBlind) return models
    const r = seeded(hash(String(roundKey)) + 3)
    return models.map((m) => [r(), m] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])
  }, [models, isBlind, roundKey])
  const hidden = isBlind && keptId === null
  const letters = 'ABCD'

  const keep = (id: string) => {
    const next = keptId === id ? null : id
    setInnerKept(next)
    onKeep?.(next)
  }
  const toggleBlind = () => { setInnerBlind(!isBlind); onBlindChange?.(!isBlind) }
  const next = () => { if (onNext) onNext(); else { setSimRound((r) => r + 1); setT(reduced ? 99 : 0); setInnerKept(null) } }
  const showNext = !!onNext || simulated

  const info = order.map((m, i) => {
    const a: RaceAnswer = data[m.id] ?? { status: 'waiting', tokens: [] }
    const seen = a.tokens.filter((k) => k.at <= view)
    const total = a.tokens.length
    const complete = total > 0 && seen.length === total && a.status !== 'streaming' && a.status !== 'waiting' && a.status !== 'error'
    const status = a.status === 'error' ? 'error' : seen.length === 0 ? 'waiting' : complete ? 'done' : 'streaming'
    return { m, i, a, seen, total, status, label: hidden ? `Model ${letters[i]}` : m.name, color: hidden ? 'var(--text-muted)' : m.color ?? 'var(--link-accent)' }
  })

  const sx = (at: number) => (at / domain) * 100
  const winsMap = wins ?? sampleWins
  const winCount = (id: string) => (winsMap[id] ?? 0) + (wins ? 0 : keptId === id ? 1 : 0)

  const onMove = (e: PointerEvent) => {
    const r = plot.current?.getBoundingClientRect()
    if (!r || !r.width) return
    setScrub(Math.max(0, Math.min(domain, ((e.clientX - r.left) / r.width) * domain)))
  }

  return (
    <section className={cx(s.card, className)} style={style} aria-label="Model race">
      <header className={s.head}>
        <h3 className={s.prompt}>{prompt ?? (simulated ? script.prompt : '')}</h3>
        <button type="button" className={cx(s.icon, isBlind && s.on)} aria-pressed={isBlind} aria-label="Blind test" onClick={toggleBlind}>{isBlind ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}</button>
        {showNext && <button type="button" className={s.next} onClick={next}>Next</button>}
      </header>

      <div className={s.chart}>
        <div ref={plot} className={s.plot} onPointerMove={onMove} onPointerLeave={() => setScrub(null)} role="img" aria-label={`Race of ${info.length} models: ${info.map((x) => `${x.label} ${x.status === 'done' ? `finished in ${fmtT(x.seen[x.seen.length - 1].at)}` : x.status}`).join(', ')}`}>
          {Array.from({ length: domain + 1 }, (_, k) => <span key={k} className={s.grid} style={{ left: `${sx(k)}%` }} />)}
          <span className={s.base} />
          <svg className={s.svg} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {info.map((x) => {
              const n = x.total
              if (!x.seen.length) return null
              const y = (k: number) => 100 - (k / n) * 74
              let d = `M ${sx(x.seen[0].at)} 100 V ${y(1)}`
              x.seen.forEach((k, idx) => { if (idx) d += ` H ${sx(k.at)} V ${y(idx + 1)}` })
              const last = x.seen[x.seen.length - 1]
              const area = `${d} L ${sx(last.at)} 100 L ${sx(x.seen[0].at)} 100 Z`
              return (
                <g key={x.m.id} style={{ color: x.color }} className={s.series} data-kept={keptId === x.m.id || undefined} data-dim={(keptId && keptId !== x.m.id) || undefined}>
                  <path d={area} className={s.area} />
                  <path d={d} className={s.line} />
                  {keptId === x.m.id && !reduced && <path key={`${roundKey}-${keptId}`} d={d} pathLength={1} className={s.sweep} />}
                </g>
              )
            })}
          </svg>
          {info.map((x) => {
            if (!x.seen.length) return null
            const first = x.seen[0]
            const last = x.seen[x.seen.length - 1]
            const top = 100 - (x.seen.length / x.total) * 74
            return (
              <span key={x.m.id} style={{ color: x.color }}>
                <span className={s.dot} style={{ left: `${sx(first.at)}%`, bottom: 0 }} />
                <span className={s.dot} style={{ left: `${sx(last.at)}%`, bottom: `${100 - top}%` }} />
                {x.status === 'done' && <span className={s.time} style={{ left: `${sx(last.at)}%`, bottom: `calc(${100 - top}% + var(--space-3))` }}>{fmtT(last.at)}</span>}
              </span>
            )
          })}
          {scrub !== null && <span className={s.cursor} style={{ left: `${sx(scrub)}%` }} />}
        </div>
        <div className={s.axis} aria-hidden="true">{Array.from({ length: domain + 1 }, (_, k) => <span key={k} style={{ left: `${sx(k)}%` }}>{k}s</span>)}</div>
      </div>

      <div className={s.answers} style={{ '--lines': lines, '--cols': info.length } as CSSProperties}>
        {info.map((x) => (
          <motion.article key={x.m.id} layout={reduced ? false : 'position'} transition={transitions.layout} className={s.answer} data-kept={keptId === x.m.id || undefined} aria-label={`${x.label} answer`} aria-busy={x.status === 'streaming' || undefined}>
            <header className={s.who}>
              <span className={s.mark} aria-hidden="true">{hidden ? <i className={s.blindMark}>{letters[x.i]}</i> : x.m.mark}</span>
              <span className={s.name}>{x.label}</span>
              <button type="button" className={cx(s.keep, s.keepTop)} aria-pressed={keptId === x.m.id} onClick={() => keep(x.m.id)}>{keptId === x.m.id ? 'Kept' : 'Keep'}</button>
            </header>
            <p className={s.text}>
              {x.status === 'error' ? <span className={s.err}>{x.a.error ?? 'This model failed.'}{onRetry && <button type="button" className={s.retry} onClick={() => onRetry(x.m.id)}>Retry</button>}</span> : x.seen.map((k) => k.text).join('')}
              {x.status === 'streaming' && <span className={s.caret} aria-hidden="true" />}
            </p>
            <footer className={s.foot}>
              <span className={s.wins} role="img" aria-label={hidden ? 'Wins hidden in blind mode' : `${winCount(x.m.id)} wins`} style={{ color: x.color }}>
                {!hidden && Array.from({ length: winCount(x.m.id) }, (_, k) => <motion.i key={k} initial={reduced || k < (winsMap[x.m.id] ?? 0) ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={transitions.press} />)}
              </span>
              <button type="button" className={s.keep} aria-pressed={keptId === x.m.id} onClick={() => keep(x.m.id)}>{keptId === x.m.id ? <><Check size={14} aria-hidden="true" />Kept</> : 'Keep'}</button>
            </footer>
          </motion.article>
        ))}
      </div>
      <div className={s.sr} role="status" aria-live="polite">{keptId ? `Kept ${models.find((m) => m.id === keptId)?.name ?? 'an answer'}` : ''}</div>
    </section>
  )
}
