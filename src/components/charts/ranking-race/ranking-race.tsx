'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Pause, Play } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { fade, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { ChartState, chartStyles, DataTable, useHidden, useWidth } from '../core/chart'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import { niceTicks, seriesColor } from '../core/scale'
import s from './ranking-race.module.css'

export type RaceItem = { id: string; label: string; group?: string }
export type RaceFrame = { period: string; values: Record<string, number> }
export type RaceGroup = { id: string; label: string }

const ROW = 44
/* Narrow charts stack the name over its bar, so each row is taller. */
const ROW_NARROW = 56

/* id, integration, group, workspaces in January, workspaces added a month */
const sampleRaw: [string, string, string, number, number][] = [
  ['chat', 'Chat alerts', 'messaging', 820, 58],
  ['git', 'Git sync', 'developer', 760, 96],
  ['calendar', 'Calendar sync', 'access', 700, 28],
  ['digest', 'Email digest', 'messaging', 640, 10],
  ['csv', 'CSV import', 'data', 520, 8],
  ['webhooks', 'Webhooks', 'developer', 430, 62],
  ['drive', 'File storage', 'data', 360, 22],
  ['sso', 'Single sign-on', 'access', 300, 90],
  ['warehouse', 'Warehouse export', 'data', 240, 108],
  ['status', 'Status page', 'messaging', 210, 46],
]
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const sampleItems: RaceItem[] = sampleRaw.map(([id, label, group]) => ({ id, label, group }))
const sampleFrames: RaceFrame[] = months.map((period, m) => ({
  period,
  values: Object.fromEntries(sampleRaw.map(([id, , , base, growth], i) => [id, base + growth * m + ((m * 7 + i * 3) % 5) * 9])),
}))
const sampleGroups: RaceGroup[] = [
  { id: 'messaging', label: 'Messaging' },
  { id: 'developer', label: 'Developer' },
  { id: 'data', label: 'Data' },
  { id: 'access', label: 'Access' },
]

const count = (v: number) => Math.round(v).toLocaleString('en-US')
const countTick = (v: number) => (v >= 1e3 ? `${Math.round(v / 100) / 10}k` : `${Math.round(v)}`)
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
  /** Card title. Also names the chart for assistive technology. */
  label?: string
  /** Line under the heading. */
  subtitle?: string
  /** Names and order of the groups. The first four take the series hues, and their keys under the plot filter the race. */
  groups?: RaceGroup[]
  /** Formats values at the bar ends, in the headline and in the table. */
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
  /** What the headline total covers. */
  totalLabel?: string
  /** Extra class on the card. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
  /** Message when there is nothing to draw. */
  emptyLabel?: string
}

/** A ranking over time: rows overtake each other on springs while the headline counts the total, and a timeline plays or scrubs the periods. */
export function RankingRace({
  items = sampleItems,
  frames = sampleFrames,
  label = 'Integration adoption',
  subtitle = 'Workspaces using each integration, 2025',
  groups = items === sampleItems ? sampleGroups : undefined,
  formatValue,
  formatTick = countTick,
  bars = 6,
  frame: frameProp,
  defaultFrame = 2,
  onFrameChange,
  playing: playingProp,
  defaultPlaying = false,
  onPlayingChange,
  autoPlay = true,
  frameDuration = 1400,
  loop = false,
  highlight,
  totalLabel = 'All integrations',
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

  const print = formatValue ?? count
  const [plotRef, width] = useWidth(600)
  const narrow = width < 440
  const rowHeight = narrow ? ROW_NARROW : ROW
  const { hidden, toggle: toggleGroup } = useHidden()
  const groupIndex = (g?: string) => Math.max(0, groups?.findIndex((x) => x.id === g) ?? 0)
  const field = items.filter((it) => !it.group || !hidden.includes(it.group))
  const visible = Math.min(bars, field.length)
  const ranked = items
    .map((it, i) => ({ it, i, v: valueAt(frames, it.id, time), out: !!it.group && hidden.includes(it.group) }))
    .sort((a, b) => Number(a.out) - Number(b.out) || b.v - a.v || a.i - b.i)
    .map((r, rank) => ({ ...r, rank }))
  const top = ranked[0]?.v ?? 0
  /* Room after the leading bar for its value. */
  const domain = Math.max(top * (narrow ? 1.25 : 1.16), 1)
  const ticks = niceTicks(0, domain, narrow ? 4 : 6).filter((t) => t > 0 && t <= domain * 0.96)

  const shown = clamp(frame, 0, last)
  const period = frames[shown]?.period ?? ''
  const settledAt = (index: number) =>
    field
      .map((it, i) => ({ it, i, v: frames[index]?.values[it.id] ?? 0 }))
      .sort((a, b) => b.v - a.v || a.i - b.i)
  const settled = settledAt(shown)
  const place = readingId ? settled.findIndex((r) => r.it.id === readingId) : -1
  const reading = place >= 0 ? settled[place] : undefined
  const sumAt = (index: number) => field.reduce((sum, it) => sum + (frames[index]?.values[it.id] ?? 0), 0)
  const value = reading ? reading.v : sumAt(shown)
  const before = shown > 0 ? (reading ? (frames[shown - 1]?.values[reading.it.id] ?? 0) : sumAt(shown - 1)) : undefined
  const empty = items.length === 0 || n === 0
  const announce = running
    ? ''
    : reading
      ? `${reading.it.label}, place ${place + 1}, ${print(reading.v)}, ${period}`
      : `${period}. In front: ${settled[0]?.it.label ?? 'nobody'}, ${print(settled[0]?.v ?? 0)}`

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
    <ChartCard
      title={label}
      detail={subtitle}
      className={className}
      actions={!empty && !loading && <span className={s.period} aria-hidden="true"><AnimatePresence mode="wait" initial={false}><motion.span key={period} {...fade} exit={{ opacity: 0, transition: transitions.instant }}>{period}</motion.span></AnimatePresence></span>}
    >
      <ChartHeadline
        loading={loading}
        empty={empty}
        value={value}
        text={formatValue ? formatValue(value) : undefined}
        change={before === undefined ? null : percentChange(value, before)}
        caption={reading ? `${reading.it.label}, place ${place + 1} in ${period}` : `${totalLabel} in ${period}`}
      />

      <div ref={rootRef} className={s.race}>
        <div ref={plotRef} className={s.measure}>
          {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} shape="rows" height={bars * ROW + 32} message={emptyLabel} /> : (
            <div
              className={s.plot}
              data-narrow={narrow || undefined}
              role="group"
              tabIndex={0}
              aria-label={`${label}, ${period}`}
              aria-describedby={hintId}
              onKeyDown={onPlotKey}
              onBlur={() => setReadingId(null)}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setReadingId(null)}
            >
              <span id={hintId} className={chartStyles.srTable}>
                Space starts or stops the race. Left and right arrows change the period. Up and down arrows read one row at a time. Escape clears the reading.
              </span>
              <div className={s.axis} aria-hidden="true">
                {ticks.map((t) => (
                  <span key={t} className={s.tick} style={{ left: `${(t / domain) * 100}%` }}>
                    {formatTick(t)}
                  </span>
                ))}
              </div>
              <div className={s.rows} style={{ height: Math.max(1, visible) * rowHeight }}>
                <div className={s.grid} aria-hidden="true">
                  {ticks.map((t) => (
                    <span key={t} className={s.line} style={{ left: `${(t / domain) * 100}%` }} />
                  ))}
                </div>
                {ranked.map((r) => {
                  const shownRow = !r.out && r.rank < visible
                  const fill = clamp((r.v / domain) * 100, 0, 100)
                  return (
                    <motion.div
                      key={r.it.id}
                      className={s.row}
                      data-reading={r.it.id === readingId || undefined}
                      data-highlight={r.it.id === highlight || undefined}
                      style={{ '--hue': hue(r.it.group), '--fill': `${fill}%`, height: rowHeight, zIndex: ranked.length - r.rank, pointerEvents: shownRow ? 'auto' : 'none' } as CSSProperties}
                      initial={false}
                      animate={{ y: Math.min(r.rank, visible) * rowHeight, opacity: shownRow ? 1 : 0 }}
                      transition={move}
                      aria-hidden={shownRow ? undefined : true}
                      onPointerEnter={() => shownRow && setReadingId(r.it.id)}
                      onPointerDown={() => shownRow && setReadingId(r.it.id)}
                    >
                      <span className={s.place} aria-hidden="true">{r.rank + 1}</span>
                      <span className={s.name}>{r.it.label}</span>
                      <span className={s.track}>
                        <span className={s.bar} />
                        <span className={s.value}>{print(r.v)}</span>
                      </span>
                    </motion.div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {!loading && !empty && (
          <div className={s.transport}>
            <button type="button" className={s.play} aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
              {playing ? <Pause size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}
            </button>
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
                  <span className={s.thumb} style={{ left: `${progress * 100}%` }} aria-hidden="true" />
                </div>
              </div>
              <div className={s.ends} aria-hidden="true">
                <span>{frames[0]?.period}</span>
                <span>{frames[last]?.period}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {groups && !loading && !empty && (
        <ul className={s.legend} aria-label="Groups">
          {groups.map((g, i) => (
            <li key={g.id}>
              <button type="button" className={chartStyles.key} aria-pressed={!hidden.includes(g.id)} style={{ '--series': seriesColor(i) } as CSSProperties} onClick={() => toggleGroup(g.id)}>
                <span className={chartStyles.swatch} aria-hidden="true" />
                {g.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className={chartStyles.srTable} aria-live="polite" role="status">
        {announce}
      </div>
      <DataTable caption={`${label} by period`} head={['Item', ...frames.map((f) => f.period)]} rows={items.map((it) => [it.label, ...frames.map((f) => print(f.values[it.id] ?? 0))])} />
    </ChartCard>
  )
}

export { RankingRaceDemo } from './ranking-race-demo'
