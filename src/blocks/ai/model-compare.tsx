'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, ChevronDown, Equal, Play, RotateCcw, Square, ThumbsDown, Trophy } from 'lucide-react'
import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { iconSize, duration, easing, spring } from '../../design-system/tokens/tokens'
import { collapse, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { ModelMark, type PickerMark } from './model-picker'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { ChipGroup } from '../../components/inputs/chip-group/chip-group'
import { Textarea } from '../../components/inputs/textarea/textarea'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Switch } from '../../components/inputs/switch/switch'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import { useKeepFocus } from '../../components/ai/sim/sim'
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
  /** Two scripted answers in simple markdown. Each round gives one to each model. */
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
  { id: 'atlas-large', name: 'Atlas Large', provider: 'Atlas', mark: 'burst', price: 25, color: 'var(--series-1)' },
  { id: 'meridian-code', name: 'Meridian Code', provider: 'Meridian', mark: 'knot', price: 16, color: 'var(--series-2)' },
  { id: 'northwind-long', name: 'Northwind Long', provider: 'Northwind', mark: 'wave', price: 12, color: 'var(--series-3)' },
  { id: 'atlas-medium', name: 'Atlas Medium', provider: 'Atlas', mark: 'burst', price: 8, color: 'var(--series-4)' },
  { id: 'atlas-mini', name: 'Atlas Mini', provider: 'Atlas', mark: 'burst', price: 1, color: 'var(--series-1)' },
  { id: 'meridian-flash', name: 'Meridian Flash', provider: 'Meridian', mark: 'knot', price: 0.8, color: 'var(--series-2)' },
]

export const arenaPrompts: ArenaPrompt[] = [
  {
    id: 'deploy',
    label: 'Explain a failed deploy',
    text: 'A deploy failed with "connection refused" on the health check. Explain the likely causes and what to check first.',
    answers: [
      "The health check reached the host, but nothing was listening on the port.\n\nCheck these in order:\n\n- **Port.** The app must listen on the port the check calls, often set by `PORT`.\n- **Address.** Bind to `0.0.0.0`, not `localhost`.\n- **Start time.** A slow boot can fail the check before the server is up.\n\n```\ncurl -i http://localhost:3000/health\n```\n\nIf that works inside the container, raise the start period before changing code.",
      "\"Connection refused\" means the process is not accepting connections yet, or has already exited.\n\n- Read the last 50 log lines for a crash on startup.\n- Confirm the new release has every **environment variable** the old one had.\n- Compare the health check path and port with the last good release.\n\nA missing variable is the usual cause when the same code ran in staging.",
    ],
  },
  {
    id: 'notes',
    label: 'Write release notes',
    text: 'Write release notes for: saved filters, CSV export for invoices, and a fix for duplicate email alerts.',
    answers: [
      "**New**\n\n- **Saved filters.** Keep a filter you use often and open it from the list header.\n- **Invoice export.** Download the invoices you are viewing as CSV.\n\n**Fixed**\n\n- You no longer get the same email alert twice.",
      "This release makes lists faster to return to and invoices easier to share.\n\n- Save any filter and reuse it later.\n- Export invoices to `CSV` from the invoices page.\n- Duplicate alert emails are fixed.\n\nNo action is needed on your side.",
    ],
  },
  {
    id: 'ticket',
    label: 'Summarise a support ticket',
    text: 'Summarise this ticket: a customer was charged twice after changing plans mid-month and wants a refund today.',
    answers: [
      "**Problem:** charged twice after a mid-month plan change.\n\n**Wants:** a refund today.\n\n**Next steps**\n\n- Check both charges against the proration line.\n- Refund the duplicate.\n- Reply with the refund reference.",
      "The customer changed plans partway through the month and sees two charges. They expect the money back today.\n\nOne charge may be a **prorated upgrade** rather than a duplicate. Confirm that before refunding, and explain the difference if so.",
    ],
  },
]

type Phase = 'idle' | 'running' | 'voting' | 'revealed'
type Standing = { wins: number; ties: number; losses: number }
type LaneState = 'waiting' | 'thinking' | 'writing' | 'done' | 'first' | 'stopped'
const laneLabel: Record<LaneState, string> = { waiting: 'Waiting', thinking: 'Thinking', writing: 'Writing', done: 'Done', first: 'First', stopped: 'Stopped' }
const CHUNK_MS = 36
const THINK = [14, 12]
const SAMPLE = [{ ttft: 0.48, tps: 112 }, { ttft: 0.93, tps: 134 }]
const tokensOf = (text: string) => text.match(/\S+\s*/g) ?? []
const rate = (r?: Standing) => (r ? (r.wins + r.ties / 2) / Math.max(1, r.wins + r.ties + r.losses) : 0)

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) =>
    part.startsWith('**') && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : part.startsWith('`') && part.length > 2 ? <code key={i}>{part.slice(1, -1)}</code> : <Fragment key={i}>{part}</Fragment>,
  )
}

/** A small markdown subset: paragraphs, bullets, bold, inline code and fenced blocks. */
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
      out.push(<pre key={out.length} className={s.code} tabIndex={0} role="region" aria-label="Code"><code>{code.join('\n')}</code></pre>)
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

/** Cross fades a label when `id` changes. Instant when motion is reduced. */
function Swap({ id, children }: { id: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={id}
        className={s.swap}
        initial={reduce ? false : { opacity: 0, y: 2 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduce ? { opacity: 0, transition: transitions.instant } : { opacity: 0, transition: { duration: duration.instant, ease: easing.exit } }}
        transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter, delay: duration.instant }}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  )
}

interface LaneProps {
  letter: 'A' | 'B'
  model: ArenaModel
  words: string[]
  count: number
  think: number
  tick: number
  reveal: boolean
  first: boolean
  id: string
  phase: Phase
  active: boolean
  picked: boolean
}

function Lane({ letter, model, words, count, think, tick, reveal, first, id, phase, active, picked }: LaneProps) {
  const body = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const idx = letter === 'A' ? 0 : 1
  const state = laneState(phase, count, words.length, tick, think, first)
  const text = useMemo(() => words.slice(0, count).join(''), [words, count])
  useEffect(() => {
    const el = body.current
    if (!el || !follow.current) return
    // While it writes, follow the newest line. A finished answer is read from the top.
    el.scrollTop = phase === 'running' && count < words.length ? el.scrollHeight : 0
  }, [text, phase, count, words.length])
  const tokens = Math.round(count * 1.5)
  const label = reveal ? `Model ${letter}, ${model.name}` : `Model ${letter}`
  const working = state === 'thinking' || state === 'writing'
  return (
    <section className={s.lane} aria-label={label} data-active={active || undefined} data-picked={picked || undefined}>
      <header className={s.laneHead}>
        <h4 className={s.laneName}>
          <Swap id={reveal ? model.id : 'hidden'}>
            {reveal ? (<><ModelMark mark={model.mark} size={iconSize.md} />{model.name}</>) : `Model ${letter}`}
          </Swap>
        </h4>
        <span className={s.status} data-tone={state}>
          <Swap id={state}>
            {state === 'done' || state === 'first' ? <Check size={iconSize.sm} aria-hidden /> : null}
            {working ? <TextShimmer>{laneLabel[state]}</TextShimmer> : laneLabel[state]}
          </Swap>
        </span>
      </header>
      <span className={s.written} aria-hidden="true"><i style={{ transform: `scaleX(${words.length ? count / words.length : 0})` }} /></span>
      <div
        ref={body}
        id={id}
        className={s.answer}
        tabIndex={0}
        role="region"
        aria-label={`${label} answer`}
        aria-busy={phase === 'running' && count < words.length}
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
        }}
      >
        {text ? <Rich text={text} /> : <p className={s.placeholder}>{phase === 'idle' ? 'Run a prompt to see this answer.' : ''}</p>}
      </div>
      <dl className={s.metrics}>
        <div><dt>First token</dt><dd><AnimatedCounter value={count > 0 ? SAMPLE[idx].ttft : 0} decimals={2} suffix={'\u00a0s'} /></dd></div>
        <div><dt>Speed</dt><dd><AnimatedCounter value={count > 0 ? SAMPLE[idx].tps : 0} suffix={'\u00a0tok/s'} /></dd></div>
        <div><dt>Cost</dt><dd><AnimatedCounter value={(tokens * model.price) / 1e6} prefix="$" decimals={4} /></dd></div>
      </dl>
    </section>
  )
}

function laneState(phase: Phase, count: number, total: number, tick: number, think: number, first: boolean): LaneState {
  if (phase === 'idle') return 'waiting'
  if (phase === 'running' && tick < think) return 'thinking'
  if (total > 0 && count >= total) return first ? 'first' : 'done'
  return phase === 'running' ? 'writing' : 'stopped'
}

export interface ModelCompareProps {
  /** The pool each round draws its pair from. */
  contestants?: ArenaModel[]
  /** Sample prompts offered as chips. */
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

/** A blind side by side comparison: one prompt, two answers streaming together, a vote, then the reveal. Sample answers. */
export function ModelCompare({ contestants = arenaModels, prompts = arenaPrompts, defaultBlind = true, autoStart = true, initialStandings, onVote, className }: ModelCompareProps) {
  const reduce = useReducedMotion()
  const uid = useId()
  const boardId = `${uid}-board`
  const [round, setRound] = useState(1)
  const [promptIdx, setPromptIdx] = useState(0)
  const [text, setText] = useState(prompts[0].text)
  const [phase, setPhase] = useState<Phase>(autoStart ? 'running' : 'idle')
  const [tick, setTick] = useState(0)
  const [counts, setCounts] = useState<[number, number]>([0, 0])
  const [finish, setFinish] = useState<[number, number]>([0, 0])
  const [blind, setBlind] = useState(defaultBlind)
  const [choice, setChoice] = useState<ArenaVote['choice'] | null>(null)
  const [standings, setStandings] = useState<Record<string, Standing>>(initialStandings ?? {})
  const [board, setBoard] = useState(false)
  const [shown, setShown] = useState<'a' | 'b'>('a')
  const [live, setLive] = useState('')

  const n = contestants.length
  const pair: [ArenaModel, ArenaModel] = useMemo(() => {
    const a = contestants[(round - 1) % n]
    const b = contestants[round % n]
    return round % 2 ? [a, b] : [b, a]
  }, [contestants, round, n])
  const script = prompts[promptIdx % prompts.length]
  const words = useMemo<[string[], string[]]>(() => [tokensOf(script.answers[0]), tokensOf(script.answers[1])], [script])
  const first = finish[0] && finish[1] ? (finish[0] < finish[1] ? 0 : finish[1] < finish[0] ? 1 : -1) : -1
  const reveal = !blind || phase === 'revealed'
  const running = phase === 'running'
  const voting = phase === 'voting'

  useInterval(() => {
    const t = tick + 1
    setTick(t)
    const step = (i: 0 | 1, c: number) => (t <= THINK[i] || c >= words[i].length ? c : Math.min(words[i].length, c + 1 + ((t + i) % 3 === 0 ? 1 : 0)))
    const next: [number, number] = [step(0, counts[0]), step(1, counts[1])]
    setCounts(next)
    setFinish((f) => [f[0] || (next[0] >= words[0].length ? t : 0), f[1] || (next[1] >= words[1].length ? t : 0)])
    if (next[0] >= words[0].length && next[1] >= words[1].length) {
      setPhase('voting')
      setLive('Both answers are in. Vote for the better one.')
    }
  }, running ? CHUNK_MS : null)

  const start = (idx: number, prompt: string, nextRound = round) => {
    if (!prompt.trim()) return
    setPromptIdx(idx)
    setRound(nextRound)
    setCounts([0, 0])
    setFinish([0, 0])
    setTick(0)
    setChoice(null)
    setShown('a')
    setPhase('running')
    setLive('Running. The answers are simulated sample text.')
  }
  // Stopping leaves both answers part written; this carries them on from the same word.
  const cut = voting && (counts[0] < words[0].length || counts[1] < words[1].length)
  const resume = () => {
    setTick((t) => Math.max(t, ...THINK))
    setPhase('running')
    setLive('Carrying on with both answers.')
  }
  const run = () => start(Math.max(0, prompts.findIndex((p) => p.text === text)), text)
  const stop = () => {
    setPhase('voting')
    setLive('Stopped. Vote on what each model wrote.')
  }
  const nextRound = () => {
    const i = (promptIdx + 1) % prompts.length
    setText(prompts[i].text)
    start(i, prompts[i].text, round + 1)
  }

  const ranking = contestants.map((m) => m.id).sort((a, b) => rate(standings[b]) - rate(standings[a]))
  const vote = (c: ArenaVote['choice']) => {
    const [a, b] = pair
    const bump = (rec: Record<string, Standing>, m: ArenaModel, k: keyof Standing) => ({ ...rec, [m.id]: { ...(rec[m.id] ?? { wins: 0, ties: 0, losses: 0 }), [k]: (rec[m.id]?.[k] ?? 0) + 1 } })
    let rec = standings
    if (c === 'a') rec = bump(bump(rec, a, 'wins'), b, 'losses')
    else if (c === 'b') rec = bump(bump(rec, b, 'wins'), a, 'losses')
    else if (c === 'tie') rec = bump(bump(rec, a, 'ties'), b, 'ties')
    else rec = bump(bump(rec, a, 'losses'), b, 'losses')
    setStandings(rec)
    setChoice(c)
    setPhase('revealed')
    const winner = c === 'a' ? a : c === 'b' ? b : null
    setLive(`${c === 'tie' ? 'You called it a tie' : c === 'bad' ? 'You rejected both answers' : `You picked ${winner?.name}`}. Model A was ${a.name}. Model B was ${b.name}. Leaderboard updated.`)
    onVote?.({ round, prompt: text, models: pair, choice: c, winner })
  }

  const result = choice === 'a' ? `You picked ${pair[0].name}` : choice === 'b' ? `You picked ${pair[1].name}` : choice === 'tie' ? 'You called it a tie' : 'You rejected both'
  // The outgoing layer goes at once: the next one is a different height, so a cross fade prints text over text.
  const fade = { initial: reduce ? (false as const) : { opacity: 0, y: 2 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, transition: { duration: 0 } }, transition: reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter } }
  const laneStatus = (i: 0 | 1) => laneLabel[laneState(phase, counts[i], words[i].length, tick, THINK[i], first === i)]

  const hold = useKeepFocus<HTMLElement>()
  return (
    <div
      ref={hold}
      className={`${s.root} ${className ?? ''}`}
      data-house
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault()
          if (!running) run()
        } else if (e.key === 'Escape' && running) stop()
      }}
    >
      <header className={s.head}>
        <div className={s.heading}>
          <h3 className={s.title}>Compare models</h3>
          <p className={s.sub}>Round {round}. {reveal ? 'Names are shown.' : 'Names stay hidden until you vote.'}</p>
        </div>
        <div className={s.tools}>
          <Button type="button" variant="ghost" size="sm" aria-expanded={board} aria-controls={boardId} onClick={() => setBoard(!board)}>
            <Trophy size={iconSize.md} aria-hidden />Leaderboard<ChevronDown size={iconSize.sm} aria-hidden className={s.chevron} data-open={board || undefined} />
          </Button>
          <div className={s.blind}><Switch label="Blind" labelPosition="start" checked={blind} onCheckedChange={setBlind} /></div>
        </div>
      </header>

      <AnimatePresence initial={false}>
        {board && (
          <motion.section key="board" id={boardId} className={s.boardWrap} aria-label="Leaderboard" {...collapse} transition={reduce ? transitions.instant : collapse.transition}>
            <ol className={s.board}>
              {ranking.map((id, i) => {
                const m = contestants.find((c) => c.id === id)!
                const record = standings[id]
                const votes = record ? record.wins + record.ties + record.losses : 0
                return (
                  <motion.li key={id} layout={reduce ? false : 'position'} transition={spring.gentle} className={s.boardRow}>
                    <span className={s.rank}>{i + 1}</span>
                    <span className={s.boardName}>{m.name}</span>
                    <span className={s.bar} aria-hidden="true">
                      <motion.span initial={false} animate={{ scaleX: rate(record) }} transition={reduce ? transitions.instant : spring.gentle} style={{ background: m.color }} />
                    </span>
                    <span className={s.rate}>{votes ? `${Math.round(rate(record) * 100)}% of ${votes}` : 'No votes'}</span>
                  </motion.li>
                )
              })}
            </ol>
          </motion.section>
        )}
      </AnimatePresence>

      <form className={s.promptRow} onSubmit={(e) => { e.preventDefault(); if (running) stop(); else run() }}>
        <div className={s.input}><Textarea label="Prompt" rows={2} autoResize className={s.prompt} value={text} onChange={(e) => setText(e.target.value)} /></div>
        <Button variant="primary" type="submit" data-focus-home className={s.run} aria-keyshortcuts="Control+Enter Meta+Enter">
          <Swap id={running ? 'stop' : 'run'}>{running ? <><Square size={iconSize.sm} aria-hidden fill="currentColor" />Stop</> : <><Play size={iconSize.sm} aria-hidden />Run</>}</Swap>
        </Button>
      </form>
      <ChipGroup
        className={s.samples}
        label="Sample prompts"
        multiple={false}
        options={prompts.map((p) => ({ value: p.id, label: p.label }))}
        value={text === script.text ? [script.id] : []}
        onValueChange={(value) => {
          const i = prompts.findIndex((p) => p.id === (value[0] ?? script.id))
          setText(prompts[i].text)
          start(i, prompts[i].text)
        }}
      />

      <div className={s.tabs}>
        <SegmentedControl
          label="Answer shown"
          fullWidth
          value={shown}
          onValueChange={(v) => setShown(v as 'a' | 'b')}
          options={[{ value: 'a', label: `A: ${laneStatus(0)}` }, { value: 'b', label: `B: ${laneStatus(1)}` }]}
        />
      </div>
      <div className={s.lanes}>
        <Lane letter="A" model={pair[0]} words={words[0]} count={counts[0]} think={THINK[0]} tick={tick} reveal={reveal} first={first === 0} id={`${uid}-a`} phase={phase} active={shown === 'a'} picked={choice === 'a'} />
        <Lane letter="B" model={pair[1]} words={words[1]} count={counts[1]} think={THINK[1]} tick={tick} reveal={reveal} first={first === 1} id={`${uid}-b`} phase={phase} active={shown === 'b'} picked={choice === 'b'} />
      </div>

      <div className={s.vote}>
        <AnimatePresence mode="popLayout" initial={false}>
          {running || phase === 'idle' ? (
            <motion.p key="wait" className={s.waitText} {...fade}>{running ? 'You can vote when both answers finish.' : 'Run the prompt to compare two answers.'}</motion.p>
          ) : phase === 'revealed' ? (
            <motion.div key="result" className={s.result} {...fade}>
              <p className={s.voteText}>{result}</p>
              <Button type="button" variant="secondary" onClick={nextRound} autoFocus><RotateCcw size={iconSize.md} aria-hidden />Next round</Button>
            </motion.div>
          ) : (
            <motion.div key="vote" className={s.votes} role="group" aria-label="Which answer is better?" {...fade}>
              <Button type="button" variant="secondary" onClick={() => vote('a')}><ArrowLeft size={iconSize.md} aria-hidden />Prefer A</Button>
              <Button type="button" variant="secondary" onClick={() => vote('tie')}><Equal size={iconSize.md} aria-hidden />Tie</Button>
              <Button type="button" variant="secondary" onClick={() => vote('bad')}><ThumbsDown size={iconSize.md} aria-hidden />Neither</Button>
              <Button type="button" variant="secondary" onClick={() => vote('b')}>Prefer B<ArrowRight size={iconSize.md} aria-hidden /></Button>
              {cut && <Button type="button" variant="soft" className={s.resume} onClick={resume}>Carry on writing</Button>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className={s.note}>Sample models. Answers, timings and costs are simulated.</p>
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </div>
  )
}
