import { seeded } from '../../utilities/cx'

export type ReplayKind = 'launch' | 'press' | 'email' | 'incident' | 'milestone'

export interface ReplayPoint {
  /** Minutes from the start of the replay clock. */
  time: number
  /** The replayed value. */
  value: number
  /** Optional usual value. It is drawn as a shaded range behind the bars. */
  baseline?: number
}
export interface ReplayMoment {
  id: string
  /** Minutes from the start, on the same clock as the points. */
  time: number
  title: string
  detail?: string
  kind: ReplayKind
  /** Effect line shown once the replay has played through the moment, such as "Up 480 an hour". */
  effect?: string
}

/** The sample replay clock starts at midnight. */
const CLOCK_START = 0

export const formatClock = (minutes: number) => {
  const total = Math.floor(minutes + CLOCK_START)
  const h = Math.floor(total / 60) % 24
  const m = total % 60
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}
export const formatHour = (minutes: number) => {
  const h = Math.floor((minutes + CLOCK_START) / 60) % 24
  return `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`
}
export const formatCount = (value: number) => Math.round(value).toLocaleString('en-US')
/** An hourly rate, such as "1,750/h". */
export const formatRate = (value: number) => `${formatCount(value)}/h`
/** Kept for older imports. It formats a rate the same way as formatRate. */
export const formatKilos = formatRate

/** Key points (minutes after midnight, people on the site) the sample launch day passes through. */
const key: [number, number][] = [
  [0, 190], [180, 160], [300, 210], [360, 260], [375, 920], [405, 1090], [450, 1130], [465, 1700], [500, 2250], [580, 2370],
  [595, 5100], [625, 6040], [650, 5550], [680, 5100], [690, 4050], [720, 4000], [750, 3600], [780, 3480], [800, 4950], [830, 4150],
  [900, 2900], [990, 2050], [1080, 1450], [1140, 1100], [1195, 990], [1215, 1480], [1260, 1330], [1350, 950], [1435, 750],
]

const usual = (minutes: number) => 150 + 800 * Math.exp(-(((minutes - 780) / 250) ** 2))

const build = (): ReplayPoint[] => {
  const r = seeded(58)
  return Array.from({ length: 288 }, (_, i) => {
    const time = i * 5
    const at = key.findIndex(([t]) => t >= time)
    const [t1, v1] = key[at === -1 ? key.length - 1 : at]
    const [t0, v0] = key[Math.max(0, at - 1)]
    const base = t1 === t0 ? v1 : v0 + ((v1 - v0) * (time - t0)) / (t1 - t0)
    const keep = key.some(([t]) => t === time)
    const value = keep ? base : base * (1 + (r() - 0.5) * 0.07)
    return { time, value: Math.round(value), baseline: Math.round(usual(time)) }
  })
}

export const replayPoints: ReplayPoint[] = build()

const change = (from: number, minutes: number) => {
  const delta = replayPoints[(from + minutes) / 5].value - replayPoints[from / 5].value
  return `${delta < 0 ? '\u2212' : '+'}${formatCount(Math.abs(delta))} in ${minutes === 60 ? 'the next hour' : `${minutes} minutes`}`
}

export const replayMoments: ReplayMoment[] = [
  { id: 'post', time: 360, title: 'Launch post published', detail: 'Blog and social accounts, same minute', kind: 'launch', effect: change(360, 60) },
  { id: 'community', time: 450, title: 'Featured in a developer community', detail: 'Maintainer comment pinned at 7:34 am', kind: 'press', effect: change(450, 60) },
  { id: 'news', time: 580, title: 'Front page of a news site', detail: 'Reached third place within 40 minutes', kind: 'press', effect: change(580, 60) },
  { id: 'slow', time: 680, title: 'Pages slowed under load', detail: 'Load time hit 3.8 s until the cache scaled out', kind: 'incident', effect: change(680, 20) },
  { id: 'letter', time: 780, title: 'Newsletter sent', detail: '32,400 subscribers', kind: 'email', effect: change(780, 60) },
  { id: 'record', time: 1200, title: 'Daily signup record passed', detail: 'Previous best was set in June', kind: 'milestone', effect: change(1200, 60) },
]
