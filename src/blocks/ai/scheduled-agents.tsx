'use client'
import { AlertCircle, ArrowLeft, Check, ChevronRight, Minus, Play, Plus, Square, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Switch } from '../../components/inputs/switch/switch'
import { Input } from '../../components/inputs/input/input'
import { ChipGroup } from '../../components/inputs/chip-group/chip-group'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Roll, Shimmer, type Provider } from './agent-approvals-marks'
import { noticeBoard, sourceGlyph, weekSheet } from './scheduled-agents-art'
import { pieceFor } from './agent-approvals-art'
import { Button } from '../../components/actions/button/button'
import { Select } from '../../components/inputs/select/select'
import s from './scheduled-agents.module.css'

export type Frequency = 'hourly' | 'daily' | 'weekdays' | 'weekly'
export type SourceId = 'entries' | 'results' | 'ratings' | 'venues' | 'rulebook'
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
  /** A channel such as "#arbiters" or "Direct message". */
  destination: string
  model: string
  enabled: boolean
  /** Oldest first. Only the last 14 runs are kept. */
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

const sourceInfo: Record<SourceId, { label: string }> = {
  entries: { label: 'Entry list' },
  results: { label: 'Game results' },
  ratings: { label: 'Rating list' },
  venues: { label: 'Venue bookings' },
  rulebook: { label: 'Rulebook notes' },
}

const modelInfo: Record<string, { name: string; provider: Provider }> = {
  'tempo-3': { name: 'Tempo 3', provider: 'other' },
  'castlewright-2': { name: 'Castlewright 2', provider: 'other' },
  'fianchetto-mini': { name: 'Fianchetto Mini', provider: 'other' },
  'zwischenzug-s': { name: 'Zwischenzug S', provider: 'other' },
}

const channels = ['#arbiters', '#players', '#press', 'Direct message']
const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const dayShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const monthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')
const freqLabel: Record<Frequency, string> = { hourly: 'Hourly', daily: 'Daily', weekdays: 'Weekdays', weekly: 'Weekly' }
const exampleSentence = 'Every Sunday at 18:15, summarise game results to #press'
/** The demo clock starts on Wednesday 2 December 2026 at 10:41:12. */
const demoStart = new Date(2026, 11, 2, 10, 41, 12).getTime()
const defaultSteps = ['Opening the sources', 'Cross checking records', 'Drafting the note', 'Sending the note']
const maxRuns = 14
const shownRuns = 8
const agendaDays = 7

const localIso = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`
}
/** Builds a run history ending at `last`, one run per `stepMs`. `pattern` is a string of s (success), f (failed) and k (skipped). */
const series = (prefix: string, pattern: string, last: string, stepMs: number): RoutineRun[] => {
  const end = new Date(last).getTime()
  return pattern.split('').map((c, i): RoutineRun => ({
    id: `${prefix}-${i}`,
    status: c === 's' ? 'success' : c === 'f' ? 'failed' : 'skipped',
    at: localIso(end - (pattern.length - 1 - i) * stepMs),
    durationMs: 18000 + ((i * 5 + prefix.length * 2) % 9) * 3100,
    summary: c === 's' ? 'Posted to the channel' : c === 'f' ? 'The entry system timed out' : 'No new records to report',
  }))
}
const DAY = 86400000
const HOUR = 3600000

/** Four sample routines for a chess federation. Names, events and numbers are made up. */
export const sampleRoutines: Routine[] = [
  { id: 'unpaid-sweep', name: 'Unpaid entry sweep', instruction: 'Read the entry list and venue bookings, then tell the arbiters which entrants have not paid or have no seat before play starts.', schedule: { frequency: 'weekdays', time: '07:50' }, sources: ['entries', 'venues'], destination: '#arbiters', model: 'castlewright-2', enabled: true, accent: 1, steps: ['Reading the entry list', 'Matching payments', 'Counting free seats', 'Posting to #arbiters'], history: series('us', 'sssskssssssfss', '2026-12-02T07:50:00', DAY), report: 'Sweep for Wednesday 2 December\n- The Harbour City Open has 6 entrants without payment.\n- The under 1200 section has 2 withdrawals and a waitlist of 4.\n61 entrants checked, 8 need a reminder.' },
  { id: 'weekend-wrap', name: 'Weekend wrap', instruction: 'Summarise the games finished at the weekend and post the highlights to #press.', schedule: { frequency: 'weekly', time: '18:15', day: 0 }, sources: ['results'], destination: '#press', model: 'tempo-3', enabled: true, accent: 2, steps: ['Listing finished games', 'Picking upsets and long games', 'Writing the wrap', 'Posting to #press'], history: series('ww', 'sssssfsssskkss', '2026-11-29T18:15:00', 7 * DAY), report: 'Weekend results\n- A 1410 rated junior beat a 1830 rated opponent on board 6.\n- The shortest decisive game ended on move 14.\n212 games finished.' },
  { id: 'rating-jumps', name: 'Rating jump alert', instruction: 'Compare new ratings with the last list and flag any change over 70 points to #arbiters.', schedule: { frequency: 'hourly', time: '00:20' }, sources: ['ratings', 'results'], destination: '#arbiters', model: 'zwischenzug-s', enabled: true, accent: 3, steps: ['Reading the rating list', 'Comparing with the last list', 'Flagging large changes', 'Posting to #arbiters'], history: series('rj', 'kskkkfkkskkksk', '2026-12-02T10:20:00', HOUR), report: 'No rating jumps at 10:20\n- The largest change this hour is 34 points, under the 70 point limit.' },
  { id: 'hall-audit', name: 'Hall and clock audit', instruction: 'Read the venue bookings and the rulebook notes, then send me a short brief on boards, clocks and room changes.', schedule: { frequency: 'daily', time: '05:45' }, sources: ['venues', 'rulebook'], destination: 'Direct message', model: 'fianchetto-mini', enabled: false, accent: 4, steps: ['Reading the bookings', 'Opening the rulebook notes', 'Writing the brief', 'Sending the message'], history: series('ha', 'ssssssfssssssk', '2026-11-30T05:45:00', DAY), report: 'Brief for Monday 30 November\n- 09:00 Round 4 in the east hall, 28 boards, 6 clocks to swap\n- 12:30 Arbiter huddle on the touch move complaint' },
]

const timeOf = (sch: RoutineSchedule) => `${Number(sch.time.split(':')[0])}:${sch.time.split(':')[1]}`

function words(sch: RoutineSchedule) {
  const m = sch.time.split(':')[1]
  if (sch.frequency === 'hourly') return `Every hour at :${m}`
  if (sch.frequency === 'daily') return `Every day at ${timeOf(sch)}`
  if (sch.frequency === 'weekdays') return `Weekdays at ${timeOf(sch)}`
  return `${dayNames[sch.day ?? 1]}s at ${timeOf(sch)}`
}

const fires = (sch: RoutineSchedule, d: number) => (sch.frequency === 'daily' || sch.frequency === 'hourly' ? true : sch.frequency === 'weekdays' ? d >= 1 && d <= 5 : d === (sch.day ?? 1))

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
  if (d > 0) return `Next run in ${d}d ${h}h`
  if (h > 0) return `Next run in ${h}h ${pad(min)}m`
  if (min > 0) return `Next run in ${min}m ${pad(sec)}s`
  return `Next run in ${sec}s`
}

const statusWord: Record<RunStatus, string> = { success: 'Succeeded', failed: 'Failed', skipped: 'Skipped' }

function whenLabel(iso: string, nowMs: number) {
  const d = new Date(iso)
  const n = new Date(nowMs)
  const t = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((day(n) - day(d)) / DAY)
  if (diff === 0) return `today ${t}`
  if (diff === 1) return `yesterday ${t}`
  return `${dayShort[d.getDay()]} ${d.getDate()} ${monthShort[d.getMonth()]} ${t}`
}

function lastLabel(last: RoutineRun | undefined, nowMs: number) {
  if (!last) return 'Not run yet'
  return `${statusWord[last.status]}, ${whenLabel(last.at, nowMs)}`
}

function counts(history: RoutineRun[]) {
  const last = history.slice(-shownRuns)
  return (['success', 'failed', 'skipped'] as RunStatus[]).map((k) => ({ k, n: last.filter((r) => r.status === k).length })).filter((x) => x.n).map((x) => `${x.n} ${statusWord[x.k].toLowerCase()}`).join(', ')
}

function Art({ svg, className }: { svg: string; className?: string }) {
  return <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
}

/** The latest note, written out a few characters at a time. */
function Report({ text }: { text: string }) {
  const reduced = useReducedMotion()
  const [len, setLen] = useState(reduced ? text.length : 0)
  const [source, setSource] = useState(text)
  if (source !== text) { setSource(text); setLen(reduced ? text.length : 0) }
  useInterval(() => setLen((n) => Math.min(text.length, n + 24)), len < text.length ? 32 : null)
  const lines = text.slice(0, len).split('\n')
  const [head, ...rest] = lines
  return (
    <div className={s.report} aria-label="Latest note">
      <p className={s.reportTitle}>{head}</p>
      {rest.some((l) => l.startsWith('- ')) && <ul className={s.reportList}>{rest.filter((l) => l.startsWith('- ')).map((l, i) => <li key={i}>{l.slice(2)}</li>)}</ul>}
      {rest.filter((l) => l && !l.startsWith('- ')).map((l, i) => <p key={i} className={s.reportText}>{l}</p>)}
    </div>
  )
}

/** The latest runs as a ledger, newest first. Each bar is as long as the run took. Arrow keys move through it. */
function RunLedger({ routine, now }: { routine: Routine; now: number }) {
  const reduced = useReducedMotion()
  const items = routine.history.slice(-shownRuns).reverse()
  const [roving, setRoving] = useState(0)
  const group = useRef<HTMLDivElement>(null)
  const longest = Math.max(1, ...items.map((r) => r.durationMs))
  const move = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = items.length - 1
    const to = e.key === 'ArrowDown' ? Math.min(last, roving + 1) : e.key === 'ArrowUp' ? Math.max(0, roving - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1
    if (to < 0) return
    e.preventDefault()
    setRoving(to)
    group.current?.querySelectorAll<HTMLButtonElement>('button')[to]?.focus()
  }
  if (!items.length) return <p className={s.hint}>No runs yet.</p>
  return (
    <div ref={group} className={s.ledger} role="group" aria-label={`Last ${items.length} runs: ${counts(routine.history)}`} data-paused={!routine.enabled}>
      {items.map((r, i) => {
        const label = `${statusWord[r.status]}, ${whenLabel(r.at, now)}, ${Math.round(r.durationMs / 1000)} seconds. ${r.summary}`
        const Icon = r.status === 'success' ? Check : r.status === 'failed' ? X : Minus
        return (
          // reuse-ok: each run is a full-width ledger row (icon, time, duration bar) and one roving focus stop
          <button key={r.id} type="button" className={s.entry} data-status={r.status} data-new={(i === 0 && r.id.startsWith('run-')) || undefined} tabIndex={i === Math.min(roving, items.length - 1) ? 0 : -1} aria-label={label} title={label} onFocus={() => setRoving(i)} onKeyDown={move}>
            <span className={s.entryIcon}><Icon aria-hidden="true" /></span>
            <span className={s.entryWhen}>{whenLabel(r.at, now)}</span>
            <span className={s.entryTrack} aria-hidden="true">
              <motion.span className={s.entryBar} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: r.durationMs / longest }} transition={reduced ? transitions.instant : transitions.enter} />
            </span>
            <span className={s.entrySecs}>{Math.round(r.durationMs / 1000)} s</span>
          </button>
        )
      })}
    </div>
  )
}

function parseSentence(text: string): { schedule?: RoutineSchedule; sources: SourceId[]; destination?: string } {
  const t = text.toLowerCase()
  const time = t.match(/\bat (\d{1,2})(?::(\d{2}))?\b/)
  const hhmm = time ? `${pad(Number(time[1]))}:${time[2] ?? '00'}` : '07:30'
  let schedule: RoutineSchedule | undefined
  const weekly = t.match(/\bevery (sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat)[a-z]*/)
  if (/every hour|hourly/.test(t)) schedule = { frequency: 'hourly', time: `00:${time?.[2] ?? '00'}` }
  else if (/weekday/.test(t)) schedule = { frequency: 'weekdays', time: hhmm }
  else if (weekly) schedule = { frequency: 'weekly', time: hhmm, day: dayShort.findIndex((d) => d.toLowerCase().startsWith(weekly[1].slice(0, 3))) }
  else if (/every day|daily/.test(t)) schedule = { frequency: 'daily', time: hhmm }
  const sources: SourceId[] = []
  if (/entr(?:y|ies)|sign.?up/.test(t)) sources.push('entries')
  if (/result|score|game/.test(t)) sources.push('results')
  if (/rating|rank/.test(t)) sources.push('ratings')
  if (/venue|hall|booking/.test(t)) sources.push('venues')
  if (/rulebook|regulation|rules/.test(t)) sources.push('rulebook')
  const channel = text.match(/#[\w-]+/)?.[0]
  const destination = channel ?? (/\bdm\b|direct message/.test(t) ? 'Direct message' : undefined)
  return { schedule, sources, destination }
}

interface AgendaEntry { key: string; id: string; at: number; label: string }
interface AgendaDay { key: string; heading: string; entries: AgendaEntry[] }

/** The next seven days of runs for every routine that is switched on. */
function buildAgenda(list: Routine[], nowMs: number): AgendaDay[] {
  const base = new Date(nowMs)
  const days: AgendaDay[] = []
  for (let i = 0; i < agendaDays; i++) {
    const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i)
    const entries: AgendaEntry[] = []
    for (const r of list) {
      if (!r.enabled || !fires(r.schedule, date.getDay())) continue
      const [h, m] = r.schedule.time.split(':').map(Number)
      if (r.schedule.frequency === 'hourly') {
        if (i === 0) entries.push({ key: `${i}-${r.id}`, id: r.id, at: nextRun(r.schedule, nowMs), label: `Next at ${timeOf({ ...r.schedule, time: localIso(nextRun(r.schedule, nowMs)).slice(11, 16) })}, then hourly at :${pad(m)}` })
        else entries.push({ key: `${i}-${r.id}`, id: r.id, at: new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, m).getTime(), label: `Hourly at :${pad(m)}` })
        continue
      }
      const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m).getTime()
      if (at <= nowMs) continue
      entries.push({ key: `${i}-${r.id}`, id: r.id, at, label: `${h}:${pad(m)}` })
    }
    entries.sort((a, b) => a.at - b.at)
    days.push({ key: String(i), heading: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `${dayNames[date.getDay()]} ${date.getDate()} ${monthShort[date.getMonth()]}`, entries })
  }
  return days
}

export interface ScheduledAgentsProps {
  /** The routines to show. Changes made in the block are kept until a new array is passed. */
  routines?: Routine[]
  /** Called when a run starts. Resolve with the run to drive the row from your backend. Return nothing to keep the simulation. */
  onRun?: (routine: Routine) => Promise<RoutineRunResult> | RoutineRunResult | void
  /** Called when a routine's schedule switch changes. */
  onToggle?: (id: string, enabled: boolean) => void
  /** Called when a schedule changes in the open panel, and with created true when New routine adds one. */
  onSave?: (routine: Routine, meta: { created: boolean }) => void
  /** The current time for countdowns, as epoch milliseconds or a Date. Without it a demo clock starts on Wednesday 2 December 2026 at 10:41. */
  now?: number | Date
  /** The routine whose panel starts open. */
  defaultOpenId?: string | null
  /** The block title and the list's accessible name. */
  title?: string
  /** Class on the root element. */
  className?: string
}

/** A rota for scheduled assistants in a chess federation: an index of routines beside a seven day agenda. Pick a routine to read its note, run ledger and schedule. Run now, edit the schedule or add a routine from a sentence. */
export function ScheduledAgents({ routines: initial = sampleRoutines, onRun, onToggle, onSave, now: nowProp, defaultOpenId = null, title = 'Assistant rota', className }: ScheduledAgentsProps) {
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
  const [chips, setChips] = useState<{ schedule?: RoutineSchedule; sources: SourceId[]; destination: string }>({ sources: [], destination: '#arbiters' })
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
        setList((l) => l.map((x) => (x.id === r.id ? { ...x, history: [...x.history, res.run].slice(-maxRuns), report: res.report ?? x.report } : x)))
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

  // Steps advance on a short interval. Runs driven by an onRun promise wait on the last step for it to resolve.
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
      const at = localIso(now)
      setList((l) => l.map((r) => (done.includes(r.id) ? { ...r, history: [...r.history, { id: `run-${r.id}-${r.history.length}`, status: 'success' as const, at, durationMs: 29000, summary: 'Posted to the channel' }].slice(-maxRuns) } : r)))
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
  const sel = list.find((r) => r.id === open)
  const agenda = buildAgenda(list, now)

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
  const closeAdd = () => { setAdding(false); setSentence(''); setChips({ sources: [], destination: '#arbiters' }); requestAnimationFrame(() => addButton.current?.focus()) }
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
    const name = base ? base.charAt(0).toUpperCase() + base.slice(1, 32) : 'Untitled routine'
    const routine: Routine = { id, name, instruction: sentence, schedule: parsed.schedule, sources: parsed.sources, destination: parsed.destination, model: 'castlewright-2', enabled: true, history: [], accent: ((list.length % 4) + 1) as 1 | 2 | 3 | 4 }
    setList((l) => [routine, ...l])
    onSave?.(routine, { created: true })
    setNote(`Added ${name}. The preview simulates runs and posts.`)
    closeAdd()
  }

  const panelId = `${uid}-main`
  const model = sel ? modelInfo[sel.model] ?? { name: sel.model, provider: 'other' as Provider } : null
  const selStep = sel ? running[sel.id] : undefined
  const selRunning = selStep !== undefined
  const selSteps = sel?.steps ?? defaultSteps
  const selLast = sel ? sel.history[sel.history.length - 1] : undefined
  const nameOf = (id: string) => list.find((r) => r.id === id)?.name ?? id

  return (
    <section className={cx(s.root, className)} data-house aria-label={title}>
      <header className={s.head}>
        <h3 className={s.heading}>{title}</h3>
        <p className={s.sub}><Roll value={countOn} /> live, <Roll value={list.length - countOn} /> on hold</p>
      </header>

      <div className={s.body}>
        <div className={s.rail}>
          <ul className={s.list} aria-label="Routines">
            <AnimatePresence initial={false}>
              {list.map((r) => {
                const isOpen = open === r.id
                const step = running[r.id]
                const isRunning = step !== undefined
                const steps = r.steps ?? defaultSteps
                const last = r.history[r.history.length - 1]
                const next = nextRun(r.schedule, now)
                const lastTone = last?.status === 'failed' ? 'danger' : last?.status === 'skipped' ? 'neutral' : 'success'
                return (
                  <motion.li key={r.id} className={s.item} data-open={isOpen} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                    <div className={s.row} data-paused={!r.enabled} style={{ '--accent-line': `var(--series-${r.accent ?? 1})` } as CSSProperties}>
                      {/* reuse-ok: routine row title that opens its details; a centred fixed-height Button label would break the row alignment */}
                      <button ref={(el) => { names.current[r.id] = el }} type="button" className={s.name} aria-expanded={isOpen} aria-controls={panelId} onClick={() => setOpen(isOpen ? null : r.id)} onKeyDown={(e) => move(e, r.id)}>
                        <span className={s.nameText}>{r.name}</span>
                        <ChevronRight className={s.nameChev} data-open={isOpen} aria-hidden="true" />
                      </button>
                      <div className={s.controls}>
                        <Switch aria-label={`${r.name} schedule`} checked={r.enabled} onCheckedChange={(enabled) => { patch(r.id, { enabled }); onToggle?.(r.id, enabled); setNote(`${r.name} ${enabled ? 'on' : 'on hold'}`) }} />
                        <Button type="button" variant="ghost" size="sm" iconOnly className={s.runButton} aria-label={isRunning ? `Stop ${r.name}` : `Run ${r.name} now`} title={isRunning ? 'Stop' : 'Run now'} onClick={() => (isRunning ? stop(r) : start(r))}>
                          {isRunning ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
                        </Button>
                      </div>
                      <p className={s.when}>
                        <AnimatePresence mode="popLayout" initial={false}>
                          <motion.span key={`${words(r.schedule)}-${isRunning}`} className={s.whenText} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                            {isRunning ? <Shimmer>{`Running: ${steps[Math.min(step, steps.length - 1)]}`}</Shimmer> : <>{words(r.schedule)}</>}
                          </motion.span>
                        </AnimatePresence>
                      </p>
                      <p className={s.when}><span className={s.count}>{isRunning ? 'In progress' : r.enabled ? countdown(next - now) : 'On hold'}</span></p>
                      <span className={s.last} data-tone={lastTone}>{lastTone === 'danger' ? <AlertCircle aria-hidden="true" /> : lastTone === 'neutral' ? <Minus aria-hidden="true" /> : <Check aria-hidden="true" />}<span className={s.lastText}>{lastLabel(last, now)}</span></span>
                      <span className={s.progress} data-on={isRunning} style={{ transform: `scaleX(${isRunning ? (step + 1) / steps.length : 0})` }} aria-hidden="true" />
                    </div>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>

          {!list.length && (
            <div className={s.empty}>
              <Art svg={weekSheet} className={s.emptyArt} />
              <p className={s.hint}>No routines yet. Choose New routine to create one.</p>
            </div>
          )}

          <div className={s.addBar}>
            <Button variant="ghost" size="sm" ref={addButton} type="button" className={s.newButton} aria-expanded={adding} aria-controls={`${uid}-new`} onClick={toggleAdd}>
              {adding ? <X aria-hidden="true" /> : <Plus aria-hidden="true" />}New routine
            </Button>
          </div>
        </div>

        <div id={panelId} className={s.main}>
          <AnimatePresence mode="wait" initial={false}>
            {sel && model ? (
              <motion.section key={sel.id} className={s.panel} aria-label={`${sel.name} details`} initial={reduced ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                <div className={s.panelHead}>
                  <h4 className={s.panelTitle}>{sel.name}</h4>
                  <Button type="button" variant="ghost" size="sm" className={s.back} onClick={() => { setOpen(null); requestAnimationFrame(() => names.current[sel.id]?.focus()) }}><ArrowLeft aria-hidden="true" />Back to week</Button>
                  <Button type="button" variant="secondary" size="sm" className={s.runWide} onClick={() => (selRunning ? stop(sel) : start(sel))}>
                    {selRunning ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}{selRunning ? 'Stop' : 'Run now'}
                  </Button>
                </div>
                <div className={s.panelBody}>
                  <div className={s.panelMain}>
                    {selRunning ? (
                      <ol className={s.stepList} aria-label="Run steps">
                        {selSteps.map((st, i) => <li key={st} aria-current={i === selStep ? 'step' : undefined} data-done={i < (selStep ?? 0)}>{i === selStep ? <Shimmer>{st}</Shimmer> : st}</li>)}
                      </ol>
                    ) : sel.report ? <Report text={sel.report} /> : <p className={s.hint}>No note yet. Run it now to see one.</p>}
                    <p className={s.instruction}>{sel.instruction}</p>
                  </div>
                  <div className={s.panelSide}>
                    <dl className={s.facts}>
                      <div><dt>Reads</dt><dd>{sel.sources.map((x) => <span key={x} className={s.fact}><Art svg={sourceGlyph(x)} className={s.glyph} />{sourceInfo[x].label}</span>)}</dd></div>
                      <div><dt>Posts to</dt><dd><span className={s.fact}><Art svg={noticeBoard} className={s.glyph} />{sel.destination}</span></dd></div>
                      <div><dt>Runs on</dt><dd><span className={s.fact}><Art svg={pieceFor(sel.model)} className={s.glyph} />{model.name}</span></dd></div>
                      <div><dt>Latest</dt><dd>{selLast ? selLast.summary : 'Nothing yet'}</dd></div>
                    </dl>
                    <h5 className={s.subhead}>Recent runs</h5>
                    <RunLedger key={sel.id} routine={sel} now={now} />
                    <div className={s.editor}>
                      <SegmentedControl label="Frequency" value={sel.schedule.frequency} onValueChange={(next) => { const f = next as Frequency; const schedule = { ...sel.schedule, frequency: f, day: f === 'weekly' ? sel.schedule.day ?? 0 : undefined }; patch(sel.id, { schedule }); onSave?.({ ...sel, schedule }, { created: false }); setNote(`${sel.name} now runs: ${words(schedule)}`) }} options={(Object.keys(freqLabel) as Frequency[]).map((f) => ({ value: f, label: freqLabel[f] }))} />
                      {sel.schedule.frequency === 'weekly' && (
                        <Select variant="inline" label="Day" value={String(sel.schedule.day ?? 1)} onValueChange={(next) => { const schedule = { ...sel.schedule, day: Number(next) }; patch(sel.id, { schedule }); onSave?.({ ...sel, schedule }, { created: false }) }} options={dayNames.map((d, i) => ({ value: String(i), label: d }))} />
                      )}
                      <div className={s.field}>
                        <Input label="Time" type="time" value={sel.schedule.time} onChange={(e) => { if (!e.target.value) return; const schedule = { ...sel.schedule, time: e.target.value }; patch(sel.id, { schedule }); onSave?.({ ...sel, schedule }, { created: false }) }} />
                      </div>
                    </div>
                  </div>
                </div>
              </motion.section>
            ) : (
              <motion.section key="agenda" className={s.panel} aria-label="Coming week" initial={reduced ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                <div className={s.panelHead}>
                  <h4 className={s.panelTitle}>Coming week</h4>
                  <span className={s.hint}>Routines that are on hold are left out.</span>
                </div>
                <ol className={s.agenda}>
                  {agenda.map((day) => (
                    <li key={day.key} className={s.day}>
                      <h5 className={s.dayHead}>{day.heading}</h5>
                      {day.entries.length ? (
                        <ul className={s.dayList}>
                          {day.entries.map((e) => (
                            <li key={e.key} className={s.slot}>
                              {/* reuse-ok: each agenda entry is one row-sized hit area that opens the routine */}
                              <button type="button" className={s.slotButton} data-live={e.id in running || undefined} onClick={() => setOpen(e.id)}>
                                <span className={s.slotTime}>{e.label}</span>
                                <span className={s.slotName}>{nameOf(e.id)}</span>
                                <span className={s.slotTo}>{list.find((r) => r.id === e.id)?.destination}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : <p className={s.dayEmpty}>Nothing scheduled</p>}
                    </li>
                  ))}
                </ol>
              </motion.section>
            )}
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {adding && (
          <motion.div id={`${uid}-new`} className={s.reveal} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
            <form className={s.composer} onSubmit={(e) => { e.preventDefault(); create() }}>
              <Input label="Describe the routine in a sentence" id={`${uid}-sentence`} ref={sentenceInput} placeholder={exampleSentence} value={sentence} onChange={(e) => onSentence(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); closeAdd() } }} />
              <div className={s.setup}>
                <fieldset className={s.group}>
                  <legend className={s.legend}>When</legend>
                  <SegmentedControl label="When" value={parsed.schedule?.frequency ?? ''} onValueChange={(next) => { const f = next as Frequency; setChips((c) => ({ ...c, schedule: { frequency: f, time: c.schedule?.time ?? '07:30', day: f === 'weekly' ? c.schedule?.day ?? 0 : undefined } })) }} options={(Object.keys(freqLabel) as Frequency[]).map((f) => ({ value: f, label: freqLabel[f] }))} />
                  <p className={s.hint}>{parsed.schedule ? words(parsed.schedule) : 'Not set yet'}</p>
                </fieldset>
                <fieldset className={s.group}>
                  <legend className={s.legend}>Reads</legend>
                  <ChipGroup label="Reads" value={parsed.sources} onValueChange={(next) => setChips((c) => ({ ...c, sources: next as SourceId[] }))} options={(Object.keys(sourceInfo) as SourceId[]).map((id) => ({ value: id, label: sourceInfo[id].label }))} />
                </fieldset>
                <div className={s.group}>
                  <Select id={`${uid}-dest`} label="Posts to" value={parsed.destination} onValueChange={(next) => setChips((c) => ({ ...c, destination: next }))} options={channels.map((c) => ({ value: c, label: c }))} />
                </div>
              </div>
              <div className={s.composerFoot}>
                <div>
                  <p className={s.hint}>{complete ? 'Ready to add.' : 'Say when it runs, what it reads and where it posts.'}</p>
                  <Button type="button" variant="ghost" size="xs" className={s.link} onClick={() => onSentence(exampleSentence)}>Use the example</Button>
                </div>
                <div className={s.composerActions}>
                  <Button type="button" variant="ghost" size="sm" className={s.cancel} onClick={closeAdd}>Cancel</Button>
                  <Button variant="primary" size="sm" type="submit" className={s.add} disabled={!complete}>Add routine</Button>
                </div>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
