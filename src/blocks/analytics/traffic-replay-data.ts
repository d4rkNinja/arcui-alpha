import { seeded } from '../../utilities/cx'

export type ReplayKind = 'launch' | 'press' | 'email' | 'incident' | 'milestone'

export interface ReplayPoint {
  /** Minutes from the start of the day. */
  time: number
  /** The replayed value. */
  value: number
  /** Optional typical value, drawn in full as a quiet dashed line. */
  baseline?: number
}
export interface ReplayMoment {
  id: string
  /** Minutes from the start, on the same clock as the points. */
  time: number
  title: string
  detail?: string
  kind: ReplayKind
  /** Effect line shown once the replay has played through the moment, such as "+881 in the next hour". */
  effect?: string
}

export const formatClock = (minutes: number) => {
  const h = Math.floor(minutes / 60) % 24
  const m = Math.floor(minutes % 60)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}
export const formatHour = (minutes: number) => {
  const h = Math.floor(minutes / 60) % 24
  return `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`
}
export const formatCount = (value: number) => Math.round(value).toLocaleString('en-US')

/** Key points (minute, visitors) the sample day passes through. */
const key: [number, number][] = [
  [0, 170], [300, 185], [355, 200], [360, 720], [390, 1050], [445, 1000], [451, 1060], [510, 1700], [540, 2100], [580, 2300],
  [585, 3400], [590, 4800], [600, 5700], [625, 6041], [640, 5300], [665, 5000], [680, 5100], [690, 4300], [720, 4100], [765, 3700],
  [780, 3550], [790, 4900], [800, 5000], [840, 4200], [900, 3000], [960, 2100], [1020, 1550], [1080, 1250], [1140, 1100], [1200, 1000],
  [1205, 1450], [1230, 1480], [1290, 1250], [1380, 1000], [1435, 749],
]

const typical = (minutes: number) => 156 + 800 * Math.exp(-(((minutes - 730) / 215) ** 2))

const build = (): ReplayPoint[] => {
  const r = seeded(31)
  return Array.from({ length: 288 }, (_, i) => {
    const time = i * 5
    const at = key.findIndex(([t]) => t >= time)
    const [t1, v1] = key[at === -1 ? key.length - 1 : at]
    const [t0, v0] = key[Math.max(0, at - 1)]
    const base = t1 === t0 ? v1 : v0 + ((v1 - v0) * (time - t0)) / (t1 - t0)
    const keep = key.some(([t]) => t === time)
    const value = keep ? base : Math.min(6000, base * (1 + (r() - 0.5) * 0.04))
    return { time, value: Math.round(value), baseline: Math.round(typical(time)) }
  })
}

export const replayPoints: ReplayPoint[] = build()

export const replayMoments: ReplayMoment[] = [
  { id: 'launch', time: 360, title: 'Launch post published', detail: 'Blog, X and LinkedIn at the same minute', kind: 'launch', effect: '+881 in the next hour' },
  { id: 'ph', time: 450, title: 'Live on Product Hunt', detail: 'Maker comment pinned by 7:34 am', kind: 'press', effect: '+1,142 in the next hour' },
  { id: 'hn', time: 580, title: 'Hacker News front page', detail: 'Reached third place in 40 minutes', kind: 'press', effect: '+3,725 in the next hour' },
  { id: 'slow', time: 680, title: 'Pages slowed under load', detail: 'Load time hit 3.8 s until the cache scaled out', kind: 'incident', effect: '\u221222% in 20 minutes' },
  { id: 'news', time: 780, title: 'Newsletter sent', detail: '48,200 subscribers, 41% opened in the first hour', kind: 'email', effect: '+1,470 in the next hour' },
  { id: 'potd', time: 1200, title: 'Product of the day', detail: 'Top of Product Hunt with 1,184 upvotes', kind: 'milestone', effect: '+491 in the next hour' },
]
