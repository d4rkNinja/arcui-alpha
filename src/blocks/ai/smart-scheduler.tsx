'use client'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, CalendarDays, Check, ChevronLeft, Clock, Square, Sun, Users, Video } from 'lucide-react'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import { quietSky } from './smart-scheduler-art'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { Input } from '../../components/inputs/input/input'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import { useKeepFocus } from '../../components/ai/sim/sim'
import styles from './smart-scheduler.module.css'

const notNames = new Set(['Find', 'Fit', 'Book', 'Schedule', 'Set', 'Plan', 'Arrange', 'Next', 'This', 'Week', 'Morning', 'Mornings', 'Afternoon', 'Afternoons', 'Any', 'Time', 'And', 'Min'])

/** Reads length, guests, week and part of day from one sentence. Guests are the capitalised first names after "with". */
export function readRequest(text: string) {
  const minutes = Number(text.match(/(\d+)\s*min/)?.[1] ?? 30)
  const after = text.split(/\bwith\b/i)[1] ?? text
  const people = [...after.matchAll(/\b[A-Z][a-z]+\b/g)].map((m) => m[0]).filter((n) => !notNames.has(n))
  const when = /next week/i.test(text) ? 'Next week' : 'This week'
  const part = /morning/i.test(text) ? 'Mornings' : /afternoon/i.test(text) ? 'Afternoons' : 'Any time'
  return { minutes, people, when, part }
}

export interface SchedulerPerson {
  id: string
  name: string
  avatar?: string
  email?: string
  /** Which sample calendar glyph the person row shows. */
  calendar?: 'google' | 'outlook'
}

/** One event on an attendee's day, in minutes from midnight. */
export interface BusyBlock {
  start: number
  end: number
  title: string
  tentative?: boolean
}

export interface ScheduleRequest {
  /** Session length in minutes. */
  duration: number
  people: SchedulerPerson[]
  range: { label: string; detail: string; days: { id: string; label: string }[] }
  window: { id: string; label: string; start: number; end: number }
}

export interface SlotSuggestion {
  id: string
  day: { id: string; label: string }
  start: number
  end: number
  reason: string
  conflicts: { personId: string; title: string; tentative?: boolean }[]
  busy: Record<string, BusyBlock[]>
}

export interface InviteDraft {
  title: string
  slot: SlotSuggestion
  organizer: SchedulerPerson
  people: SchedulerPerson[]
  meetLink: string
  timeZone: string
}

export interface SmartSchedulerProps {
  /** The request in the field on first render. The sample opens on its suggested times. */
  defaultQuery?: string
  /** Placeholder for the empty field. */
  placeholder?: string
  /** The person sending the invite, shown as You in the lanes. */
  organizer?: SchedulerPerson
  /** People the built in parser can match by first name. Ignored when you pass parse. */
  directory?: SchedulerPerson[]
  /** Turns the request into a structured ScheduleRequest. Throw an Error with a short message to show it. */
  parse?: (query: string, signal: AbortSignal) => Promise<ScheduleRequest>
  /** Returns slots, strongest fit first. The first three are shown, in calendar order, each marked with its pick number. An empty array shows the no time fits state. */
  findSlots?: (request: ScheduleRequest, signal: AbortSignal) => Promise<SlotSuggestion[]>
  /** Sends the invite. Reject to show Couldn't send. Simulated when omitted. */
  onSend?: (invite: InviteDraft, signal: AbortSignal) => Promise<void>
  /** Called when a slot is picked and the draft opens. */
  onPick?: (slot: SlotSuggestion) => void
  /** Video room link on the draft. */
  meetLink?: string
  /** Short time zone label shown beside the hours and the invite time. */
  timeZone?: string
  /** Class on the root element. */
  className?: string
}

export const sampleOrganizer: SchedulerPerson = { id: 'you', name: 'Sam Rivera', calendar: 'google' }
export const sampleDirectory: SchedulerPerson[] = [
  { id: 'nina', name: 'Nina Weber', calendar: 'google' },
  { id: 'omar', name: 'Omar Haddad', calendar: 'outlook' },
  { id: 'priya', name: 'Priya Shah', calendar: 'google' },
  { id: 'jonas', name: 'Jonas Berg', calendar: 'outlook' },
]

const busy = (start: string, end: string, title: string, tentative?: boolean): BusyBlock => {
  const m = (t: string) => Number(t.split(':')[0]) * 60 + Number(t.split(':')[1])
  return { start: m(start), end: m(end), title, tentative }
}

/** Sample calendars by weekday index (0 is Monday). */
const calendars: Record<string, BusyBlock[][]> = {
  you: [
    [busy('09:00', '09:30', 'Stand-up'), busy('14:00', '15:00', 'Design review')],
    [busy('11:00', '12:00', 'Roadmap review'), busy('15:30', '16:30', 'Customer call')],
    [busy('13:30', '14:30', 'Demo day')],
    [busy('09:30', '10:00', 'Customer call'), busy('14:30', '16:00', 'Sales sync')],
    [busy('09:00', '09:45', 'Triage'), busy('15:00', '17:00', 'Planning')],
  ],
  nina: [
    [busy('13:00', '15:00', 'Focus time')],
    [busy('10:00', '10:45', 'Interview'), busy('16:00', '17:00', 'Focus time')],
    [busy('13:00', '13:45', 'One to one')],
    [busy('14:00', '15:00', 'Focus time')],
    [busy('11:30', '12:00', 'One to one'), busy('13:00', '14:00', 'Focus time')],
  ],
  omar: [
    [busy('09:00', '10:30', 'Sprint prep'), busy('15:00', '16:00', 'Budget review')],
    [busy('09:00', '09:45', 'Office hours'), busy('15:00', '16:00', 'Budget review')],
    [busy('10:00', '11:00', 'Office hours', true), busy('16:00', '17:00', 'Release notes')],
    [busy('10:30', '12:00', 'Budget review'), busy('15:00', '16:30', 'Release notes')],
    [busy('11:00', '12:00', 'Release notes'), busy('14:00', '15:00', 'Release notes')],
  ],
  priya: [
    [busy('11:00', '12:00', 'Data review'), busy('14:30', '15:30', 'Data review')],
    [busy('10:15', '10:45', 'Retro')],
    [busy('09:00', '09:30', 'Data review'), busy('13:00', '14:00', 'Data review')],
    [busy('09:00', '09:30', 'Retro'), busy('16:00', '17:00', 'Retro')],
    [busy('10:00', '10:30', 'Data review')],
  ],
  jonas: [
    [busy('10:00', '11:00', 'Workshop')],
    [busy('13:00', '14:00', 'Workshop')],
    [busy('16:00', '17:00', 'Vendor call', true)],
    [busy('15:30', '16:30', 'Vendor call', true)],
    [busy('13:30', '14:30', 'Workshop')],
  ],
}

const week = (kind: 'next' | 'this') => {
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
  const start = kind === 'next' ? 22 : 15
  return names.map((n, i) => ({ id: `${kind}-${n.toLowerCase()}`, label: `${n}, Mar ${start + i}` }))
}

const windows = {
  Mornings: { id: 'mornings', label: 'Morning hours', start: 540, end: 720 },
  Afternoons: { id: 'afternoons', label: 'Afternoon hours', start: 780, end: 1020 },
  'Any time': { id: 'any', label: 'Full working day', start: 540, end: 1020 },
} as const

export function parseScheduleRequest(query: string, directory: SchedulerPerson[] = sampleDirectory): ScheduleRequest {
  const r = readRequest(query)
  const days = week(r.when === 'Next week' ? 'next' : 'this')
  const first = days[0].label.split(', ')[1]
  const w = windows[r.part as keyof typeof windows]
  return {
    duration: r.minutes,
    people: r.people.map((n) => directory.find((p) => p.name.startsWith(n))).filter((p): p is SchedulerPerson => Boolean(p)),
    range: { label: `Week of ${first}`, detail: 'Monday to Friday', days },
    window: w,
  }
}

const meridiem = (m: number) => (m >= 720 ? 'PM' : 'AM')
const clock = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}`
const hour = (m: number) => `${Math.floor(m / 60) % 12 || 12} ${meridiem(m)}`
export const formatRange = (s: number, e: number) => (meridiem(s) === meridiem(e) ? `${clock(s)}\u2013${clock(e)} ${meridiem(e)}` : `${clock(s)} ${meridiem(s)}\u2013${clock(e)} ${meridiem(e)}`)

export function findScheduleSlots(request: ScheduleRequest, organizer: SchedulerPerson = sampleOrganizer): SlotSuggestion[] {
  const everyone = [organizer, ...request.people]
  const out: { slot: SlotSuggestion; score: number }[] = []
  request.range.days.forEach((day, di) => {
    const busyByPerson: Record<string, BusyBlock[]> = {}
    everyone.forEach((p) => {
      busyByPerson[p.id] = (calendars[p.id]?.[di] ?? []).filter((x) => x.end > request.window.start && x.start < request.window.end)
    })
    let best: { slot: SlotSuggestion; score: number } | null = null
    for (let s = request.window.start; s + request.duration <= request.window.end; s += 15) {
      const e = s + request.duration
      const conflicts: SlotSuggestion['conflicts'] = []
      let hard = false
      everyone.forEach((p) => {
        ;(calendars[p.id]?.[di] ?? []).forEach((x) => {
          if (x.start < e && x.end > s) {
            conflicts.push({ personId: p.id, title: x.title, tentative: x.tentative })
            if (!x.tentative) hard = true
          }
        })
      })
      if (hard) continue
      const all = everyone.flatMap((p) => calendars[p.id]?.[di] ?? [])
      const before = all.filter((x) => x.end <= s).reduce((m, x) => Math.max(m, x.end), -Infinity)
      const after = all.filter((x) => x.start >= e).reduce((m, x) => Math.min(m, x.start), Infinity)
      const gap = Math.min(s - before, after - e)
      const right = (calendars[organizer.id]?.[di] ?? []).find((x) => x.end === s)
      const buffered = s - before >= 15 && after - e >= 15
      const score = 100 - conflicts.length * 40 + (buffered ? 10 : 0) + (right ? 13 : 0) - di - (s - request.window.start) / 60
      const person = conflicts[0] ? everyone.find((p) => p.id === conflicts[0].personId) : undefined
      const reason = conflicts[0]
        ? `${person?.name.split(' ')[0]} might be tied up with ${conflicts[0].title}`
        : right
          ? `Starts as your ${right.title} ends`
          : buffered && Number.isFinite(gap)
            ? `Clear for all, with ${gap} min to spare around it`
            : 'Clear for all'
      if (!best || score > best.score) best = { slot: { id: `${day.id}-${s}`, day, start: s, end: e, reason, conflicts, busy: busyByPerson }, score }
    }
    if (best) out.push(best)
  })
  return out.sort((a, c) => c.score - a.score).map((x) => x.slot)
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      window.clearTimeout(id)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })
}

type Phase = 'idle' | 'reading' | 'checking' | 'ready' | 'none' | 'error'

const firstName = (p: SchedulerPerson) => p.name.split(' ')[0]

function Face({ person }: { person: SchedulerPerson }) {
  return <Avatar className={styles.face} name={person.name} src={person.avatar ?? v2Avatar(person.name)} size="sm" />
}

/** Scheduling from one sentence: it is read back as chips, three times are ranked against everyone's calendars and a picked time opens a draft invite. Sample availability. */
export function SmartScheduler({
  defaultQuery = 'Book 45 min with Nina and Omar next week, afternoons',
  placeholder = 'Book 30 min with Priya this week, mornings',
  organizer = sampleOrganizer,
  directory = sampleDirectory,
  parse,
  findSlots,
  onSend,
  onPick,
  meetLink = 'meet.northwind.example/plan-4qd',
  timeZone = 'GMT',
  className,
}: SmartSchedulerProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const ctl = useRef<AbortController | null>(null)
  const [initial] = useState(() => {
    if (parse || findSlots) return null
    const first = parseScheduleRequest(defaultQuery, directory)
    const every = findScheduleSlots(first, organizer)
    return { req: first, slots: every.slice(0, 3), all: every }
  })
  const [query, setQuery] = useState(defaultQuery)
  const [phase, setPhase] = useState<Phase>(initial ? (initial.slots.length ? 'ready' : 'none') : 'idle')
  const [req, setReq] = useState<ScheduleRequest | null>(initial?.req ?? null)
  const [slots, setSlots] = useState<SlotSuggestion[]>(initial?.slots ?? [])
  // Every time that fits, strongest first; the three on screen are one page of it.
  const [all, setAll] = useState<SlotSuggestion[]>(initial?.all ?? [])
  const [page, setPage] = useState(0)
  const [chosen, setChosen] = useState(initial?.slots[0]?.id ?? '')
  const [draft, setDraft] = useState(false)
  const [title, setTitle] = useState('')
  const [sent, setSent] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [error, setError] = useState('')
  const [announce, setAnnounce] = useState('')
  const options = useRef<(HTMLButtonElement | null)[]>([])
  const opener = useRef<HTMLButtonElement>(null)
  const still = reduced ? transitions.instant : undefined

  useEffect(() => () => ctl.current?.abort(), [])

  // Times are listed in calendar order; the rank says which fits best.
  const ordered = useMemo(() => {
    const dayAt = (s: SlotSuggestion) => req?.range.days.findIndex((d) => d.id === s.day.id) ?? 0
    return slots.map((slot, rank) => ({ slot, rank })).sort((a, b) => dayAt(a.slot) - dayAt(b.slot) || a.slot.start - b.slot.start)
  }, [slots, req])

  const run = async () => {
    const q = query.trim()
    if (!q) return
    ctl.current?.abort()
    const c = new AbortController()
    ctl.current = c
    const pause = reduced ? 120 : 500
    setPhase('reading')
    setDraft(false)
    setReq(null)
    setSlots([])
    setAll([])
    setPage(0)
    setError('')
    setAnnounce(!parse && !findSlots ? 'Reading the request. Times come from sample calendars.' : 'Reading the request.')
    try {
      let r: ScheduleRequest
      if (parse) r = await parse(q, c.signal)
      else {
        await wait(pause, c.signal)
        r = parseScheduleRequest(q, directory)
      }
      if (c.signal.aborted) return
      setReq(r)
      setPhase('checking')
      setAnnounce(`Read ${r.duration} minutes with ${r.people.map(firstName).join(' and ') || 'no one else'}, ${r.range.label.toLowerCase()}, ${r.window.label.toLowerCase()}. Checking calendars.`)
      let s: SlotSuggestion[]
      if (findSlots) s = await findSlots(r, c.signal)
      else {
        await wait(pause, c.signal)
        s = findScheduleSlots(r, organizer)
      }
      if (c.signal.aborted) return
      const top = s.slice(0, 3)
      setSlots(top)
      setAll(s)
      setChosen(top[0]?.id ?? '')
      setPhase(top.length ? 'ready' : 'none')
      setAnnounce(top.length ? `${top.length} times found. The best fit is ${top[0].day.label}, ${formatRange(top[0].start, top[0].end)}.` : 'No time fits everyone.')
    } catch (e) {
      if (c.signal.aborted) return
      setError(e instanceof Error ? e.message : 'That request could not be read.')
      setPhase('error')
      setAnnounce('That request could not be read.')
    }
  }

  const stop = () => {
    ctl.current?.abort()
    setPhase('idle')
    setAnnounce('Stopped. Nothing was sent.')
  }
  const pages = Math.ceil(all.length / 3)
  const others = () => {
    const next = (page + 1) % pages
    const list = all.slice(next * 3, next * 3 + 3)
    setPage(next)
    setSlots(list)
    setChosen(list[0].id)
    setAnnounce(`${list.length} times shown, set ${next + 1} of ${pages}.`)
  }

  const shown = slots.find((s) => s.id === chosen) ?? slots[0]
  const openDraft = () => {
    if (!shown) return
    onPick?.(shown)
    setDraft(true)
    setSent('idle')
    setTitle(`Planning with ${(req?.people ?? []).map(firstName).join(' and ') || 'the team'}`)
    setAnnounce(`Invite draft opened for ${shown.day.label}, ${formatRange(shown.start, shown.end)}.`)
  }
  const back = () => {
    setDraft(false)
    setAnnounce('Back to the suggested times.')
    later(() => opener.current?.focus(), 250)
  }
  const send = async () => {
    if (!shown || !req || sent === 'sending' || sent === 'sent') return
    const c = new AbortController()
    ctl.current = c
    setSent('sending')
    try {
      if (onSend) await onSend({ title, slot: shown, organizer, people: req.people, meetLink, timeZone }, c.signal)
      else await wait(reduced ? 100 : 800, c.signal)
      if (c.signal.aborted) return
      setSent('sent')
      setAnnounce(onSend ? 'Invite sent.' : 'Simulated: nothing was sent.')
    } catch {
      if (c.signal.aborted) return
      setSent('error')
      setAnnounce('The invite did not go out.')
    }
  }
  const step = (e: KeyboardEvent, i: number) => {
    const by = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!by) return
    e.preventDefault()
    const to = (i + by + ordered.length) % ordered.length
    setChosen(ordered[to].slot.id)
    setDraft(false)
    options.current[to]?.focus()
  }

  const win = req?.window
  const span = win ? win.end - win.start : 1
  const people = req ? [organizer, ...req.people] : []
  const hours = win ? Array.from({ length: Math.floor(span / 60) + 1 }, (_, i) => win.start + i * 60) : []
  const labelled = hours.length > 5 ? hours.filter((_, i) => i % 2 === 0) : hours
  const pct = (m: number) => ((m - (win?.start ?? 0)) / span) * 100
  const busyNow = phase === 'reading' || phase === 'checking'
  const chips = req
    ? [
        { key: 'length', label: 'Length', body: <><Clock size={iconSize.md} aria-hidden="true" />{req.duration} min</> },
        { key: 'people', label: 'People', body: <><span className={styles.stack}>{req.people.map((p) => <Face key={p.id} person={p} />)}</span>{req.people.map(firstName).join(', ') || 'Just you'}</> },
        { key: 'range', label: 'When', body: <><CalendarDays size={iconSize.md} aria-hidden="true" />{req.range.label}</> },
        { key: 'window', label: 'Hours', body: <><Sun size={iconSize.md} aria-hidden="true" />{req.window.label}</> },
      ]
    : []
  const fade = { initial: reduced ? (false as const) : { opacity: 0, y: 4 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, transition: still ?? transitions.exit }, transition: still ?? transitions.enter }

  const hold = useKeepFocus<HTMLElement>()
  return (
    <section ref={hold} data-house className={cx(styles.root, className)} aria-label="Find a time">
      <header>
        <h3 className={styles.heading}>Find a time</h3>
        <p className={styles.sub}>Sample calendars. Nothing is sent.</p>
      </header>

      <form className={styles.form} role="search" onSubmit={(e) => { e.preventDefault(); void run() }}>
        <div className={styles.field}><Input label="Describe the meeting" placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} /></div>
        {busyNow
          ? <Button key="stop" variant="secondary" type="button" className={styles.find} onClick={stop}><Square size={iconSize.xs} fill="currentColor" aria-hidden="true" />Stop</Button>
          : <Button key="find" variant={draft || phase === 'ready' ? 'secondary' : 'primary'} type="submit" className={styles.find} disabled={!query.trim()}>Find times</Button>}
      </form>

      {chips.length > 0 && (
        <ul className={styles.chips} aria-label="What was understood">
          {chips.map((c, i) => (
            <motion.li key={c.key} className={styles.chip} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} transition={still ?? { ...transitions.enter, delay: i * stagger.item }}>
              <span className={styles.sr}>{c.label}: </span>{c.body}
            </motion.li>
          ))}
        </ul>
      )}

      {busyNow && (
        <div className={styles.loading}>
          <TextShimmer>{phase === 'reading' ? 'Reading the request' : 'Checking calendars'}</TextShimmer>
          <span className={styles.ghost} aria-hidden="true" /><span className={styles.ghost} aria-hidden="true" />
        </div>
      )}
      {phase === 'idle' && <p className={styles.state}>Describe the meeting, then choose Find times.</p>}
      {phase === 'error' && <p className={cx(styles.state, styles.err)} role="alert"><AlertTriangle size={iconSize.md} aria-hidden="true" />{error}</p>}
      {phase === 'none' && (
        <div className={styles.none}>
          <span className={styles.sky} aria-hidden="true" dangerouslySetInnerHTML={{ __html: quietSky }} />
          <p>No time fits everyone in those hours. Try another week or part of the day.</p>
        </div>
      )}

      {phase === 'ready' && shown && win && req && (
        <>
          <ol className={styles.slots} aria-label="Times that fit">
            <ElasticIndicator selector="[data-active]" className={styles.pill} />
            {ordered.map(({ slot: s, rank }, i) => (
              <li key={s.id} className={styles.slotItem} data-active={s.id === shown.id || undefined}>
                {/* reuse-ok: each time is one choice card: day, time and fit */}
                <button ref={(el) => { options.current[i] = el }} type="button" className={styles.slot} aria-pressed={s.id === shown.id} tabIndex={s.id === shown.id ? 0 : -1} onClick={() => { setChosen(s.id); setDraft(false) }} onKeyDown={(e) => step(e, i)}>
                  <span className={styles.day}>{s.day.label}</span>
                  <span className={styles.time}>{formatRange(s.start, s.end)}</span>
                  <span className={styles.fit} data-tone={s.conflicts.length ? 'warn' : rank === 0 && page === 0 ? 'best' : undefined}>
                    {s.conflicts.length ? <><AlertTriangle size={iconSize.sm} aria-hidden="true" />Maybe</> : rank === 0 && page === 0 ? <><Check size={iconSize.sm} aria-hidden="true" />Best fit</> : 'Everyone free'}
                  </span>
                </button>
              </li>
            ))}
          </ol>

          <AnimatePresence mode="wait" initial={false}>
            {draft ? (
              <motion.form key="draft" className={styles.draft} aria-label="Invite draft" {...fade} onSubmit={(e) => { e.preventDefault(); void send() }} onKeyDown={(e) => { if (e.key === 'Escape') back() }}>
                <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
                <dl className={styles.facts}>
                  <div><dt><CalendarDays size={iconSize.md} aria-hidden="true" /><span className={styles.sr}>When</span></dt><dd>{shown.day.label}, {formatRange(shown.start, shown.end)} {timeZone}</dd></div>
                  <div><dt><Video size={iconSize.md} aria-hidden="true" /><span className={styles.sr}>Video link</span></dt><dd><span className={styles.link}>{meetLink}</span><CopyButton value={`https://${meetLink}`} label="Copy video link" iconOnly variant="plain" /></dd></div>
                  <div><dt><Users size={iconSize.md} aria-hidden="true" /><span className={styles.sr}>Guests</span></dt><dd>You, {req.people.map((p) => p.name).join(', ')}</dd></div>
                </dl>
                <div className={styles.actions}>
                  <Button type="button" variant="ghost" onClick={back}><ChevronLeft size={iconSize.md} aria-hidden="true" />Back</Button>
                  {sent === 'sent' && !onSend && <span className={styles.note}>Simulated, nothing was sent.</span>}
                  <Button type="submit" variant="primary" className={styles.send} status={sent === 'sending' ? 'loading' : sent === 'sent' ? 'success' : sent === 'error' ? 'error' : 'idle'} successLabel="Sent" errorLabel="Retry send">Send invite</Button>
                </div>
              </motion.form>
            ) : (
              <motion.div key="lanes" className={styles.availability} {...fade}>
                <p className={styles.reason}>
                  <span className={styles.reasonDay}>{shown.day.label}</span>
                  <span>{shown.reason}</span>
                </p>
                <div className={styles.lanes}>
                  {people.map((p, i) => {
                    const busyBlocks = shown.busy[p.id] ?? []
                    return (
                      <div key={p.id} className={styles.lane} role="img" aria-label={`${i === 0 ? 'You' : p.name}: ${busyBlocks.length ? busyBlocks.map((x) => `${x.title}${x.tentative ? ' (maybe)' : ''} ${formatRange(x.start, x.end)}`).join(', ') : 'free'}`}>
                        <span className={styles.who}><Face person={p} /><span className={styles.whoName}>{i === 0 ? 'You' : firstName(p)}</span></span>
                        <span className={styles.track}>
                          <AnimatePresence initial={false}>
                            {busyBlocks.map((x) => (
                              <motion.span key={`${shown.day.id}-${x.start}`} className={styles.block} data-tentative={x.tentative || undefined} title={x.title} style={{ left: `${pct(Math.max(x.start, win.start))}%`, width: `${pct(Math.min(x.end, win.end)) - pct(Math.max(x.start, win.start))}%` }} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={still ?? transitions.enter} />
                            ))}
                          </AnimatePresence>
                        </span>
                      </div>
                    )
                  })}
                  {/* One band across every lane marks the chosen time, and glides when another is picked. */}
                  <span className={styles.bandRail} aria-hidden="true">
                    <motion.span className={styles.bandShift} initial={false} animate={{ x: `${pct(shown.start)}%` }} transition={still ?? transitions.spring}>
                      <span className={styles.band} data-warn={shown.conflicts.length > 0 || undefined} style={{ width: `${(shown.end - shown.start) / span * 100}%` }} />
                    </motion.span>
                  </span>
                </div>
                <div className={styles.axis} aria-hidden="true">
                  {labelled.map((h) => <span key={h} style={{ left: `${pct(h)}%` }} data-edge={h === win.start ? 'start' : h === win.end ? 'end' : undefined}>{hour(h)}</span>)}
                </div>
                <div className={styles.actions}>
                  {pages > 1 && <Button type="button" variant="ghost" onClick={others}>Other times</Button>}
                  <Button ref={opener} type="button" variant="primary" className={styles.send} onClick={openDraft}>Draft invite</Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
      <p className={styles.sr} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}
