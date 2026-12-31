'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Check } from 'lucide-react'
import { useEffect, useMemo, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { seeded } from '../../../utilities/cx'
import { dotsMark, ringMark, squareMark, type ArtPiece } from './model-benchmark-art'
import s from './model-benchmark.module.css'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Switch } from '../../inputs/switch/switch'
import { ChartState } from '../core/chart'
import { ChartCard, ChartDemo, ChartHeadline } from '../radial-chart/radial-chart-card'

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
  { id: 'large', name: 'Northbeam Large', mark: <Art piece={ringMark} />, color: 'var(--series-1)' },
  { id: 'small', name: 'Northbeam Small', mark: <Art piece={squareMark} />, color: 'var(--series-2)' },
  { id: 'quill', name: 'Quill 2', mark: <Art piece={dotsMark} />, color: 'var(--series-4)' },
]
type Script = { topic: string; prompt: string; texts: Record<string, string>; times: Record<string, [number, number]> }
const scripts: Script[] = [
  {
    topic: 'Refund',
    prompt: 'Draft a reply to a customer who was charged twice this month',
    texts: {
      large: 'Sorry about the double charge. I can see two payments for your March invoice, and I have refunded the second one. It should reach your card in three to five working days. Your plan stays active, and nothing else is needed from you.',
      small: 'Sorry for the trouble. You were charged twice for March, so I have refunded one payment. It should arrive in three to five working days.',
      quill: 'Refunded the duplicate March charge. Expect it in 3 to 5 working days.',
    },
    times: { large: [0.9, 3.1], small: [0.7, 2.2], quill: [0.5, 1.4] },
  },
  {
    topic: 'Release note',
    prompt: 'Summarise the new API key scopes in two sentences for the changelog',
    texts: {
      large: 'API keys can now be limited to the routes they need, with read, write and admin scopes. Existing keys keep full access until you narrow them in Settings.',
      small: 'You can now give each API key read, write or admin scope. Existing keys keep full access.',
      quill: 'API keys now support scopes. Old keys are unchanged.',
    },
    times: { large: [0.8, 2.8], small: [0.6, 1.9], quill: [0.4, 1.1] },
  },
  {
    topic: 'Incident',
    prompt: 'Write a status page update: exports are delayed, no data is lost',
    texts: {
      large: 'Exports are running late because of a backlog in our job queue. No data has been lost, and every queued export will finish. We expect to be caught up within an hour and will post here when we are.',
      small: 'Exports are delayed by a queue backlog. No data is lost. We expect to catch up within an hour.',
      quill: 'Exports delayed. No data lost. Update within an hour.',
    },
    times: { large: [1.0, 3.3], small: [0.8, 2.1], quill: [0.6, 1.5] },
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

const sampleWins: Record<string, number> = { large: 14, small: 9, quill: 3 }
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
  /** The card title. */
  title?: string
  /** Extra class on the card. */
  className?: string
  /** Inline styles on the board of answers. */
  style?: CSSProperties
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
  /** Message when there is nothing to draw. */
  emptyLabel?: string
}

/** One prompt put to several models, answers side by side on a shared clock under the fastest time. Scrub any track to replay the words, then pick the answer you like best. Sample answers. */
export function ModelBenchmark({ prompt, models = sampleModels, answers, round, kept, defaultKept = null, onKeep, wins, blind, defaultBlind = false, onBlindChange, onRetry, onNext, span = 3, lines = 3, title = 'Model comparison', className, style, loading = false, emptyLabel = 'No models to compare' }: ModelBenchmarkProps) {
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
  // Hiding names takes the pick back, because a pick reveals them.
  const toggleBlind = () => { if (!isBlind && keptId !== null) { setInnerKept(null); onKeep?.(null) } setInnerBlind(!isBlind); onBlindChange?.(!isBlind) }
  const ask = (index: number) => { setSimRound(index); setT(reduced ? 99 : 0); setInnerKept(null); setScrub(null) }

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

  const finished = info.filter((x) => x.status === 'done').map((x) => ({ x, at: x.seen[x.seen.length - 1].at }))
  const fastest = finished.length ? finished.reduce((a, b) => (b.at < a.at ? b : a)) : null
  const empty = models.length === 0
  const question = prompt ?? (simulated ? script.prompt : '')

  return (
    <ChartCard
      className={className}
      title={title}
      detail={question}
      actions={onNext
        ? <Button size="sm" variant="secondary" onClick={onNext}>Next question</Button>
        : simulated ? <SegmentedControl label="Prompt" value={String(simRound % scripts.length)} onValueChange={(v) => ask(Number(v))} options={scripts.map((q, i) => ({ value: String(i), label: q.topic }))} /> : undefined}
    >
      <ChartHeadline
        loading={loading}
        empty={empty}
        value={fastest?.at}
        text={fastest ? undefined : '-'}
        decimals={1}
        suffix="s"
        caption={fastest ? `Fastest full answer so far, ${fastest.x.label}` : 'Waiting for the first full answer'}
      />
      {/* Reordered rows fade in as one board, so they never slide across each other. */}
      {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} height={360} shape="rows" message={emptyLabel} /> : (
        <AnimatePresence mode="wait" initial={false}>
        <motion.div key={order.map((m) => m.id).join()} className={s.board} style={{ ...style, '--lines': lines } as CSSProperties} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.instant }} transition={transitions.enter}>
          {info.map((x) => {
            const first = x.seen[0]
            const last = x.seen[x.seen.length - 1]
            const count = winCount(x.m.id)
            const picked = keptId === x.m.id
            return (
              <article key={x.m.id} className={s.lane} style={{ '--lane': x.color } as CSSProperties} data-kept={picked || undefined} aria-label={`${x.label} row`} aria-busy={x.status === 'streaming' || undefined}>
                <div className={s.who}>
                  <span className={s.badge} aria-hidden="true">{hidden ? <i className={s.blindMark}>{letters[x.i]}</i> : x.m.mark}</span>
                  <div className={s.names}>
                    <span className={s.label}>{x.label}</span>
                    <span className={s.state}>{statusText(x)}{!hidden && `, ${count} ${count === 1 ? 'pick' : 'picks'}`}</span>
                  </div>
                  <Button size="sm" variant={picked ? 'primary' : 'secondary'} aria-pressed={picked} onClick={() => keep(x.m.id)}>
                    {picked && <Check size={iconSize.sm} aria-hidden="true" />}
                    {picked ? 'Picked' : 'Pick'}
                    <span className={s.sr}> {x.label}</span>
                  </Button>
                </div>
                <p className={s.text}>
                  {x.status === 'error' ? <span className={s.err}>{x.a.error ?? 'This model stopped before the end.'}{onRetry && <Button size="xs" variant="ghost" onClick={() => onRetry(x.m.id)}>Try again</Button>}</span> : x.seen.map((k) => k.text).join('')}
                  {x.status === 'streaming' && <span className={s.caret} aria-hidden="true" />}
                </p>
                <div className={s.track} onPointerMove={onMove} onPointerLeave={() => setScrub(null)} role="img" aria-label={`${x.label}: ${x.total ? `${x.seen.length} of ${x.total} words` : 'no words yet'}`}>
                  <span className={s.rail} />
                  {first && last && <span className={s.fill} style={{ left: `${sx(first.at)}%`, width: `${sx(last.at) - sx(first.at)}%` }} />}
                  {last && <span className={s.head} data-done={x.status === 'done' || undefined} style={{ left: `${sx(last.at)}%` }} />}
                  {scrub !== null && <span className={s.cursor} style={{ left: `${sx(scrub)}%` }} />}
                </div>
              </article>
            )
          })}

          <div
            className={s.ruler}
            role="slider"
            tabIndex={0}
            aria-label="Shared clock"
            aria-valuemin={0}
            aria-valuemax={domain}
            aria-valuenow={+clock.toFixed(2)}
            aria-valuetext={`${fmtT(clock)} after the question`}
            onPointerMove={onMove}
            onPointerLeave={() => setScrub(null)}
            onKeyDown={onClockKey}
            onBlur={() => setScrub(null)}
          >
            {Array.from({ length: domain + 1 }, (_, k) => <span key={k} className={s.mark} style={{ left: `${sx(k)}%` }}>{k}s</span>)}
          </div>
        </motion.div>
        </AnimatePresence>
      )}
      {!loading && !empty && (
        <div className={s.foot}>
          <Switch label="Hide names" checked={isBlind} onCheckedChange={toggleBlind} />
          <span>Clock at {fmtT(clock)}</span>
        </div>
      )}
      <div className={s.sr} role="status" aria-live="polite">{keptId ? `Picked ${models.find((m) => m.id === keptId)?.name ?? 'an answer'}` : ''}</div>
    </ChartCard>
  )
}

/** The comparison card with its loading and empty states one click away. */
export function ModelBenchmarkDemo() {
  return (
    <ChartDemo label="Model comparison" note="Sample answers, replayed">
      {({ loading, empty }) => <ModelBenchmark loading={loading} models={empty ? [] : undefined} />}
    </ChartDemo>
  )
}
