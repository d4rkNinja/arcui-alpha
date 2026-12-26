import { seeded } from '../../utilities/cx'

export type DayLevel = 'up' | 'degraded' | 'down'
export type ServiceId = 'api' | 'dashboard' | 'webhooks' | 'auth'

export interface StatusService {
  id: ServiceId
  name: string
  /** p95 and p50 baselines in milliseconds for the sample latency chart. */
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
export const START = Date.UTC(2026, 5, 25)
export const MINUTES_PER_DAY = 1440

export const SERVICES: StatusService[] = [
  { id: 'api', name: 'API', p95: 210, p50: 84 },
  { id: 'dashboard', name: 'Dashboard', p95: 310, p50: 130 },
  { id: 'webhooks', name: 'Webhooks', p95: 350, p50: 160 },
  { id: 'auth', name: 'Auth', p95: 140, p50: 55 },
]

/** Sample incidents. Replace with your monitoring feed. */
export const INCIDENTS: StatusIncident[] = [
  { id: 'i5', title: 'Elevated error rates on the API', day: 84, minutes: 23, level: 'down', services: ['api'], updates: [{ label: 'Resolved', time: '10:41 UTC', text: 'Error rates are back to normal after a bad deploy was rolled back.' }, { label: 'Identified', time: '10:29 UTC', text: 'A change to request routing is returning 5xx for some requests.' }, { label: 'Investigating', time: '10:18 UTC', text: 'We are looking into a rise in API errors.' }] },
  { id: 'i4', title: 'Dashboard charts loading slowly', day: 70, minutes: 72, level: 'degraded', services: ['dashboard'], updates: [{ label: 'Resolved', time: '16:12 UTC', text: 'Chart queries are fast again after a cache was rebuilt.' }, { label: 'Investigating', time: '15:00 UTC', text: 'Charts take longer than usual to load. Data is not affected.' }] },
  { id: 'i3', title: 'Webhook retries paused', day: 57, minutes: 38, level: 'degraded', services: ['webhooks'], updates: [{ label: 'Resolved', time: '08:50 UTC', text: 'Retries resumed and the queue has drained. No events were lost.' }, { label: 'Investigating', time: '08:12 UTC', text: 'Failed webhook deliveries are not being retried.' }] },
  { id: 'i2', title: 'SAML sign-in failures', day: 42, minutes: 17, level: 'down', services: ['auth'], updates: [{ label: 'Resolved', time: '13:17 UTC', text: 'A certificate rotation was corrected and SAML sign-in works again.' }, { label: 'Investigating', time: '13:00 UTC', text: 'Some sign-ins through SAML are failing. Email sign-in is unaffected.' }] },
  { id: 'i1', title: 'Increased API and webhook latency', day: 14, minutes: 46, level: 'degraded', services: ['api', 'webhooks'], updates: [{ label: 'Resolved', time: '21:46 UTC', text: 'Latency is back within target after capacity was added.' }, { label: 'Investigating', time: '21:00 UTC', text: 'Requests are slower than usual for the API and webhooks.' }] },
]

export const dayLabel = (day: number) =>
  new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(START + day * 86400000))

/** Latency samples every 30 minutes for the last 24 hours, newest last. */
export const POINTS = 48
export function latency(service: StatusService, seed: number) {
  const rand = seeded(seed)
  const out = Array.from({ length: POINTS }, (_, i) => {
    const wave = Math.sin((i / POINTS) * Math.PI * 2 - 1.2)
    return {
      p95: Math.round(service.p95 * (1 + 0.18 * wave) + (rand() - 0.5) * service.p95 * 0.14),
      p50: Math.round(service.p50 * (1 + 0.12 * wave) + (rand() - 0.5) * service.p50 * 0.08),
    }
  })
  if (service.id === 'api') out[POINTS - 1] = { p95: 244, p50: 97 }
  return out
}

/** Time of a sample, counted back from 14:30 UTC. */
export function sampleTime(i: number) {
  const minutes = (((14 * 60 + 30 - (POINTS - 1 - i) * 30) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
