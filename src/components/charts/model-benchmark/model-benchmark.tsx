'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { motion } from 'motion/react'
import { Check, Eye, EyeOff } from 'lucide-react'
import { useEffect, useMemo, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx, seeded } from '../../../utilities/cx'
import { reefArt, soundingArt, tillerArt, type ArtPiece } from './model-benchmark-art'
import s from './model-benchmark.module.css'
import { ChartFrame } from '../core/chart'

export type RaceModel = { id: string; name: string; mark: ReactNode; color?: string }
export type RaceToken = { text: string; at: number }
export type RaceAnswer = { status: 'waiting' | 'streaming' | 'done' | 'error'; tokens: RaceToken[]; error?: string }

function Art({ piece }: { piece: ArtPiece }) {
  return (
    <svg className={s.art} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      {piece.shapes.map((sh) => (sh.kind === 'fill' ? <path key={sh.d} d={sh.d} fill="currentColor" /> : <path key={sh.d} d={sh.d} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />))}
    </svg>
  )
}

const sampleModels: RaceModel[] = [
  { id: 'tiller', name: 'Tiller 5', mark: <Art piece={tillerArt} />, color: 'var(--series-1)' },
  { id: 'sounding', name: 'Sounding Lite', mark: <Art piece={soundingArt} />, color: 'var(--series-2)' },
  { id: 'reefpoint', name: 'Reefpoint 2', mark: <Art piece={reefArt} />, color: 'var(--series-4)' },
]
type Script = { prompt: string; texts: Record<string, string>; times: Record<string, [number, number]> }
const scripts: Script[] = [
  {
    prompt: 'Write a notice for parents: the Friday night sail is postponed until the fog lifts',
    texts: {
      tiller: 'Dear families, tonight\u2019s sail stays ashore while fog sits over the harbour mouth. The duty skipper will check the view at six and message everyone by half past. If we cannot go, we sail next Friday instead.',
      sounding: 'The Friday night sail is on hold because of fog. We will decide at six and message you by 6:30. Nobody needs to travel before then.',
      reefpoint: 'Night sail on hold for fog. Decision at six, message by 6:30.',
    },
    times: { tiller: [0.9, 3.1], sounding: [1.3, 3.4], reefpoint: [0.5, 1.5] },
  },
  {
    prompt: 'Tell a first week pupil what to do when the dinghy tips over',
    texts: {
      tiller: 'Stay calm and stay with the boat. Swim to the daggerboard, hold it, and call out. Your coach will bring the rescue boat alongside and show you how to right the dinghy together.',
      sounding: 'If the boat tips, hold on to it. A dinghy floats, and the coach is always close. Climb on the daggerboard to help it up once you hear the call.',
      reefpoint: 'Hold the boat, shout, wait for the coach.',
    },
    times: { tiller: [0.8, 2.8], sounding: [1.2, 3.0], reefpoint: [0.4, 1.2] },
  },
  {
    prompt: 'Give the harbour board one line about Sunday launch times',
    texts: {
      tiller: 'Sunday boats launch from the east slip at 9:15 and 13:45, and every crew must be back on the pontoon within ten minutes of the horn.',
      sounding: 'Sunday launches are at 9:15 and 13:45 from the east slip, with a ten minute return window after the horn.',
      reefpoint: 'Launch 9:15 and 13:45, east slip.',
    },
    times: { tiller: [1.0, 3.3], sounding: [1.4, 3.0], reefpoint: [0.6, 1.8] },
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

const sampleWins: Record<string, number> = { tiller: 4, sounding: 7, reefpoint: 2 }
const fmtT = (t: number) => `${t.toFixed(1)}s`
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
const STEP = 0.25

/** Props for the answer comparison. */
export type ModelBenchmarkProps = {
  /** What was asked. Defaults to the sample question for the current round. */
  prompt?: string
  /** Two to four assistants. */
  models?: RaceModel[]
  /** Answers by assistant id. Leave out to play the built in simulated comparison. */
  answers?: Record<string, RaceAnswer>
  /** Change it with every question. Clears the picked answer and, when names are hidden, reshuffles the rows. */
  round?: string | number
  /** The picked assistant, controlled. */
  kept?: string | null
  /** The picked assistant at first render when uncontrolled. */
  defaultKept?: string | null
  /** Called when an answer is picked, or null when that is taken back. */
  onKeep?: (id: string | null) => void
  /** Pick counts by assistant id, the current pick included. */
  wins?: Record<string, number>
  /** Hides marks, names, colours and counts until an answer is picked. Controlled. */
  blind?: boolean
  /** Hidden names at first render when uncontrolled. */
  defaultBlind?: boolean
  /** Called when hidden names are switched. */
  onBlindChange?: (blind: boolean) => void
  /** Shows Try again on a row that stopped early. */
  onRetry?: (id: string) => void
  /** Asks the next question. Leave it out for no button, except in the built in comparison. */
  onNext?: () => void
  /** Shortest time scale in seconds. It grows when an assistant needs longer. */
  span?: number
  /** Lines reserved for each answer. */
  lines?: number
  /** Extra class on the root. */
  className?: string
  /** Inline styles. */
  style?: CSSProperties
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
  /** Message when there is nothing to draw. */
  emptyLabel?: string
}

/** One question put to several assistants, answers side by side on a shared clock. Watch the words arrive, move the clock from the footer, then pick the answer you like best. Sample answers. */
export function ModelBenchmark({ prompt, models = sampleModels, answers, round, kept, defaultKept = null, onKeep, wins, blind, defaultBlind = false, onBlindChange, onRetry, onNext, span = 3, lines = 3, className, style, loading = false, emptyLabel = 'No models to compare' }: ModelBenchmarkProps) {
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
  const keptId = kept !== undefined ? kept : innerKept
  const isBlind = blind ?? innerBlind

  if (seenRound !== roundKey) { setSeenRound(roundKey); setInnerKept(null) }
  useEffect(() => { if (reduced) setT(99) }, [reduced])

  const maxAt = Math.max(0, ...Object.values(data).flatMap((a) => a.tokens.map((k) => k.at)))
  useInterval(() => setT((v) => v + 0.05), simulated && t < maxAt + 0.2 && !reduced ? 50 : null)
  const view = scrub ?? (simulated ? t : Infinity)
  const domain = Math.max(span, Math.ceil(maxAt + 0.001))
  const clock = Number.isFinite(view) ? clamp(view, 0, domain) : domain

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
    return { m, i, a, seen, total, status, label: hidden ? `Entry ${letters[i]}` : m.name, color: hidden ? 'var(--text-muted)' : m.color ?? 'var(--accent)' }
  })

  const sx = (at: number) => (at / domain) * 100
  const winsMap = wins ?? sampleWins
  const winCount = (id: string) => (winsMap[id] ?? 0) + (wins ? 0 : keptId === id ? 1 : 0)
  const mostWins = Math.max(1, ...models.map((m) => winCount(m.id)))

  const onMove = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    if (!r.width) return
    setScrub(clamp(((e.clientX - r.left) / r.width) * domain, 0, domain))
  }
  const onClockKey = (e: KeyboardEvent<HTMLDivElement>) => {
    let n: number | null = null
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') n = clock + STEP
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') n = clock - STEP
    else if (e.key === 'Home') n = 0
    else if (e.key === 'End') n = domain
    else if (e.key === 'Escape') { setScrub(null); return }
    if (n === null) return
    e.preventDefault()
    setScrub(clamp(n, 0, domain))
  }

  const statusText = (x: (typeof info)[number]) => {
    if (x.status === 'error') return 'Stopped early'
    if (x.status === 'waiting') return 'Not started'
    if (x.status === 'done') return `Done in ${fmtT(x.seen[x.seen.length - 1].at)}`
    return 'Writing now'
  }

  return (
    <ChartFrame loading={loading} shape="rows" empty={models.length === 0} message={emptyLabel}><section data-house="" className={cx(s.card, className)} style={style} aria-label="Answer comparison">
      <header className={s.head}>
        <h3 className={s.prompt}>{prompt ?? (simulated ? script.prompt : '')}</h3>
        <div className={s.tools}>
          <button type="button" className={cx(s.tool, isBlind && s.on)} aria-pressed={isBlind} onClick={toggleBlind}>
            {isBlind ? <EyeOff size={iconSize.sm} aria-hidden="true" /> : <Eye size={iconSize.sm} aria-hidden="true" />}
            Hide names
          </button>
          {showNext && <button type="button" className={s.tool} onClick={next}>Next question</button>}
        </div>
      </header>

      <div className={s.board} style={{ '--lines': lines, '--ticks': domain } as CSSProperties}>
        {info.map((x) => {
          const first = x.seen[0]
          const last = x.seen[x.seen.length - 1]
          const lane = { '--lane': x.color } as CSSProperties
          const count = winCount(x.m.id)
          return (
            <motion.article key={x.m.id} layout={reduced ? false : 'position'} transition={transitions.layout} className={s.lane} style={lane} data-kept={keptId === x.m.id || undefined} aria-label={`${x.label} row`} aria-busy={x.status === 'streaming' || undefined}>
              {keptId === x.m.id && <span key={`${roundKey}-${x.m.id}`} className={s.flag} aria-hidden="true" />}
              <div className={s.who}>
                <div className={s.name}>
                  <span className={s.badge} aria-hidden="true">{hidden ? <i className={s.blindMark}>{letters[x.i]}</i> : x.m.mark}</span>
                  <span className={s.label}>{x.label}</span>
                </div>
                <div className={s.wins}>
                  <span className={s.winText}>{hidden ? 'Counts hidden' : `${count} ${count === 1 ? 'pick' : 'picks'}`}</span>
                  <span className={s.meter} aria-hidden="true">
                    {!hidden && <motion.i className={s.meterFill} style={{ width: `${(count / mostWins) * 100}%` }} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={transitions.spring} />}
                  </span>
                </div>
                <button type="button" className={s.keep} aria-pressed={keptId === x.m.id} onClick={() => keep(x.m.id)}>
                  {keptId === x.m.id ? <><Check size={iconSize.sm} aria-hidden="true" />Picked</> : 'Pick'}
                  <span className={s.sr}> {x.label}</span>
                </button>
              </div>
              <div className={s.run}>
                <div className={s.track} onPointerMove={onMove} onPointerLeave={() => setScrub(null)} role="img" aria-label={`${x.label}: ${x.total ? `${x.seen.length} of ${x.total} words` : 'no words yet'}`}>
                  {first && last && <span className={s.fill} style={{ left: `${sx(first.at)}%`, width: `${sx(last.at) - sx(first.at)}%` }} />}
                  {x.seen.map((k, idx) => <span key={idx} className={s.wake} style={{ left: `${sx(k.at)}%` }} />)}
                  {first && <span className={s.start} style={{ left: `${sx(first.at)}%` }} />}
                  {last && <span className={s.boat} data-done={x.status === 'done' || undefined} style={{ left: `${sx(last.at)}%` }} />}
                  {scrub !== null && <span className={s.cursor} style={{ left: `${sx(scrub)}%` }} />}
                </div>
                <p className={s.text}>
                  {x.status === 'error' ? <span className={s.err}>{x.a.error ?? 'This assistant stopped before the end.'}{onRetry && <button type="button" className={s.retry} onClick={() => onRetry(x.m.id)}>Try again</button>}</span> : x.seen.map((k) => k.text).join('')}
                  {x.status === 'streaming' && <span className={s.caret} aria-hidden="true" />}
                </p>
                <p className={s.state}>{statusText(x)}</p>
              </div>
            </motion.article>
          )
        })}

        <div className={s.clockRow}>
          <div className={s.clockCell}>
            <div
              className={s.ruler}
              role="slider"
              tabIndex={0}
              aria-label="Shared clock"
              aria-valuemin={0}
              aria-valuemax={domain}
              aria-valuenow={+clock.toFixed(2)}
              aria-valuetext={`${fmtT(clock)} after the question`}
              onKeyDown={onClockKey}
              onBlur={() => setScrub(null)}
            >
              {Array.from({ length: domain + 1 }, (_, k) => <span key={k} className={s.mark} style={{ left: `${sx(k)}%` }}>{k}s</span>)}
            </div>
          </div>
          <p className={s.readout}>Clock at {fmtT(clock)}</p>
        </div>
      </div>
      <div className={s.sr} role="status" aria-live="polite">{keptId ? `Picked ${models.find((m) => m.id === keptId)?.name ?? 'an answer'}` : ''}</div>
    </section></ChartFrame>
  )
}
