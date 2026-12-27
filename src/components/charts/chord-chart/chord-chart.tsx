'use client'
import { motion } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartFrame, DataTable, useWidth } from '../core/chart'
import { arc, polar, seriesColor } from '../core/scale'
import s from './chord-chart.module.css'

export function chordLayout(matrix: number[][], gap = 0.015) {
  const totals = matrix.map((row, i) => row.reduce((a, b) => a + b, 0) + matrix.reduce((a, r) => a + r[i], 0))
  const unit = (1 - gap * matrix.length) / (totals.reduce((a, b) => a + b, 0) || 1)
  let at = 0
  const groups = totals.map((t) => { const g = { a: at, b: at + t * unit }; at = g.b + gap; return g })
  const cursor = groups.map((g) => g.a)
  const take = (i: number, v: number) => { const a = cursor[i]; cursor[i] += v * unit; return [a, cursor[i]] as const }
  const chords = matrix.flatMap((row, i) => row.map((v, j) => ({ i, j, v })).filter((c) => c.j > c.i && c.v + matrix[c.j][c.i] > 0).map((c) => ({ ...c, source: take(c.i, c.v + matrix[c.j][c.i]), target: take(c.j, c.v + matrix[c.j][c.i]) })))
  return { groups, chords }
}

export type ChordGroup = { id: string; label: string; category?: string }
export type ChordCategory = { id: string; label: string }
export type ChordDataset = { id: string; label: string; subtitle?: string; matrix: number[][] }

const sampleGroups: ChordGroup[] = [
  { id: 'quayside', label: 'Quayside', category: 'water' },
  { id: 'ferry', label: 'Ferry Steps', category: 'water' },
  { id: 'market', label: 'Market Square', category: 'core' },
  { id: 'rail', label: 'Rail Yard', category: 'core' },
  { id: 'foundry', label: 'Foundry Yard', category: 'core' },
  { id: 'hill', label: 'Hillcrest', category: 'hills' },
  { id: 'orchard', label: 'Orchard Gate', category: 'hills' },
]
const sampleCategories: ChordCategory[] = [
  { id: 'water', label: 'Waterside' },
  { id: 'core', label: 'Town core' },
  { id: 'hills', label: 'Hill district' },
]
const afternoon = [
  [0, 52, 70, 44, 20, 12, 8],
  [60, 0, 36, 22, 14, 8, 6],
  [78, 42, 0, 110, 54, 34, 18],
  [40, 20, 104, 0, 86, 22, 14],
  [16, 12, 48, 80, 0, 10, 6],
  [10, 6, 38, 20, 8, 0, 44],
  [6, 4, 16, 12, 6, 38, 0],
]
const morning = afternoon.map((row, i) => row.map((v, j) => (i === j ? 0 : Math.round(v * (0.7 + 0.06 * ((i * 3 + j * 5) % 7))))))
const sampleDatasets: ChordDataset[] = [
  { id: 'am', label: 'Morning', subtitle: 'Parcels handed on, morning shift', matrix: morning },
  { id: 'pm', label: 'Afternoon', subtitle: 'Parcels handed on, afternoon shift', matrix: afternoon },
]

const PAD = 0.012
const GLIDE = (duration.considered * 1000) / 3
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Flat vector of angles (turns): group a,b then, for every ordered pair, the sub arc a,b. */
function layoutVector(matrix: number[][], collapsed: boolean) {
  const n = matrix.length
  const totals = matrix.map((row, i) => row.reduce((sum, v, j) => sum + (j === i ? 0 : v), 0))
  const sum = totals.reduce((a, b) => a + b, 0)
  const k = sum > 0 ? (1 - PAD * n) / sum : 0
  const vec = new Array<number>(2 * n + 2 * n * n).fill(0)
  let at = 0
  for (let i = 0; i < n; i++) {
    vec[2 * i] = at
    vec[2 * i + 1] = collapsed ? at : at + totals[i] * k
    let c = at
    for (let j = 0; j < n; j++) {
      const w = i === j ? 0 : (matrix[i]?.[j] ?? 0) * k
      const o = 2 * n + (i * n + j) * 2
      vec[o] = c
      vec[o + 1] = collapsed ? c : c + w
      if (!collapsed) c += w
    }
    at += totals[i] * k + PAD
  }
  return vec
}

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
        if (Math.abs(d) > 1e-4) done = false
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

export type ChordChartProps = {
  /** The depots around the ring, in order. A stable id keeps each arc across datasets. */
  groups?: ChordGroup[]
  /** Datasets to switch between. matrix[i][j] is the flow from groups[i] to groups[j]; the diagonal is ignored. */
  datasets?: ChordDataset[]
  /** Names and order of the categories. The first four take the series hues and a key names them. */
  categories?: ChordCategory[]
  /** What flows. Shown in the header band and names the chart for assistive technology. */
  label?: string
  /** Formats flows and totals. */
  formatValue?: (value: number) => string
  /** Largest ring diameter in pixels. The ring is redrawn at the rendered size on narrow screens. */
  size?: number
  /** Controlled id of the isolated group. */
  active?: string | null
  /** Initial isolated group when uncontrolled. */
  defaultActive?: string | null
  /** Called when a group is isolated or released. */
  onActiveChange?: (id: string | null) => void
  /** Controlled dataset id. */
  period?: string
  /** Initial dataset id when uncontrolled. */
  defaultPeriod?: string
  /** Called when the dataset changes. */
  onPeriodChange?: (id: string) => void
  /** Shows the margin column listing each group with what it hands on. Rows isolate on hover, focus and click. */
  legend?: boolean
  /** Shown when every flow is zero. */
  emptyLabel?: string
  /** Extra class on the root. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

/** Flows between groups drawn as ribbons inside a thin ring, with a margin column of totals. Focus a group to isolate its links, and switch datasets to morph every arc. */
export function ChordChart({
  groups = sampleGroups,
  datasets = sampleDatasets,
  categories = groups === sampleGroups ? sampleCategories : undefined,
  label = 'Parcel handoffs between depots',
  formatValue = String,
  size = 380,
  active: activeProp,
  defaultActive = null,
  onActiveChange,
  period: periodProp,
  defaultPeriod = datasets[datasets.length - 1]?.id,
  onPeriodChange,
  legend = true,
  emptyLabel = 'No handoffs recorded',
  className, loading = false,
}: ChordChartProps) {
  const reduced = useReducedMotion()
  const hintId = useId()
  const [stageRef, stageWidth] = useWidth(380)
  const [innerActive, setInnerActive] = useState<string | null>(defaultActive)
  const [innerPeriod, setInnerPeriod] = useState(defaultPeriod)
  const [hover, setHover] = useState<number | null>(null)
  const [hoverRibbon, setHoverRibbon] = useState<[number, number] | null>(null)
  const [kb, setKb] = useState<{ g: number | null; r: number | null }>({ g: null, r: null })
  const [ready, setReady] = useState(false)

  const pinned = activeProp === undefined ? innerActive : activeProp
  const setPinned = useCallback(
    (id: string | null) => {
      if (activeProp === undefined) setInnerActive(id)
      onActiveChange?.(id)
    },
    [activeProp, onActiveChange],
  )
  const periodId = periodProp ?? innerPeriod
  const dataset = datasets.find((d) => d.id === periodId) ?? datasets[0]
  const matrix = dataset?.matrix ?? []
  const n = groups.length

  const target = useMemo(() => layoutVector(matrix, false), [matrix])
  const initial = useMemo(() => layoutVector(matrix, !reduced), []) // eslint-disable-line react-hooks/exhaustive-deps
  const vec = useGlide(target, reduced, initial)
  useEffect(() => setReady(true), [])

  const sent = matrix.map((row, i) => row.reduce((sum, v, j) => sum + (i === j ? 0 : v), 0))
  const received = groups.map((_, j) => matrix.reduce((sum, row, i) => sum + (i === j ? 0 : (row[j] ?? 0)), 0))
  const empty = sent.every((v) => v === 0)
  const pinnedIndex = pinned ? groups.findIndex((g) => g.id === pinned) : -1
  const partners = (g: number) =>
    groups
      .map((_, j) => ({ j, v: (matrix[g]?.[j] ?? 0) + (matrix[j]?.[g] ?? 0) }))
      .filter((p) => p.j !== g && p.v > 0)
      .sort((a, b) => b.v - a.v)
  const kbRibbon: [number, number] | null = kb.g !== null && kb.r !== null && partners(kb.g)[kb.r] ? [kb.g, partners(kb.g)[kb.r].j] : null
  const ribbonSel = hoverRibbon ?? kbRibbon
  const focusGroup = ribbonSel ? null : hover ?? kb.g ?? (pinnedIndex >= 0 ? pinnedIndex : null)

  const px = clamp(Math.min(stageWidth, size), 200, size)
  const cx = px / 2
  const outer = px / 2 - 28
  const inner = outer - 6
  const rib = inner - 3
  const colorOf = (g: number) => {
    const c = categories?.findIndex((x) => x.id === groups[g]?.category) ?? -1
    return seriesColor(c >= 0 ? c : g)
  }
  const point = (r: number, t: number) => polar(cx, cx, r, t)

  const ribbons: { i: number; j: number; d: string; mid: [number, number]; color: string }[] = []
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const so = 2 * n + (i * n + j) * 2
      const to = 2 * n + (j * n + i) * 2
      const [s0, s1, t0, t1] = [vec[so] ?? 0, vec[so + 1] ?? 0, vec[to] ?? 0, vec[to + 1] ?? 0]
      if ((matrix[i]?.[j] ?? 0) + (matrix[j]?.[i] ?? 0) <= 0) continue
      const P = (t: number) => point(rib, t).join(',')
      const c = `${cx},${cx}`
      const d = `M${P(s0)}A${rib},${rib} 0 ${s1 - s0 > 0.5 ? 1 : 0} 1 ${P(s1)}Q${c} ${P(t0)}A${rib},${rib} 0 ${t1 - t0 > 0.5 ? 1 : 0} 1 ${P(t1)}Q${c} ${P(s0)}Z`
      const a = point(rib, (s0 + s1) / 2)
      const b = point(rib, (t0 + t1) / 2)
      ribbons.push({ i, j, d, mid: [(a[0] + 2 * cx + b[0]) / 4, (a[1] + 2 * cx + b[1]) / 4], color: colorOf((matrix[i]?.[j] ?? 0) >= (matrix[j]?.[i] ?? 0) ? i : j) })
    }

  const touches = (r: { i: number; j: number }) => (ribbonSel ? (r.i === ribbonSel[0] && r.j === ribbonSel[1]) || (r.i === ribbonSel[1] && r.j === ribbonSel[0]) : focusGroup !== null && (r.i === focusGroup || r.j === focusGroup))
  const ribbonOpacity = (r: { i: number; j: number }) => (ribbonSel || focusGroup !== null ? (touches(r) ? (ribbonSel ? 0.78 : 0.62) : 0.05) : 0.28)
  const arcOpacity = (g: number) => (ribbonSel ? (g === ribbonSel[0] || g === ribbonSel[1] ? 1 : 0.4) : focusGroup !== null && focusGroup !== g ? 0.4 : 1)

  const names = groups.map((g) => g.label)
  const topPartner = (g: number) => partners(g)[0]
  let tip: { x: number; y: number; body: ReactNode } | null = null
  if (ribbonSel) {
    const [a, b] = ribbonSel
    const rb = ribbons.find((r) => (r.i === a && r.j === b) || (r.i === b && r.j === a))
    if (rb)
      tip = {
        x: rb.mid[0],
        y: rb.mid[1],
        body: (
          <>
            <div className={s.tipRow}>{names[a]} to {names[b]}<b>{formatValue(matrix[a]?.[b] ?? 0)}</b></div>
            <div className={s.tipRow}>{names[b]} to {names[a]}<b>{formatValue(matrix[b]?.[a] ?? 0)}</b></div>
          </>
        ),
      }
  } else if (focusGroup !== null && !empty) {
    const g = focusGroup
    const mid = ((vec[2 * g] ?? 0) + (vec[2 * g + 1] ?? 0)) / 2
    const [x, y] = point(outer * 0.62, mid)
    const top = topPartner(g)
    tip = {
      x,
      y,
      body: (
        <>
          <div className={s.tipName}>{names[g]}</div>
          <div className={s.tipRow}>Handed on<b>{formatValue(sent[g] ?? 0)}</b></div>
          <div className={s.tipRow}>Taken in<b>{formatValue(received[g] ?? 0)}</b></div>
          {top && <div className={s.tipNote}>Busiest link: {names[top.j]}</div>}
        </>
      ),
    }
  }

  const announce = ribbonSel
    ? `${names[ribbonSel[0]]} to ${names[ribbonSel[1]]} ${formatValue(matrix[ribbonSel[0]]?.[ribbonSel[1]] ?? 0)}. ${names[ribbonSel[1]]} to ${names[ribbonSel[0]]} ${formatValue(matrix[ribbonSel[1]]?.[ribbonSel[0]] ?? 0)}.`
    : focusGroup !== null
      ? `${names[focusGroup]}. Handed on ${formatValue(sent[focusGroup] ?? 0)}, taken in ${formatValue(received[focusGroup] ?? 0)}.`
      : ''

  const togglePin = (g: number) => setPinned(pinned === groups[g]?.id ? null : (groups[g]?.id ?? null))

  const onKey = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || n === 0) return
    const g = kb.g
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowLeft': {
        const step = e.key === 'ArrowRight' ? 1 : -1
        setKb({ g: g === null ? (step > 0 ? 0 : n - 1) : (g + step + n) % n, r: null })
        break
      }
      case 'ArrowDown':
      case 'ArrowUp': {
        if (g === null) setKb({ g: 0, r: null })
        else {
          const count = partners(g).length
          const next = e.key === 'ArrowDown' ? (kb.r === null ? 0 : Math.min(kb.r + 1, count - 1)) : kb.r === null || kb.r === 0 ? null : kb.r - 1
          setKb({ g, r: count ? next : null })
        }
        break
      }
      case 'Enter':
      case ' ':
        if (g !== null) togglePin(g)
        break
      case 'Escape':
        if (kb.r !== null) setKb({ g, r: null })
        else {
          setKb({ g: null, r: null })
          setPinned(null)
        }
        break
      default:
        return
    }
    e.preventDefault()
  }

  return (
    <ChartFrame loading={loading} shape="ring"><div className={[s.root, className].filter(Boolean).join(' ')} data-house>
      <figure className={s.card}>
        <figcaption className={s.head}>
          <div className={s.titles}>
            <h3 className={s.title}>{label}</h3>
            {dataset?.subtitle && <p className={s.subtitle}>{dataset.subtitle}</p>}
          </div>
          {datasets.length > 1 && (
            <SegmentedControl
              label="Shift"
              options={datasets.map((d) => ({ value: d.id, label: d.label }))}
              value={dataset?.id ?? ''}
              onValueChange={(v) => {
                if (periodProp === undefined) setInnerPeriod(v)
                onPeriodChange?.(v)
              }}
            />
          )}
        </figcaption>

        <div className={s.body}>
          {legend && (
            <ul className={s.list} aria-label="Depots">
              {groups.map((g, i) => (
                <li key={g.id}>
                  <button
                    type="button"
                    className={[s.row, focusGroup === i ? s.rowOn : '', focusGroup !== null && focusGroup !== i ? s.rowDim : ''].filter(Boolean).join(' ')}
                    style={{ '--hue': colorOf(i) } as CSSProperties}
                    aria-pressed={pinned === g.id}
                    onClick={() => togglePin(i)}
                    onPointerEnter={() => {
                      setHoverRibbon(null)
                      setHover(i)
                    }}
                    onPointerLeave={() => setHover(null)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                  >
                    <span className={s.dot} aria-hidden="true" />
                    <span className={s.rowName}>{g.label}</span>
                    <span className={s.rowValue}>{formatValue(sent[i] ?? 0)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className={s.stage} ref={stageRef} style={{ height: px }}>
            <div
              className={s.ring}
              role="group"
              tabIndex={0}
              aria-label={`${label}, ${dataset?.label ?? ''}`}
              aria-describedby={hintId}
              style={{ width: px, height: px }}
              onKeyDown={onKey}
              onBlur={() => setKb({ g: null, r: null })}
              onPointerLeave={() => {
                setHover(null)
                setHoverRibbon(null)
              }}
            >
              <span id={hintId} className={s.live}>
                Left and right arrows move between depots. Up and down arrows walk the ribbons of a depot. Enter keeps a depot isolated. Escape steps back.
              </span>
              <svg className={s.svg} width={px} height={px} viewBox={`0 0 ${px} ${px}`} aria-hidden="true">
                <g className={[s.ribbons, ready ? s.ready : ''].filter(Boolean).join(' ')} style={reduced ? { opacity: 1 } : undefined}>
                  {ribbons.map((r) => (
                    <path
                      key={`${r.i}-${r.j}`}
                      className={s.ribbon}
                      d={r.d}
                      fill={r.color}
                      style={{ opacity: ribbonOpacity(r) }}
                      onPointerEnter={() => {
                        setHover(null)
                        setHoverRibbon([r.i, r.j])
                      }}
                      onPointerLeave={() => setHoverRibbon(null)}
                    />
                  ))}
                </g>
                {groups.map((g, i) => {
                  const a = vec[2 * i] ?? 0
                  const b = vec[2 * i + 1] ?? 0
                  const mid = (a + b) / 2
                  const [lx, ly] = point(outer + 14, mid)
                  const deg = mid * 360 + (mid > 0.25 && mid < 0.75 ? 180 : 0)
                  const longEnough = (b - a) * 2 * Math.PI * outer > 44
                  return (
                    <g key={g.id}>
                      <path
                        className={s.arc}
                        d={arc(cx, cx, outer, inner, a, b)}
                        fill={colorOf(i)}
                        style={{ opacity: arcOpacity(i) }}
                        onPointerEnter={() => {
                          setHoverRibbon(null)
                          setHover(i)
                        }}
                        onClick={() => togglePin(i)}
                      />
                      {longEnough && (
                        <text className={[s.label, focusGroup === i ? s.labelOn : ''].filter(Boolean).join(' ')} x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${deg} ${lx} ${ly})`} style={{ opacity: focusGroup !== null && focusGroup !== i ? 0.5 : 1 }}>
                          {g.label}
                        </text>
                      )}
                    </g>
                  )
                })}
              </svg>
            </div>
            {tip && (
              <motion.div
                className={s.tip}
                initial={false}
                animate={{ left: clamp(tip.x, 90, px - 90) + Math.max(0, (stageWidth - px) / 2), top: clamp(tip.y - 24, 0, px - 96) }}
                transition={reduced ? transitions.instant : transitions.press}
                aria-hidden="true"
              >
                {tip.body}
              </motion.div>
            )}
            {empty && <div className={s.empty}>{emptyLabel}</div>}
          </div>
        </div>

        {categories && (
          <ul className={s.cats} aria-label="Districts">
            {categories.map((c, i) => (
              <li key={c.id}>
                <span className={s.dot} style={{ '--hue': seriesColor(i) } as CSSProperties} aria-hidden="true" />
                {c.label}
              </li>
            ))}
          </ul>
        )}

        <div className={s.live} role="status" aria-live="polite">
          {announce}
        </div>
        <DataTable caption={`${label}, ${dataset?.label ?? ''}: parcels handed on from the row depot to the column depot`} head={['From', ...names]} rows={matrix.map((r, i) => [names[i] ?? '', ...r])} />
      </figure>
    </div></ChartFrame>
  )
}
