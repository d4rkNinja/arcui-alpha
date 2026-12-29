import { seeded } from '../../utilities/cx'

export type DayLevel = 'up' | 'degraded' | 'down'
export type ServiceId = 'api' | 'dashboard' | 'webhooks' | 'auth'

export interface StatusService {
  id: ServiceId
  name: string
  /** Typical 95th and 50th percentile response times in milliseconds, used to draw the sample chart. */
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

/** Sample services. */
export const SERVICES: StatusService[] = [
  { id: 'api', name: 'API', p95: 230, p50: 92 },
  { id: 'dashboard', name: 'Dashboard', p95: 310, p50: 140 },
  { id: 'webhooks', name: 'Webhooks', p95: 390, p50: 170 },
  { id: 'auth', name: 'Sign-in', p95: 160, p50: 64 },
]

/** Sample incidents, newest first. Replace with your own. */
export const INCIDENTS: StatusIncident[] = [
  { id: 'i6', title: 'Some API requests returned 500 errors', day: 83, minutes: 14, level: 'down', services: ['api'], updates: [{ label: 'Resolved', time: '07:58', text: 'The release was rolled back and error rates are back to normal.' }, { label: 'Identified', time: '07:49', text: 'A release at 07:41 shipped a query without an index.' }, { label: 'Investigating', time: '07:44', text: 'About 3% of requests are failing.' }] },
  { id: 'i5', title: 'Reports took longer than usual to load', day: 68, minutes: 95, level: 'degraded', services: ['dashboard'], updates: [{ label: 'Resolved', time: '15:20', text: 'The reporting replica caught up and pages load normally.' }, { label: 'Investigating', time: '13:45', text: 'Large reports may take up to a minute. Data is not affected.' }] },
  { id: 'i4', title: 'Webhook delivery queue backed up', day: 54, minutes: 41, level: 'down', services: ['webhooks'], updates: [{ label: 'Resolved', time: '11:06', text: 'Every queued event has been delivered. None were lost.' }, { label: 'Identified', time: '10:52', text: 'One worker pool stopped taking jobs after a config change.' }, { label: 'Investigating', time: '10:25', text: 'Deliveries are delayed by several minutes.' }] },
  { id: 'i3', title: 'Single sign-on rejected valid sessions', day: 37, minutes: 26, level: 'degraded', services: ['auth'], updates: [{ label: 'Resolved', time: '09:30', text: 'The signing certificate was reloaded.' }, { label: 'Investigating', time: '09:04', text: 'Some people need to sign in twice. Password sign-in works.' }] },
  { id: 'i2', title: 'Slow responses after a database failover', day: 19, minutes: 58, level: 'degraded', services: ['api', 'webhooks'], updates: [{ label: 'Resolved', time: '18:02', text: 'Caches are warm and latency is back within target.' }, { label: 'Investigating', time: '17:04', text: 'Response times are higher than usual.' }] },
]

export const dayLabel = (day: number) =>
  new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(START + day * 86400000))

/** Response time samples every 30 minutes for the last 24 hours, newest last. */
export const POINTS = 48
export function latency(service: StatusService, seed: number) {
  const rand = seeded(seed)
  return Array.from({ length: POINTS }, (_, i) => {
    const wave = Math.sin((i / POINTS) * Math.PI * 2 - 0.4)
    return {
      p95: Math.round(service.p95 * (1 + 0.18 * wave) + (rand() - 0.5) * service.p95 * 0.16),
      p50: Math.round(service.p50 * (1 + 0.12 * wave) + (rand() - 0.5) * service.p50 * 0.1),
    }
  })
}

/** Time of a sample, counted back from 16:30 UTC. */
export function sampleTime(i: number) {
  const minutes = (((16 * 60 + 30 - (POINTS - 1 - i) * 30) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
