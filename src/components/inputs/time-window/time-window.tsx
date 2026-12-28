'use client'
export { TimeWindowDemo } from './time-window-demo'
import { animate, motion, useMotionValue, useMotionValueEvent, useTransform } from 'motion/react'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx, seeded } from '../../../utilities/cx'
import { InlineCounter, Swap } from '../../kit/kit'
import s from './time-window.module.css'

type Range = [number, number]
type Part = 'start' | 'move' | 'end'

export interface TimeWindowPreset {
  label: string
  /** Number of points in the window. */
  span: number
}

export interface TimeWindowProps {
  /** The series behind the window, one number per point. */
  data?: readonly number[]
  /** Controlled window as [start, end] in domain units. */
  value?: Range
  /** Starting window when uncontrolled. Defaults to the last 30 points. */
  defaultValue?: Range
  /** Runs on every change while dragging, coasting or pressing keys. */
  onValueChange?: (value: Range) => void
  /** Runs once the window has settled. Use it to fetch the figures for the window. */
  onValueCommit?: (value: Range) => void
  /** Start of the domain. */
  min?: number
  /** End of the domain. Defaults to the last point of the data. */
  max?: number
  /** Both ends snap to this step. */
  step?: number
  /** How far Page Up, Page Down and Shift with an arrow move. Defaults to a tenth of the domain. */
  largeStep?: number
  /** Narrowest window as end minus start. */
  minSpan?: number
  /** Widest window as end minus start. Defaults to the whole domain. */
  maxSpan?: number
  /** Formats the start and end readouts. Defaults to dates counted from 1 Sep. */
  format?: (value: number) => string
  /** Formats the middle readout from end minus start. Pass null to hide it. */
  formatSpan?: ((span: number) => string) | null
  /** Labels under the navigator strip. Defaults to the first of each month. */
  ticks?: readonly { value: number; label: string }[]
  /** Names the group and prefixes the names of the three sliders. */
  label?: string
  /** Metric name in the header band. Pass an empty string to hide the summary. */
  title?: string
  /** Window length choices in the footer. Pass an empty array to hide them. */
  presets?: TimeWindowPreset[]
  /** Pulses a dot on the latest point. */
  live?: boolean
  /** Height of the bar chart in px, from 64 to 240. */
  height?: number
  /** Dims the control and ignores pointer and keys. */
  disabled?: boolean
  /** Class on the root element. */
  className?: string
}

const DAY = 86_400_000
const FIRST = Date.UTC(2026, 8, 1)
const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
const dateAt = (index: number) => dayFormat.format(FIRST + Math.round(index) * DAY)
const LAST = 182

/** Daily visitors to the clock hall: closed Mondays, busy at weekends, a surge after the winter chime festival opens. */
function makeSample(): number[] {
  const rnd = seeded(23)
  const week = [-0.1, 0, 0.005, 0, 0.012, 0.06, 0.085]
  const raw = Array.from({ length: LAST + 1 }, (_, i) => {
    const surge = i >= 118 ? 0.14 + 0.2 * Math.exp(-(i - 118) / 6) : 0
    const level = 0.32 + i * 0.0006 + surge + (i >= 118 ? (i - 118) * 0.0002 : 0)
    return Math.max(0.05, level + week[i % 7] + (rnd() - 0.5) * 0.03)
  })
  const window = raw.slice(153).reduce((a, b) => a + b, 0)
  const k = 18640 / window
  const data = raw.map((v) => Math.round(v * k))
  data[LAST] += 18640 - data.slice(153).reduce((a, b) => a + b, 0)
  return data
}
const sampleData = makeSample()
const sampleTicks = [30, 61, 91, 122, 153].map((value) => ({ value, label: monthFormat.format(FIRST + value * DAY) }))
const samplePresets: TimeWindowPreset[] = [{ label: 'One week', span: 7 }, { label: 'One month', span: 30 }, { label: 'Three months', span: 90 }]

const rubber = (v: number, lo: number, hi: number) => (v < lo ? lo - (lo - v) * 0.25 : v > hi ? hi + (v - hi) * 0.25 : v)

/** A daily bar chart of the chosen period above a navigator strip. Drag the frame on the strip to pan, drag its edges to resize, or use the length choices in the footer. */
export function TimeWindow({
  data = sampleData,
  value,
  defaultValue,
  onValueChange,
  onValueCommit,
  min = 0,
  max,
  step = 1,
  largeStep,
  minSpan,
  maxSpan,
  format = dateAt,
  formatSpan = (span: number) => `${Math.round(span) + 1} days`,
  ticks = sampleTicks,
  label = 'Visiting period',
  title = 'Clock hall visitors',
  presets = samplePresets,
  live = true,
  height = 142,
  disabled = false,
  className,
}: TimeWindowProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const top = max ?? Math.max(min + step, data.length - 1)
  const domain = top - min
  const lo = minSpan ?? step
  const hi = maxSpan ?? domain
  const big = largeStep ?? Math.max(step, Math.round(domain / 10))
  const start0 = value ?? defaultValue ?? ([Math.max(min, top - 29), top] as Range)
  const plot = useRef<HTMLDivElement>(null)
  const sv = useMotionValue(start0[0])
  const ev = useMotionValue(start0[1])
  const [shown, setShown] = useState<Range>([start0[0], start0[1]])
  const [dragging, setDragging] = useState<Part | null>(null)
  const target = useRef<Range>([start0[0], start0[1]])
  const silent = useRef(false)
  const controls = useRef<{ stop: () => void }[]>([])
  const drag = useRef<{ part: Part; x0: number; s0: number; e0: number; width: number; samples: { t: number; v: number }[] } | null>(null)

  const snapTo = (v: number) => clamp(min + Math.round((v - min) / step) * step, min, top)
  const idx = (v: number) => clamp(Math.round(((v - min) / domain) * (data.length - 1)), 0, data.length - 1)
  const pct = (v: number) => ((v - min) / domain) * 100

  const width = useTransform([sv, ev], ([a, b]: number[]) => `${((b - a) / domain) * 100}%`)
  /** Keeps the frame inside the strip even when the window is narrower than the frame's minimum width. */
  const framePos = useTransform(sv, (v) => `min(${pct(v)}%, calc(100% - var(--frame-min)))`)
  const clip = useTransform([sv, ev], ([a, b]: number[]) => `inset(0 ${clamp(100 - pct(b), 0, 100)}% 0 ${clamp(pct(a), 0, 100)}%)`)

  const emit = (a: number, b: number, fire: boolean) => {
    const r: Range = [clamp(snapTo(a), min, top), clamp(snapTo(b), min, top)]
    if (r[0] === target.current[0] && r[1] === target.current[1]) return
    target.current = r
    setShown(r)
    if (fire && !silent.current) onValueChange?.(r)
  }
  const pair = useTransform([sv, ev], ([x, y]: number[]) => `${x}|${y}`)
  useMotionValueEvent(pair, 'change', (v) => {
    const [x, y] = v.split('|').map(Number)
    emit(x, y, true)
  })

  /** Moves both ends in one write, so listeners never see a half moved window. */
  const setBoth = (x: number, y: number) => { sv.set(x); ev.set(y) }

  const stopAll = () => { controls.current.forEach((c) => c.stop()); controls.current = [] }

  const glide = (a: number, b: number, velocity = 0, quiet = false) => {
    stopAll()
    const ta = clamp(a, min, top)
    const tb = clamp(b, min, top)
    silent.current = quiet
    if (reduced) {
      setBoth(ta, tb)
      silent.current = false
      if (!quiet) onValueCommit?.([snapTo(ta), snapTo(tb)])
      return
    }
    const done = () => { silent.current = false; if (!quiet) onValueCommit?.([snapTo(ta), snapTo(tb)]) }
    const move = { ...spring.smooth, velocity }
    controls.current = [animate(sv, ta, move), animate(ev, tb, { ...spring.smooth, velocity, onComplete: done })]
  }

  useEffect(() => () => stopAll(), [])

  const vs = value?.[0]
  const ve = value?.[1]
  useEffect(() => {
    if (vs === undefined || ve === undefined) return
    if (vs === target.current[0] && ve === target.current[1]) return
    glide(vs, ve, 0, true)
    target.current = [vs, ve]
    setShown([vs, ve])
    // glide only reads refs and motion values, so it is safe to leave out of the deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vs, ve])

  const limits = (part: Part, a: number, b: number): [number, number] => {
    if (part === 'move') return [min, top - (b - a)]
    if (part === 'start') return [Math.max(min, b - hi), b - lo]
    return [a + lo, Math.min(top, a + hi)]
  }

  const down = (part: Part) => (e: PointerEvent<HTMLElement>) => {
    if (disabled) return
    e.stopPropagation()
    stopAll()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    e.currentTarget.focus({ preventScroll: true })
    const rect = plot.current?.getBoundingClientRect()
    drag.current = { part, x0: e.clientX, s0: sv.get(), e0: ev.get(), width: rect?.width || 1, samples: [{ t: e.timeStamp, v: sv.get() }] }
    setDragging(part)
  }

  const onPlotDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return
    const rect = e.currentTarget.getBoundingClientRect()
    const span = ev.get() - sv.get()
    const at = min + ((e.clientX - rect.left) / rect.width) * domain
    const s1 = clamp(snapTo(at - span / 2), min, top - span)
    e.currentTarget.setPointerCapture?.(e.pointerId)
    glide(s1, s1 + span)
    drag.current = { part: 'move', x0: e.clientX, s0: s1, e0: s1 + span, width: rect.width, samples: [{ t: e.timeStamp, v: s1 }] }
    setDragging('move')
  }

  const onMove = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d) return
    if (controls.current.length) stopAll()
    const du = ((e.clientX - d.x0) / d.width) * domain
    const [a, b] = d.part === 'move' ? [d.s0 + du, d.e0 + du] : d.part === 'start' ? [d.s0 + du, d.e0] : [d.s0, d.e0 + du]
    const [l, h] = limits(d.part, d.part === 'move' ? d.s0 : d.s0, d.e0)
    const free = d.part === 'move' ? rubber(a, l, h) : d.part === 'start' ? rubber(a, l, h) : rubber(b, l, h)
    if (d.part === 'move') { const v = reduced ? clamp(a, l, h) : free; setBoth(v, v + (d.e0 - d.s0)) }
    else if (d.part === 'start') sv.set(reduced ? clamp(a, l, h) : free)
    else ev.set(reduced ? clamp(b, l, h) : free)
    d.samples.push({ t: e.timeStamp, v: sv.get() })
    if (d.samples.length > 6) d.samples.shift()
  }

  const up = () => {
    const d = drag.current
    drag.current = null
    setDragging(null)
    if (!d) return
    const a = sv.get()
    const b = ev.get()
    if (d.part === 'move') {
      const first = d.samples[0]
      const last = d.samples[d.samples.length - 1]
      const dt = last.t - first.t
      const velocity = !reduced && dt > 0 && dt < 160 ? ((last.v - first.v) / dt) * 1000 : 0
      const span = b - a
      const landing = snapTo(clamp(a + velocity * 0.18, min, top - span))
      glide(landing, landing + span, velocity)
    } else if (d.part === 'start') {
      const next = clamp(snapTo(a), Math.max(min, b - hi), b - lo)
      glide(next, b)
    } else {
      const next = clamp(snapTo(b), a + lo, Math.min(top, a + hi))
      glide(a, next)
    }
  }

  const nudge = (dir: number) => {
    if (reduced) return
    const a = sv.get()
    const b = ev.get()
    setBoth(a + dir * step * 0.35, b + dir * step * 0.35)
    glide(a, b, 0, true)
  }

  const onKey = (part: Part) => (e: KeyboardEvent<HTMLElement>) => {
    if (disabled) return
    const [a, b] = target.current
    const size = e.shiftKey || e.key === 'PageUp' || e.key === 'PageDown' ? big : step
    let dir = 0
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageUp') dir = 1
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown') dir = -1
    const home = e.key === 'Home'
    const end = e.key === 'End'
    if (!dir && !home && !end) return
    e.preventDefault()
    const span = b - a
    let na = a
    let nb = b
    if (part === 'move') {
      const next = home ? min : end ? top - span : clamp(a + dir * size, min, top - span)
      na = next
      nb = next + span
    } else if (part === 'start') {
      const [l, h] = limits('start', a, b)
      na = clamp(home ? l : end ? h : a + dir * size, l, h)
    } else {
      const [l, h] = limits('end', a, b)
      nb = clamp(home ? l : end ? h : b + dir * size, l, h)
    }
    if (na === a && nb === b) { nudge(dir || (home ? -1 : 1)); return }
    glide(na, nb)
  }

  const setPreset = (n: number) => {
    const b = target.current[1]
    const a = clamp(b - (n - 1) * step, min, top)
    glide(a, b)
  }

  const [a, b] = shown
  const len = idx(b) - idx(a) + 1
  const total = useMemo(() => data.slice(idx(a), idx(b) + 1).reduce((x, y) => x + y, 0), [data, a, b]) // eslint-disable-line react-hooks/exhaustive-deps
  const prevStart = idx(a) - len
  const prevTotal = prevStart >= 0 ? data.slice(prevStart, idx(a)).reduce((x, y) => x + y, 0) : 0
  const delta = prevTotal > 0 ? (total / prevTotal - 1) * 100 : null
  const activePreset = presets.find((p) => p.span === len)?.label ?? ''

  const onPresetKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || presets.length === 0) return
    const keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End']
    if (!keys.includes(e.key)) return
    e.preventDefault()
    const at = presets.findIndex((p) => p.label === activePreset)
    const last = presets.length - 1
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? last : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? (at + 1) % presets.length : (at - 1 + presets.length) % presets.length
    setPreset(presets[to].span)
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[to]?.focus()
  }

  const path = useMemo(() => {
    const peak = Math.max(...data, 1)
    const n = data.length
    const x = (i: number) => ((i / Math.max(1, n - 1)) * 1000).toFixed(1)
    const y = (v: number) => (100 - 6 - (v / peak) * 90).toFixed(1)
    // A stepped line: each value holds until the next point.
    const pts = data.map((v, i) => (i ? `H${x(i)}V${y(v)}` : `M0 ${y(v)}`))
    return { line: pts.join(''), area: `${pts.join('')}H1000V100H0Z`, endY: 100 - 6 - ((data[n - 1] ?? 0) / peak) * 90 }
  }, [data])

  /** One bar per point inside the window, scaled to the window's own peak. */
  const bars = useMemo(() => {
    const slice = data.slice(idx(a), idx(b) + 1)
    const peak = Math.max(...slice, 1)
    const slot = 1000 / Math.max(1, slice.length)
    const gap = Math.min(slot * 0.28, 6)
    return slice.map((v, i) => `M${(i * slot + gap / 2).toFixed(1)} 100V${(100 - (v / peak) * 94).toFixed(1)}h${(slot - gap).toFixed(1)}V100Z`).join('')
  }, [data, a, b]) // eslint-disable-line react-hooks/exhaustive-deps

  const readout = (text: string) => (dragging ? text : <Swap id={text}>{text}</Swap>)
  const edgeValue = (v: number) => format(v)
  const pathMove = reduced ? transitions.instant : spring.smooth

  const chart = (cls: string, extra?: { clip?: typeof clip }) => (
    <motion.svg className={cls} viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true" style={extra?.clip ? { clipPath: extra.clip } : undefined}>
      <motion.path className={s.area} initial={false} animate={{ d: path.area }} transition={pathMove} />
      <motion.path className={s.line} initial={false} animate={{ d: path.line }} transition={pathMove} fill="none" vectorEffect="non-scaling-stroke" strokeLinejoin="miter" />
    </motion.svg>
  )

  return (
    <section data-house className={cx(s.root, className)} role="group" aria-label={label} aria-disabled={disabled || undefined} data-disabled={disabled || undefined}>
      {title && (
        <header className={s.head}>
          <span className={s.metric}>{title}</span>
          {delta !== null && (
            <span className={s.delta} data-down={delta < 0 || undefined}>
              {delta < 0 ? <TrendingDown aria-hidden="true" /> : <TrendingUp aria-hidden="true" />}
              <span className={s.deltaValue}>{delta < 0 ? '' : '+'}{delta.toFixed(1)}%</span>
              <span className={s.deltaText}>against the {len} days before</span>
            </span>
          )}
        </header>
      )}

      <div className={s.lead}>
        {title && (
          <div className={s.summary}>
            <span className={s.total}><InlineCounter value={total} label={`${title} in window`} /></span>
            <span className={s.totalNote}>in the chosen period</span>
          </div>
        )}
        <dl className={s.readouts} aria-hidden="true">
          <div className={s.cell}>
            <dt className={s.cellLabel}>From</dt>
            <dd className={s.cellValue}>{readout(format(a))}</dd>
          </div>
          {formatSpan && (
            <div className={s.cell}>
              <dt className={s.cellLabel}>Length</dt>
              <dd className={s.cellValue}>{readout(formatSpan(b - a))}</dd>
            </div>
          )}
          <div className={s.cell}>
            <dt className={s.cellLabel}>To</dt>
            <dd className={s.cellValue}>{readout(format(b))}</dd>
          </div>
        </dl>
      </div>

      <div className={s.daily} style={{ height: clamp(height, 64, 240) } as CSSProperties} aria-hidden="true">
        <motion.svg className={s.bars} viewBox="0 0 1000 100" preserveAspectRatio="none" initial={reduced ? false : { opacity: 0, scaleY: 0.92 }} animate={{ opacity: 1, scaleY: 1 }} transition={reduced ? transitions.instant : transitions.enter}>
          <path d={bars} />
        </motion.svg>
      </div>

      <div className={s.navigator}>
        <div ref={plot} className={s.plot} onPointerDown={onPlotDown} onPointerMove={onMove} onPointerUp={up} onPointerCancel={up}>
          {chart(s.muted)}
          {chart(s.bright, { clip })}
          {live && <span className={s.live} style={{ top: `${path.endY}%` }} aria-hidden="true" />}
          <motion.div className={s.frame} style={{ left: framePos, width }} data-dragging={dragging || undefined}>
            <span
              className={cx(s.edge, s.edgeStart)}
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label={`${label} start`}
              aria-valuemin={Math.max(min, shown[1] - hi)}
              aria-valuemax={shown[1] - lo}
              aria-valuenow={a}
              aria-valuetext={edgeValue(a)}
              onPointerDown={down('start')}
              onKeyDown={onKey('start')}
            />
            <span
              className={s.grip}
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label={`${label} window`}
              aria-valuemin={min}
              aria-valuemax={top - (b - a)}
              aria-valuenow={a}
              aria-valuetext={`${edgeValue(a)} to ${edgeValue(b)}`}
              onPointerDown={down('move')}
              onKeyDown={onKey('move')}
            />
            <span
              className={cx(s.edge, s.edgeStop)}
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label={`${label} end`}
              aria-valuemin={shown[0] + lo}
              aria-valuemax={Math.min(top, shown[0] + hi)}
              aria-valuenow={b}
              aria-valuetext={edgeValue(b)}
              onPointerDown={down('end')}
              onKeyDown={onKey('end')}
            />
          </motion.div>
        </div>

        {ticks.length > 0 && (
          <div className={s.ticks} aria-hidden="true">
            {ticks.map((t) => (
              <span key={t.value} className={s.tick} style={{ left: `${pct(t.value)}%` }}>{t.label}</span>
            ))}
          </div>
        )}
      </div>

      {presets.length > 0 && (
        <div className={s.foot}>
          <span className={s.footLabel} aria-hidden="true">Period length</span>
          <div className={s.presets} role="radiogroup" aria-label="Period length" onKeyDown={onPresetKey}>
            {presets.map((p, i) => {
              const on = p.label === activePreset
              return (
                <button
                  key={p.label}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on || (!activePreset && i === 0) ? 0 : -1}
                  className={s.preset}
                  data-on={on || undefined}
                  disabled={disabled}
                  onClick={() => { if (!disabled) setPreset(p.span) }}
                >
                  {on && <motion.span layoutId={`${uid}-mark`} className={s.mark} transition={reduced ? transitions.instant : transitions.layout} aria-hidden="true" />}
                  {p.label}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}

export default TimeWindow
