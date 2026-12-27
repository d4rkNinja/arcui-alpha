'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Flag, Loader, Play, RotateCcw, Square } from 'lucide-react'
import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { ModelMark, type PickerMark } from './model-picker'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { Switch } from '../../components/inputs/switch/switch'
import { GlideHighlight } from '../../design-system/motion/indicator'
import s from './model-compare.module.css'

export interface ArenaModel {
  id: string
  name: string
  provider: string
  mark: PickerMark
  /** Price in US dollars per million output tokens. */
  price: number
  /** Series token for the standings bar. */
  color: string
}
export interface ArenaPrompt {
  id: string
  label: string
  text: string
  /** Two scripted drafts in simple markdown. Each round gives one to each lane. */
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
  { id: 'tern-large', name: 'Tern Large', provider: 'Saltmarsh Labs', mark: 'burst', price: 20, color: 'var(--series-1)' },
  { id: 'beacon-2', name: 'Beacon 2', provider: 'Harbourlight', mark: 'knot', price: 15, color: 'var(--series-2)' },
  { id: 'driftwood-archive', name: 'Driftwood Archive', provider: 'Driftwood Audio', mark: 'spark', price: 12, color: 'var(--series-3)' },
  { id: 'tidepool-live', name: 'Tidepool Live', provider: 'Tidepool', mark: 'wave', price: 15, color: 'var(--series-4)' },
  { id: 'tern-small', name: 'Tern Small', provider: 'Saltmarsh Labs', mark: 'burst', price: 10, color: 'var(--series-1)' },
  { id: 'peat-mini', name: 'Peat Mini', provider: 'Peat Works', mark: 'bolt', price: 1, color: 'var(--series-2)' },
]

export const arenaPrompts: ArenaPrompt[] = [
  {
    id: 'weather',
    label: 'Morning weather read',
    text: 'Write a 30 second weather read for Skerrow: fog until noon, west wind, and the ferry is still running.',
    answers: [
      "```\n[00:00] Music bed under.\nHOST: Fog on the harbour this morning, Skerrow.\nHOST: It lifts by noon. West wind, light.\nHOST: The ferry is running on time.\n[00:28] Bed out.\n```\n\nNotes for the producer:\n\n- **Pace.** About 70 words, which fits thirty seconds at a calm read.\n- **Ferry line last.** Listeners wait for it, so it closes the read.\n- **Fog.** Say it first so drivers slow down before they hear anything else.",
      "Good morning, Skerrow. Thick fog is sitting on the harbour and will not clear until about noon.\n\nThe wind comes from the west and stays light. The **ferry is running** to its normal timetable.\n\n- Drive slowly on the shore road.\n- Dip your headlights on the quay.\n\n**Length:** roughly 28 seconds at a steady pace.",
    ],
  },
  {
    id: 'ferry',
    label: 'Ferry delay notice',
    text: 'Write a short on-air notice that the evening ferry is forty minutes late and when passengers should arrive.',
    answers: [
      'Here is a notice for the top of the hour.\n\nThe six o clock ferry is running **forty minutes late**. It now sails at twenty to seven.\n\n- Passengers should be on the quay by half past six.\n- Cars board first, then foot passengers.\n\nWe will repeat this at half past.',
      'Quick update for anyone heading off the island. The evening ferry is delayed by forty minutes.\n\n**New sailing time:** 6:40 pm.\n**Be at the quay by:** 6:30 pm.\n\nIf plans change we will interrupt the music and tell you.',
    ],
  },
  {
    id: 'sponsor',
    label: 'Turn down a sponsor read',
    text: 'Help me politely turn down a sponsor read that has no script and no end date.',
    answers: [
      "Thank you for thinking of Skerrow FM. We cannot air a read without a script, so we will pass for now.\n\nSend the wording and a start and end date and we will gladly take another look.",
      "Hello, and thanks for the offer. Before we book airtime we need two things: the script and the dates it should run.\n\nOnce we have them we can say yes quickly, or suggest a slot that suits the message.",
    ],
  },
]

type Phase = 'idle' | 'running' | 'voting' | 'revealed'
type Standing = { wins: number; ties: number; losses: number }
type LaneState = 'waiting' | 'thinking' | 'writing' | 'done' | 'first' | 'stopped'
const laneLabel: Record<LaneState, string> = { waiting: 'Waiting', thinking: 'Reading the brief', writing: 'Drafting', done: 'Finished', first: 'Landed first', stopped: 'Stopped' }
const CHUNK_MS = 36
const THINK = [14, 12]
const SAMPLE = [{ ttft: 0.48, tps: 112 }, { ttft: 0.93, tps: 134 }]
const tokensOf = (text: string) => text.match(/\S+\s*/g) ?? []
const rate = (r?: Standing) => (r ? (r.wins + r.ties / 2) / Math.max(1, r.wins + r.ties + r.losses) : 0)
const pct = (n: number) => `${Math.round(n * 100)}%`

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
      out.push(<pre key={out.length} className={s.code} tabIndex={0} role="region" aria-label="Cue sheet"><code>{code.join('\n')}</code></pre>)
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
        transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter }}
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
}

function Lane({ letter, model, words, count, think, tick, reveal, first, id, phase }: LaneProps) {
  const body = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const idx = letter === 'A' ? 0 : 1
  const done = count >= words.length && words.length > 0
  const thinking = phase === 'running' && tick < think
  const state: LaneState = phase === 'idle' ? 'waiting' : thinking ? 'thinking' : done ? (first ? 'first' : 'done') : phase === 'running' ? 'writing' : 'stopped'
  const text = useMemo(() => words.slice(0, count).join(''), [words, count])
  useEffect(() => {
    const el = body.current
    if (el && follow.current) el.scrollTop = el.scrollHeight
  }, [text])
  const tokens = Math.round(count * 1.5)
  const cost = (tokens * model.price) / 1e6 + 0.0004
  const label = reveal ? `Lane ${letter}, ${model.name}` : `Lane ${letter}`
  const working = state === 'thinking' || state === 'writing'
  return (
    <section className={s.lane} aria-label={label}>
      <div className={s.laneSide}>
        <span className={s.laneName}>
          <Swap id={reveal ? model.id : 'hidden'}>
            {reveal ? (<><ModelMark mark={model.mark} size={16} />{model.name}</>) : `Lane ${letter}`}
          </Swap>
        </span>
        <span className={s.status} data-tone={state === 'first' ? 'first' : state === 'done' ? 'done' : undefined}>
          {working ? <Loader size={iconSize.sm} aria-hidden className={s.spin} /> : state === 'first' ? <Flag size={iconSize.sm} aria-hidden /> : state === 'done' ? <Check size={iconSize.sm} aria-hidden /> : null}
          <Swap id={state}>{laneLabel[state]}</Swap>
        </span>
        <dl className={s.metrics}>
          <div><dt>First word</dt><dd>{count > 0 || done ? `${SAMPLE[idx].ttft.toFixed(2)}s` : thinking ? `${(tick * 0.036).toFixed(2)}s` : '0.00s'}</dd></div>
          <div><dt>Pace</dt><dd>{count > 0 ? SAMPLE[idx].tps : 0} tokens/s</dd></div>
          <div><dt>Spend</dt><dd>${cost.toFixed(4)}</dd></div>
        </dl>
      </div>
      <div
        ref={body}
        id={id}
        className={s.answer}
        tabIndex={0}
        role="region"
        aria-label={`${label} draft`}
        aria-busy={phase === 'running' && !done}
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
        }}
      >
        {text ? <Rich text={text} /> : <p className={s.placeholder}>{phase === 'idle' ? 'Run a brief to see this draft.' : ''}</p>}
      </div>
    </section>
  )
}

export interface ModelCompareProps {
  /** The pool each round draws its pair from. */
  contestants?: ArenaModel[]
  /** Sample briefs listed in the margin column. */
  prompts?: ArenaPrompt[]
  /** Hides engine names and marks until a verdict. */
  defaultBlind?: boolean
  /** Runs the first round on mount. */
  autoStart?: boolean
  /** Starting records per engine id. */
  initialStandings?: Record<string, Standing>
  /** Called once per verdict. */
  onVote?: (vote: ArenaVote) => void
  /** Class on the root element. */
  className?: string
}

/** A blind head to head for the Skerrow FM desk: one brief, two drafts written in stacked lanes, a verdict, then the reveal. Sample drafts. */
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
  const [standings, setStandings] = useState<Record<string, Standing>>(initialStandings ?? {})
  const [previous, setPrevious] = useState<string[]>([])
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
      setLive('Both drafts are in. The verdict is open.')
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
    setLive('Heat started. The drafts are simulated sample text.')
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
    const winner = c === 'a' ? a : c === 'b' ? b : null
    setLive(`${c === 'tie' ? 'You called a draw' : c === 'bad' ? 'You rejected both drafts' : `You picked ${winner?.name}`}. Lane A was ${a.name}. Lane B was ${b.name}. Standings updated.`)
    onVote?.({ round, prompt: text, models: pair, choice: c, winner })
  }

  const result = choice === 'a' ? `You picked lane A: ${pair[0].name}` : choice === 'b' ? `You picked lane B: ${pair[1].name}` : choice === 'tie' ? 'You called a draw' : 'You rejected both drafts'
  const ranking = order(standings)
  const running = phase === 'running'
  const voting = phase === 'voting'

  return (
    <div
      className={`${s.root} ${className ?? ''}`}
      data-house
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault()
          if (!running) run()
        } else if (e.key === 'Escape' && running) stop()
      }}
    >
      <div className={s.frame}>
        <header className={s.head}>
          <h3 className={s.title}>Two drafts, one slot <span className={s.round}>Heat {round}</span></h3>
          <div className={s.blind}><Switch label="Hide names" labelPosition="start" checked={blind} onCheckedChange={setBlind} /></div>
        </header>

        <div className={s.layout}>
          <aside className={s.margin}>
            <section aria-label="Sample briefs" className={s.block}>
              <h4 className={s.blockTitle}>Briefs</h4>
              <ul className={s.briefs}>
                <GlideHighlight hover="[data-glide-row]" className={s.glide} />
                {prompts.map((p, i) => (
                  <li key={p.id}>
                    {/* reuse-ok: each brief is a full-width row and one hit area that picks and runs it */}
                    <button type="button" data-glide-row="" className={s.brief} aria-pressed={promptIdx === i} onClick={() => { setText(p.text); start(i, p.text) }}>{p.label}</button>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-label="Standings" className={s.block}>
              <h4 className={s.blockTitle}>Standings</h4>
              <ol className={s.lbList}>
                {ranking.slice(0, 5).map((id, i) => {
                  const m = contestants.find((c) => c.id === id)
                  if (!m) return null
                  const r = rate(standings[id])
                  const was = previous.length ? previous.indexOf(id) : i
                  return (
                    <motion.li key={id} layout={!reduce} initial={reduce || !previous.length ? false : { y: (was - i) * 40 }} animate={{ y: 0 }} transition={reduce ? transitions.instant : transitions.spring} className={s.lbRow}>
                      <span className={s.lbRank}>{i + 1}</span>
                      <span className={s.lbName}>{m.name}</span>
                      <span className={s.lbRate}>{pct(r)} win rate</span>
                      <span className={s.lbBar} aria-hidden>
                        <motion.span initial={reduce ? false : { scaleX: 0 }} animate={{ scaleX: r }} transition={reduce ? transitions.instant : transitions.spring} style={{ background: m.color }} />
                      </span>
                    </motion.li>
                  )
                })}
              </ol>
              {!Object.keys(standings).length && <p className={s.lbEmpty}>Give a verdict to start the standings.</p>}
            </section>
          </aside>

          <div className={s.main}>
            <form className={s.promptRow} onSubmit={(e) => { e.preventDefault(); if (running) stop(); else run() }}>
              <div className={s.input}><Input label="Prompt" value={text} onChange={(e) => setText(e.target.value)} /></div>
              <Button variant="primary" size="md" type="submit" className={s.run} aria-keyshortcuts="Control+Enter Meta+Enter">
                <Swap id={running ? 'stop' : 'run'}>{running ? <><Square size={iconSize.sm} aria-hidden fill="currentColor" />Call it</> : <><Play size={iconSize.sm} aria-hidden />Start heat</>}</Swap>
              </Button>
            </form>

            <div className={s.lanes}>
              <Lane letter="A" model={pair[0]} words={words[0]} count={counts[0]} think={THINK[0]} tick={tick} reveal={reveal} first={first === 0} id={`${uid}-a`} phase={phase} />
              <Lane letter="B" model={pair[1]} words={words[1]} count={counts[1]} think={THINK[1]} tick={tick} reveal={reveal} first={first === 1} id={`${uid}-b`} phase={phase} />
            </div>

            <footer className={s.vote}>
              <AnimatePresence mode="wait" initial={false}>
                {phase === 'revealed' ? (
                  <motion.div key="result" className={s.voteRow} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter }}>
                    <p className={s.voteText}>{result}</p>
                    <Button type="button" variant="secondary" size="sm" className={s.btn} onClick={next} autoFocus><RotateCcw size={iconSize.sm} aria-hidden />Next heat</Button>
                  </motion.div>
                ) : (
                  <motion.div key="vote" className={s.voteRow} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter }}>
                    <p className={s.voteText}>{voting ? 'Which draft would you air?' : running ? 'Both engines are drafting' : 'Run a brief to compare'}</p>
                    <div className={s.votes} role="group" aria-label="Verdict">
                      <Button type="button" variant="secondary" size="sm" className={s.btn} disabled={!voting} onClick={() => vote('a')}>Lane A wins</Button>
                      <Button type="button" variant="secondary" size="sm" className={s.btn} disabled={!voting} onClick={() => vote('tie')}>Draw</Button>
                      <Button type="button" variant="secondary" size="sm" className={s.btn} disabled={!voting} onClick={() => vote('b')}>Lane B wins</Button>
                      <Button type="button" variant="secondary" size="sm" className={s.btn} disabled={!voting} onClick={() => vote('bad')}>Neither fits</Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </footer>
          </div>
        </div>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </div>
  )
}
