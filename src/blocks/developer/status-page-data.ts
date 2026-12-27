import { seeded } from '../../utilities/cx'

export type DayLevel = 'up' | 'degraded' | 'down'
export type ServiceId = 'api' | 'dashboard' | 'webhooks' | 'auth'

export interface StatusService {
  id: ServiceId
  name: string
  /** Slowest one in twenty and typical waits, in seconds, for the sample waiting time chart. The fields keep the names p95 and p50. */
  p95: number
  p50: number
}

export interface IncidentUpdate {
  label: string
  time: string
  text: string
}

export interface StatusIncident {
  id: string
  title: string
  /** Days after the first day of the 90 day window. */
  day: number
  minutes: number
  level: Exclude<DayLevel, 'up'>
  services: ServiceId[]
  updates: IncidentUpdate[]
}

export const DAYS = 90
/** First day of the window. Dates are fixed so the first render is deterministic. */
export const START = Date.UTC(2026, 6, 14)
export const MINUTES_PER_DAY = 1440
/** Days in one column of the calendar grid. */
export const WEEK = 7

/** The four things a hirer waits on at the Kingfisher Wharf yard. The ids stay the same so saved choices keep working. */
export const SERVICES: StatusService[] = [
  { id: 'api', name: 'Berth bookings', p95: 180, p50: 72 },
  { id: 'dashboard', name: 'Fuel and gas dock', p95: 260, p50: 120 },
  { id: 'webhooks', name: 'Swing bridge', p95: 330, p50: 150 },
  { id: 'auth', name: 'Gate fobs', p95: 95, p50: 38 },
]

/** Sample incidents. Replace with your own yard log. */
export const INCIDENTS: StatusIncident[] = [
  { id: 'i6', title: 'Booking page showed full berths as free', day: 87, minutes: 14, level: 'down', services: ['api'], updates: [{ label: 'Resolved', time: '07:58', text: 'The berth sheet was reloaded and the page matches the pontoon again.' }, { label: 'Found the cause', time: '07:49', text: 'A night shift edit was not saved to the shared sheet.' }, { label: 'Looking into it', time: '07:44', text: 'Two crews arrived to berths that were already taken.' }] },
  { id: 'i5', title: 'Gas bottle swaps were slow', day: 73, minutes: 95, level: 'degraded', services: ['dashboard'], updates: [{ label: 'Resolved', time: '15:20', text: 'The trolley wheel was replaced and swaps are back to normal.' }, { label: 'Looking into it', time: '13:45', text: 'Bottles are being carried by hand from the store. Expect a longer queue.' }] },
  { id: 'i4', title: 'Swing bridge stuck half open', day: 61, minutes: 41, level: 'down', services: ['webhooks'], updates: [{ label: 'Resolved', time: '11:06', text: 'The hinge was freed and the bridge is closing fully again.' }, { label: 'Found the cause', time: '10:52', text: 'A drift log was wedged under the north arm.' }, { label: 'Looking into it', time: '10:25', text: 'The bridge will not close. Foot traffic is sent around by the lane.' }] },
  { id: 'i3', title: 'Gate fobs rejected after the clocks changed', day: 44, minutes: 26, level: 'degraded', services: ['auth'], updates: [{ label: 'Resolved', time: '09:30', text: 'The gate clock was set again and all fobs work.' }, { label: 'Looking into it', time: '09:04', text: 'Fobs are refused on the first try. The office is letting people in by hand.' }] },
  { id: 'i2', title: 'Long queue at the dock and the bridge', day: 29, minutes: 58, level: 'degraded', services: ['dashboard', 'webhooks'], updates: [{ label: 'Resolved', time: '18:02', text: 'A second attendant came on and the queue is back within the limit.' }, { label: 'Looking into it', time: '17:04', text: 'Boats are waiting longer than the limit at both points.' }] },
  { id: 'i1', title: 'Fob reader offline at the east gate', day: 9, minutes: 33, level: 'down', services: ['auth'], updates: [{ label: 'Resolved', time: '12:40', text: 'The reader cable was reseated and the east gate works.' }, { label: 'Looking into it', time: '12:07', text: 'The east gate reader is dark. Use the west gate meanwhile.' }] },
]

export const dayLabel = (day: number) =>
  new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(START + day * 86400000))

/** Waiting time samples every 30 minutes for the last 24 hours, newest last. */
export const POINTS = 48
export function latency(service: StatusService, seed: number) {
  const rand = seeded(seed)
  const out = Array.from({ length: POINTS }, (_, i) => {
    const wave = Math.sin((i / POINTS) * Math.PI * 2 - 0.4)
    return {
      p95: Math.round(service.p95 * (1 + 0.2 * wave) + (rand() - 0.5) * service.p95 * 0.16),
      p50: Math.round(service.p50 * (1 + 0.14 * wave) + (rand() - 0.5) * service.p50 * 0.1),
    }
  })
  if (service.id === 'api') out[POINTS - 1] = { p95: 171, p50: 66 }
  return out
}

/** Local time of a sample, counted back from 16:45. */
export function sampleTime(i: number) {
  const minutes = (((16 * 60 + 45 - (POINTS - 1 - i) * 30) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
