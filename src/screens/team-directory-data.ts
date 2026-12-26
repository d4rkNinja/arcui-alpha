/** Sample directory for the fictional studio Saltmarsh. Replace with your own records. */
export type Team = 'Engineering' | 'Design' | 'Go-to-market' | 'Operations'
export type Office = 'Zürich' | 'London' | 'New York' | 'Remote'
export type Presence = 'available' | 'busy' | 'out'

export interface DirectoryPerson {
  /** Stable id, also the avatar seed. */
  id: string
  /** Full name. */
  name: string
  /** Job title. */
  role: string
  /** Department. */
  team: Team
  /** Office the person belongs to. */
  office: Office
  /** City shown on the card when it differs from the office. */
  city?: string
  /** Offset from UTC in hours. */
  offset: number
  /** Local start of the working day, in hours. */
  start: number
  /** Local end of the working day, in hours. */
  end: number
  /** Id of the manager, or null for the top of the chart. */
  manager: string | null
  /** Availability. */
  presence: Presence
  /** Text after the presence word, such as 15:00 or Nov 16. */
  until?: string
  /** Work email. */
  email: string
  /** Short bio. */
  bio: string
  /** Skills. */
  skills: string[]
}

export interface TimeOffRequest {
  /** Stable id. */
  id: string
  /** Who is asking. */
  personId: string
  /** Dates asked for. */
  dates: string
  /** Working days. */
  days: number
  /** Decision state. */
  status: 'pending' | 'approved' | 'declined'
}

/** The clock is fixed so the first render is the same on server and client: Thursday 12 November 2026, 13:32 UTC. */
export const directoryNow = { hour: 13, minute: 32 }

const person = (
  id: string, name: string, role: string, team: Team, office: Office, offset: number, manager: string | null,
  presence: Presence, extra: Partial<DirectoryPerson> = {},
): DirectoryPerson => ({
  id, name, role, team, office, offset, start: 9, end: 17, manager, presence,
  email: `${id.split('-')[0]}@saltmarsh.co`,
  bio: `${name.split(' ')[0]} works on ${team.toLowerCase()} at Saltmarsh.`,
  skills: [],
  ...extra,
})

export const directoryPeople: DirectoryPerson[] = [
  person('nathan-cole', 'Nathan Cole', 'Engineering manager', 'Engineering', 'Zürich', 1, 'diane-foster', 'busy', { until: '15:00', skills: ['Planning', 'Architecture', 'Mentoring'] }),
  person('daniel-kim', 'Daniel Kim', 'Backend engineer', 'Engineering', 'Zürich', 1, 'nathan-cole', 'available', { skills: ['Go', 'Postgres', 'Queues'] }),
  person('marcus-johnson', 'Marcus Johnson', 'Frontend engineer', 'Engineering', 'London', 0, 'nathan-cole', 'available', { skills: ['React', 'Motion', 'Accessibility'] }),
  person('mateo-alvarez', 'Mateo Alvarez', 'Mobile engineer', 'Engineering', 'Remote', 0, 'nathan-cole', 'available', { city: 'Lisbon', skills: ['Swift', 'Kotlin'] }),
  person('olivia-bennett', 'Olivia Bennett', 'Platform engineer', 'Engineering', 'London', 0, 'nathan-cole', 'out', { until: 'Nov 16', skills: ['Kubernetes', 'Terraform'] }),
  person('jasmine-brooks', 'Jasmine Brooks', 'Design lead', 'Design', 'London', 0, 'diane-foster', 'available', { skills: ['Systems', 'Prototyping', 'Research'] }),
  person('sofia-ramirez', 'Sofia Ramirez', 'Product designer', 'Design', 'New York', -5, 'jasmine-brooks', 'available', { start: 8, end: 16, skills: ['Figma', 'Illustration'] }),
  person('ryan-sullivan', 'Ryan Sullivan', 'Head of go-to-market', 'Go-to-market', 'New York', -5, 'diane-foster', 'busy', { until: '16:00', start: 8, end: 16 }),
  person('hannah-walsh', 'Hannah Walsh', 'Account executive', 'Go-to-market', 'New York', -5, 'ryan-sullivan', 'available', { start: 8, end: 16 }),
  person('chloe-nguyen', 'Chloe Nguyen', 'Marketing manager', 'Go-to-market', 'London', 0, 'ryan-sullivan', 'available'),
  person('ava-mitchell', 'Ava Mitchell', 'Customer success', 'Go-to-market', 'Remote', 0, 'ryan-sullivan', 'out', { until: 'Nov 20', city: 'Dublin' }),
  person('diane-foster', 'Diane Foster', 'Operations lead', 'Operations', 'London', 0, null, 'available', { email: 'diane@saltmarsh.co' }),
  person('jordan-reyes', 'Jordan Reyes', 'Finance manager', 'Operations', 'London', 0, 'diane-foster', 'available'),
  person('tyler-hayes', 'Tyler Hayes', 'People partner', 'Operations', 'Zürich', 1, 'jordan-reyes', 'available'),
  person('andre-williams', 'Andre Williams', 'Office coordinator', 'Operations', 'New York', -5, 'jordan-reyes', 'busy', { until: '14:30', start: 8, end: 16 }),
  person('emma-collins', 'Emma Collins', 'Legal counsel', 'Operations', 'London', 0, 'jordan-reyes', 'available'),
]

export const directoryTimeOff: TimeOffRequest[] = [
  { id: 'to-1', personId: 'marcus-johnson', dates: 'Nov 23 to Nov 27', days: 5, status: 'pending' },
  { id: 'to-2', personId: 'sofia-ramirez', dates: 'Dec 21 to Dec 31', days: 7, status: 'pending' },
  { id: 'to-3', personId: 'olivia-bennett', dates: 'Nov 12 to Nov 16', days: 3, status: 'approved' },
]

export const departments: Team[] = ['Engineering', 'Design', 'Go-to-market', 'Operations']
export const offices: Office[] = ['Zürich', 'London', 'New York', 'Remote']
export const officeOffset: Record<Office, number> = { 'Zürich': 1, London: 0, 'New York': -5, Remote: 0 }

/** Local time at an offset from UTC as HH:MM. */
export function clock(offset: number): string {
  const total = (((directoryNow.hour + offset) * 60 + directoryNow.minute) % 1440 + 1440) % 1440
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** Hours of the working day two people share, measured in UTC. */
export function overlapHours(a: DirectoryPerson, b: DirectoryPerson): number {
  const from = Math.max(a.start - a.offset, b.start - b.offset)
  const to = Math.min(a.end - a.offset, b.end - b.offset)
  return Math.max(0, to - from)
}
