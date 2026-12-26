'use client'
import * as Pop from '@radix-ui/react-popover'
import { ArrowRight, Check, ChevronDown, Clock, Play, Plus, Square, X, AlertCircle } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Switch } from '../../components/inputs/switch/switch'
import { BrandMark, ProviderMark, Roll, Shimmer, type Brand, type Provider } from './agent-approvals-marks'
import s from './scheduled-agents.module.css'

export type Frequency = 'hourly' | 'daily' | 'weekdays' | 'weekly'
export type SourceId = 'linear' | 'github' | 'sentry' | 'google-calendar' | 'notion'
export type RunStatus = 'success' | 'failed' | 'skipped'

export interface RoutineSchedule {
  frequency: Frequency
  /** 24 hour time as HH:MM. For hourly routines only the minutes matter. */
  time: string
  /** Day of the week for weekly routines, 0 (Sunday) to 6. */
  day?: number
}

export interface RoutineRun {
  id: string
  status: RunStatus
  /** When the run happened, as an ISO date. */
  at: string
  durationMs: number
  summary: string
}

export interface Routine {
  id: string
  name: string
  instruction: string
  schedule: RoutineSchedule
  sources: SourceId[]
  /** A channel such as "#triage" or "Direct message". */
  destination: string
  model: string
  enabled: boolean
  /** Oldest first. Only the last 14 runs show. */
  history: RoutineRun[]
  /** Short plain text. The first line is the title and lines starting with "- " are list items. */
  report?: string
  /** Labels shown while a run is in progress. */
  steps?: string[]
  /** Series colour for the run progress, 1 to 4. */
  accent?: 1 | 2 | 3 | 4
}

export interface RoutineRunResult {
  run: RoutineRun
  report?: string
}

const sourceInfo: Record<SourceId, { label: string; brand: Brand }> = {
  linear: { label: 'Linear', brand: 'linear' },
  github: { label: 'GitHub', brand: 'github' },
  sentry: { label: 'Sentry', brand: 'sentry' },
  'google-calendar': { label: 'Google Calendar', brand: 'calendar' },
  notion: { label: 'Notion', brand: 'notion' },
}

const modelInfo: Record<string, { name: string; provider: Provider }> = {
  'claude-opus-5-5': { name: 'Claude Opus 5.5', provider: 'anthropic' },
  'claude-sonnet-5-5': { name: 'Claude Sonnet 5.5', provider: 'anthropic' },
  'claude-haiku-5-5': { name: 'Claude Haiku 5.5', provider: 'anthropic' },
  'gpt-6-luna': { name: 'GPT-6 Luna', provider: 'openai' },
  'gemini-3-8-flash': { name: 'Gemini 3.8 Flash', provider: 'google' },
}

const channels = ['#triage', '#eng', '#incidents', 'Direct message']
const dayNames = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']
const dayShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const monthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')
const freqLabel: Record<Frequency, string> = { hourly: 'Hourly', daily: 'Daily', weekdays: 'Weekdays', weekly: 'Weekly' }
/** The demo clock starts on Tuesday 20 October 2026 at 6:45:34. */
const demoStart = new Date(2026, 9, 20, 6, 45, 34).getTime()
const defaultSteps = ['Reading the sources', 'Matching related items', 'Ranking by impact', 'Posting the result']

const run = (id: string, status: RunStatus, at: string, summary: string): RoutineRun => ({ id, status, at, durationMs: 41000, summary })
const series = (prefix: string, pattern: string, last: string): RoutineRun[] =>
  pattern.split('').map((c, i) => run(`${prefix}-${i}`, c === 's' ? 'success' : c === 'f' ? 'failed' : 'skipped', i === pattern.length - 1 ? last : '2026-10-01T09:00:00', c === 's' ? 'Posted the result' : c === 'f' ? 'The source timed out' : 'Nothing new to post'))

/** Four sample routines that render the reference state. */
export const sampleRoutines: Routine[] = [
  { id: 'morning-triage', name: 'Morning triage', instruction: 'Read new Linear issues, match them to Sentry errors and post a ranked list to #triage.', schedule: { frequency: 'weekdays', time: '09:00' }, sources: ['linear', 'sentry'], destination: '#triage', model: 'claude-sonnet-5-5', enabled: true, accent: 1, steps: ['Reading new Linear issues', 'Matching Sentry errors', 'Ranking by customer impact', 'Posting to #triage'], history: series('mt', 'ssssksssfsssss', '2026-10-19T09:00:00'), report: 'Triage for Monday 19 October\n- ENG-2141 Checkout button stays disabled. Urgent, assigned to Priya.\n- ENG-2147 Search is slow on large workspaces.\n9 issues reviewed, 2 urgent.' },
  { id: 'merged-pr-digest', name: 'Merged PR digest', instruction: 'Summarise the pull requests merged this week and post them to #eng.', schedule: { frequency: 'weekly', time: '16:00', day: 5 }, sources: ['github'], destination: '#eng', model: 'claude-sonnet-5-5', enabled: true, accent: 2, steps: ['Listing merged pull requests', 'Grouping by area', 'Writing the digest', 'Posting to #eng'], history: series('pr', 'ssssksssssssss', '2026-10-16T16:00:00'), report: 'Merged this week\n- #1842 Faster workspace search\n- #1850 Fix invoice rounding\n14 pull requests merged.' },
  { id: 'incident-watch', name: 'Incident watch', instruction: 'Check Sentry for new error spikes and open a GitHub issue when one crosses the threshold.', schedule: { frequency: 'hourly', time: '00:00' }, sources: ['sentry', 'github'], destination: '#incidents', model: 'gpt-6-luna', enabled: true, accent: 3, steps: ['Reading Sentry error rates', 'Comparing with the baseline', 'Opening an issue if needed', 'Posting to #incidents'], history: series('iw', 'kkskkkfkkkkkks', '2026-10-20T06:00:00'), report: 'No spikes at 6:00\n- Error rate is 0.4 percent, under the 1 percent threshold.' },
  { id: 'meeting-prep', name: 'Meeting prep', instruction: 'Read the day\'s calendar and the linked notes, then send me a short brief.', schedule: { frequency: 'weekdays', time: '08:30' }, sources: ['google-calendar', 'linear', 'notion'], destination: 'Direct message', model: 'gemini-3-8-flash', enabled: false, accent: 4, steps: ['Reading the calendar', 'Opening linked notes', 'Writing the brief', 'Sending the message'], history: series('mp', 'ssssssssssssss', '2026-10-15T08:30:00'), report: 'Brief for Thursday 15 October\n- 10:00 Planning with the design team\n- 14:00 Customer call, notes linked' },
]

function words(sch: RoutineSchedule) {
  const [h, m] = sch.time.split(':')
  const time = `${Number(h)}:${m}`
  if (sch.frequency === 'hourly') return `Every hour at :${m}`
  if (sch.frequency === 'daily') return `Every day at ${time}`
  if (sch.frequency === 'weekdays') return `Weekdays at ${time}`
  return `${dayNames[sch.day ?? 1]} at ${time}`
}

function nextRun(sch: RoutineSchedule, nowMs: number) {
  const [h, m] = sch.time.split(':').map(Number)
  const base = new Date(nowMs)
  if (sch.frequency === 'hourly') {
    const d = new Date(base)
    d.setMinutes(m, 0, 0)
    if (d.getTime() <= nowMs) d.setHours(d.getHours() + 1)
    return d.getTime()
  }
  for (let i = 0; i < 9; i++) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, h, m, 0)
    const wd = d.getDay()
    if (d.getTime() <= nowMs) continue
    if (sch.frequency === 'weekdays' && (wd === 0 || wd === 6)) continue
    if (sch.frequency === 'weekly' && wd !== (sch.day ?? 1)) continue
    return d.getTime()
  }
  return nowMs
}

function countdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const d = Math.floor(total / 86400)
  const h = Math.floor((total % 86400) / 3600)
  const min = Math.floor((total % 3600) / 60)
  const sec = total % 60
  if (d > 0) return `In ${d} d ${h} h`
  if (h > 0) return `In ${h} h ${min} min`
  if (min > 0) return `In ${min} min ${sec} s`
  return `In ${sec} s`
}

function lastLabel(run: RoutineRun | undefined, nowMs: number) {
  if (!run) return 'No runs yet'
  const d = new Date(run.at)
  const n = new Date(nowMs)
  const t = `${d.getHours()}:${pad(d.getMinutes())}`
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((day(n) - day(d)) / 86400000)
  const verb = run.status === 'failed' ? 'Failed' : run.status === 'skipped' ? 'Skipped' : 'Last'
  if (diff === 0) return `${verb} today ${t}`
  if (diff === 1) return `${verb} yesterday ${t}`
  return `${verb} ${dayShort[d.getDay()]} ${d.getDate()} ${monthShort[d.getMonth()]}, ${t}`
}

const statusWord: Record<RunStatus, string> = { success: 'Succeeded', failed: 'Failed', skipped: 'Skipped' }
function counts(history: RoutineRun[]) {
  const last = history.slice(-14)
  return (['success', 'failed', 'skipped'] as RunStatus[]).map((k) => ({ k, n: last.filter((r) => r.status === k).length })).filter((x) => x.n).map((x) => `${x.n} ${statusWord[x.k].toLowerCase()}`).join(', ')
}

function Reveal({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} className={s.reveal} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** The latest report, written out a few characters at a time. */
function Report({ text }: { text: string }) {
  const reduced = useReducedMotion()
  const [len, setLen] = useState(reduced ? text.length : 0)
  const [source, setSource] = useState(text)
  if (source !== text) { setSource(text); setLen(reduced ? text.length : 0) }
  useInterval(() => setLen((n) => Math.min(text.length, n + 24)), len < text.length ? 32 : null)
  const lines = text.slice(0, len).split('\n')
  const [head, ...rest] = lines
  return (
    <div className={s.report} aria-label="Latest report">
      <p className={s.reportTitle}>{head}</p>
      {rest.some((l) => l.startsWith('- ')) && <ul className={s.reportList}>{rest.filter((l) => l.startsWith('- ')).map((l, i) => <li key={i}>{l.slice(2)}</li>)}</ul>}
      {rest.filter((l) => l && !l.startsWith('- ')).map((l, i) => <p key={i} className={s.reportText}>{l}</p>)}
    </div>
  )
}

function Ticks({ routine }: { routine: Routine }) {
  const items = routine.history.slice(-14)
  const [roving, setRoving] = useState(items.length - 1)
  const group = useRef<HTMLDivElement>(null)
  const move = (e: KeyboardEvent<HTMLButtonElement>) => {
    const to = e.key === 'ArrowRight' ? Math.min(items.length - 1, roving + 1) : e.key === 'ArrowLeft' ? Math.max(0, roving - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    setRoving(to)
    group.current?.querySelectorAll<HTMLButtonElement>('button')[to]?.focus()
  }
  return (
    <div ref={group} className={s.ticks} role="group" aria-label={`Run history: ${counts(routine.history)}`} data-paused={!routine.enabled}>
      {items.map((r, i) => {
        const label = `${statusWord[r.status]}, ${new Date(r.at).getDate()} ${monthShort[new Date(r.at).getMonth()]} ${new Date(r.at).getHours()}:${pad(new Date(r.at).getMinutes())}, ${Math.round(r.durationMs / 1000)} seconds. ${r.summary}`
        return <button key={r.id} type="button" className={s.tick} data-status={r.status} data-new={i === items.length - 1 && r.id.startsWith('run-')} tabIndex={i === Math.min(roving, items.length - 1) ? 0 : -1} aria-label={label} title={label} onFocus={() => setRoving(i)} onKeyDown={move} />
      })}
    </div>
  )
}

function parseSentence(text: string): { schedule?: RoutineSchedule; sources: SourceId[]; destination?: string } {
  const t = text.toLowerCase()
  const time = t.match(/\bat (\d{1,2})(?::(\d{2}))?\b/)
  const hhmm = time ? `${pad(Number(time[1]))}:${time[2] ?? '00'}` : '09:00'
  let schedule: RoutineSchedule | undefined
  const weekly = t.match(/\bevery (sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat)[a-z]*/)
  if (/every hour|hourly/.test(t)) schedule = { frequency: 'hourly', time: `00:${time?.[2] ?? '00'}` }
  else if (/weekday/.test(t)) schedule = { frequency: 'weekdays', time: hhmm }
  else if (weekly) schedule = { frequency: 'weekly', time: hhmm, day: dayShort.findIndex((d) => d.toLowerCase().startsWith(weekly[1].slice(0, 3))) }
  else if (/every day|daily/.test(t)) schedule = { frequency: 'daily', time: hhmm }
  const sources: SourceId[] = []
  if (/linear|issue/.test(t)) sources.push('linear')
  if (/github|\bprs?\b|pull request/.test(t)) sources.push('github')
  if (/sentry|error/.test(t)) sources.push('sentry')
  if (/calendar|meeting/.test(t)) sources.push('google-calendar')
  if (/notion|notes/.test(t)) sources.push('notion')
  const channel = text.match(/#[\w-]+/)?.[0]
  const destination = channel ?? (/\bdm\b|direct message/.test(t) ? 'Direct message' : undefined)
  return { schedule, sources, destination }
}

function Chip({ label, value, filled, children, icon }: { label: string; value: string; filled: boolean; children: ReactNode; icon?: ReactNode }) {
  return (
    <Pop.Root>
      <Pop.Trigger className={s.chip} data-filled={filled} aria-label={`${label}: ${value}`}>
        {icon}
        <span>{value}</span>
        <ChevronDown aria-hidden="true" />
      </Pop.Trigger>
      <Pop.Portal>
        <Pop.Content className={s.popover} align="start" sideOffset={6}>{children}</Pop.Content>
      </Pop.Portal>
    </Pop.Root>
  )
}

export interface ScheduledAgentsProps {
  /** The routines to show. Changes made in the card are kept until a new array is passed. */
  routines?: Routine[]
  /** Called when a run starts. Resolve with the run to drive the row from your backend. Return nothing to keep the simulation. */
  onRun?: (routine: Routine) => Promise<RoutineRunResult> | RoutineRunResult | void
  /** Called when a routine's schedule switch changes. */
  onToggle?: (id: string, enabled: boolean) => void
  /** Called when a schedule changes in the open row, and with created true when New routine adds one. */
  onSave?: (routine: Routine, meta: { created: boolean }) => void
  /** The current time for countdowns, as epoch milliseconds or a Date. Without it a demo clock starts on Tuesday 20 October 2026 at 6:45. */
  now?: number | Date
  /** The routine that starts open. */
  defaultOpenId?: string | null
  /** The card title and the list's accessible name. */
  title?: string
  /** Class on the root element. */
  className?: string
}

/** Scheduled agents that read as sentences: schedule, live countdown, connectors, destination and run history. Run now, edit the schedule or add a routine from a sentence. */
export function ScheduledAgents({ routines: initial = sampleRoutines, onRun, onToggle, onSave, now: nowProp, defaultOpenId = null, title = 'Routines', className }: ScheduledAgentsProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [list, setList] = useState(initial)
  const [clock, setClock] = useState(demoStart)
  const now = nowProp === undefined ? clock : typeof nowProp === 'number' ? nowProp : nowProp.getTime()
  const [open, setOpen] = useState<string | null>(defaultOpenId)
  const [running, setRunning] = useState<Record<string, number>>({})
  const [note, setNote] = useState('')
  const [adding, setAdding] = useState(false)
  const [sentence, setSentence] = useState('')
  const [chips, setChips] = useState<{ schedule?: RoutineSchedule; sources: SourceId[]; destination: string }>({ sources: [], destination: '#eng' })
  const seq = useRef(1)
  const names = useRef<Record<string, HTMLButtonElement | null>>({})
  const addButton = useRef<HTMLButtonElement>(null)
  const sentenceInput = useRef<HTMLInputElement>(null)
  const driven = useRef(new Set<string>())

  const patch = useCallback((id: string, p: Partial<Routine>) => setList((l) => l.map((r) => (r.id === id ? { ...r, ...p } : r))), [])

  const clearRun = useCallback((id: string) => {
    driven.current.delete(id)
    setRunning((m) => { const next = { ...m }; delete next[id]; return next })
  }, [])

  const start = useCallback((r: Routine) => {
    setRunning((m) => (r.id in m ? m : { ...m, [r.id]: 0 }))
    setNote(`${r.name} started. The preview simulates the run and the post.`)
    const result = onRun?.(r)
    if (result) {
      driven.current.add(r.id)
      void Promise.resolve(result).then((res) => {
        clearRun(r.id)
        setList((l) => l.map((x) => (x.id === r.id ? { ...x, history: [...x.history, res.run].slice(-14), report: res.report ?? x.report } : x)))
        setNote(`${r.name} finished: ${res.run.summary}`)
      }).catch((e: unknown) => {
        clearRun(r.id)
        setNote(`${r.name} failed: ${e instanceof Error ? e.message : 'The run did not finish.'}`)
      })
    }
  }, [onRun, clearRun])

  const stop = (r: Routine) => {
    clearRun(r.id)
    setNote(`${r.name} stopped`)
  }

  // Steps advance every 700ms. Runs driven by an onRun promise wait on the last step for it to resolve.
  useInterval(() => {
    const next: Record<string, number> = {}
    const done: string[] = []
    for (const [id, step] of Object.entries(running)) {
      const total = (list.find((r) => r.id === id)?.steps ?? defaultSteps).length
      if (driven.current.has(id)) next[id] = Math.min(step + 1, total - 1)
      else if (step + 1 >= total) done.push(id)
      else next[id] = step + 1
    }
    setRunning(next)
    if (done.length) {
      const stamp = new Date(now).toISOString()
      setList((l) => l.map((r) => (done.includes(r.id) ? { ...r, history: [...r.history, { id: `run-${r.id}-${r.history.length}`, status: 'success' as const, at: stamp, durationMs: 41000, summary: 'Posted the result' }].slice(-14) } : r)))
      setNote(`${list.find((r) => r.id === done[0])?.name ?? 'Routine'} finished. The preview simulated the post.`)
    }
  }, Object.keys(running).length ? 700 : null)

  useInterval(() => {
    if (nowProp !== undefined) return
    const prev = clock
    const next = clock + 1000
    setClock(next)
    for (const r of list) {
      if (r.enabled && !(r.id in running) && nextRun(r.schedule, prev) <= next) start(r)
    }
  }, 1000)

  const countOn = list.filter((r) => r.enabled).length

  const move = (e: KeyboardEvent<HTMLButtonElement>, id: string) => {
    const ids = list.map((r) => r.id)
    const at = ids.indexOf(id)
    const to = e.key === 'ArrowDown' ? Math.min(ids.length - 1, at + 1) : e.key === 'ArrowUp' ? Math.max(0, at - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    names.current[ids[to]]?.focus()
  }

  const parsed = chips
  const complete = Boolean(parsed.schedule && parsed.sources.length && parsed.destination)
  const onSentence = (text: string) => {
    setSentence(text)
    const p = parseSentence(text)
    setChips((c) => ({ schedule: p.schedule ?? c.schedule, sources: p.sources.length ? p.sources : c.sources, destination: p.destination ?? c.destination }))
  }
  const closeAdd = () => { setAdding(false); setSentence(''); setChips({ sources: [], destination: '#eng' }); requestAnimationFrame(() => addButton.current?.focus()) }
  const toggleAdd = () => {
    if (adding) { closeAdd(); return }
    setAdding(true)
    requestAnimationFrame(() => sentenceInput.current?.focus())
  }
  const create = () => {
    if (!complete || !parsed.schedule) return
    const id = `routine-${seq.current++}-${list.length}`
    const afterComma = sentence.split(',').slice(1).join(',').trim()
    const base = (afterComma || sentence).replace(/\s*(to|in) #[\w-]+/i, '').trim()
    const name = base ? base.charAt(0).toUpperCase() + base.slice(1, 28) : 'New routine'
    const routine: Routine = { id, name, instruction: sentence, schedule: parsed.schedule, sources: parsed.sources, destination: parsed.destination, model: 'claude-sonnet-5-5', enabled: true, history: [], accent: ((list.length % 4) + 1) as 1 | 2 | 3 | 4 }
    setList((l) => [routine, ...l])
    onSave?.(routine, { created: true })
    setNote(`Added ${name}. The preview simulates runs and posts.`)
    closeAdd()
  }

  return (
    <section className={cx(s.root, className)} aria-label={title}>
      <header className={s.header}>
        <div className={s.headText}>
          <h3 className={s.heading}>{title}</h3>
          <p className={s.sub}><Roll value={countOn} /> of <Roll value={list.length} /> on schedule</p>
        </div>
        <button ref={addButton} type="button" className={s.newButton} aria-expanded={adding} onClick={toggleAdd}>
          {adding ? <X aria-hidden="true" /> : <Plus aria-hidden="true" />}New routine
        </button>
      </header>

      <Reveal open={adding} id={`${uid}-new`}>
        <form className={s.composer} onSubmit={(e) => { e.preventDefault(); create() }}>
          <label className={s.composerLabel} htmlFor={`${uid}-sentence`}>Describe the routine in a sentence</label>
          <input id={`${uid}-sentence`} ref={sentenceInput} className={s.sentence} placeholder="Every Friday at 16:00, summarize merged PRs to #eng" value={sentence} onChange={(e) => onSentence(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); closeAdd() } }} />
          <p className={s.composerName}>New routine</p>
          <div className={s.sentenceChips}>
            <span>Runs</span>
            <Chip label="When" value={parsed.schedule ? words(parsed.schedule) : 'When'} filled={Boolean(parsed.schedule)} icon={<Clock aria-hidden="true" />}>
              <p className={s.popTitle}>Frequency</p>
              <div className={s.optionRow}>
                {(Object.keys(freqLabel) as Frequency[]).map((f) => (
                  <button key={f} type="button" className={s.option} aria-pressed={parsed.schedule?.frequency === f} onClick={() => setChips((c) => ({ ...c, schedule: { frequency: f, time: c.schedule?.time ?? '09:00', day: f === 'weekly' ? c.schedule?.day ?? 5 : undefined } }))}>{freqLabel[f]}</button>
                ))}
              </div>
            </Chip>
            <span>reads</span>
            <Chip label="Sources" value={parsed.sources.length ? parsed.sources.map((x) => sourceInfo[x].label).join(', ') : 'Choose sources'} filled={parsed.sources.length > 0}>
              <p className={s.popTitle}>Sources</p>
              <div className={s.optionCol}>
                {(Object.keys(sourceInfo) as SourceId[]).map((id) => (
                  <button key={id} type="button" className={s.option} aria-pressed={parsed.sources.includes(id)} onClick={() => setChips((c) => ({ ...c, sources: c.sources.includes(id) ? c.sources.filter((x) => x !== id) : [...c.sources, id] }))}><BrandMark brand={sourceInfo[id].brand} />{sourceInfo[id].label}</button>
                ))}
              </div>
            </Chip>
            <span>posts to</span>
            <Chip label="Destination" value={parsed.destination} filled icon={<BrandMark brand="slack" />}>
              <p className={s.popTitle}>Destination</p>
              <div className={s.optionCol}>
                {channels.map((c) => <button key={c} type="button" className={s.option} aria-pressed={parsed.destination === c} onClick={() => setChips((x) => ({ ...x, destination: c }))}>{c}</button>)}
              </div>
            </Chip>
          </div>
          <div className={s.composerFoot}>
            <div>
              <p className={s.hint}>{complete ? 'Ready to add.' : 'Say when it runs, what it reads and where it posts.'}</p>
              <button type="button" className={s.link} onClick={() => onSentence('Every Friday at 16:00, summarize merged PRs to #eng')}>Use the example</button>
            </div>
            <div className={s.composerActions}>
              <button type="button" className={s.cancel} onClick={closeAdd}>Cancel</button>
              <button type="submit" className={s.add} disabled={!complete}>Add routine</button>
            </div>
          </div>
        </form>
      </Reveal>

      <ul className={s.list} aria-label={title}>
        <AnimatePresence initial={false}>
          {list.map((r) => {
            const isOpen = open === r.id
            const step = running[r.id]
            const isRunning = step !== undefined
            const steps = r.steps ?? defaultSteps
            const model = modelInfo[r.model] ?? { name: r.model, provider: 'other' as Provider }
            const last = r.history[r.history.length - 1]
            const next = nextRun(r.schedule, now)
            const detail = `${r.name}. ${words(r.schedule)}. Reads ${r.sources.map((x) => sourceInfo[x].label).join(', ')}, posts to ${r.destination}, runs on ${model.name}.`
            const lastTone = last?.status === 'failed' ? 'danger' : last?.status === 'skipped' ? 'neutral' : 'success'
            return (
              <motion.li key={r.id} className={s.item} data-open={isOpen} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                <div className={s.rowGrid} style={{ '--accent-line': `var(--series-${r.accent ?? 1})` } as CSSProperties}>
                  <div className={s.line1}>
                    <button ref={(el) => { names.current[r.id] = el }} type="button" className={s.name} aria-expanded={isOpen} aria-controls={`${uid}-${r.id}`} onClick={() => setOpen(isOpen ? null : r.id)} onKeyDown={(e) => move(e, r.id)}>
                      {r.name}<ChevronDown className={s.nameChev} data-open={isOpen} aria-hidden="true" />
                    </button>
                    <span className={s.runSlot}>
                      <button type="button" className={s.runButton} onClick={() => (isRunning ? stop(r) : start(r))}>
                        {isRunning ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
                        <span className={s.runLabel}>{isRunning ? 'Stop' : 'Run now'}</span>
                      </button>
                    </span>
                  </div>
                  <div className={s.switchCell}>
                    <Switch aria-label={`${r.name} schedule`} checked={r.enabled} onCheckedChange={(enabled) => { patch(r.id, { enabled }); onToggle?.(r.id, enabled); setNote(`${r.name} ${enabled ? 'on' : 'paused'}`) }} />
                  </div>
                  <p className={s.line2}>
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span key={`${words(r.schedule)}-${isRunning}`} className={s.when} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                        {isRunning ? <Shimmer>{`Running · ${steps[Math.min(step, steps.length - 1)]}`}</Shimmer> : <>{words(r.schedule)} <span aria-hidden="true">·</span> <span className={s.count}>{r.enabled ? countdown(next - now) : 'Paused'}</span></>}
                      </motion.span>
                    </AnimatePresence>
                  </p>
                  <div className={s.lastCell}>
                    <span className={s.last} data-tone={lastTone}>{lastTone === 'danger' ? <AlertCircle aria-hidden="true" /> : <Check aria-hidden="true" />}{lastLabel(last, now)}</span>
                  </div>
                  <div className={s.line3}>
                    <span className={s.marks} aria-hidden="true">
                      {r.sources.slice(0, 3).map((x) => <BrandMark key={x} brand={sourceInfo[x].brand} />)}
                      <ArrowRight className={s.arrow} />
                      <span className={s.dest}><BrandMark brand="slack" />{r.destination === 'Direct message' ? 'DM' : r.destination}</span>
                      <span className={s.divider} />
                      <ProviderMark provider={model.provider} />
                    </span>
                    <span className={s.srOnly}>{detail}</span>
                  </div>
                  <div className={s.ticksCell}><Ticks routine={r} /></div>
                  <span className={s.progress} data-on={isRunning} style={{ transform: `scaleX(${isRunning ? (step + 1) / steps.length : 0})` }} aria-hidden="true" />
                </div>
                <Reveal open={isOpen} id={`${uid}-${r.id}`}>
                  <div className={s.details}>
                    {isRunning ? (
                      <ol className={s.stepList} aria-label="Run steps">
                        {steps.map((st, i) => <li key={st} aria-current={i === step ? 'step' : undefined} data-done={i < step}>{i === step ? <Shimmer>{st}</Shimmer> : st}</li>)}
                      </ol>
                    ) : r.report ? <Report text={r.report} /> : <p className={s.hint}>No report yet. Run it now to see one.</p>}
                    <p className={s.instruction}>{r.instruction}</p>
                    <div className={s.editor}>
                      <div className={s.freq} role="radiogroup" aria-label="Frequency">
                        {(Object.keys(freqLabel) as Frequency[]).map((f) => (
                          <button key={f} type="button" role="radio" aria-checked={r.schedule.frequency === f} className={s.freqOption} onClick={() => { const schedule = { ...r.schedule, frequency: f, day: f === 'weekly' ? r.schedule.day ?? 5 : undefined }; patch(r.id, { schedule }); onSave?.({ ...r, schedule }, { created: false }); setNote(`${r.name} now runs: ${words(schedule)}`) }}>{freqLabel[f]}</button>
                        ))}
                      </div>
                      {r.schedule.frequency === 'weekly' && (
                        <select className={s.field} aria-label="Day" value={r.schedule.day ?? 1} onChange={(e) => { const schedule = { ...r.schedule, day: Number(e.target.value) }; patch(r.id, { schedule }); onSave?.({ ...r, schedule }, { created: false }) }}>
                          {dayNames.map((d, i) => <option key={d} value={i}>{d}</option>)}
                        </select>
                      )}
                      <input className={s.field} type="time" aria-label="Time" value={r.schedule.time} onChange={(e) => { if (!e.target.value) return; const schedule = { ...r.schedule, time: e.target.value }; patch(r.id, { schedule }); onSave?.({ ...r, schedule }, { created: false }) }} />
                    </div>
                  </div>
                </Reveal>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
