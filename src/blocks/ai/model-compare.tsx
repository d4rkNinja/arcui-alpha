'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, Equal, Flag, Loader, Play, RotateCcw, Square, ThumbsDown, Trophy } from 'lucide-react'
import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { duration, easing } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { Popover, PopoverContent, PopoverTrigger } from '../../components/overlays/popover/popover'
import { ModelMark, type PickerMark } from './model-picker'
import s from './model-compare.module.css'

export interface ArenaModel {
  id: string
  name: string
  provider: string
  mark: PickerMark
  /** Price in US dollars per million output tokens. */
  price: number
  /** Series token for the leaderboard bar. */
  color: string
}
export interface ArenaPrompt {
  id: string
  label: string
  text: string
  /** Two scripted answers in markdown. Each round gives one to each side. */
  answers: [string, string]
}
export interface ArenaVote {
  round: number
  prompt: string
  models: [ArenaModel, ArenaModel]
  choice: 'a' | 'b' | 'tie' | 'bad'
  winner: ArenaModel | null
}

export const arenaModels: ArenaModel[] = [
  { id: 'opus', name: 'Claude Opus 5.5', provider: 'Anthropic', mark: 'burst', price: 20, color: 'var(--series-1)' },
  { id: 'sol', name: 'GPT-6.1 Sol', provider: 'Northlight', mark: 'knot', price: 15, color: 'var(--series-2)' },
  { id: 'argon', name: 'Gemini 4 Argon', provider: 'Meridian', mark: 'spark', price: 12, color: 'var(--series-3)' },
  { id: 'grok', name: 'Grok 4.7', provider: 'Tidal', mark: 'wave', price: 15, color: 'var(--series-4)' },
  { id: 'sonnet', name: 'Claude Sonnet 5.5', provider: 'Anthropic', mark: 'burst', price: 10, color: 'var(--series-1)' },
  { id: 'flash', name: 'DeepSeek V4.1 Flash', provider: 'Quill', mark: 'bolt', price: 1, color: 'var(--series-2)' },
]

export const arenaPrompts: ArenaPrompt[] = [
  {
    id: 'sql',
    label: 'Top customers in SQL',
    text: 'Write a Postgres query for the top 5 customers by revenue in Q3 2026, with a short note on edge cases.',
    answers: [
      "```sql\nselect c.name, sum(o.total_cents) / 100.0 as revenue\nfrom orders o\njoin customers c on c.id = o.customer_id\nwhere o.status = 'paid'\n  and o.created_at >= '2026-07-01'\n  and o.created_at < '2026-10-01'\ngroup by c.name\norder by revenue desc\nlimit 5;\n```\n\nA few choices worth checking against your schema:\n\n- **Half-open range.** `< '2026-10-01'` keeps every order placed on September 30, which `between` would cut off at midnight.\n- **Paid orders only.** Refunds and drafts are left out. Drop the status filter if you report gross bookings.\n- **Ties.** If two customers share fifth place, swap `limit 5` for `fetch first 5 rows with ties`.",
      "```sql\nwith q3 as (\n  select customer_id, sum(total_cents) as revenue_cents\n  from orders\n  where status = 'paid'\n    and created_at >= '2026-07-01'\n    and created_at < '2026-10-01'\n  group by customer_id\n)\nselect c.name, q3.revenue_cents\nfrom q3\njoin customers c on c.id = q3.customer_id\norder by q3.revenue_cents desc\nlimit 5;\n```\n\n**Why a CTE:** orders are aggregated first, so the join touches one row per customer instead of one per order.\n\n**Speed tip:** an index on `orders (status, created_at) include (customer_id, total_cents)` turns this into an index-only scan.",
    ],
  },
  {
    id: 'mutex',
    label: 'Mutex or semaphore',
    text: 'When should I use a mutex and when a semaphore?',
    answers: [
      'Use a **mutex** when one thread at a time may touch a resource, and the thread that locks it also unlocks it.\n\nUse a **semaphore** when you count permits:\n\n- A pool of 10 database connections is a semaphore with 10 permits.\n- A producer signals work and a different consumer thread takes it.\n\nIf you only need exclusion, start with a mutex.',
      'A mutex is a key to a single room. A semaphore is a bouncer with a counter.\n\n- **Mutex:** ownership matters, so only the holder releases it.\n- **Semaphore:** any thread may release, which makes it a signal between threads.\n\nPick the semaphore when the number of permits is not one.',
    ],
  },
  {
    id: 'meeting',
    label: 'Decline a meeting',
    text: 'Help me politely decline a meeting that has no agenda.',
    answers: [
      "Thanks for the invite. I can't tell how I would contribute without an agenda, so I will pass for now.\n\nIf you send the goals and the decisions you need, I am glad to review them in writing or join for the part that needs me.",
      "Hi Sam, I'd like to give this the attention it deserves. Could you share an agenda or the decision you want to make?\n\nOnce I can see where I fit, I will happily join or send my input beforehand.",
    ],
  },
]

type Phase = 'idle' | 'running' | 'voting' | 'revealed'
type Standing = { wins: number; ties: number; losses: number }
const CHUNK_MS = 36
const THINK = [14, 12]
const SAMPLE = [{ ttft: 0.77, tps: 159 }, { ttft: 0.71, tps: 160 }]
const tokensOf = (text: string) => text.match(/\S+\s*/g) ?? []
const rate = (r?: Standing) => (r ? (r.wins + r.ties / 2) / Math.max(1, r.wins + r.ties + r.losses) : 0)
const pct = (n: number) => `${Math.round(n * 100)}%`

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) =>
    part.startsWith('**') && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : part.startsWith('`') && part.length > 2 ? <code key={i}>{part.slice(1, -1)}</code> : <Fragment key={i}>{part}</Fragment>,
  )
}

/** A small markdown subset: paragraphs, bullets, bold, inline code and fenced code. */
function Rich({ text }: { text: string }) {
  const out: ReactNode[] = []
  const lines = text.split('\n')
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (line.startsWith('```')) {
      const code: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++])
      i++
      out.push(<pre key={out.length} className={s.code} tabIndex={0} role="region" aria-label="Code sample"><code>{code.join('\n')}</code></pre>)
    } else if (line.startsWith('- ')) {
      const items: string[] = []
      while (i < lines.length && lines[i].startsWith('- ')) items.push(lines[i++].slice(2))
      out.push(<ul key={out.length}>{items.map((t, k) => <li key={k}>{inline(t)}</li>)}</ul>)
    } else if (line.trim()) {
      const para: string[] = []
      while (i < lines.length && lines[i].trim() && !lines[i].startsWith('- ') && !lines[i].startsWith('```')) para.push(lines[i++])
      out.push(<p key={out.length}>{inline(para.join(' '))}</p>)
    } else i++
  }
  return <>{out}</>
}

/** Cross fades a label when `id` changes. */
function Swap({ id, children }: { id: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={id}
        className={s.swap}
        initial={reduce ? false : { opacity: 0, y: 2 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, transition: { duration: reduce ? 0 : duration.instant, ease: easing.exit } }}
        transition={reduce ? { duration: duration.instant * 0 } : { duration: duration.fast, ease: easing.enter }}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  )
}

interface PaneProps {
  letter: 'A' | 'B'
  model: ArenaModel
  words: string[]
  count: number
  think: number
  tick: number
  reveal: boolean
  first: boolean
  active: boolean
  id: string
  phase: Phase
}

function Pane({ letter, model, words, count, think, tick, reveal, first, active, id, phase }: PaneProps) {
  const body = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const idx = letter === 'A' ? 0 : 1
  const done = count >= words.length && words.length > 0
  const thinking = phase === 'running' && tick < think
  const status = phase === 'idle' ? 'Ready' : thinking ? 'Thinking' : done ? (first ? 'Finished first' : 'Done') : phase === 'running' ? 'Writing' : 'Stopped'
  const text = useMemo(() => words.slice(0, count).join(''), [words, count])
  useEffect(() => {
    const el = body.current
    if (el && follow.current) el.scrollTop = el.scrollHeight
  }, [text])
  const tokens = Math.round(count * 1.5)
  const cost = (tokens * model.price) / 1e6 + 0.0004
  const label = reveal ? `Model ${letter}, ${model.name}` : `Model ${letter}`
  const working = status === 'Thinking' || status === 'Writing'
  return (
    <section className={s.pane} data-active={active || undefined} aria-label={label}>
      <header className={s.paneHead}>
        <span className={s.paneName}>
          <Swap id={reveal ? model.id : 'blind'}>
            {reveal ? (<><ModelMark mark={model.mark} size={16} />{model.name}</>) : `Model ${letter}`}
          </Swap>
        </span>
        <span className={s.status} data-tone={status === 'Finished first' ? 'first' : status === 'Done' ? 'done' : undefined} data-working={working || undefined}>
          {working ? <Loader size={13} aria-hidden className={s.spin} /> : status === 'Finished first' ? <Flag size={13} aria-hidden /> : status === 'Done' ? <Check size={13} aria-hidden /> : null}
          <Swap id={status}>{status}</Swap>
        </span>
      </header>
      <div
        ref={body}
        id={id}
        className={s.answer}
        tabIndex={0}
        role="region"
        aria-label={`${label} answer`}
        aria-busy={phase === 'running' && !done}
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
        }}
      >
        {text ? <Rich text={text} /> : <p className={s.placeholder}>{phase === 'idle' ? 'Run a prompt to see this answer.' : ''}</p>}
      </div>
      <p className={s.metrics}>
        <span>First token <b>{count > 0 || done ? `${SAMPLE[idx].ttft.toFixed(2)}s` : thinking ? `${(tick * 0.036).toFixed(2)}s` : '0.00s'}</b></span>
        <span aria-hidden>·</span>
        <span><b>{count > 0 ? SAMPLE[idx].tps : 0}</b> tok/s</span>
        <span aria-hidden>·</span>
        <span><b>${cost.toFixed(4)}</b></span>
      </p>
    </section>
  )
}

export interface ModelCompareProps {
  /** The pool each round draws its blind pair from. */
  contestants?: ArenaModel[]
  /** Sample prompts shown as chips under the field. */
  prompts?: ArenaPrompt[]
  /** Hides model names and marks until a vote. */
  defaultBlind?: boolean
  /** Runs the first round on mount. */
  autoStart?: boolean
  /** Starting records per model id. */
  initialStandings?: Record<string, Standing>
  /** Called once per vote. */
  onVote?: (vote: ArenaVote) => void
  /** Class on the root element. */
  className?: string
}

/** A blind side by side: one prompt, two streamed answers, a vote, then the reveal. Sample answers. */
export function ModelCompare({ contestants = arenaModels, prompts = arenaPrompts, defaultBlind = true, autoStart = true, initialStandings, onVote, className }: ModelCompareProps) {
  const reduce = useReducedMotion()
  const uid = useId()
  const [round, setRound] = useState(1)
  const [promptIdx, setPromptIdx] = useState(0)
  const [text, setText] = useState(prompts[0].text)
  const [phase, setPhase] = useState<Phase>(autoStart ? 'running' : 'idle')
  const [tick, setTick] = useState(0)
  const [counts, setCounts] = useState<[number, number]>([0, 0])
  const [finish, setFinish] = useState<[number, number]>([0, 0])
  const [blind, setBlind] = useState(defaultBlind)
  const [choice, setChoice] = useState<ArenaVote['choice'] | null>(null)
  const [tab, setTab] = useState<'a' | 'b'>('a')
  const [standings, setStandings] = useState<Record<string, Standing>>(initialStandings ?? {})
  const [previous, setPrevious] = useState<string[]>([])
  const [lbOpen, setLbOpen] = useState(false)
  const [lbUpdated, setLbUpdated] = useState(false)
  const [live, setLive] = useState('')

  const n = contestants.length
  const pair: [ArenaModel, ArenaModel] = useMemo(() => {
    const a = contestants[(round - 1) % n]
    const b = contestants[(round + 1) % n]
    return round % 2 ? [a, b] : [b, a]
  }, [contestants, round, n])
  const script = prompts[promptIdx % prompts.length]
  const words = useMemo<[string[], string[]]>(() => [tokensOf(script.answers[0]), tokensOf(script.answers[1])], [script])
  const first = finish[0] && finish[1] ? (finish[0] < finish[1] ? 0 : finish[1] < finish[0] ? 1 : -1) : -1
  const reveal = !blind || phase === 'revealed'

  useInterval(() => {
    const t = tick + 1
    setTick(t)
    const step = (i: 0 | 1, c: number) => (t <= THINK[i] || c >= words[i].length ? c : Math.min(words[i].length, c + 3 + ((t + i) % 4)))
    const next: [number, number] = [step(0, counts[0]), step(1, counts[1])]
    setCounts(next)
    setFinish((f) => [f[0] || (next[0] >= words[0].length ? t : 0), f[1] || (next[1] >= words[1].length ? t : 0)])
    if (next[0] >= words[0].length && next[1] >= words[1].length) {
      setPhase('voting')
      setLive('Both answers are in. Voting is open.')
    }
  }, phase === 'running' ? CHUNK_MS : null)

  const start = (idx: number, prompt: string, nextRound = round) => {
    if (!prompt.trim()) return
    setPromptIdx(idx)
    setRound(nextRound)
    setCounts([0, 0])
    setFinish([0, 0])
    setTick(0)
    setChoice(null)
    setPhase('running')
    setLbUpdated(false)
    setLive('Round started. The answers are simulated sample text.')
  }
  const run = () => start(Math.max(0, prompts.findIndex((p) => p.text === text)), text)
  const stop = () => {
    setPhase((p) => (p === 'running' ? 'voting' : p))
    setCounts([words[0].length, words[1].length])
    setFinish((f) => [f[0] || tick, f[1] || tick + 1])
    setLive('Stopped.')
  }
  const next = () => {
    const i = (promptIdx + 1) % prompts.length
    setText(prompts[i].text)
    start(i, prompts[i].text, round + 1)
  }

  const order = (rec: Record<string, Standing>) => contestants.map((m) => m.id).sort((a, b) => rate(rec[b]) - rate(rec[a]) || a.localeCompare(b))
  const vote = (c: ArenaVote['choice']) => {
    const [a, b] = pair
    const bump = (rec: Record<string, Standing>, m: ArenaModel, k: keyof Standing) => ({ ...rec, [m.id]: { ...(rec[m.id] ?? { wins: 0, ties: 0, losses: 0 }), [k]: (rec[m.id]?.[k] ?? 0) + 1 } })
    let rec = standings
    if (c === 'a') rec = bump(bump(rec, a, 'wins'), b, 'losses')
    else if (c === 'b') rec = bump(bump(rec, b, 'wins'), a, 'losses')
    else if (c === 'tie') rec = bump(bump(rec, a, 'ties'), b, 'ties')
    else rec = bump(bump(rec, a, 'losses'), b, 'losses')
    setPrevious(order(standings))
    setStandings(rec)
    setChoice(c)
    setPhase('revealed')
    setLbUpdated(true)
    const winner = c === 'a' ? a : c === 'b' ? b : null
    setLive(`${c === 'tie' ? 'You called it a tie' : c === 'bad' ? 'You marked both answers bad' : `You chose ${winner?.name}`}. Model A was ${a.name}. Model B was ${b.name}.`)
    onVote?.({ round, prompt: text, models: pair, choice: c, winner })
  }

  const result = choice === 'a' ? `You chose A: ${pair[0].name}` : choice === 'b' ? `You chose B: ${pair[1].name}` : choice === 'tie' ? 'You called it a tie' : 'You marked both as bad'
  const ranking = order(standings)
  const running = phase === 'running'

  return (
    <div
      className={`${s.root} ${className ?? ''}`}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault()
          if (!running) run()
        } else if (e.key === 'Escape' && running) stop()
      }}
    >
      <div className={s.card}>
        <header className={s.head}>
          <h3 className={s.title}>Arena <span className={s.round}>· Round {round}</span></h3>
          <Popover open={lbOpen} onOpenChange={setLbOpen}>
            <PopoverTrigger asChild>
              <button type="button" className={s.ghost} aria-label={lbUpdated ? 'Leaderboard, updated by your vote' : 'Leaderboard'}>
                <Trophy size={16} aria-hidden /><span className={s.ghostText}>Leaderboard</span>
              </button>
            </PopoverTrigger>
            <PopoverContent aria-label="Leaderboard" className={s.lb}>
              <ol className={s.lbList}>
                {ranking.slice(0, 5).map((id, i) => {
                  const m = contestants.find((c) => c.id === id)
                  if (!m) return null
                  const r = rate(standings[id])
                  const was = previous.length ? previous.indexOf(id) : i
                  return (
                    <motion.li key={id} layout={!reduce} initial={reduce || !previous.length ? false : { y: (was - i) * 40 }} animate={{ y: 0 }} transition={transitions.spring} className={s.lbRow}>
                      <span className={s.lbRank}>{i + 1}</span>
                      <span className={s.lbName}>{m.name}</span>
                      <span className={s.lbBar} aria-hidden>
                        <motion.span initial={reduce ? false : { scaleX: 0 }} animate={{ scaleX: r }} transition={transitions.spring} style={{ background: m.color }} />
                      </span>
                      <span className={s.lbRate}>{pct(r)} win rate</span>
                    </motion.li>
                  )
                })}
              </ol>
              {!Object.keys(standings).length && <p className={s.lbEmpty}>Vote to start the leaderboard.</p>}
            </PopoverContent>
          </Popover>
          <label className={s.blind}>
            Blind
            <button type="button" role="switch" aria-checked={blind} aria-label="Blind" className={s.switch} onClick={() => setBlind(!blind)}>
              <span />
            </button>
          </label>
        </header>

        <form className={s.promptRow} onSubmit={(e) => { e.preventDefault(); if (running) stop(); else run() }}>
          <input className={s.input} aria-label="Prompt" value={text} onChange={(e) => setText(e.target.value)} />
          <button type={'submit'} className={s.run} aria-keyshortcuts="Control+Enter Meta+Enter">
            <Swap id={running ? 'stop' : 'run'}>{running ? <><Square size={13} aria-hidden fill="currentColor" />Stop</> : <><Play size={13} aria-hidden />Run<kbd className={s.kbd}>Ctrl ↵</kbd></>}</Swap>
          </button>
        </form>
        <div className={s.chips} role="group" aria-label="Sample prompts">
          {prompts.map((p, i) => (
            <button key={p.id} type="button" className={s.chip} data-active={promptIdx === i || undefined} onClick={() => { setText(p.text); start(i, p.text) }}>{p.label}</button>
          ))}
        </div>

        <div className={s.tabs} role="group" aria-label="Show answer">
          {(['a', 'b'] as const).map((k, i) => (
            <button key={k} type="button" className={s.tab} aria-pressed={tab === k} onClick={() => setTab(k)}>
              {reveal ? pair[i].name : `Model ${k.toUpperCase()}`}
            </button>
          ))}
        </div>
        <div className={s.panes}>
          <Pane letter="A" model={pair[0]} words={words[0]} count={counts[0]} think={THINK[0]} tick={tick} reveal={reveal} first={first === 0} active={tab === 'a'} id={`${uid}-a`} phase={phase} />
          <Pane letter="B" model={pair[1]} words={words[1]} count={counts[1]} think={THINK[1]} tick={tick} reveal={reveal} first={first === 1} active={tab === 'b'} id={`${uid}-b`} phase={phase} />
        </div>

        <footer className={s.vote}>
          <AnimatePresence mode="wait" initial={false}>
            {phase === 'revealed' ? (
              <motion.div key="result" className={s.voteRow} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : duration.fast, ease: easing.enter }}>
                <p className={s.voteText}>{result}</p>
                <button type="button" className={s.btn} onClick={next} autoFocus><RotateCcw size={14} aria-hidden />Next round</button>
              </motion.div>
            ) : (
              <motion.div key="vote" className={s.voteRow} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : duration.fast, ease: easing.enter }}>
                <p className={s.voteText}>{phase === 'voting' ? 'Which answer is better?' : phase === 'running' ? 'Both models are answering' : 'Run a prompt to compare'}</p>
                <div className={s.votes} role="group" aria-label="Vote">
                  <button type="button" className={s.btn} disabled={phase !== 'voting'} onClick={() => vote('a')}><ArrowLeft size={14} aria-hidden />A is better</button>
                  <button type="button" className={s.btn} disabled={phase !== 'voting'} onClick={() => vote('tie')}><Equal size={14} aria-hidden />Tie</button>
                  <button type="button" className={s.btn} disabled={phase !== 'voting'} onClick={() => vote('b')}>B is better<ArrowRight size={14} aria-hidden /></button>
                  <button type="button" className={s.btn} disabled={phase !== 'voting'} onClick={() => vote('bad')}><ThumbsDown size={14} aria-hidden />Both bad</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </footer>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </div>
  )
}
