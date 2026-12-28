'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Pause, Play } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { ChartFrame, DataTable } from '../core/chart'
import { niceTicks, seriesColor } from '../core/scale'
import s from './ranking-race.module.css'

export type RaceItem = { id: string; label: string; group?: string }
export type RaceFrame = { period: string; values: Record<string, number> }
export type RaceGroup = { id: string; label: string }

const ROW = 36
const AXIS = 32

/* id, depot name, district, parcels in the first reference week, growth curve */
const sampleRaw: [string, string, string, number, number][] = [
  ['quay', 'Quayside depot', 'harbour', 264, 0.85],
  ['ferry', 'Ferry Steps hub', 'harbour', 261, 1],
  ['kiln', 'Kiln Road depot', 'rail', 258, 1.15],
  ['mill', 'Millrace hub', 'rail', 185, 1],
  ['hill', 'Hillcrest depot', 'upland', 127, 1.25],
  ['terrace', 'Terrace Lane hub', 'upland', 119, 1.3],
  ['market', 'Market Square depot', 'centre', 110, 1.35],
  ['arcade', 'Arcade hub', 'centre', 100, 1.2],
  ['foundry', 'Foundry Yard hub', 'rail', 70, 1.1],
  ['orchard', 'Orchard Gate hub', 'upland', 56, 0.9],
]
const weeks = Array.from({ length: 12 }, (_, i) => `Week ${i + 1}`)
const sampleItems: RaceItem[] = sampleRaw.map(([id, label, group]) => ({ id, label, group }))
const sampleFrames: RaceFrame[] = weeks.map((period, m) => ({
  period,
  values: Object.fromEntries(sampleRaw.map(([id, , , base, growth]) => [id, Math.round(base * ((m + 1) / 4) ** growth) * 12])),
}))
const sampleGroups: RaceGroup[] = [
  { id: 'harbour', label: 'Harbour' },
  { id: 'upland', label: 'Upland' },
  { id: 'centre', label: 'City centre' },
  { id: 'rail', label: 'Rail belt' },
]

const parcels = (v: number) => Math.round(v).toLocaleString('en-US')
const parcelTick = (v: number) => (v >= 1e3 ? `${Math.round(v / 100) / 10}k` : `${Math.round(v)}`)

function useControlled<T>(value: T | undefined, initial: T, onChange?: (v: T) => void): [T, (v: T) => void] {
  const [inner, setInner] = useState(initial)
  const set = useCallback(
    (v: T) => {
      if (value === undefined) setInner(v)
      onChange?.(v)
    },
    [value, onChange],
  )
  return [value ?? inner, set]
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function valueAt(frames: RaceFrame[], id: string, time: number) {
  const last = frames.length - 1
  const t = clamp(time, 0, last)
  const i = Math.min(Math.floor(t), last)
  const j = Math.min(i + 1, last)
  const a = frames[i]?.values[id] ?? 0
  const b = frames[j]?.values[id] ?? 0
  return a + (b - a) * (t - i)
}

export type RankingRaceProps = {
  /** The things being ranked. A stable id keeps each row's identity across frames. */
  items?: RaceItem[]
  /** One frame per period, in order. Missing ids count as zero. */
  frames?: RaceFrame[]
  /** What is ranked. Shown in the header band and names the chart for assistive technology. */
  label?: string
  /** Line under the heading. */
  subtitle?: string
  /** Names and order of the groups. The first four take the series hues and a key appears in the footer. */
  groups?: RaceGroup[]
  /** Formats values in the value column, in the tooltip and in the table. */
  formatValue?: (value: number) => string
  /** Formats the value axis. */
  formatTick?: (value: number) => string
  /** Rows shown at once. Items below the cut slide out of view. */
  bars?: number
  /** Controlled frame index. A new value glides the race there. */
  frame?: number
  /** Initial frame when uncontrolled. */
  defaultFrame?: number
  /** Called when the shown period changes. */
  onFrameChange?: (index: number) => void
  /** Controlled playback. */
  playing?: boolean
  /** Initial playback when uncontrolled. */
  defaultPlaying?: boolean
  /** Called when playback starts or stops. */
  onPlayingChange?: (playing: boolean) => void
  /** Starts playing the first time the chart scrolls into view. Ignored with reduced motion. */
  autoPlay?: boolean
  /** Milliseconds each period lasts while playing. */
  frameDuration?: number
  /** Rewinds to the first period after the last and keeps playing. */
  loop?: boolean
  /** Item id whose row is emphasized. */
  highlight?: string
  /** Words before the running total in the footer. */
  totalLabel?: string
  /** Extra class on the root. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
  /** Message when there is nothing to draw. */
  emptyLabel?: string
}

/** A ranking over time laid out as a ledger: rows overtake each other on springs, the value column counts up, and a timeline under the header band can be played or scrubbed. */
export function RankingRace({
  items = sampleItems,
  frames = sampleFrames,
  label = 'Parcels delivered by depot',
  subtitle = 'Weeks 1 to 12 of the spring season',
  groups = items === sampleItems ? sampleGroups : undefined,
  formatValue = parcels,
  formatTick = parcelTick,
  bars = 6,
  frame: frameProp,
  defaultFrame = 3,
  onFrameChange,
  playing: playingProp,
  defaultPlaying = false,
  onPlayingChange,
  autoPlay = true,
  frameDuration = 1400,
  loop = false,
  highlight,
  totalLabel = 'Run total',
  className, loading = false, emptyLabel = 'No entries to rank',
}: RankingRaceProps) {
  const n = frames.length
  const last = Math.max(n - 1, 0)
  const reduced = useReducedMotion()
  const hintId = useId()
  const [frame, setFrame] = useControlled(frameProp === undefined ? undefined : clamp(frameProp, 0, last), clamp(defaultFrame, 0, last), onFrameChange)
  const [playing, setPlaying] = useControlled(playingProp, defaultPlaying, onPlayingChange)
  const [inView, setInView] = useState(false)
  const [time, setTime] = useState(frame)
  const [readingId, setReadingId] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const started = useRef(false)
  const clock = useRef(frame)
  const frameRef = useRef(frame)
  const api = useRef({ setFrame, setPlaying })
  useEffect(() => {
    frameRef.current = frame
    api.current = { setFrame, setPlaying }
  })

  const running = playing && inView && n > 1

  useEffect(() => {
    const node = rootRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => entry && setInView(entry.isIntersecting), { threshold: 0.2 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!inView || started.current) return
    started.current = true
    if (autoPlay && !reduced && playingProp === undefined && n > 1 && frameRef.current < last) api.current.setPlaying(true)
  }, [inView, autoPlay, reduced, playingProp, n, last])

  /** Reduced motion steps whole periods on a timer. */
  useInterval(() => {
    const f = frameRef.current
    if (f >= last) {
      if (loop) api.current.setFrame(0)
      else api.current.setPlaying(false)
    } else api.current.setFrame(f + 1)
  }, reduced && running ? frameDuration : null)

  const settleKey = reduced ? frame : running ? -1 : frame
  useEffect(() => {
    if (reduced) {
      clock.current = frameRef.current
      setTime(frameRef.current)
      return
    }
    let raf = 0
    let prev = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(now - prev, 64)
      prev = now
      if (running) {
        let next = clock.current + dt / frameDuration
        if (next >= last) {
          if (loop) next = 0
          else {
            clock.current = last
            setTime(last)
            frameRef.current = last
            api.current.setFrame(last)
            api.current.setPlaying(false)
            return
          }
        }
        clock.current = next
        const idx = Math.floor(next)
        if (idx !== frameRef.current) {
          frameRef.current = idx
          api.current.setFrame(idx)
        }
        setTime(next)
        raf = requestAnimationFrame(tick)
        return
      }
      const goal = frameRef.current
      const diff = goal - clock.current
      if (Math.abs(diff) < 0.002) {
        clock.current = goal
        setTime(goal)
        return
      }
      clock.current += diff * (1 - Math.exp(-dt / 110))
      setTime(clock.current)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [running, settleKey, reduced, last, frameDuration, loop])

  const groupIndex = (g?: string) => Math.max(0, groups?.findIndex((x) => x.id === g) ?? 0)
  const visible = Math.min(bars, items.length)
  const ranked = items
    .map((it, i) => ({ it, i, v: valueAt(frames, it.id, time) }))
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .map((r, rank) => ({ ...r, rank }))
  const top = ranked[0]?.v ?? 0
  const domain = Math.max(top * 1.15, 1)
  const ticks = niceTicks(0, domain, 6).filter((t) => t > 0 && t <= domain * 0.98)
  const total = ranked.reduce((sum, r) => sum + r.v, 0)

  const shown = clamp(frame, 0, last)
  const period = frames[shown]?.period ?? ''
  const settled = items
    .map((it, i) => ({ it, i, v: frames[shown]?.values[it.id] ?? 0 }))
    .sort((a, b) => b.v - a.v || a.i - b.i)
  const reading = readingId ? ranked.find((r) => r.it.id === readingId) : undefined
  const settledReading = readingId ? settled.findIndex((r) => r.it.id === readingId) : -1
  const announce = running
    ? ''
    : settledReading >= 0 && settled[settledReading]
      ? `${settled[settledReading].it.label}, place ${settledReading + 1}, ${formatValue(settled[settledReading].v)}, ${period}`
      : `${period}. In front: ${settled[0]?.it.label ?? 'nobody'}, ${formatValue(settled[0]?.v ?? 0)}`

  const go = (index: number) => {
    const next = clamp(index, 0, last)
    if (playing) setPlaying(false)
    if (next !== frame) setFrame(next)
  }
  const toggle = () => {
    if (playing) {
      setPlaying(false)
      return
    }
    if (frame >= last) {
      clock.current = 0
      frameRef.current = 0
      setTime(0)
      setFrame(0)
    }
    setPlaying(true)
  }
  const moveReading = (delta: number) => {
    const current = readingId ? ranked.findIndex((r) => r.it.id === readingId) : -1
    const next = clamp(current < 0 ? (delta > 0 ? 0 : visible - 1) : current + delta, 0, visible - 1)
    setReadingId(ranked[next]?.it.id ?? null)
  }

  const onPlotKey = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return
    const map: Record<string, () => void> = {
      ' ': toggle,
      Enter: toggle,
      ArrowLeft: () => go(frame - 1),
      ArrowRight: () => go(frame + 1),
      ArrowUp: () => moveReading(-1),
      ArrowDown: () => moveReading(1),
      Home: () => go(0),
      End: () => go(last),
      Escape: () => setReadingId(null),
    }
    const action = map[e.key]
    if (!action) return
    e.preventDefault()
    action()
  }

  const seek = (e: PointerEvent) => {
    const rect = innerRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return
    go(Math.round(clamp((e.clientX - rect.left) / rect.width, 0, 1) * last))
  }
  const onSliderKey = (e: KeyboardEvent) => {
    const step: Record<string, number> = { ArrowLeft: frame - 1, ArrowDown: frame - 1, ArrowRight: frame + 1, ArrowUp: frame + 1, Home: 0, End: last }
    const next = step[e.key]
    if (next === undefined) return
    e.preventDefault()
    go(next)
  }

  const progress = last > 0 ? clamp(time / last, 0, 1) : 0
  const move = reduced ? transitions.instant : transitions.layout
  const hue = (g?: string) => seriesColor(groups ? groupIndex(g) : 0)

  return (
    <ChartFrame loading={loading} shape="rows" empty={items.length === 0} message={emptyLabel}><div ref={rootRef} className={[s.root, className].filter(Boolean).join(' ')} data-house>
      <figure className={s.card}>
        <figcaption className={s.head}>
          <div className={s.titles}>
            <h3 className={s.title}>{label}</h3>
            {subtitle && <p className={s.subtitle}>{subtitle}</p>}
          </div>
          <div className={s.headActions}>
            <span className={s.period} aria-hidden="true">
              <AnimatePresence initial={false}>
                <motion.span
                  key={period}
                  initial={reduced ? false : { y: '100%' }}
                  animate={{ y: '0%' }}
                  exit={reduced ? { opacity: 0 } : { y: '-100%' }}
                  transition={reduced ? transitions.instant : transitions.enter}
                >
                  {period}
                </motion.span>
              </AnimatePresence>
            </span>
            <button type="button" className={s.play} aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
              {playing ? <Pause size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}
            </button>
          </div>
        </figcaption>

        <div className={s.timeline}>
          <div
            className={s.slider}
            role="slider"
            tabIndex={0}
            aria-label="Timeline"
            aria-valuemin={0}
            aria-valuemax={last}
            aria-valuenow={shown}
            aria-valuetext={period}
            onKeyDown={onSliderKey}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              dragging.current = true
              seek(e)
            }}
            onPointerMove={(e) => dragging.current && seek(e)}
            onPointerUp={() => (dragging.current = false)}
            onPointerCancel={() => (dragging.current = false)}
          >
            <div className={s.inner} ref={innerRef}>
              <div className={s.rail}>
                <span className={s.fill} style={{ transform: `scaleX(${progress})` }} />
              </div>
              {frames.map((f, i) => (
                <span key={f.period} className={[s.dot, i / Math.max(last, 1) <= progress ? s.dotOn : ''].filter(Boolean).join(' ')} style={{ left: `${(i / Math.max(last, 1)) * 100}%` }} aria-hidden="true" />
              ))}
              <span className={s.thumb} style={{ left: `${progress * 100}%` }} aria-hidden="true" />
            </div>
          </div>
          <div className={s.ends} aria-hidden="true">
            <span>{frames[0]?.period}</span>
            <span>{frames[last]?.period}</span>
          </div>
        </div>

        <div
          className={s.plot}
          role="group"
          tabIndex={0}
          aria-label={`${label}, ${period}`}
          aria-describedby={hintId}
          onKeyDown={onPlotKey}
          onPointerLeave={() => setReadingId(null)}
        >
          <span id={hintId} className={s.live}>
            Space starts or stops the race. Left and right arrows change the period. Up and down arrows read one row at a time. Escape clears the reading.
          </span>
          <div className={s.axis} aria-hidden="true">
            {ticks.map((t) => (
              <span key={t} className={s.tick} style={{ left: `${(t / domain) * 100}%` }}>
                {formatTick(t)}
              </span>
            ))}
          </div>
          <div className={s.rows} style={{ height: visible * ROW }}>
            <div className={s.grid} aria-hidden="true">
              {ticks.map((t) => (
                <span key={t} className={s.line} style={{ left: `${(t / domain) * 100}%` }} />
              ))}
            </div>
            {ranked.map((r) => {
              const shownRow = r.rank < visible
              const isHigh = r.it.id === highlight
              const isRead = r.it.id === readingId
              const fill = clamp((r.v / domain) * 100, 0, 100)
              return (
                <motion.div
                  key={r.it.id}
                  className={[s.row, isHigh ? s.highlight : '', isRead ? s.reading : ''].filter(Boolean).join(' ')}
                  style={{ '--hue': hue(r.it.group), pointerEvents: shownRow ? 'auto' : 'none' } as CSSProperties}
                  initial={false}
                  animate={{ y: Math.min(r.rank, visible) * ROW, opacity: shownRow ? 1 : 0 }}
                  transition={move}
                  aria-hidden={shownRow ? undefined : true}
                  onPointerEnter={() => shownRow && setReadingId(r.it.id)}
                >
                  <span className={s.place} aria-hidden="true">{r.rank + 1}</span>
                  <span className={s.name}>{r.it.label}</span>
                  <span className={s.track}>
                    <span className={s.bar} style={{ width: `${fill}%` }} />
                    <span className={s.inname} data-out={fill < 55 || undefined} style={{ '--fill': `${fill}%` } as CSSProperties}>{r.it.label}</span>
                  </span>
                  <span className={s.value}>{formatValue(r.v)}</span>
                </motion.div>
              )
            })}
          </div>
          <AnimatePresence>
            {reading && reading.rank < visible && (
              <motion.div
                key="tip"
                className={s.tip}
                style={{ top: AXIS + reading.rank * ROW - ROW / 2 }}
                initial={reduced ? false : { opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={reduced ? transitions.instant : transitions.press}
                aria-hidden="true"
              >
                <b>{reading.it.label}</b> place {reading.rank + 1}, {formatValue(reading.v)}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className={s.foot}>
          {groups ? (
            <ul className={s.legend} aria-label="Groups">
              {groups.map((g, i) => (
                <li key={g.id}>
                  <span className={s.swatch} style={{ '--hue': seriesColor(i) } as CSSProperties} aria-hidden="true" />
                  {g.label}
                </li>
              ))}
            </ul>
          ) : (
            <span />
          )}
          <span className={s.total}>
            {totalLabel} <b>{formatValue(total)}</b>
          </span>
        </div>

        <div className={s.live} aria-live="polite" role="status">
          {announce}
        </div>
        <DataTable caption={`${label} by period`} head={['Item', ...frames.map((f) => f.period)]} rows={items.map((it) => [it.label, ...frames.map((f) => formatValue(f.values[it.id] ?? 0))])} />
      </figure>
    </div></ChartFrame>
  )
}

export { RankingRaceDemo } from './ranking-race-demo'
