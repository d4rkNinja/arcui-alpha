/** Sample crew for the fictional installer Lumenfield. Replace with your own records. */
export type Team = 'Rail crew' | 'Wiring crew' | 'Site visits' | 'Dispatch'
export type Office = 'Harbour yard' | 'Ridgeway yard' | 'Millbrook yard' | 'On the road'
export type Presence = 'available' | 'busy' | 'out'

export interface DirectoryPerson {
  /** Stable id, also the avatar seed. */
  id: string
  /** Full name. */
  name: string
  /** Job title. */
  role: string
  /** Team the person works in. */
  team: Team
  /** Yard the person reports to. */
  office: Office
  /** Town shown on the entry when it differs from the yard. */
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
  presence: Presence, bio: string, extra: Partial<DirectoryPerson> = {},
): DirectoryPerson => ({
  id, name, role, team, office, offset, start: 7, end: 15, manager, presence, bio,
  email: `${id.split('-')[0]}@lumenfield.example`,
  skills: [],
  ...extra,
})

export const directoryPeople: DirectoryPerson[] = [
  person('wren-castellanos', 'Wren Castellanos', 'Rail crew lead', 'Rail crew', 'Harbour yard', 1, 'halvard-ketteridge', 'busy', 'Chooses the order of roofs each morning, based on wind and the pallet drop.', { until: '15:00', skills: ['Roof planning', 'Wind limits', 'Coaching'] }),
  person('tobias-ekwueme', 'Tobias Ekwueme', 'Rail fitter', 'Rail crew', 'Millbrook yard', 2, 'wren-castellanos', 'available', 'Sets hooks and rails on tile and slate.', { skills: ['Tile roofs', 'Rail layout', 'Flashing'] }),
  person('saoirse-lindahl', 'Saoirse Lindahl', 'Rail fitter', 'Rail crew', 'Ridgeway yard', 0, 'wren-castellanos', 'available', 'Specialises in ballasted mounts on flat roofs.', { skills: ['Flat roofs', 'Ballast plans'] }),
  person('dmitri-falk', 'Dmitri Falk', 'Scaffold hand', 'Rail crew', 'On the road', 0, 'wren-castellanos', 'out', 'Puts up and signs off access scaffolds.', { until: 'Nov 16', city: 'Wexley', skills: ['Scaffold', 'Access plans'] }),
  person('inez-barrowman', 'Inez Barrowman', 'Wiring crew lead', 'Wiring crew', 'Ridgeway yard', 0, 'halvard-ketteridge', 'available', 'Reads every string test before an array is allowed to go live.', { skills: ['Commissioning', 'Grid rules', 'Coaching'] }),
  person('kofi-lambert', 'Kofi Lambert', 'Inverter fitter', 'Wiring crew', 'Harbour yard', 1, 'inez-barrowman', 'available', 'Mounts inverters and sets up the monitoring.', { skills: ['Inverters', 'Monitoring', 'Fault finding'] }),
  person('hana-vukovic', 'Hana Vukovic', 'Test engineer', 'Wiring crew', 'Millbrook yard', 2, 'inez-barrowman', 'busy', 'Runs the final tests and files the grid connection forms.', { until: '16:00', start: 8, end: 16, skills: ['Testing', 'Forms'] }),
  person('ruaridh-penn', 'Ruaridh Penn', 'Battery fitter', 'Wiring crew', 'Ridgeway yard', 0, 'inez-barrowman', 'available', 'Installs home batteries and backup circuits.', { skills: ['Batteries', 'Backup circuits'] }),
  person('cosima-ashdown', 'Cosima Ashdown', 'Site visits lead', 'Site visits', 'Harbour yard', 1, 'halvard-ketteridge', 'available', 'Decides how many panels a roof can honestly carry.', { skills: ['Roof surveys', 'Layout', 'Quotes'] }),
  person('emeka-thorsen', 'Emeka Thorsen', 'Roof surveyor', 'Site visits', 'On the road', 0, 'cosima-ashdown', 'out', 'Measures roofs from a drone and then on foot.', { until: 'Nov 20', city: 'Penrith Vale', skills: ['Drone survey', 'Measuring'] }),
  person('lucia-marchetti', 'Lucia Marchetti', 'Shade modeller', 'Site visits', 'Ridgeway yard', 0, 'cosima-ashdown', 'available', 'Builds a year of shade for every quote.', { skills: ['Shade models', 'Yield reports'] }),
  person('halvard-ketteridge', 'Halvard Ketteridge', 'Operations lead', 'Dispatch', 'Harbour yard', 1, null, 'available', 'Looks after the crews, the yards and the calendar.', { email: 'halvard@lumenfield.example' }),
  person('yasmin-oduya', 'Yasmin Oduya', 'Dispatch manager', 'Dispatch', 'Harbour yard', 1, 'halvard-ketteridge', 'available', 'Fits crews, scaffolds and deliveries into one calendar.', { skills: ['Calendars', 'Logistics'] }),
  person('bram-nakamura', 'Bram Nakamura', 'Permit clerk', 'Dispatch', 'Millbrook yard', 2, 'yasmin-oduya', 'busy', 'Files council and grid permits for each job.', { until: '14:30', start: 8, end: 16 }),
  person('tilda-wexcombe', 'Tilda Wexcombe', 'Homeowner liaison', 'Dispatch', 'Ridgeway yard', 0, 'yasmin-oduya', 'available', 'First call for homeowners before, during and after an install.'),
  person('gus-pelletier', 'Gus Pelletier', 'Yard stock keeper', 'Dispatch', 'Harbour yard', 1, 'yasmin-oduya', 'available', 'Counts panels, rails and cable drums at the yard.'),
  person('amara-sundqvist', 'Amara Sundqvist', 'Rail fitter', 'Rail crew', 'Harbour yard', 1, 'wren-castellanos', 'available', 'Newest on the rail crew and quick with a torque wrench.', { skills: ['Rail layout', 'Torque checks'] }),
  person('lev-adebayo', 'Lev Adebayo', 'Cable puller', 'Wiring crew', 'Millbrook yard', 2, 'inez-barrowman', 'busy', 'Runs DC cable through lofts and conduits.', { until: '15:30', skills: ['Cable runs', 'Conduit'] }),
]

export const directoryTimeOff: TimeOffRequest[] = [
  { id: 'to-1', personId: 'saoirse-lindahl', dates: 'Nov 23 to Nov 27', days: 5, status: 'pending' },
  { id: 'to-2', personId: 'lucia-marchetti', dates: 'Dec 21 to Dec 31', days: 7, status: 'pending' },
  { id: 'to-3', personId: 'dmitri-falk', dates: 'Nov 12 to Nov 16', days: 3, status: 'approved' },
]

export const departments: Team[] = ['Rail crew', 'Wiring crew', 'Site visits', 'Dispatch']
export const offices: Office[] = ['Harbour yard', 'Ridgeway yard', 'Millbrook yard', 'On the road']
export const officeOffset: Record<Office, number> = { 'Harbour yard': 1, 'Ridgeway yard': 0, 'Millbrook yard': 2, 'On the road': 0 }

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
