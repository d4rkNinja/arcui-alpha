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

/** The sample replay clock starts at noon. Minute 0 is 12:00 pm. */
const CLOCK_START = 720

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
export const formatCount = (value: number) => Math.round(value).toLocaleString('en-GB')
/** A rate of visitors, such as "1,750/h". */
export const formatRate = (value: number) => `${formatCount(value)}/h`
/** Kept for older imports. It formats a rate the same way as formatRate. */
export const formatKilos = formatRate

/** Key points (minutes after noon, visitors per hour through the quay gate) the sample evening passes through. */
const key: [number, number][] = [
  [0, 10], [60, 30], [115, 40], [120, 160], [180, 330], [240, 380], [265, 470], [270, 820], [300, 900], [330, 760], [370, 830],
  [390, 1300], [420, 1750], [450, 1650], [465, 1500], [480, 820], [495, 640], [515, 1100], [550, 1850], [570, 2250], [600, 1700],
  [640, 900], [680, 300], [705, 90], [720, 40],
]

const usual = (minutes: number) => 18 + 1250 * Math.exp(-(((minutes - 400) / 150) ** 2))

const build = (): ReplayPoint[] => {
  const r = seeded(58)
  return Array.from({ length: 145 }, (_, i) => {
    const time = i * 5
    const at = key.findIndex(([t]) => t >= time)
    const [t1, v1] = key[at === -1 ? key.length - 1 : at]
    const [t0, v0] = key[Math.max(0, at - 1)]
    const base = t1 === t0 ? v1 : v0 + ((v1 - v0) * (time - t0)) / (t1 - t0)
    const keep = key.some(([t]) => t === time)
    const value = keep ? base : base * (1 + (r() - 0.5) * 0.08)
    return { time, value: Math.round(value), baseline: Math.round(usual(time)) }
  })
}

export const replayPoints: ReplayPoint[] = build()

export const replayMoments: ReplayMoment[] = [
  { id: 'stalls', time: 120, title: 'Quay stalls open', detail: 'Mulled cider and chestnut stands light up at 2:00 pm', kind: 'launch', effect: 'Up 120 an hour in 5 minutes' },
  { id: 'choir', time: 270, title: 'Harbour school choir sings', detail: 'Parents and grandparents fill the steps by the clock tower', kind: 'press', effect: 'Up 350 an hour in 5 minutes' },
  { id: 'boats', time: 390, title: 'Paper lantern boats lowered', detail: 'Sixty hand made boats set afloat from the slipway at 6:30 pm', kind: 'email', effect: 'Up 450 an hour in 30 minutes' },
  { id: 'fog', time: 465, title: 'Sea fog rolls in', detail: 'The gate team paused entry until the lamps were lit along the wall', kind: 'incident', effect: 'Down 45% in 15 minutes' },
  { id: 'eight', time: 570, title: 'Eight thousandth visitor', detail: 'Greeted by the harbour master during the weir fireworks', kind: 'milestone', effect: 'Down 24% in 30 minutes' },
]
