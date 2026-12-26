import { CalendarDays, Flag, Plane, Sparkles, Briefcase, type LucideIcon } from 'lucide-react'

/** Sample data and date helpers for the month calendar screen. All people and events are fictional. */
export type CalendarSource = { id: string; name: string; /** Any CSS color. */ color: string; /** Any lucide icon, drawn in the calendar color. */ icon?: LucideIcon }
export type CalendarPerson = { id: string; name: string; avatar?: string; email?: string }
export type Rsvp = 'yes' | 'maybe' | 'no' | 'pending'
export type CalendarEvent = {
  id: string
  title: string
  calendarId: string
  /** ISO day. */
  start: string
  /** Inclusive ISO end day. */
  end?: string
  /** 24 hour start time, such as 09:30. Missing means all day. */
  time?: string
  endTime?: string
  location?: string
  attendees?: { id: string; status: Rsvp }[]
  organizer?: string
  rsvp?: Rsvp
  video?: { provider: 'zoom' | 'meet'; url: string }
  notes?: string
}

export const sampleCalendars: CalendarSource[] = [
  { id: 'work', name: 'Work', color: 'var(--link-accent)', icon: Briefcase },
  { id: 'launch', name: 'Launch', color: 'var(--link-accent)', icon: Sparkles },
  { id: 'personal', name: 'Personal', color: 'var(--link-accent)', icon: CalendarDays },
  { id: 'travel', name: 'Travel', color: 'var(--link-accent)', icon: Plane },
  { id: 'holidays', name: 'Holidays', color: 'var(--link-accent)', icon: Flag },
]

export const samplePeople: CalendarPerson[] = [
  { id: 'emma-collins', name: 'Emma Collins', email: 'emma@copperline.studio' },
  { id: 'marcus-johnson', name: 'Marcus Johnson', email: 'marcus@copperline.studio' },
  { id: 'sofia-ramirez', name: 'Sofia Ramirez', email: 'sofia@copperline.studio' },
  { id: 'ryan-sullivan', name: 'Ryan Sullivan', email: 'ryan@copperline.studio' },
  { id: 'jordan-reyes', name: 'Jordan Reyes', email: 'jordan@copperline.studio' },
]

const ev = (id: string, title: string, calendarId: string, start: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, title, calendarId, start, ...extra })
const g = (...ids: string[]) => ids.map((id) => ({ id, status: 'yes' as Rsvp }))
const meet = { provider: 'meet' as const, url: 'https://meet.example/copperline' }

export const sampleEvents: CalendarEvent[] = [
  ev('e1', 'Halloween', 'holidays', '2026-10-31'),
  ev('e2', 'Sprint planning', 'work', '2026-11-02', { time: '09:30', endTime: '10:30', attendees: g('marcus-johnson', 'sofia-ramirez'), video: meet }),
  ev('e3', 'Billing review', 'work', '2026-11-03', { time: '11:00', endTime: '12:00', attendees: g('ryan-sullivan') }),
  ev('e4', 'Lumen call', 'work', '2026-11-04', { time: '14:00', endTime: '15:00', video: { provider: 'zoom', url: 'https://zoom.example/lumen' } }),
  ev('e5', 'Pricing freeze', 'launch', '2026-11-05'),
  ev('e6', 'Weekend in Lucerne', 'travel', '2026-11-07', { end: '2026-11-08', location: 'Lucerne, Switzerland' }),
  ev('e7', 'Sprint planning', 'work', '2026-11-09', { time: '09:30', endTime: '10:30', attendees: g('marcus-johnson', 'sofia-ramirez'), video: meet }),
  ev('e8', 'Press kit review', 'work', '2026-11-10', { time: '11:00', endTime: '12:00' }),
  ev('e9', 'Content freeze', 'launch', '2026-11-11'),
  ev('e10', 'Quarterly planning', 'work', '2026-11-12', { end: '2026-11-13', notes: 'Bring last quarter metrics and the draft roadmap.', attendees: g('marcus-johnson', 'sofia-ramirez', 'jordan-reyes') }),
  ev('e11', 'Design crit', 'work', '2026-11-12', { time: '10:00', endTime: '11:00', attendees: g('sofia-ramirez'), video: meet }),
  ev('e12', 'Interviews', 'work', '2026-11-12', { time: '14:00', endTime: '16:00', location: 'Room 3' }),
  ev('e13', 'Investors', 'work', '2026-11-13', { time: '11:00', endTime: '12:00', attendees: g('ryan-sullivan') }),
  ev('e14', 'Launch week', 'launch', '2026-11-16', { end: '2026-11-19' }),
  ev('e15', 'Lumen sync', 'launch', '2026-11-16', { time: '13:00', endTime: '14:00', rsvp: 'pending', organizer: 'marcus-johnson', attendees: [{ id: 'marcus-johnson', status: 'yes' }, { id: 'emma-collins', status: 'pending' }] }),
  ev('e16', 'Launch 3.0', 'launch', '2026-11-17', { time: '08:00', endTime: '09:00', attendees: g('ryan-sullivan', 'jordan-reyes') }),
  ev('e17', 'Hiring panel', 'work', '2026-11-18', { time: '10:00', endTime: '11:00', rsvp: 'pending', organizer: 'sofia-ramirez', attendees: [{ id: 'sofia-ramirez', status: 'yes' }, { id: 'emma-collins', status: 'pending' }] }),
  ev('e18', 'Launch party', 'launch', '2026-11-19', { time: '19:00', endTime: '22:00', location: 'The Foundry' }),
  ev('e19', "Ava's birthday", 'personal', '2026-11-21'),
  ev('e20', 'Config Europe', 'travel', '2026-11-24', { end: '2026-11-26', location: 'Berlin, Germany' }),
  ev('e21', 'Thanksgiving', 'holidays', '2026-11-26'),
  ev('e22', 'Brunch', 'personal', '2026-11-28', { time: '10:30', endTime: '12:00', location: 'Cafe Linden' }),
  ev('e23', 'Sprint planning', 'work', '2026-11-30', { time: '09:30', endTime: '10:30', attendees: g('marcus-johnson', 'sofia-ramirez'), video: meet }),
  ev('e24', 'Offsite prep', 'work', '2026-12-03', { time: '15:00', endTime: '16:00', rsvp: 'pending', organizer: 'jordan-reyes', attendees: [{ id: 'jordan-reyes', status: 'yes' }, { id: 'emma-collins', status: 'pending' }] }),
]

/* Dates are ISO days (YYYY-MM-DD) handled in UTC so results never depend on the viewer's time zone. */
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`)
export const toIso = (d: Date) => d.toISOString().slice(0, 10)
export const addDays = (iso: string, n: number) => toIso(new Date(toDate(iso).getTime() + n * 86400000))
export const diffDays = (a: string, b: string) => Math.round((toDate(a).getTime() - toDate(b).getTime()) / 86400000)
export const monthOf = (iso: string) => iso.slice(0, 7)
export const addMonths = (month: string, n: number) => { const [y, m] = month.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return toIso(d).slice(0, 7) }
export const weekdayIndex = (iso: string) => toDate(iso).getUTCDay()
export const monthLabel = (month: string, locale: string) => toDate(`${month}-01`).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })
export const dayLabel = (iso: string, locale: string, long = false) => toDate(iso).toLocaleDateString(locale, long ? { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' } : { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
export const dayNumber = (iso: string) => Number(iso.slice(8))
export const weekdayName = (index: number, locale: string, long = false) => new Date(Date.UTC(2023, 0, 1 + index)).toLocaleDateString(locale, { weekday: long ? 'long' : 'short', timeZone: 'UTC' })

/** Six weeks of ISO days covering the month, starting on `weekStartsOn`. */
export function monthGrid(month: string, weekStartsOn: 0 | 1): string[][] {
  const first = `${month}-01`
  const lead = (weekdayIndex(first) - weekStartsOn + 7) % 7
  const start = addDays(first, -lead)
  return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)))
}

export const toMinutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
export const fromMinutes = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
/** 09:30 becomes 9:30a, 14:00 becomes 2p. */
export function shortTime(t: string): string {
  const [h, m] = t.split(':').map(Number)
  const suffix = h >= 12 ? 'p' : 'a'
  const hh = h % 12 === 0 ? 12 : h % 12
  return m ? `${hh}:${String(m).padStart(2, '0')}${suffix}` : `${hh}${suffix}`
}
export const endOf = (e: CalendarEvent) => e.end ?? e.start
