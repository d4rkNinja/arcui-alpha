'use client'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { duration } from '../../../design-system/tokens/tokens'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartState, chartStyles, DataTable, useWidth } from '../core/chart'
import { polar, seriesColor } from '../core/scale'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import s from './radar-chart.module.css'

export type RadarAxis = { key: string; label: string; max?: number }
export type RadarSeries = { key: string; label: string; values: number[] }

const sampleAxes: RadarAxis[] = [
  { key: 'tests', label: 'Tests' },
  { key: 'deploys', label: 'Deploys' },
  { key: 'uptime', label: 'Uptime' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'incidents', label: 'Incidents' },
  { key: 'docs', label: 'Docs' },
]
const sampleSeries: RadarSeries[] = [{ key: 'platform', label: 'Platform', values: [86, 78, 96, 74, 82, 68] }]
const sampleRivals: RadarSeries[] = [
  { key: 'payments', label: 'Payments', values: [72, 58, 98, 80, 91, 74] },
  { key: 'mobile', label: 'Mobile', values: [60, 90, 88, 85, 62, 48] },
  { key: 'data', label: 'Data', values: [78, 52, 90, 55, 70, 88] },
]

const GLIDE = (duration.considered * 1000) / 3
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / (values.length || 1)
const tenth = (v: number) => Math.round(v * 10) / 10

/** Eases every radius towards its target, so a new profile morphs from the old shape, even mid-flight. */
function useGlide(target: number[], instant: boolean) {
  const [value, setValue] = useState(() => target.map(() => 0))
  const latest = useRef(value)
  useEffect(() => {
    if (instant) return
    let raf = 0
    let prev = performance.now()
    const tick = (now: number) => {
      const k = 1 - Math.exp(-Math.min(now - prev, 64) / GLIDE)
      prev = now
      let done = true
      const next = target.map((x, i) => {
        const y = latest.current[i] ?? x
        if (Math.abs(x - y) > 0.001) done = false
        return y + (x - y) * k
      })
      latest.current = done ? target : next
      setValue(latest.current)
      if (!done) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, instant])
  return instant ? target : value
}

export type RadarChartProps = {
  /** Measures around the web, clockwise from the top: { key, label, max? }. At least three. Keep labels short. */
  axes?: RadarAxis[]
  /** Profiles that are always shown. They take the series hues in order, and the first one leads the headline. */
  series?: RadarSeries[]
  /** Profiles to compare against. A switch beside the title chooses one; swapping it morphs its shape. */
  rivals?: RadarSeries[]
  /** Card title. */
  title?: string
  /** One quiet line under the title. */
  detail?: string
  /** What is compared. Names the chart for assistive technology and the table. */
  label?: string
  /** Default top of every axis. */
  max?: number
  /** Concentric guides. */
  rings?: number
  /** Largest web diameter in pixels. It shrinks to fit narrow containers. */
  size?: number
  /** Formats values on the web, in the headline and in the table. */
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
  /** Profile keys under the web. Pointing at or pressing one brings its shape forward. */
  legend?: boolean
  /** Message with fewer than three axes or no series. */
  emptyLabel?: string
  /** Extra class on the card. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

/** Two profiles on one web. The headline compares the averages, and reading a measure compares that measure in place. */
export function RadarChart({
  axes = sampleAxes,
  series = sampleSeries,
  rivals = series === sampleSeries ? sampleRivals : [],
  title = series === sampleSeries ? 'Team scorecard' : 'Compare',
  detail = series === sampleSeries ? 'Platform against one other team' : undefined,
  label = 'Engineering scores',
  max = 100,
  rings = 4,
  size = 420,
  formatValue,
  rival: rivalProp,
  defaultRival = rivals[0]?.key,
  onRivalChange,
  activeAxis: activeProp,
  onActiveAxisChange,
  legend = true,
  emptyLabel = 'No scores yet',
  className,
  loading = false,
}: RadarChartProps) {
  const reduced = useReducedMotion()
  const hintId = useId()
  const [stageRef, width] = useWidth(520)
  const [innerRival, setInnerRival] = useState(defaultRival)
  const [innerActive, setInnerActive] = useState<string | null>(null)
  const [raised, setRaised] = useState<string | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)

  const n = axes.length
  const rivalKey = rivalProp ?? innerRival
  const rivalSeries = rivals.find((r) => r.key === rivalKey) ?? rivals[0]
  const profiles = useMemo(() => [...series, ...(rivalSeries ? [rivalSeries] : [])].slice(0, 3), [series, rivalSeries])
  const empty = n < 3 || profiles.length === 0
  const print = (value: number, axis: RadarAxis) => (formatValue ? formatValue(value, axis) : String(value))

  const activeKey = activeProp === undefined ? innerActive : activeProp
  const active = activeKey ? axes.findIndex((a) => a.key === activeKey) : -1
  const setActive = (i: number | null) => {
    const key = i === null ? null : (axes[i]?.key ?? null)
    if (activeProp === undefined) setInnerActive(key)
    onActiveAxisChange?.(key)
  }

  const labelRoom = clamp(width * 0.2, 60, 104)
  const R = clamp(Math.min(width / 2 - labelRoom, size / 2), 56, size / 2)
  const W = Math.max(width, 2 * (R + labelRoom))
  const H = 2 * R + 112
  const cx = W / 2
  const cy = H / 2

  const target = useMemo(() => profiles.flatMap((p) => axes.map((a, i) => clamp((p.values[i] ?? 0) / (a.max ?? max), 0, 1))), [profiles, axes, max])
  const vec = useGlide(target, reduced)

  const pt = (i: number, r: number) => polar(cx, cy, r, i / n)
  const poly = (radii: number[]) => `M${radii.map((r, i) => pt(i, r).join(',')).join('L')}Z`
  const shapeAt = (p: number) => poly(axes.map((_, i) => (vec[p * n + i] ?? 0) * R))

  // A pinned or pointed series that is no longer compared must not leave the others dimmed.
  const present = (key: string | null) => (profiles.some((p) => p.key === key) ? key : null)
  const kept = present(pinned)
  const focusKey = present(raised) ?? kept
  const order = profiles.map((_, i) => i).sort((a, b) => (profiles[a]?.key === focusKey ? 1 : 0) - (profiles[b]?.key === focusKey ? 1 : 0))

  const at = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - box.left - cx
    const dy = e.clientY - box.top - cy
    const turns = (Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1
    setActive(Math.round(turns * n) % n)
  }
  const onKey = (e: KeyboardEvent) => {
    const forward = active < 0 ? 0 : (active + 1) % n
    const back = active < 0 ? n - 1 : (active - 1 + n) % n
    const next: Record<string, number | null> = { ArrowRight: forward, ArrowDown: forward, ArrowLeft: back, ArrowUp: back, Home: 0, End: n - 1, Escape: null }
    if (!(e.key in next)) return
    e.preventDefault()
    setActive(next[e.key] ?? null)
  }

  const [lead, other] = [profiles[0], profiles[1]]
  const axis = active >= 0 ? axes[active] : undefined
  const read = (p: RadarSeries) => (axis ? (p.values[active] ?? 0) : tenth(mean(axes.map((_, i) => p.values[i] ?? 0))))
  const value = lead ? read(lead) : 0
  const gap = lead && other ? tenth(value - read(other)) : null
  const sameScale = axes.every((a) => (a.max ?? max) === (axes[0]?.max ?? max))
  const announce = axis ? `${axis.label}: ${profiles.map((p) => `${p.label} ${print(p.values[active] ?? 0, axis)}`).join(', ')}` : ''

  return (
    <ChartCard
      title={title}
      detail={detail}
      className={className}
      actions={rivals.length > 1 && (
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
    >
      {sameScale && (
        <ChartHeadline
          loading={loading}
          empty={empty}
          value={value}
          decimals={Number.isInteger(value) ? 0 : 1}
          text={formatValue && axes[0] ? formatValue(value, axis ?? axes[0]) : undefined}
          unit={`of ${axis?.max ?? max}`}
          change={gap === null || !other ? null : { change: gap, text: `${gap > 0 ? '+' : ''}${gap} vs ${other.label}` }}
          caption={lead && `${lead.label} ${axis ? `on ${axis.label.toLowerCase()}` : `average across ${n} measures`}${other ? `. ${other.label}: ${read(other)}` : ''}`}
        />
      )}

      <div className={s.body} ref={stageRef}>
        {loading ? <ChartState state="loading" shape="ring" height={H} /> : empty ? <ChartState state="empty" shape="ring" height={H} message={emptyLabel} /> : (
          <div
            className={s.plot}
            role="group"
            tabIndex={0}
            aria-label={label}
            aria-roledescription="radar chart"
            aria-describedby={hintId}
            style={{ height: H }}
            onKeyDown={onKey}
            onFocus={(e) => e.currentTarget.matches(':focus-visible') && active < 0 && setActive(0)}
            onBlur={() => setActive(null)}
          >
            <span id={hintId} className={chartStyles.srTable}>Arrow keys step around the measures. Home and End jump to the first or last measure. Escape clears.</span>
            <svg className={s.svg} width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" onPointerMove={at} onPointerDown={at} onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}>
              {Array.from({ length: rings }, (_, k) => (
                <path key={k} className={s.ring} d={poly(axes.map(() => (R * (k + 1)) / rings))} />
              ))}
              {axes.map((a, i) => {
                const [x, y] = pt(i, R)
                return <line key={a.key} className={s.spoke} data-on={active === i || undefined} x1={cx} y1={cy} x2={x} y2={y} />
              })}
              {order.map((p) => {
                const profile = profiles[p]
                if (!profile) return null
                const color = seriesColor(p)
                return (
                  <g key={p} className={s.profile} data-dim={(focusKey !== null && focusKey !== profile.key) || undefined}>
                    <path className={s.shape} d={shapeAt(p)} fill={color} stroke={color} />
                    {axes.map((a, i) => {
                      const [x, y] = pt(i, (vec[p * n + i] ?? 0) * R)
                      return <circle key={a.key} className={s.marker} data-on={active === i || undefined} cx={x} cy={y} fill={color} />
                    })}
                  </g>
                )
              })}
              {axes.map((a, i) => {
                const t = i / n
                const [x, y] = polar(cx, cy, R + 16, t)
                const sin = Math.sin(t * 2 * Math.PI)
                const cos = Math.cos(t * 2 * Math.PI)
                const anchor = Math.abs(sin) < 0.2 ? 'middle' : sin > 0 ? 'start' : 'end'
                // Two lines, name then scores: sit them above, below or beside the spoke's end.
                const lift = cos > 0.6 ? '-1.6em' : cos < -0.6 ? '0.4em' : '-0.6em'
                return (
                  <text key={a.key} className={s.axis} data-on={active === i || undefined} x={x} y={y} textAnchor={anchor} dominantBaseline="middle">
                    <tspan x={x} dy={lift}>{a.label}</tspan>
                    <tspan x={x} dy="1.35em">
                      {profiles.map((p, pi) => (
                        <tspan key={p.key}>
                          {pi > 0 && <tspan className={s.slash}> / </tspan>}
                          <tspan className={s.score} fill={seriesColor(pi)}>{print(p.values[i] ?? 0, a)}</tspan>
                        </tspan>
                      ))}
                    </tspan>
                  </text>
                )
              })}
            </svg>
          </div>
        )}
      </div>

      {legend && !empty && !loading && (
        <ul className={s.legend} aria-label="Profiles">
          {profiles.map((p, pi) => (
            <li key={p.key}>
              <button
                type="button"
                className={chartStyles.key}
                aria-pressed={kept === p.key || kept === null}
                style={{ '--series': seriesColor(pi) } as CSSProperties}
                onPointerEnter={(e) => e.pointerType !== 'touch' && setRaised(p.key)}
                onPointerLeave={() => setRaised(null)}
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && setRaised(p.key)}
                onBlur={() => setRaised(null)}
                onClick={() => setPinned((cur) => (cur === p.key ? null : p.key))}
              >
                <span className={chartStyles.swatch} aria-hidden="true" />
                {p.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className={chartStyles.srTable} role="status" aria-live="polite">{announce}</div>
      <DataTable caption={label} head={['Measure', ...profiles.map((p) => p.label)]} rows={axes.map((a, i) => [a.label, ...profiles.map((p) => print(p.values[i] ?? 0, a))])} />
    </ChartCard>
  )
}

export { RadarChartDemo } from './radar-chart-demo'
