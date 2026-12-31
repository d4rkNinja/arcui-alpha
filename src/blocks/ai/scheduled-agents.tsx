'use client'
import { ArrowRight, Check, ChevronDown, LoaderCircle, Play, Plus, Square } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { ChipGroup } from '../../components/inputs/chip-group/chip-group'
import { Input } from '../../components/inputs/input/input'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Select } from '../../components/inputs/select/select'
import { Switch } from '../../components/inputs/switch/switch'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { ModelMark, type PickerMark } from './model-picker'
import { sourceGlyph } from './scheduled-agents-art'
import s from './scheduled-agents.module.css'

export type Frequency = 'hourly' | 'daily' | 'weekdays' | 'weekly'
export type SourceId = 'issues' | 'code' | 'errors' | 'calendar' | 'docs' | 'entries' | 'results' | 'ratings' | 'venues' | 'rulebook'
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
  /** A channel such as "#eng" or "Direct message". */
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

const sourceLabel: Record<SourceId, string> = { issues: 'Issues', code: 'Pull requests', errors: 'Errors', calendar: 'Calendar', docs: 'Docs', entries: 'Entry list', results: 'Results', ratings: 'Ratings', venues: 'Venues', rulebook: 'Rulebook' }
const offered: SourceId[] = ['issues', 'code', 'errors', 'calendar', 'docs']

const modelInfo: Record<string, { name: string; mark: PickerMark }> = {
  'atlas-large': { name: 'Atlas Large', mark: 'burst' },
  'atlas-medium': { name: 'Atlas Medium', mark: 'burst' },
  'atlas-mini': { name: 'Atlas Mini', mark: 'burst' },
  'meridian-code': { name: 'Meridian Code', mark: 'knot' },
}

const channels = ['#triage', '#eng', '#incidents', 'Direct message']
const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const dayShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const monthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')
const exampleSentence = 'Every Friday at 16:00, summarise merged pull requests to #eng'
/** The demo clock starts on Wednesday 2 December 2026 at 10:41:12. */
const demoStart = new Date(2026, 11, 2, 10, 41, 12).getTime()
const defaultSteps = ['Opening the sources', 'Reading new items', 'Writing the summary', 'Posting it']
const maxRuns = 14
const DAY = 86400000
const HOUR = 3600000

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
    summary: c === 's' ? 'Posted the summary' : c === 'f' ? 'The source API timed out' : 'Nothing new to report',
  }))
}

/** Four sample routines for a software team. */
export const sampleRoutines: Routine[] = [
  { id: 'triage', name: 'Morning triage', instruction: 'Read new issues and errors from overnight, then post the ones that need an owner to #triage.', schedule: { frequency: 'weekdays', time: '13:00' }, sources: ['issues', 'errors'], destination: '#triage', model: 'atlas-medium', enabled: true, accent: 1, steps: ['Reading new issues', 'Grouping errors', 'Finding owners', 'Posting to #triage'], history: series('tr', 'sssskssssssfss', '2026-12-01T13:00:00', DAY), report: 'Triage for Tuesday 1 December\n- 6 new issues need an owner.\n- 2 errors rose after the last release.\n14 items read.' },
  { id: 'digest', name: 'Merged PR digest', instruction: 'Summarise the pull requests merged this week and post the highlights to #eng.', schedule: { frequency: 'weekly', time: '16:00', day: 5 }, sources: ['code'], destination: '#eng', model: 'atlas-large', enabled: true, accent: 2, steps: ['Listing merged pull requests', 'Grouping by area', 'Writing the digest', 'Posting to #eng'], history: series('pr', 'sssssfssssssss', '2026-11-27T16:00:00', 7 * DAY), report: 'Week of 23 November\n- Billing: retries for failed card payments.\n- Dashboard: saved filters on invoices.\n23 pull requests merged.' },
  { id: 'watch', name: 'Error watch', instruction: 'Compare errors from the last hour with the hour before and flag any new one to #incidents.', schedule: { frequency: 'hourly', time: '00:00' }, sources: ['errors', 'code'], destination: '#incidents', model: 'meridian-code', enabled: true, accent: 3, steps: ['Reading the last hour', 'Comparing with the hour before', 'Checking recent deploys', 'Posting to #incidents'], history: series('ew', 'kskkkfkkskkkks', '2026-12-02T10:00:00', HOUR), report: 'Checked at 10:00\n- One new error: payment client timeout, 14 events.' },
  { id: 'prep', name: 'Meeting prep', instruction: 'Read today’s calendar and the linked docs, then send me a short brief for each meeting.', schedule: { frequency: 'weekdays', time: '08:30' }, sources: ['calendar', 'docs'], destination: 'Direct message', model: 'atlas-mini', enabled: false, accent: 4, steps: ['Reading the calendar', 'Opening linked docs', 'Writing the brief', 'Sending it'], history: series('mp', 'ssssssfsssssss', '2026-11-30T08:30:00', DAY), report: 'Brief for Monday 30 November\n- 09:30 Planning: 4 open questions.\n- 14:00 Customer call: renewal due in 12 days.' },
]

const timeOf = (sch: RoutineSchedule) => `${Number(sch.time.split(':')[0])}:${sch.time.split(':')[1]}`

function words(sch: RoutineSchedule) {
  if (sch.frequency === 'hourly') return `Every hour at :${sch.time.split(':')[1]}`
  if (sch.frequency === 'daily') return `Every day at ${timeOf(sch)}`
  if (sch.frequency === 'weekdays') return `Weekdays at ${timeOf(sch)}`
  return `${dayNames[sch.day ?? 1]}s at ${timeOf(sch)}`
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
  if (d > 0) return `in ${d} d ${h} h`
  if (h > 0) return `in ${h} h ${min} min`
  if (min > 0) return `in ${min} min ${pad(total % 60)} s`
  return `in ${total} s`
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

const runLabel = (r: RoutineRun, now: number) => `${statusWord[r.status]}, ${whenLabel(r.at, now)}, ${Math.round(r.durationMs / 1000)} s. ${r.summary}`

function counts(history: RoutineRun[]) {
  return (['success', 'failed', 'skipped'] as RunStatus[]).map((k) => ({ k, n: history.filter((r) => r.status === k).length })).filter((x) => x.n).map((x) => `${x.n} ${statusWord[x.k].toLowerCase()}`).join(', ')
}

function Glyph({ id }: { id: SourceId }) {
  return <span className={s.glyph} title={sourceLabel[id]} aria-hidden="true" dangerouslySetInnerHTML={{ __html: sourceGlyph(id) }} />
}

/** The latest note, written out a few characters at a time. */
function Report({ text }: { text: string }) {
  const reduced = useReducedMotion()
  const [len, setLen] = useState(reduced ? text.length : 0)
  const [source, setSource] = useState(text)
  if (source !== text) { setSource(text); setLen(reduced ? text.length : 0) }
  useInterval(() => setLen((n) => Math.min(text.length, n + 12)), len < text.length ? 32 : null)
  const [head, ...rest] = text.slice(0, len).split('\n')
  return (
    <div className={s.report} aria-label="Latest note" role="group">
      <p className={s.reportTitle}>{head}</p>
      {rest.some((l) => l.startsWith('- ')) && <ul className={s.reportList}>{rest.filter((l) => l.startsWith('- ')).map((l, i) => <li key={i}>{l.slice(2)}</li>)}</ul>}
      {rest.filter((l) => l && !l.startsWith('- ')).map((l, i) => <p key={i} className={s.reportText}>{l}</p>)}
    </div>
  )
}

/** The last runs as bars, oldest first. Bar height is run time. Hover or arrow keys read one run. */
function History({ routine, now }: { routine: Routine; now: number }) {
  const items = routine.history.slice(-maxRuns)
  const [at, setAt] = useState<number | null>(null)
  const group = useRef<HTMLDivElement>(null)
  const longest = Math.max(1, ...items.map((r) => r.durationMs))
  if (!items.length) return <p className={s.quiet}>No runs yet.</p>
  const shown = Math.min(items.length - 1, at ?? items.length - 1)
  const move = (e: KeyboardEvent) => {
    const to = e.key === 'ArrowRight' ? Math.min(items.length - 1, shown + 1) : e.key === 'ArrowLeft' ? Math.max(0, shown - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    group.current?.querySelectorAll('button')[to]?.focus()
  }
  return (
    <div className={s.history}>
      <div ref={group} className={s.bars} role="group" aria-label={`Last ${items.length} runs: ${counts(items)}`} onPointerLeave={() => setAt(null)}>
        <GlideHighlight selector="[data-current]" className={s.cursor} />
        {items.map((r, i) => (
          // reuse-ok: each run is one narrow bar in a roving-focus chart
          <button key={r.id} type="button" className={s.barButton} data-status={r.status} data-current={i === shown || undefined} tabIndex={i === shown ? 0 : -1} aria-label={runLabel(r, now)} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onKeyDown={move}>
            <span className={s.bar} style={{ height: `${Math.round((r.durationMs / longest) * 100)}%` }} />
          </button>
        ))}
      </div>
      <p className={s.quiet}>{runLabel(items[shown], now)}</p>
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
  if (/issue|ticket|bug/.test(t)) sources.push('issues')
  if (/pull request|\bprs?\b|commit|merge|code/.test(t)) sources.push('code')
  if (/error|incident|alert|crash/.test(t)) sources.push('errors')
  if (/calendar|meeting/.test(t)) sources.push('calendar')
  if (/\bdocs?\b|document|notes?\b/.test(t)) sources.push('docs')
  const channel = text.match(/#[\w-]+/)?.[0]
  const destination = channel ?? (/\bdm\b|direct message|send me/.test(t) ? 'Direct message' : undefined)
  return { schedule, sources, destination }
}

/** Frequency, day and time controls shared by an open routine and the new routine form. */
function ScheduleFields({ value, onChange }: { value: RoutineSchedule; onChange: (next: RoutineSchedule) => void }) {
  return (
    <div className={s.fields}>
      <SegmentedControl label="Frequency" value={value.frequency} onValueChange={(f) => onChange({ ...value, frequency: f as Frequency, day: f === 'weekly' ? value.day ?? 1 : value.day })} options={[{ value: 'hourly', label: 'Hourly' }, { value: 'daily', label: 'Daily' }, { value: 'weekdays', label: 'Weekdays' }, { value: 'weekly', label: 'Weekly' }]} />
      <div className={s.fieldRow}>
        {value.frequency === 'weekly' && <Select label="Day" value={String(value.day ?? 1)} onValueChange={(d) => onChange({ ...value, day: Number(d) })} options={dayNames.map((label, i) => ({ value: String(i), label }))} />}
        {value.frequency === 'hourly' ? (
          <Select label="Minute past the hour" value={value.time.slice(3)} onValueChange={(m) => onChange({ ...value, time: `00:${m}` })} options={[...new Set(['00', '15', '30', '45', value.time.slice(3)])].sort().map((m) => ({ value: m, label: `:${m}` }))} />
        ) : (
          <Input label="Time" type="time" value={value.time} onChange={(e) => e.target.value && onChange({ ...value, time: e.target.value })} />
        )}
      </div>
    </div>
  )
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
  /** The routine that starts open. */
  defaultOpenId?: string | null
  /** The block title and the list's accessible name. */
  title?: string
  /** Class on the root element. */
  className?: string
}

/** Scheduled agents in one card: each routine reads as its schedule, sources and destination, and opens to run or edit it. Runs are simulated unless onRun resolves them. */
export function ScheduledAgents({ routines: initial = sampleRoutines, onRun, onToggle, onSave, now: nowProp, defaultOpenId = null, title = 'Routines', className }: ScheduledAgentsProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [list, setList] = useState(initial)
  const [clock, setClock] = useState(demoStart)
  const now = nowProp === undefined ? clock : typeof nowProp === 'number' ? nowProp : nowProp.getTime()
  const [open, setOpen] = useState<string | null>(defaultOpenId)
  const [running, setRunning] = useState<Record<string, number>>({})
  // The step a stopped run had reached, so it can carry on from there.
  const [halted, setHalted] = useState<Record<string, number>>({})
  const [note, setNote] = useState('')
  const [adding, setAdding] = useState(false)
  const [sentence, setSentence] = useState('')
  const [draft, setDraft] = useState<{ schedule?: RoutineSchedule; sources: SourceId[]; destination: string }>({ sources: [], destination: '' })
  const seq = useRef(1)
  const names = useRef<Record<string, HTMLButtonElement | null>>({})
  const addButton = useRef<HTMLButtonElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const driven = useRef(new Set<string>())
  const grow = { ...collapse, transition: reduced ? transitions.instant : collapse.transition }

  const patch = (id: string, p: Partial<Routine>) => setList((l) => l.map((r) => (r.id === id ? { ...r, ...p } : r)))
  const clearRun = useCallback((id: string) => {
    driven.current.delete(id)
    setRunning((m) => { const next = { ...m }; delete next[id]; return next })
  }, [])

  const start = useCallback((r: Routine) => {
    setRunning((m) => (r.id in m ? m : { ...m, [r.id]: 0 }))
    setHalted((m) => { const next = { ...m }; delete next[r.id]; return next })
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
    // A backend run cannot be picked up again from here, so only the simulation remembers its place.
    if (!driven.current.has(r.id)) setHalted((m) => ({ ...m, [r.id]: running[r.id] ?? 0 }))
    clearRun(r.id)
    setNote(`${r.name} stopped`)
  }
  const resume = (r: Routine) => {
    const from = halted[r.id] ?? 0
    setHalted((m) => { const next = { ...m }; delete next[r.id]; return next })
    setRunning((m) => ({ ...m, [r.id]: from }))
    setNote(`${r.name} carried on`)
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
      setList((l) => l.map((r) => (done.includes(r.id) ? { ...r, history: [...r.history, { id: `run-${r.id}-${r.history.length}`, status: 'success' as const, at, durationMs: 29000, summary: 'Posted the summary' }].slice(-maxRuns) } : r)))
      setNote(`${list.find((r) => r.id === done[0])?.name ?? 'Routine'} finished. The preview simulated the post.`)
    }
  }, Object.keys(running).length ? 800 : null)

  useInterval(() => {
    if (nowProp !== undefined) return
    const next = clock + 1000
    setClock(next)
    for (const r of list) {
      if (r.enabled && !(r.id in running) && nextRun(r.schedule, clock) <= next) start(r)
    }
  }, 1000)

  const onCount = list.filter((r) => r.enabled).length
  const destinations = [...new Set([...channels, ...list.map((r) => r.destination), ...(draft.destination ? [draft.destination] : [])])]
  const complete = Boolean(draft.schedule && draft.sources.length && draft.destination)
  const missing = [!draft.schedule && 'a time', !draft.sources.length && 'a source', !draft.destination && 'a destination'].filter(Boolean).join(', ')

  const onSentence = (text: string) => {
    setSentence(text)
    const p = parseSentence(text)
    setDraft((d) => ({ schedule: p.schedule ?? d.schedule, sources: p.sources.length ? p.sources : d.sources, destination: p.destination ?? d.destination }))
  }
  const closeAdd = () => {
    setAdding(false)
    setSentence('')
    setDraft({ sources: [], destination: '' })
    requestAnimationFrame(() => addButton.current?.focus())
  }
  const toggleAdd = () => {
    if (adding) { closeAdd(); return }
    setAdding(true)
    requestAnimationFrame(() => form.current?.querySelector('input')?.focus())
  }
  const create = () => {
    if (!complete || !draft.schedule) return
    const id = `routine-${seq.current++}-${list.length}`
    const base = (sentence.split(',').slice(1).join(',').trim() || sentence || 'Untitled routine').replace(/\s*(to|in) #[\w-]+/i, '').trim()
    // A long sentence is cut at a whole word, not mid word.
  const short = base.length > 36 ? base.slice(0, 37).replace(/\s+\S*$/, '') : base
  const name = short.charAt(0).toUpperCase() + short.slice(1)
    const routine: Routine = { id, name, instruction: sentence, schedule: draft.schedule, sources: draft.sources, destination: draft.destination, model: 'atlas-medium', enabled: true, history: [], accent: ((list.length % 4) + 1) as 1 | 2 | 3 | 4 }
    setList((l) => [routine, ...l])
    onSave?.(routine, { created: true })
    setNote(`Added ${name}. The preview simulates runs and posts.`)
    closeAdd()
  }

  const move = (e: KeyboardEvent, id: string) => {
    const ids = list.map((r) => r.id)
    const at = ids.indexOf(id)
    const to = e.key === 'ArrowDown' ? Math.min(ids.length - 1, at + 1) : e.key === 'ArrowUp' ? Math.max(0, at - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    names.current[ids[to]]?.focus()
  }

  return (
    <section className={cx(s.root, className)} data-house aria-label={title}>
      <header className={s.head}>
        <div>
          <h3 className={s.title}>{title}</h3>
          <p className={s.sub}><InlineCounter value={onCount} label="" /> of {list.length} on schedule</p>
        </div>
        <Button ref={addButton} type="button" variant="secondary" aria-expanded={adding} aria-controls={`${uid}-new`} onClick={toggleAdd}>
          <Plus size={iconSize.md} className={s.plus} data-open={adding || undefined} aria-hidden="true" />New routine
        </Button>
      </header>

      <AnimatePresence initial={false}>
        {adding && (
          <motion.div key="new" id={`${uid}-new`} className={s.reveal} {...grow}>
            <form ref={form} className={s.composer} aria-label="New routine" onSubmit={(e) => { e.preventDefault(); create() }} onKeyDown={(e) => { if (e.key === 'Escape') closeAdd() }}>
              <Input label="Describe the routine" placeholder={exampleSentence} value={sentence} onChange={(e) => onSentence(e.target.value)} />
              <ScheduleFields value={draft.schedule ?? { frequency: 'daily', time: '09:00' }} onChange={(schedule) => setDraft((d) => ({ ...d, schedule }))} />
              <ChipGroup label="Sources" options={offered.map((id) => ({ value: id, label: sourceLabel[id] }))} value={draft.sources} onValueChange={(v) => setDraft((d) => ({ ...d, sources: v as SourceId[] }))} />
              <ChipGroup label="Post to" multiple={false} options={destinations.map((c) => ({ value: c, label: c }))} value={draft.destination ? [draft.destination] : []} onValueChange={(v) => setDraft((d) => ({ ...d, destination: v[0] ?? '' }))} />
              <div className={s.actions}>
                <Button type="submit" variant="primary" disabled={!complete}>Create</Button>
                <Button type="button" variant="ghost" onClick={() => onSentence(exampleSentence)}>Use example</Button>
                <p className={s.quiet}>{complete ? words(draft.schedule!) : `Needs ${missing}.`}</p>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <ul className={s.list} aria-label="Routines">
        <GlideHighlight hover="[data-glide-row]" selector="[data-none]" className={s.glide} />
        <AnimatePresence initial={false}>
          {list.map((r) => {
            const isOpen = open === r.id
            const step = running[r.id]
            const isRunning = step !== undefined
            const at = halted[r.id]
            const isHalted = !isRunning && at !== undefined
            const steps = r.steps ?? defaultSteps
            const model = modelInfo[r.model] ?? { name: r.model, mark: 'spark' as PickerMark }
            const history = r.history.slice(-maxRuns)
            const longest = Math.max(1, ...history.map((h) => h.durationMs))
            const last = history[history.length - 1]
            return (
              <motion.li key={r.id} className={s.item} data-open={isOpen || undefined} {...grow} style={{ '--series': `var(--series-${r.accent ?? 1})` } as CSSProperties}>
                <div className={s.row} data-glide-row="" data-paused={!r.enabled || undefined}>
                  <div className={s.rowTop}>
                    {/* reuse-ok: the routine name stretches over the whole row and opens it */}
                    <button ref={(el) => { names.current[r.id] = el }} type="button" className={s.name} aria-expanded={isOpen} aria-controls={`${uid}-${r.id}`} onClick={() => setOpen(isOpen ? null : r.id)} onKeyDown={(e) => move(e, r.id)}>
                      <span className={s.nameText}>{r.name}</span>
                      <ChevronDown size={iconSize.md} className={s.chevron} data-open={isOpen || undefined} aria-hidden="true" />
                    </button>
                    <div className={s.switch}><Switch aria-label={`${r.name} schedule`} checked={r.enabled} onCheckedChange={(enabled) => { patch(r.id, { enabled }); onToggle?.(r.id, enabled); setNote(`${r.name} ${enabled ? 'on' : 'paused'}`) }} /></div>
                  </div>
                  <p className={s.when}>
                    {isRunning ? <TextShimmer>{`${steps[Math.min(step, steps.length - 1)]}…`}</TextShimmer> : isHalted ? <span>Stopped at step {at + 1} of {steps.length}</span> : <>{words(r.schedule)}<span className={s.dot} aria-hidden="true">·</span><span className={s.count}>{r.enabled ? countdown(nextRun(r.schedule, now) - now) : 'Paused'}</span></>}
                  </p>
                  <div className={s.meta}>
                    <span className={s.route}>
                      <span className={s.sr}>Reads {r.sources.map((id) => sourceLabel[id]).join(', ')}, posts to </span>
                      {r.sources.map((id) => <Glyph key={id} id={id} />)}
                      <ArrowRight size={iconSize.sm} aria-hidden="true" />
                      <span>{r.destination}</span>
                    </span>
                    <span className={s.model}><ModelMark mark={model.mark} size={iconSize.sm} />{model.name}</span>
                    <span className={s.spark} role="img" aria-label={last ? `${counts(history)}. Last run ${statusWord[last.status].toLowerCase()} ${whenLabel(last.at, now)}` : 'Not run yet'}>
                      {history.map((h) => <span key={h.id} className={s.tick} data-status={h.status} data-new={h.id.startsWith('run-') || undefined} style={{ height: `${Math.round((h.durationMs / longest) * 100)}%` }} />)}
                    </span>
                  </div>
                  <span className={s.progress} data-on={isRunning || isHalted || undefined} data-halted={isHalted || undefined} style={{ transform: `scaleX(${isRunning ? (step + 1) / steps.length : isHalted ? (at + 1) / steps.length : 0})` }} aria-hidden="true" />
                </div>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div key="panel" id={`${uid}-${r.id}`} className={s.reveal} {...grow}>
                      <section className={s.panel} aria-label={`${r.name} details`} onKeyDown={(e) => { if (e.key === 'Escape') { setOpen(null); names.current[r.id]?.focus() } }}>
                        <p className={s.instruction}>{r.instruction}</p>
                        {isRunning || isHalted ? (
                          <ol className={s.steps} aria-label="Run steps">
                            {steps.map((st, i) => {
                              const reached = step ?? at
                              return (
                                <li key={st} aria-current={i === reached ? 'step' : undefined} data-state={i < reached ? 'done' : i === reached ? 'now' : 'next'}>
                                  {i < reached ? <Check size={iconSize.md} aria-hidden="true" /> : i === reached ? (isRunning ? <LoaderCircle size={iconSize.md} className={s.spin} aria-hidden="true" /> : <Square size={iconSize.md} aria-hidden="true" />) : <span className={s.pending} aria-hidden="true" />}
                                  {st}
                                </li>
                              )
                            })}
                          </ol>
                        ) : r.report ? <Report text={r.report} /> : null}
                        <History routine={r} now={now} />
                        <ScheduleFields value={r.schedule} onChange={(schedule) => { patch(r.id, { schedule }); onSave?.({ ...r, schedule }, { created: false }); setNote(`${r.name}: ${words(schedule)}`) }} />
                        <div className={s.actions}>
                          <Button type="button" variant={isRunning ? 'secondary' : 'primary'} onClick={() => (isRunning ? stop(r) : isHalted ? resume(r) : start(r))}>
                            {isRunning ? <Square size={iconSize.sm} fill="currentColor" aria-hidden="true" /> : <Play size={iconSize.sm} aria-hidden="true" />}{isRunning ? 'Stop' : isHalted ? 'Resume' : 'Run now'}
                          </Button>
                          {isHalted && <Button type="button" variant="ghost" onClick={() => start(r)}>Start over</Button>}
                        </div>
                      </section>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      {!list.length && <p className={s.empty}>No routines yet. Choose New routine to create one.</p>}
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </section>
  )
}
