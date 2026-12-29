/** Sample company for TeamDirectory. Every name, number and address is made up. */

export type DirectoryStatus = 'available' | 'meeting' | 'focus'

export type DirectoryPerson = {
  id: string
  name: string
  role: string
  team: string
  office: string
  /** The person they report to. Null for the top of the chart. */
  managerId: string | null
  email: string
  phone: string
  /** Start date, written out. */
  started: string
  /** What to ask this person about. */
  about: string
  status?: DirectoryStatus
  /** Set for people who have been invited and have not joined yet. */
  invited?: boolean
}

export type DirectoryOffice = {
  id: string
  name: string
  /** Hours ahead of UTC. */
  offset: number
}

export type TimeOffRequest = {
  id: string
  personId: string
  kind: string
  /** First day, counted from `calendarStart`. */
  from: number
  /** Last day, counted from `calendarStart`. */
  to: number
  note?: string
  state: 'pending' | 'approved' | 'declined'
}

/** The fixed moment the sample data is read at, so server and browser show the same local times: Tue 10 Nov 2026, 13:32 UTC. */
export const directoryNow = { minutes: 13 * 60 + 32, day: 1 }

/** Monday of the first week in the time off calendar (UTC). */
export const calendarStart = Date.UTC(2026, 10, 9)

export const sampleOffices: DirectoryOffice[] = [
  { id: 'london', name: 'London', offset: 0 },
  { id: 'berlin', name: 'Berlin', offset: 1 },
  { id: 'toronto', name: 'Toronto', offset: -5 },
  { id: 'singapore', name: 'Singapore', offset: 8 },
]

const person = (
  id: string, name: string, role: string, team: string, office: string, managerId: string | null, started: string, about: string,
  status: DirectoryStatus = 'available',
): DirectoryPerson => ({
  id, name, role, team, office, managerId, started, about, status,
  email: `${name.split(' ')[0].toLowerCase()}@northline.example`,
  phone: { london: '+44 20 7946 0', berlin: '+49 30 2317 0', toronto: '+1 416 555 0', singapore: '+65 6318 0' }[office] + String(100 + id.length * 37 + name.length).slice(-3),
})

export const samplePeople: DirectoryPerson[] = [
  person('maya', 'Maya Okafor', 'Chief operating officer', 'Leadership', 'london', null, '4 Mar 2019', 'Company priorities, budgets and anything that crosses two teams.'),
  person('daniel', 'Daniel Reyes', 'Engineering manager', 'Engineering', 'berlin', 'maya', '17 Jun 2021', 'Delivery plans, release dates and who can pick up new work.', 'meeting'),
  person('priya', 'Priya Nair', 'Platform engineer', 'Engineering', 'london', 'daniel', '2 Sep 2022', 'Sign in, permissions and the deploy pipeline.', 'focus'),
  person('tomas', 'Tomas Lindqvist', 'Backend engineer', 'Engineering', 'berlin', 'daniel', '11 Jan 2023', 'Billing services, webhooks and the public API.'),
  person('grace', 'Grace Kim', 'Frontend engineer', 'Engineering', 'toronto', 'daniel', '8 May 2023', 'The web app, the component library and page speed.'),
  person('samir', 'Samir Haddad', 'Mobile engineer', 'Engineering', 'berlin', 'daniel', '19 Feb 2024', 'iOS and Android builds, store releases and crash reports.'),
  person('elena', 'Elena Petrova', 'Design lead', 'Design', 'london', 'maya', '6 Apr 2020', 'Product direction, research plans and design reviews.'),
  person('noah', 'Noah Fischer', 'Product designer', 'Design', 'berlin', 'elena', '3 Oct 2022', 'Billing and settings flows, prototypes and usability sessions.'),
  person('aisha', 'Aisha Bello', 'Content designer', 'Design', 'london', 'elena', '15 Jan 2024', 'Interface copy, help articles and tone of voice.'),
  person('marcus', 'Marcus Hale', 'Head of sales', 'Sales', 'toronto', 'maya', '12 Aug 2020', 'Pricing exceptions, large accounts and the sales forecast.'),
  person('lucia', 'Lucia Moreno', 'Account executive', 'Sales', 'toronto', 'marcus', '21 Mar 2022', 'Trials, renewals and procurement questions.'),
  person('kenji', 'Kenji Watanabe', 'Solutions consultant', 'Sales', 'singapore', 'marcus', '5 Jun 2023', 'Technical demos, security reviews and migrations.'),
  person('hannah', 'Hannah Cole', 'Operations lead', 'Operations', 'london', 'maya', '9 Nov 2020', 'Vendors, offices, equipment and company policies.'),
  person('omar', 'Omar Farouk', 'Finance partner', 'Operations', 'berlin', 'hannah', '1 Feb 2022', 'Invoices, expenses and purchase approvals.'),
  person('mei', 'Mei Tan', 'People partner', 'Operations', 'singapore', 'hannah', '18 Jul 2022', 'Hiring, onboarding, leave and reviews.'),
  person('ravi', 'Ravi Shah', 'Support specialist', 'Operations', 'singapore', 'hannah', '24 Apr 2023', 'Open tickets, refunds and customer follow-ups.'),
]

export const sampleRequests: TimeOffRequest[] = [
  { id: 'r1', personId: 'priya', kind: 'Vacation', from: 21, to: 25, note: 'Visiting family. The sign in migration ships the week before.', state: 'pending' },
  { id: 'r2', personId: 'lucia', kind: 'Personal day', from: 4, to: 4, state: 'pending' },
  { id: 'r3', personId: 'omar', kind: 'Vacation', from: 14, to: 18, note: 'Month end close is covered by Hannah.', state: 'pending' },
  { id: 'r4', personId: 'aisha', kind: 'Vacation', from: 0, to: 4, state: 'approved' },
  { id: 'r5', personId: 'ravi', kind: 'Vacation', from: 7, to: 9, state: 'approved' },
  { id: 'r6', personId: 'noah', kind: 'Conference', from: 15, to: 16, state: 'approved' },
  { id: 'r7', personId: 'tomas', kind: 'Vacation', from: 22, to: 24, state: 'approved' },
]

const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
export const dayLabel = (day: number) => dayFormat.format(calendarStart + day * 86_400_000)
export const rangeLabel = (from: number, to: number) => (from === to ? dayLabel(from) : `${dayLabel(from)} to ${dayLabel(to)}`)
export const isWeekend = (day: number) => ((day % 7) + 7) % 7 >= 5
export const workingDays = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((d) => !isWeekend(d)).length

const wrap = (minutes: number) => ((minutes % 1440) + 1440) % 1440
export const clock = (minutes: number) => `${String(Math.floor(wrap(minutes) / 60)).padStart(2, '0')}:${String(Math.round(wrap(minutes)) % 60).padStart(2, '0')}`
export const localMinutes = (office: DirectoryOffice) => wrap(directoryNow.minutes + office.offset * 60)

/** Everyone works nine to six where they are. */
export const workday = { from: 9 * 60, to: 18 * 60 }
export const isWorkingNow = (office: DirectoryOffice) => localMinutes(office) >= workday.from && localMinutes(office) < workday.to

/** A working day written as segments of the viewer's 24 hours. Two when it crosses midnight. */
export function hoursFor(office: DirectoryOffice, viewer: DirectoryOffice): [number, number][] {
  const from = wrap(workday.from + (viewer.offset - office.offset) * 60)
  const to = from + (workday.to - workday.from)
  return to <= 1440 ? [[from, to]] : [[from, 1440], [0, to - 1440]]
}

export function sharedHours(a: [number, number][], b: [number, number][]) {
  return a.flatMap(([af, at]) => b.map(([bf, bt]) => [Math.max(af, bf), Math.min(at, bt)] as [number, number])).filter(([f, t]) => t > f)
}

export type StatusView = { key: 'available' | 'meeting' | 'focus' | 'away' | 'off' | 'invited'; label: string; tone: 'success' | 'warning' | 'info' | 'neutral' }

/** What someone is doing now: leave wins over working hours, which win over what they last set. */
export function statusOf(person: DirectoryPerson, office: DirectoryOffice, requests: TimeOffRequest[]): StatusView {
  if (person.invited) return { key: 'invited', label: 'Invited', tone: 'info' }
  const leave = requests.find((r) => r.personId === person.id && r.state === 'approved' && r.from <= directoryNow.day && r.to >= directoryNow.day)
  if (leave) {
    let back = leave.to + 1
    while (isWeekend(back)) back++
    return { key: 'away', label: `Away until ${dayLabel(back)}`, tone: 'info' }
  }
  if (!isWorkingNow(office)) return { key: 'off', label: 'Off the clock', tone: 'neutral' }
  if (person.status === 'meeting') return { key: 'meeting', label: 'In a meeting', tone: 'warning' }
  if (person.status === 'focus') return { key: 'focus', label: 'Focus time', tone: 'warning' }
  return { key: 'available', label: 'Available', tone: 'success' }
}