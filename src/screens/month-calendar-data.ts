import { Eye, Film, Flag, Truck, Wrench, type LucideIcon } from 'lucide-react'

/** Sample data and date helpers for the month calendar screen. The archive, its crew and every session are fictional. */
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
  { id: 'bench', name: 'Workshop', color: 'var(--link-accent)', icon: Wrench },
  { id: 'scan', name: 'Capture', color: 'var(--tone-violet)', icon: Film },
  { id: 'screen', name: 'Showings', color: 'var(--tone-rose)', icon: Eye },
  { id: 'courier', name: 'Transport', color: 'var(--tone-amber)', icon: Truck },
  { id: 'closed', name: 'Shutdowns', color: 'var(--success)', icon: Flag },
]

export const samplePeople: CalendarPerson[] = [
  { id: 'ilse-marenko', name: 'Ilse Marenko', email: 'ilse@halden-annex.example' },
  { id: 'tobias-quarrie', name: 'Tobias Quarrie', email: 'tobias@halden-annex.example' },
  { id: 'wen-aldous', name: 'Wen Aldous', email: 'wen@halden-annex.example' },
  { id: 'rafe-ostrander', name: 'Rafe Ostrander', email: 'rafe@halden-annex.example' },
  { id: 'nuala-pike', name: 'Nuala Pike', email: 'nuala@halden-annex.example' },
]

const ev = (id: string, title: string, calendarId: string, start: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, title, calendarId, start, ...extra })
const g = (...ids: string[]) => ids.map((id) => ({ id, status: 'yes' as Rsvp }))
const video = { provider: 'meet' as const, url: 'https://viewing.example/halden-annex' }

export const sampleEvents: CalendarEvent[] = [
  ev('e1', 'Roof repair, annex shut', 'closed', '2027-02-02', { end: '2027-02-03' }),
  ev('e2', 'Dehumidifier service', 'bench', '2027-02-04', { time: '13:00', endTime: '14:30' }),
  ev('e3', 'Shelf walk', 'bench', '2027-02-08', { time: '09:00', endTime: '09:45', attendees: g('tobias-quarrie', 'wen-aldous') }),
  ev('e4', 'Brannock collection', 'courier', '2027-02-10', { end: '2027-02-11', location: 'Brannock quay' }),
  ev('e5', 'Lamp swap', 'scan', '2027-02-11', { time: '10:00', endTime: '11:00' }),
  ev('e6', 'Perforation gauge test', 'bench', '2027-02-12', { time: '15:00', endTime: '16:00', attendees: g('rafe-ostrander') }),
  ev('e7', 'Shelf walk', 'bench', '2027-02-15', { time: '09:00', endTime: '09:45', attendees: g('tobias-quarrie', 'wen-aldous') }),
  ev('e8', 'Solvent tank refit', 'bench', '2027-02-15', { end: '2027-02-17', notes: 'The cleaning bench stays closed until the tank passes its leak test.' }),
  ev('e9', 'Winter shorts scan', 'scan', '2027-02-16', { end: '2027-02-19' }),
  ev('e10', 'Mould kit supplier call', 'bench', '2027-02-16', { time: '14:00', endTime: '14:30', rsvp: 'pending', organizer: 'nuala-pike', attendees: [{ id: 'nuala-pike', status: 'yes' }, { id: 'ilse-marenko', status: 'pending' }], video }),
  ev('e11', 'Sound strip line-up', 'scan', '2027-02-17', { time: '10:30', endTime: '12:00', attendees: g('wen-aldous', 'ilse-marenko') }),
  ev('e12', 'Lunch film club', 'screen', '2027-02-17', { time: '12:30', endTime: '13:30', location: 'Annex tea room' }),
  ev('e13', 'Donor walkthrough', 'screen', '2027-02-17', { time: '15:00', endTime: '16:30', location: 'Cold store lobby', attendees: g('tobias-quarrie', 'ilse-marenko'), video }),
  ev('e14', 'Grant report read', 'bench', '2027-02-18', { time: '11:00', endTime: '12:00', rsvp: 'pending', organizer: 'rafe-ostrander', attendees: [{ id: 'rafe-ostrander', status: 'yes' }, { id: 'ilse-marenko', status: 'pending' }] }),
  ev('e15', 'Reel triage', 'bench', '2027-02-18', { time: '14:00', endTime: '15:30' }),
  ev('e16', 'Vault key handover', 'bench', '2027-02-19', { time: '08:30', endTime: '09:00', rsvp: 'pending', organizer: 'tobias-quarrie', attendees: [{ id: 'tobias-quarrie', status: 'yes' }, { id: 'ilse-marenko', status: 'pending' }] }),
  ev('e17', 'Newsreel premiere', 'screen', '2027-02-19', { time: '19:00', endTime: '21:30', location: 'Corn Exchange' }),
  ev('e18', 'Staff training day', 'closed', '2027-02-22'),
  ev('e19', 'Volunteer induction', 'bench', '2027-02-23', { time: '10:00', endTime: '12:00' }),
  ev('e20', 'Heritage fair stand', 'courier', '2027-02-24', { end: '2027-02-26', location: 'Larkhaven' }),
  ev('e21', 'Print grading', 'scan', '2027-02-25', { time: '13:00', endTime: '15:00', attendees: g('wen-aldous') }),
  ev('e22', 'Inventory freeze', 'closed', '2027-02-28'),
  ev('e23', 'Shelf walk', 'bench', '2027-03-01', { time: '09:00', endTime: '09:45', attendees: g('tobias-quarrie', 'wen-aldous') }),
  ev('e24', 'Splice clinic', 'bench', '2027-03-02', { time: '11:00', endTime: '12:30', rsvp: 'pending', organizer: 'wen-aldous', attendees: [{ id: 'wen-aldous', status: 'yes' }, { id: 'ilse-marenko', status: 'pending' }] }),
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

/** Seven ISO days of the week that holds `iso`, starting on `weekStartsOn`. */
export function weekOf(iso: string, weekStartsOn: 0 | 1): string[] {
  const lead = (weekdayIndex(iso) - weekStartsOn + 7) % 7
  const start = addDays(iso, -lead)
  return Array.from({ length: 7 }, (_, d) => addDays(start, d))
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
