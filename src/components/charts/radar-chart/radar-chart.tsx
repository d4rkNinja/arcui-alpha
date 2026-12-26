'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { DataTable, useWidth } from '../core/chart'
import { polar, seriesColor } from '../core/scale'
import s from './radar-chart.module.css'

export type RadarAxis = { key: string; label: string; max?: number }
export type RadarSeries = { key: string; label: string; values: number[] }

const sampleAxes: RadarAxis[] = [
  { key: 'talent', label: 'Talent pool' },
  { key: 'afford', label: 'Affordability' },
  { key: 'transit', label: 'Transit' },
  { key: 'timezone', label: 'Time zone fit' },
  { key: 'life', label: 'Quality of life' },
  { key: 'tax', label: 'Tax climate' },
]
const sampleSeries: RadarSeries[] = [{ key: 'lisbon', label: 'Lisbon', values: [66, 79, 71, 89, 88, 69] }]
const sampleRivals: RadarSeries[] = [
  { key: 'berlin', label: 'Berlin', values: [89, 59, 93, 81, 80, 49] },
  { key: 'toronto', label: 'Toronto', values: [70, 62, 82, 86, 78, 58] },
  { key: 'austin', label: 'Austin', values: [80, 52, 45, 70, 74, 66] },
]

const GLIDE = (duration.considered * 1000) / 3
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function useGlide(target: number[], instant: boolean, initial: number[]) {
  const [value, setValue] = useState(initial)
  useEffect(() => {
    if (instant) {
      setValue(target)
      return
    }
    let raf = 0
    let prev = performance.now()
    let current = value
    const tick = (now: number) => {
      const dt = Math.min(now - prev, 64)
      prev = now
      const k = 1 - Math.exp(-dt / GLIDE)
      let done = true
      const next = target.map((x, i) => {
        const y = current[i] ?? x
        const d = x - y
        if (Math.abs(d) > 0.001) done = false
        return y + d * k
      })
      current = done ? target : next
      setValue(current)
      if (!done) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, instant])
  return value
}

/** Greedy word wrap for axis labels. */
function wrap(text: string, max: number) {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1]
    if (last !== undefined && (last + ' ' + word).length <= max) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

export type RadarChartProps = {
  /** Measures around the web, clockwise from the top: { key, label, max? }. At least three. */
  axes?: RadarAxis[]
  /** Profiles that are always shown. They take the series hues in order. */
  series?: RadarSeries[]
  /** Profiles to compare against. A picker chooses one; swapping it morphs its shape. */
  rivals?: RadarSeries[]
  /** Heading above the picker. */
  title?: string
  /** What is compared. Names the chart for assistive technology and the table. */
  label?: string
  /** Default top of every axis. */
  max?: number
  /** Concentric guides. */
  rings?: number
  /** Largest web diameter in pixels. It shrinks to fit narrow containers. */
  size?: number
  /** Formats values in the tooltip and table. */
  formatValue?: (value: number, axis: RadarAxis) => string
  /** Controlled key of the chosen rival. */
  rival?: string
  /** Initial rival key when uncontrolled. */
  defaultRival?: string
  /** Called when the rival changes. */
  onRivalChange?: (key: string) => void
  /** Controlled axis in focus. */
  activeAxis?: string | null
  /** Called as the axis in focus changes. */
  onActiveAxisChange?: (key: string | null) => void
  /** Profile names with a line key. Hovering or pressing one brings its shape forward. */
  legend?: boolean
  /** Message with fewer than three axes or no series. */
  emptyLabel?: string
  /** Extra class on the root. */
  className?: string
}

/** Two or three profiles on one web: shapes morph when you swap a profile, and a sweep across the axes compares values in place. */
export function RadarChart({
  axes = sampleAxes,
  series = sampleSeries,
  rivals = series === sampleSeries ? sampleRivals : [],
  title = series === sampleSeries ? 'Compare Lisbon with' : 'Compare',
  label = 'Office locations',
  max = 100,
  rings = 4,
  size = 320,
  formatValue = (v: number) => String(v),
  rival: rivalProp,
  defaultRival = rivals[0]?.key,
  onRivalChange,
  activeAxis: activeProp,
  onActiveAxisChange,
  legend = true,
  emptyLabel = 'No data',
  className,
}: RadarChartProps) {
  const reduced = useReducedMotion()
  const hintId = useId()
  const [stageRef, width] = useWidth(520)
  const svgRef = useRef<SVGSVGElement>(null)
  const [innerRival, setInnerRival] = useState(defaultRival)
  const [innerActive, setInnerActive] = useState<string | null>(null)
  const [raised, setRaised] = useState<string | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)

  const n = axes.length
  const rivalKey = rivalProp ?? innerRival
  const rivalSeries = rivals.find((r) => r.key === rivalKey) ?? rivals[0]
  const profiles = useMemo(() => [...series, ...(rivalSeries ? [rivalSeries] : [])].slice(0, 3), [series, rivalSeries])
  const empty = n < 3 || profiles.length === 0

  const activeKey = activeProp === undefined ? innerActive : activeProp
  const active = activeKey ? axes.findIndex((a) => a.key === activeKey) : -1
  const setActive = (i: number | null) => {
    const key = i === null ? null : (axes[i]?.key ?? null)
    if (activeProp === undefined) setInnerActive(key)
    onActiveAxisChange?.(key)
  }

  const labelRoom = clamp(width * 0.2, 52, 108)
  const labelVert = 34
  const R = clamp(Math.min((width - 2 * labelRoom) / 2, size / 2), 56, size / 2)
  const W = Math.max(width, 2 * (R + labelRoom))
  const H = 2 * (R + labelVert)
  const cx = W / 2
  const cy = H / 2

  const target = useMemo(() => profiles.flatMap((p) => axes.map((a, i) => clamp((p.values[i] ?? 0) / (a.max ?? max), 0, 1))), [profiles, axes, max]) // eslint-disable-line react-hooks/exhaustive-deps
  const initial = useMemo(() => (reduced ? target : target.map(() => 0)), []) // eslint-disable-line react-hooks/exhaustive-deps
  const vec = useGlide(target, reduced, initial)

  const pt = (i: number, r: number) => polar(cx, cy, r, i / n)
  const poly = (radii: number[]) => `M${radii.map((r, i) => pt(i, r).join(',')).join('L')}Z`
  const shapeAt = (p: number) => poly(axes.map((_, i) => (vec[p * n + i] ?? 0) * R))

  const focusKey = raised ?? pinned
  const order = profiles.map((_, i) => i).sort((a, b) => (profiles[a]?.key === focusKey ? 1 : 0) - (profiles[b]?.key === focusKey ? 1 : 0))

  const at = (e: PointerEvent) => {
    const box = svgRef.current?.getBoundingClientRect()
    if (!box) return
    const dx = e.clientX - box.left - cx
    const dy = e.clientY - box.top - cy
    const turns = (Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1
    setActive(Math.round(turns * n) % n)
  }
  const onKey = (e: KeyboardEvent) => {
    const cur = active
    const next: Record<string, number | null> = {
      ArrowRight: cur < 0 ? 0 : (cur + 1) % n, ArrowDown: cur < 0 ? 0 : (cur + 1) % n,
      ArrowLeft: cur < 0 ? n - 1 : (cur - 1 + n) % n, ArrowUp: cur < 0 ? n - 1 : (cur - 1 + n) % n,
      Home: 0, End: n - 1, Escape: null,
    }
    if (!(e.key in next)) return
    e.preventDefault()
    setActive(next[e.key] ?? null)
  }

  const announce = active >= 0 && axes[active] ? `${axes[active].label}: ${profiles.map((p) => `${p.label} ${formatValue(p.values[active] ?? 0, axes[active])}`).join(', ')}` : ''
  const maxLabel = Math.max(6, Math.floor((labelRoom - 8) / 6.4))

  let tipPos = { x: 0, y: 0 }
  if (active >= 0) {
    const t = active / n
    const sin = Math.sin(t * 2 * Math.PI)
    const cos = Math.cos(t * 2 * Math.PI)
    const r = R + 14 + Math.abs(sin) * (labelRoom + 70) + Math.abs(cos) * 64
    const [x, y] = polar(cx, cy, r, t)
    tipPos = { x: clamp(x, 76, W - 76), y }
  }

  return (
    <div className={[s.root, className].filter(Boolean).join(' ')}>
      <figure className={s.card}>
        <figcaption className={s.head}>
          <h3 className={s.title}>{title}</h3>
          {rivals.length > 1 && (
            <SegmentedControl
              label="Compare with"
              options={rivals.map((r) => ({ value: r.key, label: r.label }))}
              value={rivalSeries?.key ?? ''}
              onValueChange={(v) => {
                if (rivalProp === undefined) setInnerRival(v)
                onRivalChange?.(v)
              }}
            />
          )}
        </figcaption>

        {empty ? (
          <div className={s.empty}>{emptyLabel}</div>
        ) : (
          <div className={s.stage} ref={stageRef} style={{ height: H }}>
            <div
              className={s.plot}
              role="group"
              tabIndex={0}
              aria-label={label}
              aria-roledescription="radar chart"
              aria-describedby={hintId}
              style={{ width: W, height: H }}
              onKeyDown={onKey}
              onFocus={(e) => e.target === e.currentTarget && active < 0 && setActive(0)}
              onBlur={(e) => e.target === e.currentTarget && setActive(null)}
              onPointerMove={at}
              onPointerDown={at}
              onPointerLeave={() => setActive(null)}
            >
              <span id={hintId} className={s.live}>Arrow keys move between axes. Home and End jump to the first or last axis. Escape clears.</span>
              <svg ref={svgRef} className={s.svg} width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
                {Array.from({ length: rings }, (_, k) => (
                  <path key={k} className={s.ring} d={poly(axes.map(() => (R * (k + 1)) / rings))} />
                ))}
                {axes.map((a, i) => {
                  const [x, y] = pt(i, R)
                  return <line key={a.key} className={[s.spoke, active === i ? s.spokeOn : ''].filter(Boolean).join(' ')} x1={cx} y1={cy} x2={x} y2={y} />
                })}
                {order.map((p) => {
                  const profile = profiles[p]
                  if (!profile) return null
                  const color = seriesColor(p)
                  const dim = focusKey !== null && focusKey !== profile.key
                  return <path key={`shape-${p}`} className={s.shape} d={shapeAt(p)} fill={color} fillOpacity={0.12} stroke={color} style={{ opacity: dim ? 0.35 : 1 }} />
                })}
                {active >= 0 &&
                  profiles.map((p, pi) => {
                    const [x, y] = pt(active, (vec[pi * n + active] ?? 0) * R)
                    return <circle key={p.key} className={s.marker} cx={x} cy={y} r={4.5} fill={seriesColor(pi)} />
                  })}
                {axes.map((a, i) => {
                  const t = i / n
                  const [x, y] = polar(cx, cy, R + 14, t)
                  const sin = Math.sin(t * 2 * Math.PI)
                  const anchor = Math.abs(sin) < 0.2 ? 'middle' : sin > 0 ? 'start' : 'end'
                  const lines = wrap(a.label, maxLabel)
                  const cos = Math.cos(t * 2 * Math.PI)
                  const lift = cos > 0.5 ? -(lines.length - 1) : cos < -0.5 ? 0 : -(lines.length - 1) / 2
                  return (
                    <text key={a.key} className={[s.axis, active === i ? s.axisOn : ''].filter(Boolean).join(' ')} x={x} y={y} textAnchor={anchor} dominantBaseline="middle">
                      {lines.map((line, li) => (
                        <tspan key={li} x={x} dy={li === 0 ? `${lift * 1.25}em` : '1.25em'}>{line}</tspan>
                      ))}
                    </text>
                  )
                })}
              </svg>
              <AnimatePresence>
                {active >= 0 && axes[active] && (
                  <motion.div
                    key="tip"
                    className={s.tip}
                    initial={reduced ? false : { opacity: 0, left: tipPos.x, top: tipPos.y }}
                    animate={{ opacity: 1, left: tipPos.x, top: tipPos.y }}
                    exit={{ opacity: 0 }}
                    transition={reduced ? transitions.instant : transitions.press}
                    aria-hidden="true"
                  >
                    <div className={s.tipTitle}>{axes[active].label}</div>
                    {profiles.map((p, pi) => (
                      <div key={p.key} className={s.tipRow}>
                        <span className={s.tipName}>
                          <span className={s.line} style={{ '--hue': seriesColor(pi) } as CSSProperties} />
                          {p.label}
                        </span>
                        <b>{formatValue(p.values[active] ?? 0, axes[active])}</b>
                      </div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}

        {legend && !empty && (
          <ul className={s.legend} aria-label="Profiles">
            {profiles.map((p, pi) => (
              <li key={p.key}>
                <button
                  type="button"
                  className={s.key}
                  aria-pressed={pinned === p.key}
                  onPointerEnter={() => setRaised(p.key)}
                  onPointerLeave={() => setRaised(null)}
                  onFocus={() => setRaised(p.key)}
                  onBlur={() => setRaised(null)}
                  onClick={() => setPinned((cur) => (cur === p.key ? null : p.key))}
                >
                  <span className={s.line} style={{ '--hue': seriesColor(pi) } as CSSProperties} aria-hidden="true" />
                  {p.label}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className={s.live} role="status" aria-live="polite">
          {announce}
        </div>
        <DataTable caption={label} head={['Measure', ...profiles.map((p) => p.label)]} rows={axes.map((a, i) => [a.label, ...profiles.map((p) => formatValue(p.values[i] ?? 0, a))])} />
      </figure>
    </div>
  )
}
