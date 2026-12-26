/** Sample data and date helpers for the calendar app. Dates are plain `YYYY-MM-DD` keys, computed in UTC so they never shift. */
export interface CalendarInfo { id: string; name: string; account: 'work' | 'icloud' }
export interface CalendarEvent {
  id: string
  title: string
  /** First day, `YYYY-MM-DD`. */
  date: string
  /** Minutes after midnight. Ignored for all-day events. */
  start: number
  end: number
  calendar: string
  /** Last day of an all-day event, `YYYY-MM-DD`. */
  endDate?: string
  allDay?: boolean
  location?: string
  /** Attendee names, shown as avatars. */
  people?: string[]
  tentative?: boolean
  repeat?: 'weekly'
}
export interface Teammate { name: string; busy: Array<{ date: string; start: number; end: number }> }

export const ACCOUNT_EMAIL = 'emma@northwind.studio'
export const CALENDARS: CalendarInfo[] = [
  { id: 'northwind', name: 'Northwind', account: 'work' },
  { id: 'team', name: 'Team meetings', account: 'work' },
  { id: 'focus', name: 'Focus time', account: 'work' },
  { id: 'holidays', name: 'US holidays', account: 'work' },
  { id: 'personal', name: 'Personal', account: 'icloud' },
  { id: 'travel', name: 'Travel', account: 'icloud' },
]

const h = (hours: number, minutes = 0) => hours * 60 + minutes
const ev = (id: string, title: string, date: string, start: number, end: number, calendar: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, title, date, start, end, calendar, ...extra })

export const SAMPLE_EVENTS: CalendarEvent[] = [
  ev('leadership', 'Leadership offsite', '2026-11-12', 0, 0, 'northwind', { allDay: true, endDate: '2026-11-13' }),
  ev('q1', 'Q1 planning', '2026-11-09', h(9, 30), h(11, 30), 'northwind'),
  ev('lunch', 'Lunch with Sofia', '2026-11-09', h(12), h(13), 'personal'),
  ev('debrief', 'Hiring debrief', '2026-11-09', h(15, 30), h(16, 15), 'team'),
  ev('design', 'Design review', '2026-11-10', h(10), h(11, 30), 'team'),
  ev('portfolio', 'Portfolio review', '2026-11-10', h(12), h(13), 'team', { tentative: true }),
  ev('stripe', 'Stripe call', '2026-11-10', h(14, 30), h(15, 30), 'northwind'),
  ev('dentist', 'Dentist', '2026-11-10', h(17), h(17, 45), 'personal'),
  ev('sprint', 'Sprint planning', '2026-11-11', h(9, 30), h(10, 30), 'team', { repeat: 'weekly' }),
  ev('flight-ny', 'Flight to New York', '2026-11-11', h(12, 30), h(18, 5), 'travel', { location: 'SFO · Gate F12' }),
  ev('strategy', 'Strategy session', '2026-11-12', h(9, 30), h(12), 'northwind', { location: 'Brooklyn Navy Yard', people: ['Marcus Johnson', 'Jasmine Brooks', 'Olivia Bennett', 'Sofia Ramirez'] }),
  ev('workshop', 'Team workshop', '2026-11-12', h(13), h(16, 30), 'team', { location: 'Brooklyn Navy Yard', people: ['Ryan Sullivan', 'Hannah Walsh', 'Chloe Nguyen'] }),
  ev('metrics', 'Metrics review', '2026-11-13', h(9), h(10), 'northwind', { repeat: 'weekly' }),
  ev('github', 'GitHub sync', '2026-11-13', h(11, 30), h(12, 30), 'team', { tentative: true }),
  ev('flight-sf', 'Flight to SF', '2026-11-13', h(14), h(19, 30), 'travel', { location: 'JFK · Terminal 7' }),
  ev('market', 'Farmers market', '2026-11-14', h(9, 30), h(11), 'personal'),
  ev('brunch', 'Brunch', '2026-11-15', h(11), h(12, 30), 'personal'),
]

export const TEAMMATES: Teammate[] = [
  { name: 'Sofia Ramirez', busy: [{ date: '2026-11-10', start: h(9), end: h(10, 30) }, { date: '2026-11-12', start: h(14), end: h(15) }] },
  { name: 'Daniel Kim', busy: [{ date: '2026-11-09', start: h(13), end: h(15) }, { date: '2026-11-11', start: h(10), end: h(11) }] },
  { name: 'Jordan Reyes', busy: [{ date: '2026-11-10', start: h(15), end: h(17) }, { date: '2026-11-13', start: h(10), end: h(12) }] },
]

const DAY = 86_400_000
const pad = (n: number) => String(n).padStart(2, '0')
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export const parseKey = (key: string) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) }
export const toKey = (time: number) => { const d = new Date(time); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` }
export const addDays = (key: string, n: number) => toKey(parseKey(key) + n * DAY)
export const diffDays = (a: string, b: string) => Math.round((parseKey(b) - parseKey(a)) / DAY)
/** Monday is 0. */
export const weekdayOf = (key: string) => (new Date(parseKey(key)).getUTCDay() + 6) % 7
export const startOfWeek = (key: string) => addDays(key, -weekdayOf(key))
export const dayOfMonth = (key: string) => Number(key.slice(8))
export const monthOf = (key: string) => Number(key.slice(5, 7)) - 1
export const yearOf = (key: string) => Number(key.slice(0, 4))
export const isoWeek = (key: string) => {
  const t = parseKey(key)
  const thursday = t + (3 - weekdayOf(key)) * DAY
  const year = new Date(thursday).getUTCFullYear()
  return Math.floor((thursday - Date.UTC(year, 0, 1)) / DAY / 7) + 1
}
const short = (key: string) => `${MONTHS[monthOf(key)].slice(0, 3)} ${dayOfMonth(key)}`
/** `Nov 9 to 15, 2026`, or both months when the range crosses one. */
export function rangeTitle(first: string, last: string) {
  if (first === last) return `${WEEKDAYS[weekdayOf(first)]}, ${short(first)}, ${yearOf(first)}`
  if (yearOf(first) !== yearOf(last)) return `${short(first)}, ${yearOf(first)} to ${short(last)}, ${yearOf(last)}`
  return monthOf(first) === monthOf(last) ? `${short(first)} to ${dayOfMonth(last)}, ${yearOf(last)}` : `${short(first)} to ${short(last)}, ${yearOf(last)}`
}

/** `9:30`, `12 PM` and so on. Pass `meridiem` to append AM or PM. */
export function clockLabel(minutes: number, meridiem = false) {
  const hh = Math.floor(minutes / 60) % 24
  const mm = minutes % 60
  const hour = hh % 12 === 0 ? 12 : hh % 12
  return `${hour}${mm ? `:${pad(mm)}` : ''}${meridiem ? (hh < 12 ? ' AM' : ' PM') : ''}`
}
/** `9:30 – 11:30 AM`, or both meridiems when the range crosses noon. */
export function timeRange(start: number, end: number) {
  const same = start < 720 === end <= 720 || (start >= 720 && end >= 720)
  return same ? `${clockLabel(start)} – ${clockLabel(end, true)}` : `${clockLabel(start, true)} – ${clockLabel(end, true)}`
}

/** Events that fall on a day, including weekly repeats. */
export function eventsOn(events: CalendarEvent[], key: string): CalendarEvent[] {
  return events.filter((e) => {
    if (e.allDay) return false
    if (e.date === key) return true
    return e.repeat === 'weekly' && key > e.date && weekdayOf(key) === weekdayOf(e.date)
  })
}
