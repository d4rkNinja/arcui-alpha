'use client'
import { ArrowDownRight } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Switch } from '../../inputs/switch/switch'
import { ChartState, DataTable, useWidth } from '../core/chart'
import { seriesColor } from '../core/scale'
import { ChartCard, ChartDemo, ChartHeadline } from '../radial-chart/radial-chart-card'
import s from './funnel-chart.module.css'

export type FunnelStage = { key: string; label: string; value?: number; values?: Record<string, number> }
export type FunnelSegment = { key: string; label: string }

const sampleStages: FunnelStage[] = [
  { key: 'pricing', label: 'Pricing page', values: { desktop: 7800, mobile: 4200 } },
  { key: 'signup', label: 'Signed up', values: { desktop: 4700, mobile: 1800 } },
  { key: 'verified', label: 'Email verified', values: { desktop: 3300, mobile: 1000 } },
  { key: 'project', label: 'Project created', values: { desktop: 2300, mobile: 480 } },
  { key: 'invited', label: 'Team invited', values: { desktop: 1190, mobile: 200 } },
]
const sampleSegments: FunnelSegment[] = [
  { key: 'desktop', label: 'Desktop' },
  { key: 'mobile', label: 'Mobile' },
]

const GLIDE = (duration.considered * 1000) / 3
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const compactFormat = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const compact = (v: number) => compactFormat.format(v)
const full = (v: number) => Math.round(v).toLocaleString('en-US')
const pct = (x: number) => (x * 100 < 10 ? (x * 100).toFixed(1) : String(Math.round(x * 100)))
const SLOT_V = 92
const SPAN = 0.33
const GAP = 2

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
        if (Math.abs(d) > 0.01) done = false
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

export type FunnelChartProps = {
  /** Ordered steps: { key, label, value?, values? }. Use value without segments, values keyed by segment with them. */
  stages?: FunnelStage[]
  /** Parts of every step, such as audience groups: { key, label }. Leave it out for one total per step. */
  segments?: FunnelSegment[]
  /** The card title. Also names the chart and the table. */
  label?: string
  /** One quiet line under the title. */
  detail?: string
  /** Last step over first step in the period before, from 0 to 1. Shows the change beside the headline. */
  previous?: number
  /** Noun after counts in the tooltip and table, such as "visits". */
  unit?: string
  /** "total" draws one band, "split" stacks every segment with a gap, a segment key isolates it. Controlled. */
  view?: string
  /** Initial view when uncontrolled. */
  defaultView?: string
  /** Called when the view changes. */
  onViewChange?: (view: string) => void
  /** Dots that stream through the band, with the real drop-off falling away at each step. Controlled. */
  flow?: boolean
  /** Initial flow state when uncontrolled. */
  defaultFlow?: boolean
  /** Called when the Flow switch changes. */
  onFlowChange?: (on: boolean) => void
  /** Auto turns the funnel vertical below 420px of container width. */
  orientation?: 'auto' | 'horizontal' | 'vertical'
  /** Band area thickness in pixels when horizontal. */
  height?: number
  /** Formats counts in the ledger. Defaults to compact numbers. */
  formatValue?: (value: number) => string
  /** Controlled step in focus. */
  activeIndex?: number | null
  /** Called as the step in focus changes. */
  onActiveChange?: (index: number | null) => void
  /** Shows the segment picker and the Flow switch. */
  controls?: boolean
  /** Message when the first step is zero. */
  emptyLabel?: string
  /** Extra class on the root. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

/** A tapered conversion funnel under a headline rate: counts above each step, losses between them, a segment split that morphs the band and dots that stream through it. */
export function FunnelChart({
  stages = sampleStages,
  segments = stages === sampleStages ? sampleSegments : undefined,
  label = 'Signup funnel',
  detail = 'Pricing page to first teammate, last 30 days',
  previous = stages === sampleStages ? 0.102 : undefined,
  unit = 'visitors',
  view: viewProp,
  defaultView = 'total',
  onViewChange,
  flow: flowProp,
  defaultFlow = true,
  onFlowChange,
  orientation = 'auto',
  height = 184,
  formatValue = compact,
  activeIndex: activeProp,
  onActiveChange,
  controls = true,
  emptyLabel = 'No visitors recorded',
  className, loading = false,
}: FunnelChartProps) {
  const reduced = useReducedMotion()
  const hintId = useId()
  const [rootRef, rootW] = useWidth(612)
  const [areaRef, areaW] = useWidth(612)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [innerView, setInnerView] = useState(defaultView)
  const [innerFlow, setInnerFlow] = useState(defaultFlow)
  const [innerActive, setInnerActive] = useState<number | null>(null)
  const [inView, setInView] = useState(false)

  const n = stages.length
  const view = viewProp ?? innerView
  const flowOn = flowProp ?? innerFlow
  const active = activeProp === undefined ? innerActive : activeProp
  const setView = (v: string) => {
    if (viewProp === undefined) setInnerView(v)
    onViewChange?.(v)
  }
  const setActive = (i: number | null) => {
    if (activeProp === undefined) setInnerActive(i)
    onActiveChange?.(i)
  }
  const segs = segments ?? []
  const split = view === 'split' && segs.length > 1
  const isolated = segs.some((g) => g.key === view) ? view : undefined
  const vertical = orientation === 'vertical' || (orientation === 'auto' && rootW < 420)

  const valueOf = (st: FunnelStage, key?: string) => (key ? (st.values?.[key] ?? 0) : (st.value ?? Object.values(st.values ?? {}).reduce((a, b) => a + b, 0)))
  const totals = stages.map((st) => valueOf(st))
  const mainVals = split || !isolated ? totals : stages.map((st) => valueOf(st, isolated))
  const base = mainVals[0] || 1
  const empty = (totals[0] ?? 0) <= 0

  const slot = vertical ? SLOT_V : areaW / Math.max(n, 1)
  const L = slot * n
  const cross = vertical ? areaW : height
  const Tm = Math.max(cross - 8, 4)
  const bandCount = segs.length + 1

  const target = useMemo(() => {
    const out: number[] = []
    const t = mainVals.map((v) => Math.max((Tm * v) / base, v > 0 ? 1 : 0))
    t.forEach((x) => out.push(-x / 2, x / 2))
    segs.forEach((_g, k) => {
      stages.forEach((st) => {
        if (!split) {
          out.push(0, 0)
          return
        }
        const total0 = totals[0] || 1
        const sizes = segs.map((sg) => (Tm * valueOf(st, sg.key)) / total0)
        const start = -sizes.reduce((a, b) => a + b, 0) / 2
        const before = sizes.slice(0, k).reduce((a, b) => a + b, 0)
        const top = start + before + (k > 0 ? GAP / 2 : 0)
        const bottom = start + before + sizes[k] - (k < segs.length - 1 ? GAP / 2 : 0)
        out.push(top, Math.max(top, bottom))
      })
    })
    mainVals.forEach((v) => out.push(v))
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stages, segments, view, Tm])
  const initial = useMemo(() => (reduced ? target : target.map((v, i) => (i < 2 * n * bandCount ? 0 : v))), []) // eslint-disable-line react-hooks/exhaustive-deps
  const vec = useGlide(target, reduced, initial)
  const valuesAt = 2 * n * bandCount

  const f = (vals: number[], x: number) => {
    const hw = slot * SPAN
    for (let i = 0; i < n - 1; i++) {
      const a = (i + 0.5) * slot + hw
      const b = (i + 1.5) * slot - hw
      if (x <= a) return vals[i] ?? 0
      if (x < b) {
        const u = (x - a) / (b - a)
        const e = u * u * u * (u * (u * 6 - 15) + 10)
        return (vals[i] ?? 0) + ((vals[i + 1] ?? 0) - (vals[i] ?? 0)) * e
      }
    }
    return vals[n - 1] ?? 0
  }
  const bandPath = (b: number) => {
    const tops = Array.from({ length: n }, (_, i) => vec[(b * n + i) * 2] ?? 0)
    const bots = Array.from({ length: n }, (_, i) => vec[(b * n + i) * 2 + 1] ?? 0)
    const xs: number[] = []
    for (let x = 0; x < L; x += 3) xs.push(x)
    xs.push(L)
    const c = cross / 2
    const P = (m: number, off: number) => (vertical ? `${(c + off).toFixed(1)},${m.toFixed(1)}` : `${m.toFixed(1)},${(c + off).toFixed(1)}`)
    const top = xs.map((x, i) => `${i ? 'L' : 'M'}${P(x, f(tops, x))}`).join('')
    const bottom = [...xs].reverse().map((x) => `L${P(x, f(bots, x))}`).join('')
    return `${top}${bottom}Z`
  }

  const geo = useRef({ vec, mainVals, slot, L, cross, vertical, n })
  useEffect(() => {
    geo.current = { vec, mainVals, slot, L, cross, vertical, n }
  })
  useEffect(() => {
    const node = rootRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(([e]) => e && setInView(e.isIntersecting), { threshold: 0.1 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [rootRef])

  const showDots = flowOn && !reduced && !empty && inView && areaW > 0
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !showDots) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const cw = vertical ? cross : L
    const ch = vertical ? L : cross
    canvas.width = Math.round(cw * dpr)
    canvas.height = Math.round(ch * dpr)
    const rand = seeded(11)
    type Dot = { x: number; o: number; u: number; age: number }
    const exitX = (u: number) => {
      const g = geo.current
      let e = 0
      g.mainVals.forEach((v, j) => {
        if (u < v / (g.mainVals[0] || 1)) e = j
      })
      return e >= g.n - 1 ? Infinity : (e + 1) * g.slot
    }
    const spawn = (x: number): Dot => {
      let u = rand()
      for (let t = 0; t < 6 && exitX(u) <= x; t++) u = rand()
      return { x, o: (rand() - 0.5) * 0.9, u, age: -1 }
    }
    const total = 70
    const dots: Dot[] = Array.from({ length: total }, (_, i) => spawn(((i + rand()) / total) * (L || geo.current.L)))
    let color = getComputedStyle(canvas).color
    let lost = getComputedStyle(canvas).caretColor
    let raf = 0
    let prev = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const dt = Math.min(now - prev, 64) / 1000
      prev = now
      if (frame++ % 90 === 0) {
        color = getComputedStyle(canvas).color
        lost = getComputedStyle(canvas).caretColor
      }
      const g = geo.current
      const tops = Array.from({ length: g.n }, (_, i) => g.vec[i * 2] ?? 0)
      const bots = Array.from({ length: g.n }, (_, i) => g.vec[i * 2 + 1] ?? 0)
      const hw = g.slot * SPAN
      const at = (vals: number[], x: number) => {
        for (let i = 0; i < g.n - 1; i++) {
          const a = (i + 0.5) * g.slot + hw
          const b = (i + 1.5) * g.slot - hw
          if (x <= a) return vals[i] ?? 0
          if (x < b) {
            const u = (x - a) / (b - a)
            return (vals[i] ?? 0) + ((vals[i + 1] ?? 0) - (vals[i] ?? 0)) * (u * u * u * (u * (u * 6 - 15) + 10))
          }
        }
        return vals[g.n - 1] ?? 0
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, cw, ch)
      dots.forEach((dot, i) => {
        if (dot.age < 0) {
          dot.x += 70 * dt
          if (dot.x >= g.L) {
            dots[i] = spawn(0)
            return
          }
          if (dot.x >= exitX(dot.u)) dot.age = 0
        } else {
          dot.age += dt
          dot.x += 10 * dt
          if (dot.age > 0.8) {
            dots[i] = spawn(0)
            return
          }
        }
        const t0 = at(tops, dot.x)
        const t1 = at(bots, dot.x)
        const off = (t0 + t1) / 2 + dot.o * (t1 - t0) + (dot.age > 0 ? dot.age * 26 : 0)
        ctx.fillStyle = dot.age < 0 ? color : lost
        ctx.globalAlpha = dot.age < 0 ? 0.8 : 0.7 * (1 - dot.age / 0.8)
        ctx.beginPath()
        const c = g.cross / 2
        ctx.arc(g.vertical ? c + off : dot.x, g.vertical ? dot.x : c + off, 1.8, 0, Math.PI * 2)
        ctx.fill()
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ctx.clearRect(0, 0, cw, ch)
    }
  }, [showDots, L, cross, vertical])

  const kept = (i: number) => (i > 0 && (mainVals[i - 1] ?? 0) > 0 ? (mainVals[i] ?? 0) / (mainVals[i - 1] ?? 1) : 1)
  const drop = (i: number) => Math.round((1 - kept(i)) * 100)
  const conversion = (totals[0] ?? 0) > 0 ? (totals[n - 1] ?? 0) / (totals[0] ?? 1) : 0

  const describe = (i: number) => `${stages[i]?.label}: ${full(mainVals[i] ?? 0)} ${unit}${i > 0 ? `, ${pct(kept(i))}% carried on from the step before` : ''}${split ? `. ${segs.map((g) => `${g.label} ${full(valueOf(stages[i] as FunnelStage, g.key))}`).join(', ')}` : ''}`
  const step = active !== null && stages[active] ? active : null
  const announce = step !== null ? describe(step) : ''

  const onKey = (e: KeyboardEvent) => {
    const cur = active ?? -1
    const keys: Record<string, number | null> = {
      ArrowRight: cur + 1, ArrowDown: cur + 1, ArrowLeft: cur < 0 ? 0 : cur - 1, ArrowUp: cur < 0 ? 0 : cur - 1, Home: 0, End: n - 1, Escape: null,
    }
    if (!(e.key in keys)) return
    e.preventDefault()
    const next = keys[e.key]
    setActive(next === null || next === undefined ? null : clamp(next, 0, n - 1))
  }

  const colors = (k: number) => seriesColor(k)
  const shownRate = step !== null ? (mainVals[step] ?? 0) / base : (mainVals[n - 1] ?? 0) / base
  const points = previous === undefined || step !== null || isolated ? null : Math.round((conversion - previous) * 1000) / 10
  const caption = step !== null
    ? describe(step)
    : `${isolated ? `${segs.find((g) => g.key === isolated)?.label}: ` : ''}${full(mainVals[n - 1] ?? 0)} of ${full(mainVals[0] ?? 0)} ${unit} reached the ${stages[n - 1]?.label.toLowerCase()} step${points === null || previous === undefined ? '' : `, against ${(previous * 100).toFixed(1)}% before`}`

  const area = (
    <div className={s.area} ref={areaRef} style={{ height: vertical ? L : cross }}>
      <svg className={s.svg} width={vertical ? cross : L} height={vertical ? L : cross} aria-hidden="true">
        {Array.from({ length: n }, (_, i) => (
          <rect key={i} className={s.focusBar} rx="8" x={vertical ? 0 : i * slot} y={vertical ? i * slot : 0} width={vertical ? cross : slot} height={vertical ? slot : cross} style={{ opacity: active === i ? 1 : 0 }} />
        ))}
        <path className={s.band} d={bandPath(0)} fill="color-mix(in oklab, var(--series-1) 72%, var(--surface))" style={{ opacity: split ? 0 : 1 }} />
        {segs.map((g, k) => (
          <path key={g.key} className={s.band} d={bandPath(k + 1)} fill={`color-mix(in oklab, ${colors(k)} 76%, var(--surface))`} style={{ opacity: split ? 1 : 0 }} />
        ))}
        {Array.from({ length: n }, (_, i) => (
          <rect key={i} className={s.hit} x={vertical ? 0 : i * slot} y={vertical ? i * slot : 0} width={vertical ? cross : slot} height={vertical ? slot : cross} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)} />
        ))}
      </svg>
      <canvas ref={canvasRef} className={s.canvas} aria-hidden="true" style={{ display: showDots ? 'block' : 'none' }} />
    </div>
  )

  /** Upright layout: one block per step beside the band. */
  const heads = (
    <div className={s.heads} aria-hidden="true">
      {stages.map((st, i) => (
        <div key={st.key} className={[s.stage, active === i ? s.stageOn : ''].filter(Boolean).join(' ')} style={{ '--row': `${SLOT_V}px` } as CSSProperties} onPointerEnter={() => setActive(i)}>
          <span className={s.stageName}>{st.label}</span>
          <span className={s.stageValue}>{formatValue(Math.round(vec[valuesAt + i] ?? 0))}</span>
          <span className={s.stageSub}>{i === 0 ? 'Entry' : `${drop(i)}% lost here`}</span>
        </div>
      ))}
    </div>
  )

  /** Wide layout: a readout above each step of the band and the loss between steps below it. */
  const columns = { '--n': n } as CSSProperties
  const tops = (
    <div className={s.cells} style={columns} aria-hidden="true">
      {stages.map((st, i) => (
        <div key={st.key} className={s.cell} data-on={active === i || undefined} onPointerEnter={() => setActive(i)}>
          <span className={s.stageName}>{st.label}</span>
          <span className={s.stageValue}>{formatValue(Math.round(vec[valuesAt + i] ?? 0))}</span>
          <span className={s.stageSub}>{i === 0 ? 'Entry' : `${pct((mainVals[i] ?? 0) / base)}% of start`}</span>
        </div>
      ))}
    </div>
  )
  const losses = (
    <div className={s.losses} style={columns} aria-hidden="true">
      {stages.slice(1).map((st, i) => (
        <span key={st.key} className={s.loss} data-on={active === i + 1 || undefined} onPointerEnter={() => setActive(i + 1)}>
          <ArrowDownRight size={iconSize.sm} />{drop(i + 1)}%<span className={s.lossWord}> lost</span>
        </span>
      ))}
    </div>
  )

  return (
    <ChartCard
      className={className}
      title={label}
      detail={detail}
      actions={controls && segs.length > 0 ? (
        <SegmentedControl
          label="Audience"
          value={split ? 'split' : (isolated ?? 'total')}
          options={[{ value: 'total', label: 'All' }, ...segs.map((g) => ({ value: g.key, label: g.label })), ...(segs.length > 1 ? [{ value: 'split', label: 'Split' }] : [])]}
          onValueChange={setView}
        />
      ) : undefined}
    >
      <ChartHeadline
        loading={loading}
        empty={empty}
        value={shownRate * 100}
        decimals={1}
        suffix="%"
        change={points === null ? null : { change: points, text: `${points > 0 ? '+' : ''}${points} pts` }}
        caption={caption}
      />
      <div ref={rootRef} className={s.root}>
        {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} height={height + 112} shape="bars" message={emptyLabel} /> : (
          <div
            className={s.group}
            role="group"
            tabIndex={0}
            aria-label={label}
            aria-roledescription="funnel"
            aria-describedby={hintId}
            onKeyDown={onKey}
            onFocus={(e) => e.target === e.currentTarget && e.currentTarget.matches(':focus-visible') && active === null && setActive(0)}
            onBlur={(e) => e.target === e.currentTarget && setActive(null)}
            onPointerLeave={(e) => { if (e.pointerType !== 'touch') setActive(null) }}
          >
            <span id={hintId} className={s.live}>Arrow keys move between steps. Home and End jump to the first or last step. Escape clears.</span>
            {vertical ? (
              <div className={s.vertical}>
                {area}
                {heads}
              </div>
            ) : (
              <div className={s.horizontal}>
                {tops}
                {area}
                {losses}
              </div>
            )}
          </div>
        )}
      </div>

      {!loading && !empty && (split || (controls && !reduced)) && (
        <div className={s.foot}>
          {split ? (
            <ul className={s.legend} aria-label="Audiences">
              {segs.map((g, k) => (
                <li key={g.key}>
                  <span className={s.swatch} style={{ '--hue': colors(k) } as CSSProperties} aria-hidden="true" />
                  {g.label}
                </li>
              ))}
            </ul>
          ) : <span />}
          {controls && !reduced && <Switch label="Show flow" checked={flowOn} onCheckedChange={(on) => {
            if (flowProp === undefined) setInnerFlow(on)
            onFlowChange?.(on)
          }} />}
        </div>
      )}

      <div className={s.live} role="status" aria-live="polite">
        {announce}
      </div>
      <DataTable
        caption={`${label}: ${unit} per step`}
        head={['Stage', 'Total', ...segs.map((g) => g.label), 'Carried on from previous', 'Share of first']}
        rows={stages.map((st, i) => [st.label, full(totals[i] ?? 0), ...segs.map((g) => full(valueOf(st, g.key))), i > 0 ? `${pct((totals[i] ?? 0) / (totals[i - 1] || 1))}%` : '', `${pct((totals[i] ?? 0) / (totals[0] || 1))}%`])}
      />
    </ChartCard>
  )
}

/** The funnel card with its loading and empty states one click away. */
export function FunnelChartDemo() {
  return (
    <ChartDemo label="Funnel chart">
      {({ loading, empty }) => <FunnelChart loading={loading} stages={empty ? [{ key: 'pricing', label: 'Pricing page', value: 0 }] : undefined} />}
    </ChartDemo>
  )
}
