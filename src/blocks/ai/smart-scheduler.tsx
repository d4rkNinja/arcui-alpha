'use client'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ArrowRight, CalendarClock, CalendarDays, Check, ChevronLeft, Copy, Loader2, Video } from 'lucide-react'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { collapse, transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import { quietSky, slabMark } from './smart-scheduler-art'
import { Button } from '../../components/actions/button/button'
import { ElasticIndicator } from '../../design-system/motion/indicator'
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

export const sampleOrganizer: SchedulerPerson = { id: 'you', name: 'Linnea Voss', calendar: 'google' }
export const sampleDirectory: SchedulerPerson[] = [
  { id: 'orla', name: 'Orla Venn', calendar: 'google' },
  { id: 'tobias', name: 'Tobias Lindqvist', calendar: 'outlook' },
  { id: 'idris', name: 'Idris Okafor', calendar: 'google' },
  { id: 'wren', name: 'Wren Castellane', calendar: 'outlook' },
]

const busy = (start: string, end: string, title: string, tentative?: boolean): BusyBlock => {
  const m = (t: string) => Number(t.split(':')[0]) * 60 + Number(t.split(':')[1])
  return { start: m(start), end: m(end), title, tentative }
}

/** Sample calendars by weekday index (0 is Monday). */
const calendars: Record<string, BusyBlock[][]> = {
  you: [
    [busy('09:00', '09:30', 'Digger stand-up'), busy('14:00', '15:00', 'Core sample review')],
    [busy('11:00', '12:00', 'Kiln firing'), busy('15:30', '16:30', 'Courier call')],
    [busy('13:30', '14:30', 'Gallery walk')],
    [busy('09:30', '10:00', 'Courier call'), busy('14:30', '16:00', 'Auction viewing')],
    [busy('09:00', '09:45', 'Cash up'), busy('15:00', '17:00', 'Stocktake')],
  ],
  orla: [
    [busy('13:00', '15:00', 'Slide preparation')],
    [busy('10:00', '10:45', 'Member interview'), busy('16:00', '17:00', 'Slide preparation')],
    [busy('13:00', '13:45', 'Furnace log')],
    [busy('14:00', '15:00', 'Slide preparation')],
    [busy('11:30', '12:00', 'Furnace log'), busy('13:00', '14:00', 'Slide preparation')],
  ],
  tobias: [
    [busy('09:00', '10:30', 'Dig weekend prep'), busy('15:00', '16:00', 'Grant review')],
    [busy('09:00', '09:45', 'Trustee surgery'), busy('15:00', '16:00', 'Grant review')],
    [busy('10:00', '11:00', 'Trustee surgery', true), busy('16:00', '17:00', 'Newsletter pass')],
    [busy('10:30', '12:00', 'Grant review'), busy('15:00', '16:30', 'Newsletter pass')],
    [busy('11:00', '12:00', 'Newsletter pass'), busy('14:00', '15:00', 'Newsletter pass')],
  ],
  idris: [
    [busy('11:00', '12:00', 'Weights audit'), busy('14:30', '15:30', 'Weights audit')],
    [busy('10:15', '10:45', 'Scale calibration')],
    [busy('09:00', '09:30', 'Weights audit'), busy('13:00', '14:00', 'Weights audit')],
    [busy('09:00', '09:30', 'Scale calibration'), busy('16:00', '17:00', 'Scale calibration')],
    [busy('10:00', '10:30', 'Weights audit')],
  ],
  wren: [
    [busy('10:00', '11:00', 'Map room')],
    [busy('13:00', '14:00', 'Map room')],
    [busy('16:00', '17:00', 'Print proofs', true)],
    [busy('15:30', '16:30', 'Print proofs', true)],
    [busy('13:30', '14:30', 'Map room')],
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
const hourRange = (s: number, e: number) => `${hour(s)}\u2013${hour(e)}`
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

const Avatar = ({ name, size = 22 }: { name: string; size?: number }) => <img className={styles.avatar} src={v2Avatar(name)} alt="" width={size} height={size} />
const CalMark = ({ kind }: { kind?: 'google' | 'outlook' }) => (kind === 'outlook' ? <CalendarClock size={iconSize.xs} className={styles.calB} aria-hidden="true" /> : <CalendarDays size={iconSize.xs} className={styles.calA} aria-hidden="true" />)

type Phase = 'idle' | 'reading' | 'checking' | 'ready' | 'none' | 'error'

/** One sentence becomes up to three suggested times, listed in calendar order with the fit rank on each row as Pick 1, 2 or 3. A request line and a spoken readback sit in a left rail, the chosen row shows every calendar as a horizontal day, and the invite draft unfolds inside the row you choose. Sample availability. */
export function SmartScheduler({
  defaultQuery = 'Fit 20 min with Tobias and Idris this week, mornings',
  placeholder = 'Fit 20 min with Orla next week, afternoons',
  organizer = sampleOrganizer,
  directory = sampleDirectory,
  parse,
  findSlots,
  onSend,
  onPick,
  meetLink = 'rooms.cinderhollow.example/huddle-4qd',
  timeZone = 'GMT',
  className,
}: SmartSchedulerProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const ctl = useRef<AbortController | null>(null)
  const [initial] = useState(() => {
    if (parse || findSlots) return null
    const first = parseScheduleRequest(defaultQuery, directory)
    return { req: first, slots: findScheduleSlots(first, organizer).slice(0, 3) }
  })
  const [query, setQuery] = useState(defaultQuery)
  const [phase, setPhase] = useState<Phase>(initial ? (initial.slots.length ? 'ready' : 'none') : 'idle')
  const [req, setReq] = useState<ScheduleRequest | null>(initial?.req ?? null)
  const [slots, setSlots] = useState<SlotSuggestion[]>(initial?.slots ?? [])
  const [preview, setPreview] = useState('')
  const [picked, setPicked] = useState<SlotSuggestion | null>(null)
  const [title, setTitle] = useState('')
  const [sent, setSent] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [announce, setAnnounce] = useState('')
  const rows = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => () => ctl.current?.abort(), [])

  // Rows follow the calendar; the pick number carries the fit rank.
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
    const pause = reduced ? 120 : 450
    setPhase('reading')
    setPicked(null)
    setReq(null)
    setSlots([])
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
      setAnnounce(`Read ${r.duration} minutes with ${r.people.map((p) => p.name.split(' ')[0]).join(' and ') || 'no one else'}, ${r.range.label.toLowerCase()}, ${r.window.label.toLowerCase()}. Lining up calendars.`)
      let s: SlotSuggestion[]
      if (findSlots) s = await findSlots(r, c.signal)
      else {
        await wait(pause, c.signal)
        s = findScheduleSlots(r, organizer)
      }
      if (c.signal.aborted) return
      const top = s.slice(0, 3)
      setSlots(top)
      setPreview('')
      setPhase(top.length ? 'ready' : 'none')
      setAnnounce(top.length ? `${top.length} times found. Pick 1 is ${top[0].day.label}, ${formatRange(top[0].start, top[0].end)}.` : 'No time fits everyone.')
    } catch (e) {
      if (c.signal.aborted) return
      setError(e instanceof Error ? e.message : 'That request could not be read.')
      setPhase('error')
      setAnnounce('That request could not be read.')
    }
  }

  const pick = (s: SlotSuggestion) => {
    onPick?.(s)
    setPicked(s)
    setSent('idle')
    setCopied(false)
    setTitle(`Huddle with ${(req?.people ?? []).map((p) => p.name.split(' ')[0]).join(' and ') || 'the crew'}`)
    setAnnounce(`Invite draft opened for ${s.day.label}, ${formatRange(s.start, s.end)}.`)
  }
  const back = () => {
    const at = picked ? ordered.findIndex((o) => o.slot.id === picked.id) : -1
    setPicked(null)
    setAnnounce('Back to the suggested times.')
    if (at >= 0) later(() => rows.current[at]?.focus(), 0)
  }
  const send = async () => {
    if (!picked || !req) return
    const c = new AbortController()
    ctl.current = c
    setSent('sending')
    try {
      if (onSend) await onSend({ title, slot: picked, organizer, people: req.people, meetLink, timeZone }, c.signal)
      else await wait(reduced ? 100 : 700, c.signal)
      if (c.signal.aborted) return
      setSent('sent')
      setAnnounce(onSend ? 'Invite sent.' : 'Simulated: nothing was sent.')
    } catch {
      if (c.signal.aborted) return
      setSent('error')
      setAnnounce('The invite did not go out.')
    }
  }
  const copy = () => {
    void navigator.clipboard?.writeText(`https://${meetLink}`)?.catch(() => undefined)
    setCopied(true)
    later(() => setCopied(false), 1500)
  }
  const slotKey = (e: KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const to = e.key === 'ArrowDown' ? Math.min(ordered.length - 1, i + 1) : Math.max(0, i - 1)
    rows.current[to]?.focus()
    if (!picked) setPreview(ordered[to].slot.id)
  }

  const shown = picked ?? slots.find((s) => s.id === preview) ?? slots[0]
  const win = req?.window
  const span = win ? win.end - win.start : 1
  const people = req ? [organizer, ...req.people] : []
  const hours = win ? Array.from({ length: Math.floor(span / 60) + 1 }, (_, i) => win.start + i * 60).filter((h) => h <= win.end) : []
  const labelled = hours.length > 5 ? hours.filter((_, i) => i % 2 === 0) : hours
  const pct = (m: number) => `${((m - (win?.start ?? 0)) / span) * 100}%`
  const busyIn = phase === 'reading' || phase === 'checking'
  const guests = req ? req.people.map((p) => p.name.split(' ')[0]).join(', ') : ''
  const askId = `${uid}-ask`
  const blocksOf = (s: SlotSuggestion) => Object.values(s.busy).flat()
  const [dayName, dayDate] = (shown?.day.label ?? '').split(', ')

  return (
    <section data-house className={cx(styles.root, className)} aria-label="Schedule a crew huddle">
      <div className={styles.card}>
        <header className={styles.head}>
          <span className={styles.mark} aria-hidden="true" dangerouslySetInnerHTML={{ __html: slabMark }} />
          <h3 className={styles.heading}>Schedule a crew huddle</h3>
          <span className={styles.headNote}>Sample calendars</span>
        </header>

        <div className={styles.layout}>
          <div className={styles.rail}>
            <form className={styles.form} role="search" onSubmit={(e) => { e.preventDefault(); void run() }}>
              <label className={styles.fieldLabel} htmlFor={askId}>Describe the huddle</label>
              <div className={styles.field}>
                <input id={askId} className={styles.input} placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <Button variant="primary" size="sm" type="submit" className={styles.find} aria-label="Suggest times" disabled={busyIn}>
                {busyIn ? <Loader2 size={iconSize.md} className={styles.spin} aria-hidden="true" /> : <ArrowRight size={iconSize.md} aria-hidden="true" />}
                <span className={styles.findText}>Suggest times</span>
              </Button>
            </form>

            <div className={styles.readback} aria-label="What was understood">
              {req ? (
                <p className={styles.sentence}>
                  <Seg i={0} reduced={reduced}><b>{req.duration} min</b></Seg>{' '}
                  <Seg i={1} reduced={reduced}>
                    with <span className={styles.stack}>{req.people.map((p) => <Avatar key={p.id} name={p.name} size={20} />)}</span> <b>{guests || 'nobody else'}</b>
                  </Seg>{' '}
                  <Seg i={2} reduced={reduced}>in the <b>{req.range.label.toLowerCase()}</b>,</Seg>{' '}
                  <Seg i={3} reduced={reduced}><b>{req.window.label.toLowerCase()}</b> <span className={styles.detail}>{hourRange(req.window.start, req.window.end)}</span></Seg>
                </p>
              ) : (
                <p className={styles.readEmpty}>Length, guests, week and hours are read back here.</p>
              )}
            </div>
          </div>

          <div className={styles.stage} data-phase={phase}>
            {busyIn && <p className={styles.state}><span className={styles.shimmer}>{phase === 'reading' ? 'Reading the request' : 'Lining up calendars'}</span></p>}
            {phase === 'idle' && <p className={styles.state}>Describe the huddle, then press Suggest times.</p>}
            {phase === 'error' && <p className={cx(styles.state, styles.err)} role="alert"><AlertTriangle size={iconSize.sm} aria-hidden="true" /> {error}</p>}
            {phase === 'none' && (
              <div className={styles.none}>
                <span className={styles.sky} aria-hidden="true" dangerouslySetInnerHTML={{ __html: quietSky }} />
                <p className={styles.noneText}>No time fits everyone in those hours. Try another week or part of the day.</p>
              </div>
            )}
            {phase === 'ready' && shown && win && (
              <>
                <div className={styles.tableHead}>
                  <h4 className={styles.th}>Times that fit</h4>
                  <span className={styles.thNote}>{hourRange(win.start, win.end)} {timeZone}, in calendar order</span>
                </div>
                <ol className={styles.slots} aria-label="Times that fit" onMouseLeave={() => !picked && setPreview('')}>
                  <ElasticIndicator selector='[data-active]' className={styles.hl} />
                  {ordered.map(({ slot: s, rank }, i) => {
                    const [dn, dd] = s.day.label.split(', ')
                    const on = s.id === shown.id
                    return (
                      <li key={s.id} className={styles.item}>
                        <button
                          type="button"
                          ref={(el) => { rows.current[i] = el }}
                          className={styles.slot}
                          data-on={on || undefined}
                          data-active={on || undefined}
                          aria-pressed={picked?.id === s.id}
                          aria-expanded={picked?.id === s.id}
                          onMouseEnter={() => !picked && setPreview(s.id)}
                          onFocus={() => !picked && setPreview(s.id)}
                          onKeyDown={(e) => slotKey(e, i)}
                          onClick={() => pick(s)}
                        >
                          <span className={styles.day} aria-hidden="true"><b>{dn}</b><span>{dd}</span></span>
                          <span className={styles.slotMain}>
                            <span className={styles.slotTime}>
                              <span className={styles.sr}>{s.day.label}, </span>
                              {formatRange(s.start, s.end)}
                              <span className={styles.pick} data-first={rank === 0 || undefined}>Pick {rank + 1}</span>
                            </span>
                            <span className={styles.reason} data-warn={s.conflicts.length > 0 || undefined}>
                              {s.conflicts.length ? <AlertTriangle size={iconSize.sm} aria-hidden="true" /> : <Check size={iconSize.sm} aria-hidden="true" />}
                              <span>{s.reason}</span>
                            </span>
                            <span className={styles.strip} aria-hidden="true">
                              {blocksOf(s).map((x, k) => (
                                <span key={`${x.start}-${k}`} className={styles.stripBusy} style={{ left: pct(Math.max(x.start, win.start)), width: `${((Math.min(x.end, win.end) - Math.max(x.start, win.start)) / span) * 100}%` }} />
                              ))}
                              <span className={styles.stripSlot} data-warn={s.conflicts.length > 0 || undefined} style={{ left: pct(s.start), width: `${((s.end - s.start) / span) * 100}%` }} />
                            </span>
                          </span>
                        </button>
                        <AnimatePresence initial={false}>
                          {picked?.id === s.id && req && (
                            <motion.div key="draft" className={styles.disclosure} {...collapse} transition={reduced ? transitions.instant : transitions.collapse} onKeyDown={(e) => e.key === 'Escape' && back()}>
                              <div className={styles.draft}>
                                <h4 className={styles.draftHead}>Invite draft</h4>
                                <label className={styles.titleField}>
                                  <span className={styles.fieldLabel}>Title</span>
                                  <input className={styles.titleInput} value={title} onChange={(e) => setTitle(e.target.value)} />
                                </label>
                                <p className={styles.dTime}><CalendarDays size={iconSize.sm} aria-hidden="true" /> {picked.day.label}, {formatRange(picked.start, picked.end)} {timeZone}</p>
                                <div className={styles.dLink}>
                                  <Video size={iconSize.sm} aria-hidden="true" />
                                  <span className={styles.linkText}>{meetLink}</span>
                                  <Button type="button" variant="ghost" size="sm" iconOnly className={styles.copy} aria-label={copied ? 'Link copied' : 'Copy video link'} onClick={copy}>{copied ? <Check size={iconSize.sm} aria-hidden="true" /> : <Copy size={iconSize.sm} aria-hidden="true" />}</Button>
                                </div>
                                <p className={styles.guests}>
                                  <span className={styles.stack}>{[organizer, ...req.people].map((p) => <Avatar key={p.id} name={p.name} size={20} />)}</span>
                                  <span className={styles.guestText}>You, {guests}</span>
                                </p>
                                <div className={styles.dActions}>
                                  <Button type="button" variant="ghost" size="sm" className={styles.back} onClick={back}><ChevronLeft size={iconSize.sm} aria-hidden="true" /> Change time</Button>
                                  <Button type="button" variant={sent === 'sent' ? 'soft' : 'primary'} size="sm" className={styles.send} onClick={() => void send()} disabled={sent === 'sending' || sent === 'sent'} data-sent={sent === 'sent' || undefined}>
                                    <AnimatePresence mode="wait" initial={false}>
                                      <motion.span key={sent} className={styles.sendLabel} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                                        {sent === 'sending' ? <><Loader2 size={iconSize.sm} className={styles.spin} aria-hidden="true" /> Sending</> : sent === 'sent' ? <><Check size={iconSize.sm} aria-hidden="true" /> Sent</> : sent === 'error' ? 'Couldn\u2019t send. Retry' : 'Send invite'}
                                      </motion.span>
                                    </AnimatePresence>
                                  </Button>
                                </div>
                                {sent === 'sent' && !onSend && <p className={styles.note}>Simulated, nothing was sent.</p>}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </li>
                    )
                  })}
                </ol>

                <div className={styles.tableHead}>
                  <h4 className={styles.th}>Calendars on {dayName} {dayDate}</h4>
                  <span className={styles.thNote}>{formatRange(shown.start, shown.end)}</span>
                </div>
                <div className={styles.rowsWrap}>
                  <div className={styles.axisRow}>
                    <span aria-hidden="true" />
                    <span className={styles.axis} aria-hidden="true">
                      {labelled.map((h) => <span key={h} style={{ left: pct(h) }} data-edge={h === win.start ? 'start' : h === win.end ? 'end' : undefined}>{hour(h)}</span>)}
                    </span>
                  </div>
                  <div className={styles.lanes}>
                    {people.map((p, i) => (
                      <div
                        key={p.id}
                        className={styles.lane}
                        role="img"
                        aria-label={`${i === 0 ? 'You' : p.name}: ${(shown.busy[p.id] ?? []).length ? (shown.busy[p.id] ?? []).map((x) => `${x.title}${x.tentative ? ' (maybe)' : ''} ${formatRange(x.start, x.end)}`).join(', ') : 'free'}`}
                      >
                        <span className={styles.who}>
                          <Avatar name={i === 0 ? organizer.name : p.name} size={20} />
                          <span className={styles.whoName}>{i === 0 ? 'You' : p.name.split(' ')[0]}</span>
                          <CalMark kind={p.calendar} />
                        </span>
                        <span className={styles.laneTrack}>
                          {hours.map((h) => <span key={h} className={styles.gridline} aria-hidden="true" style={{ left: pct(h) }} />)}
                          <span key={shown.day.id} className={styles.blocks}>
                            {(shown.busy[p.id] ?? []).map((x) => (
                              <span key={`${x.start}-${x.title}`} className={styles.block} data-tentative={x.tentative || undefined} title={x.title} style={{ left: pct(Math.max(x.start, win.start)), width: `${((Math.min(x.end, win.end) - Math.max(x.start, win.start)) / span) * 100}%` }} />
                            ))}
                          </span>
                          <span
                            className={styles.band}
                            aria-hidden="true"
                            data-warn={shown.conflicts.length > 0 || undefined}
                            style={{ width: `${((shown.end - shown.start) / span) * 100}%`, '--x': ((shown.start - win.start) / (shown.end - shown.start)) * 100 } as CSSProperties}
                          />
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <p className={styles.sr} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}

function Seg({ children, i, reduced }: { children: ReactNode; i: number; reduced: boolean }) {
  return (
    <motion.span className={styles.seg} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? transitions.instant : { ...transitions.enter, delay: i * stagger.word * 1.25 }}>
      {children}
    </motion.span>
  )
}
