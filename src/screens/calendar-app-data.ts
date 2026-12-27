/** Sample data and date helpers for the calendar app. Dates are plain `YYYY-MM-DD` keys, computed in UTC so they never shift. */
export interface CalendarInfo { id: string; name: string; account: 'work' | 'home' }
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

export const ACCOUNT_EMAIL = 'ottoline@wickerloft.example'
export const CALENDARS: CalendarInfo[] = [
  { id: 'bench', name: 'Workbench', account: 'work' },
  { id: 'rehearsal', name: 'Rehearsals', account: 'work' },
  { id: 'sewing', name: 'Sewing room', account: 'work' },
  { id: 'closures', name: 'Loft closures', account: 'work' },
  { id: 'home', name: 'Home', account: 'home' },
  { id: 'touring', name: 'Touring', account: 'home' },
]

const h = (hours: number, minutes = 0) => hours * 60 + minutes
const ev = (id: string, title: string, date: string, start: number, end: number, calendar: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, title, date, start, end, calendar, ...extra })

export const SAMPLE_EVENTS: CalendarEvent[] = [
  ev('fair-setup', 'Puppet fair stall build', '2026-11-12', 0, 0, 'bench', { allDay: true, endDate: '2026-11-13' }),
  ev('carving', 'Carving session', '2026-11-09', h(9, 30), h(11, 30), 'bench'),
  ev('lunch', 'Lunch with Hester', '2026-11-09', h(12), h(13), 'home'),
  ev('fitting', 'Costume fitting', '2026-11-09', h(15, 30), h(16, 15), 'sewing'),
  ev('readthrough', 'Script read-through', '2026-11-10', h(10), h(11, 30), 'rehearsal'),
  ev('varnish', 'Varnish and glue check', '2026-11-10', h(12), h(13), 'sewing', { tentative: true }),
  ev('felt', 'Felt supplier call', '2026-11-10', h(14, 30), h(15, 30), 'bench'),
  ev('cello', 'Cello lesson', '2026-11-10', h(17), h(17, 45), 'home'),
  ev('huddle', 'Bench huddle', '2026-11-11', h(9, 30), h(10, 30), 'rehearsal', { repeat: 'weekly' }),
  ev('van-out', 'Van to the coast', '2026-11-11', h(12, 30), h(18, 5), 'touring', { location: 'Harbour depot, bay 4' }),
  ev('marionettes', 'Marionette stringing', '2026-11-12', h(9, 30), h(12), 'bench', { location: 'Loft stage', people: ['Marguerite Solano', 'Dov Eberhardt', 'Nuala Fairweather', 'Caspian Lowe'] }),
  ev('open-rehearsal', 'Open rehearsal', '2026-11-12', h(13), h(16, 30), 'rehearsal', { location: 'Loft stage', people: ['Winnie Aldous', 'Fenwick Dray', 'Idris Montclair'] }),
  ev('stock', 'Stock count', '2026-11-13', h(9), h(10), 'bench', { repeat: 'weekly' }),
  ev('backdrop', 'Backdrop paint swap', '2026-11-13', h(11, 30), h(12, 30), 'rehearsal', { tentative: true }),
  ev('van-back', 'Van back to the loft', '2026-11-13', h(14), h(19, 30), 'touring', { location: 'Coast pier, gate 2' }),
  ev('flea', 'Flea market stall', '2026-11-14', h(9, 30), h(11), 'home'),
  ev('brunch', 'Brunch with the troupe', '2026-11-15', h(11), h(12, 30), 'home'),
]

export const TEAMMATES: Teammate[] = [
  { name: 'Yusra Bellamy', busy: [{ date: '2026-11-10', start: h(9), end: h(10, 30) }, { date: '2026-11-12', start: h(14), end: h(15) }] },
  { name: 'Hollis Granger', busy: [{ date: '2026-11-09', start: h(13), end: h(15) }, { date: '2026-11-11', start: h(10), end: h(11) }] },
  { name: 'Petra Kowalczyk', busy: [{ date: '2026-11-10', start: h(15), end: h(17) }, { date: '2026-11-13', start: h(10), end: h(12) }] },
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
/** `9:30 to 11:30 AM`, or both meridiems when the range crosses noon. */
export function timeRange(start: number, end: number) {
  const same = start < 720 === end <= 720 || (start >= 720 && end >= 720)
  return same ? `${clockLabel(start)} to ${clockLabel(end, true)}` : `${clockLabel(start, true)} to ${clockLabel(end, true)}`
}

/** Events that fall on a day, including weekly repeats. */
export function eventsOn(events: CalendarEvent[], key: string): CalendarEvent[] {
  return events.filter((e) => {
    if (e.allDay) return false
    if (e.date === key) return true
    return e.repeat === 'weekly' && key > e.date && weekdayOf(key) === weekdayOf(e.date)
  })
}
