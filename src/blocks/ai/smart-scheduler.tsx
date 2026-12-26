'use client'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ArrowUp, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, Copy, Loader2, Mail, Sparkles, Sun, Video } from 'lucide-react'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { transitions } from '../../design-system/motion/presets'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import styles from './smart-scheduler.module.css'

export function readRequest(text: string) {
  const minutes = Number(text.match(/(\d+)\s*min/)?.[1] ?? 30)
  const people = [...text.matchAll(/\b(Maya|Leo|Ana|Marc)\b/g)].map((m) => m[1])
  const when = /next week/i.test(text) ? 'Next week' : 'This week'
  const part = /morning/i.test(text) ? 'Mornings' : /afternoon/i.test(text) ? 'Afternoons' : 'Any time'
  return { minutes, people, when, part }
}

export interface SchedulerPerson {
  id: string
  name: string
  avatar?: string
  email?: string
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
  /** Meeting length in minutes. */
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
  /** The request in the field on first render. The sample opens on its ranked times. */
  defaultQuery?: string
  /** Placeholder for the empty field. */
  placeholder?: string
  /** The person sending the invite, shown as You in the strips. */
  organizer?: SchedulerPerson
  /** People the built in parser can match by first name. Ignored when you pass parse. */
  directory?: SchedulerPerson[]
  /** Turns the request into a structured ScheduleRequest. Throw an Error with a short message to show it. */
  parse?: (query: string, signal: AbortSignal) => Promise<ScheduleRequest>
  /** Returns ranked slots, best first. The first three are shown. An empty array shows the no time works state. */
  findSlots?: (request: ScheduleRequest, signal: AbortSignal) => Promise<SlotSuggestion[]>
  /** Sends the invite. Reject to show Couldn't send. Simulated when omitted. */
  onSend?: (invite: InviteDraft, signal: AbortSignal) => Promise<void>
  /** Called when a slot is picked and the draft opens. */
  onPick?: (slot: SlotSuggestion) => void
  /** Video link on the draft. */
  meetLink?: string
  /** Short time zone label shown beside the window and the invite time. */
  timeZone?: string
  /** Class on the root element. */
  className?: string
}

export const sampleOrganizer: SchedulerPerson = { id: 'you', name: 'Sofia Ramirez', calendar: 'google' }
export const sampleDirectory: SchedulerPerson[] = [
  { id: 'maya', name: 'Maya Chen', calendar: 'google' },
  { id: 'leo', name: 'Leo Park', calendar: 'outlook' },
  { id: 'ana', name: 'Ana Ruiz', calendar: 'google' },
  { id: 'marc', name: 'Marc Dupont', calendar: 'outlook' },
]

const b = (start: string, end: string, title: string, tentative?: boolean): BusyBlock => {
  const m = (t: string) => Number(t.split(':')[0]) * 60 + Number(t.split(':')[1])
  return { start: m(start), end: m(end), title, tentative }
}

/** Sample calendars by weekday index (0 is Monday). */
const calendars: Record<string, BusyBlock[][]> = {
  you: [
    [b('13:00', '14:00', 'Team sync')],
    [b('09:00', '09:15', 'Standup'), b('11:00', '11:45', 'Design review'), b('14:00', '15:00', 'Roadmap')],
    [b('11:30', '12:00', 'Hiring loop'), b('14:00', '14:30', 'Check-in')],
    [b('10:30', '11:30', 'Customer call'), b('13:00', '14:00', 'Customer call')],
    [b('09:00', '12:00', 'Quarterly planning')],
  ],
  maya: [
    [b('13:00', '14:00', 'Planning')],
    [b('09:00', '09:45', 'Planning'), b('11:30', '12:00', 'Customer call'), b('13:00', '14:00', 'Planning')],
    [b('09:00', '10:00', 'Planning'), b('10:30', '11:30', 'Interview'), b('13:00', '14:00', 'Planning')],
    [b('13:00', '14:00', 'Planning')],
    [b('13:00', '14:00', 'Planning')],
  ],
  leo: [
    [b('09:00', '12:00', 'Offsite'), b('13:00', '17:00', 'Offsite')],
    [b('09:15', '09:45', '1:1'), b('10:45', '11:30', 'Arch office hours'), b('15:00', '16:00', 'Review')],
    [b('09:30', '11:00', 'Arch office hours', true)],
    [b('15:00', '16:00', 'Review')],
    [b('14:00', '15:00', 'Sync')],
  ],
}

const week = (kind: 'next' | 'this') => {
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
  const start = kind === 'next' ? { month: 'Nov', day: 2 } : { month: 'Oct', day: 26 }
  return names.map((n, i) => {
    const raw = start.day + i
    const over = start.month === 'Oct' && raw > 31
    return { id: `${kind}-${n.toLowerCase()}`, label: `${n}, ${over ? 'Nov' : start.month} ${over ? raw - 31 : raw}` }
  })
}

const windows = {
  Mornings: { id: 'mornings', label: 'Mornings', start: 540, end: 720 },
  Afternoons: { id: 'afternoons', label: 'Afternoons', start: 780, end: 1020 },
  'Any time': { id: 'any', label: 'Any time', start: 540, end: 1020 },
} as const

export function parseScheduleRequest(query: string, directory: SchedulerPerson[] = sampleDirectory): ScheduleRequest {
  const r = readRequest(query)
  const days = week(r.when === 'Next week' ? 'next' : 'this')
  const first = days[0].label.split(', ')[1]
  const last = days[4].label.split(', ')[1]
  const w = windows[r.part as keyof typeof windows]
  return {
    duration: r.minutes,
    people: r.people.map((n) => directory.find((p) => p.name.startsWith(n))).filter((p): p is SchedulerPerson => Boolean(p)),
    range: { label: r.when, detail: `${first.split(' ')[0]} ${first.split(' ')[1]}\u2013${last.split(' ')[1]}`, days },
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
    const busy: Record<string, BusyBlock[]> = {}
    everyone.forEach((p) => {
      busy[p.id] = (calendars[p.id]?.[di] ?? []).filter((x) => x.end > request.window.start && x.start < request.window.end)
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
        ? `${person?.name.split(' ')[0]}\u2019s ${conflicts[0].title} is tentative`
        : right
          ? `Everyone free, right after your ${right.title}`
          : buffered && Number.isFinite(gap)
            ? `Everyone free, ${gap} min buffer`
            : 'Everyone free'
      if (!best || score > best.score) best = { slot: { id: `${day.id}-${s}`, day, start: s, end: e, reason, conflicts, busy }, score }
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
const CalMark = ({ kind }: { kind?: 'google' | 'outlook' }) => (kind === 'outlook' ? <Mail size={12} className={styles.calOutlook} aria-hidden="true" /> : <CalendarDays size={12} className={styles.calGoogle} aria-hidden="true" />)

type Phase = 'idle' | 'reading' | 'checking' | 'ready' | 'none' | 'error'

/** One sentence becomes chips and ranked times over everyone's calendars, then a draft invite. Sample availability. */
export function SmartScheduler({
  defaultQuery = 'Find 30 min with Maya and Leo next week, mornings',
  placeholder = 'Find 30 min with Maya next week',
  organizer = sampleOrganizer,
  directory = sampleDirectory,
  parse,
  findSlots,
  onSend,
  onPick,
  meetLink = 'meet.google.com/kfq-rvwp-zte',
  timeZone = 'ET',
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
  const [preview, setPreview] = useState(0)
  const [picked, setPicked] = useState<SlotSuggestion | null>(null)
  const [title, setTitle] = useState('')
  const [sent, setSent] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [announce, setAnnounce] = useState('')
  const rows = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => () => ctl.current?.abort(), [])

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
    setAnnounce(!parse && !findSlots ? 'Reading your request. Times are simulated from sample calendars.' : 'Reading your request.')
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
      setAnnounce(`Understood ${r.duration} minutes with ${r.people.map((p) => p.name.split(' ')[0]).join(' and ') || 'no one else'}, ${r.range.label.toLowerCase()}, ${r.window.label.toLowerCase()}. Checking calendars.`)
      let s: SlotSuggestion[]
      if (findSlots) s = await findSlots(r, c.signal)
      else {
        await wait(pause, c.signal)
        s = findScheduleSlots(r, organizer)
      }
      if (c.signal.aborted) return
      const top = s.slice(0, 3)
      setSlots(top)
      setPreview(0)
      setPhase(top.length ? 'ready' : 'none')
      setAnnounce(top.length ? `${top.length} times found. The best is ${top[0].day.label}, ${formatRange(top[0].start, top[0].end)}.` : 'No time works for everyone.')
    } catch (e) {
      if (c.signal.aborted) return
      setError(e instanceof Error ? e.message : 'Could not read that request.')
      setPhase('error')
      setAnnounce('Could not read that request.')
    }
  }

  const pick = (s: SlotSuggestion) => {
    onPick?.(s)
    setPicked(s)
    setSent('idle')
    setCopied(false)
    setTitle(`Sync with ${(req?.people ?? []).map((p) => p.name.split(' ')[0]).join(' and ') || 'the team'}`)
    setAnnounce(`Draft invite for ${s.day.label}, ${formatRange(s.start, s.end)}.`)
  }
  const back = () => {
    setPicked(null)
    setAnnounce('Back to the suggested times.')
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
      setAnnounce('Could not send the invite.')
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
    const to = e.key === 'ArrowDown' ? Math.min(slots.length - 1, i + 1) : Math.max(0, i - 1)
    rows.current[to]?.focus()
    setPreview(to)
  }

  const shown = slots[Math.min(preview, Math.max(0, slots.length - 1))]
  const win = req?.window
  const span = win ? win.end - win.start : 1
  const people = req ? [organizer, ...req.people] : []
  const hours = win ? Array.from({ length: Math.floor(span / 60) + 1 }, (_, i) => win.start + i * 60).filter((h) => h <= win.end) : []
  const pct = (m: number) => `${((m - (win?.start ?? 0)) / span) * 100}%`
  const busyIn = phase === 'reading' || phase === 'checking'
  const guests = req ? req.people.map((p) => p.name.split(' ')[0]).join(', ') : ''

  return (
    <section className={cx(styles.root, className)} aria-label="Schedule a meeting">
      <div className={styles.card}>
        <form className={styles.form} role="search" onSubmit={(e) => { e.preventDefault(); void run() }}>
          <Sparkles size={16} className={styles.spark} aria-hidden="true" />
          <input className={styles.input} aria-label="Describe the meeting" placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="submit" className={styles.find} aria-label="Find times" disabled={busyIn}>
            {busyIn ? <Loader2 size={15} className={styles.spin} aria-hidden="true" /> : <ArrowUp size={15} aria-hidden="true" />}
            <span className={styles.findText}>Find times</span>
          </button>
        </form>

        <ul className={styles.chips} aria-label="What was understood">
          {req && (
            <>
              <Chip i={0} reduced={reduced}><Clock size={14} aria-hidden="true" /> {req.duration} min</Chip>
              <Chip i={1} reduced={reduced}>
                <span className={styles.stack}>{req.people.map((p) => <Avatar key={p.id} name={p.name} size={20} />)}</span>
                <span className={styles.names}>{req.people.map((p) => p.name.split(' ')[0]).join(', ') || 'Just you'}</span>
              </Chip>
              <Chip i={2} reduced={reduced}><CalendarDays size={14} aria-hidden="true" /> {req.range.label} <span className={styles.detail}>· {req.range.detail}</span></Chip>
              <Chip i={3} reduced={reduced}><Sun size={14} aria-hidden="true" /> {req.window.label} <span className={styles.detail}>· {hourRange(req.window.start, req.window.end)}</span></Chip>
            </>
          )}
        </ul>

        <div className={styles.stage} data-phase={phase}>
          <div className={styles.view} data-on={!picked || undefined} aria-hidden={picked ? true : undefined} inert={picked ? true : undefined}>
            {busyIn && <p className={styles.state}><span className={styles.shimmer}>{phase === 'reading' ? 'Reading your request' : 'Checking calendars'}</span></p>}
            {phase === 'idle' && <p className={styles.state}>Describe the meeting, then press Find times.</p>}
            {phase === 'error' && <p className={cx(styles.state, styles.err)} role="alert"><AlertTriangle size={14} aria-hidden="true" /> {error}</p>}
            {phase === 'none' && <p className={styles.state}>No time works for everyone in that window. Try another week.</p>}
            {phase === 'ready' && shown && win && (
              <>
                <div className={styles.strips}>
                  <div className={styles.stripHead}>
                    <span className={styles.day}>{shown.day.label}</span>
                    <span className={styles.win}>{hourRange(win.start, win.end)} {timeZone}</span>
                  </div>
                  <div className={styles.rowsWrap}>
                    {people.map((p, i) => (
                      <div key={p.id} className={styles.person}>
                        <span className={styles.who}>
                          <Avatar name={i === 0 ? organizer.name : p.name} />
                          <span className={styles.whoName}>{i === 0 ? 'You' : p.name.split(' ')[0]}</span>
                          <CalMark kind={p.calendar} />
                        </span>
                        <div
                          className={styles.track}
                          role="img"
                          aria-label={`${i === 0 ? 'You' : p.name}: ${(shown.busy[p.id] ?? []).length ? (shown.busy[p.id] ?? []).map((x) => `${x.title}${x.tentative ? ' (tentative)' : ''} ${formatRange(x.start, x.end)}`).join(', ') : 'free'}`}
                        >
                          <span key={shown.day.id} className={styles.blocks}>
                            {(shown.busy[p.id] ?? []).map((x) => (
                              <span key={`${x.start}-${x.title}`} className={styles.block} data-tentative={x.tentative || undefined} title={x.title} style={{ left: pct(Math.max(x.start, win.start)), width: `${((Math.min(x.end, win.end) - Math.max(x.start, win.start)) / span) * 100}%` }} />
                            ))}
                          </span>
                        </div>
                      </div>
                    ))}
                    <div className={styles.column} aria-hidden="true">
                      <span
                        className={styles.slotBox}
                        style={{ width: `${((shown.end - shown.start) / span) * 100}%`, '--x': ((shown.start - win.start) / (shown.end - shown.start)) * 100 } as CSSProperties}
                        data-warn={shown.conflicts.length > 0 || undefined}
                      />
                    </div>
                  </div>
                  <div className={styles.axis} aria-hidden="true">
                    {hours.map((h) => <span key={h} style={{ left: pct(h) }}>{hour(h)}</span>)}
                  </div>
                </div>

                <ul className={styles.slots} aria-label="Suggested times" onMouseLeave={() => setPreview(0)}>
                  {slots.map((s, i) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        ref={(el) => { rows.current[i] = el }}
                        className={styles.slot}
                        data-on={i === preview || undefined}
                        onMouseEnter={() => setPreview(i)}
                        onFocus={() => setPreview(i)}
                        onKeyDown={(e) => slotKey(e, i)}
                        onClick={() => pick(s)}
                      >
                        {i === preview && <motion.span layoutId={`${uid}-hl`} className={styles.hl} transition={reduced ? { duration: 0 } : transitions.layout} />}
                        <span className={styles.slotMain}>
                          <span className={styles.slotTime}><b>{s.day.label}</b> {formatRange(s.start, s.end)}</span>
                          <span className={styles.reason} data-warn={s.conflicts.length > 0 || undefined}>
                            {s.conflicts.length ? <AlertTriangle size={13} aria-hidden="true" /> : <Check size={13} aria-hidden="true" />}
                            <span>{s.reason}</span>
                          </span>
                        </span>
                        {i === 0 && <span className={styles.best}>Best</span>}
                        <ChevronRight size={16} className={styles.go} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className={styles.view} data-on={picked ? true : undefined} aria-hidden={picked ? undefined : true} inert={picked ? undefined : true} onKeyDown={(e) => e.key === 'Escape' && back()}>
            {picked && req && (
              <div className={styles.draft}>
                <label className={styles.titleField}>
                  <span className={styles.fieldLabel}>Title</span>
                  <input className={styles.titleInput} value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                <p className={styles.dTime}><CalendarDays size={14} aria-hidden="true" /> {picked.day.label}, {formatRange(picked.start, picked.end)} {timeZone}</p>
                <div className={styles.dLink}>
                  <Video size={14} aria-hidden="true" />
                  <span className={styles.linkText}>{meetLink}</span>
                  <button type="button" className={styles.copy} aria-label={copied ? 'Link copied' : 'Copy video link'} onClick={copy}>{copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}</button>
                </div>
                <p className={styles.guests}>
                  <span className={styles.stack}>{[organizer, ...req.people].map((p) => <Avatar key={p.id} name={p.name} size={20} />)}</span>
                  <span className={styles.guestText}>You, {guests}</span>
                </p>
                <div className={styles.dActions}>
                  <button type="button" className={styles.back} onClick={back}><ChevronLeft size={14} aria-hidden="true" /> Back</button>
                  <button type="button" className={styles.send} onClick={() => void send()} disabled={sent === 'sending' || sent === 'sent'} data-sent={sent === 'sent' || undefined}>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span key={sent} className={styles.sendLabel} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.instant}>
                        {sent === 'sending' ? <><Loader2 size={14} className={styles.spin} aria-hidden="true" /> Sending</> : sent === 'sent' ? <><Check size={14} aria-hidden="true" /> Sent</> : sent === 'error' ? 'Couldn\u2019t send. Retry' : 'Send invite'}
                      </motion.span>
                    </AnimatePresence>
                  </button>
                </div>
                {sent === 'sent' && !onSend && <p className={styles.note}>Simulated, nothing was sent.</p>}
              </div>
            )}
          </div>
        </div>
      </div>
      <p className={styles.sr} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}

function Chip({ children, i, reduced }: { children: ReactNode; i: number; reduced: boolean }) {
  return (
    <motion.li className={styles.chip} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : { ...transitions.enter, delay: i * 0.04 }}>
      {children}
    </motion.li>
  )
}
