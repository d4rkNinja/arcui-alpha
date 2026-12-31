'use client'
import { motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartState, chartStyles, DataTable, useWidth } from '../core/chart'
import { arc, polar, seriesColor } from '../core/scale'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import s from './radial-hierarchy.module.css'

export type SunburstNode = { id: string; label: string; value?: number; children?: SunburstNode[] }
export type Branch = SunburstNode
export type SunburstDataset = { id: string; label: string; subtitle?: string; data: SunburstNode }

export const total = (b: SunburstNode): number => b.value ?? b.children?.reduce((a, c) => a + total(c), 0) ?? 0

type Flat = { node: SunburstNode; id: string; parent: string | null; depth: number; top: number; chain: string[]; value: number; a0: number; b0: number; kids: string[] }

function flatten(root: SunburstNode): Flat[] {
  const out: Flat[] = []
  const rootTotal = total(root) || 1
  const walk = (node: SunburstNode, parent: Flat | null, depth: number, top: number, a: number, b: number) => {
    const value = total(node)
    const flat: Flat = { node, id: node.id, parent: parent?.id ?? null, depth, top, chain: [...(parent?.chain ?? []), node.id], value, a0: a, b0: b, kids: [] }
    out.push(flat)
    parent?.kids.push(node.id)
    let at = a
    node.children?.forEach((child, i) => {
      const span = ((b - a) * total(child)) / (value || rootTotal)
      walk(child, flat, depth + 1, depth === 0 ? i : top, at, at + span)
      at += span
    })
  }
  walk(root, null, 0, -1, 0, 1)
  return out
}

/** A team with its services, each split into production and staging. */
const team = (id: string, label: string, services: [string, number, number][]): SunburstNode => ({
  id,
  label,
  children: services.map(([name, production, staging]) => ({
    id: `${id}/${name}`,
    label: name,
    children: [{ id: `${id}/${name}/prod`, label: 'Production', value: production }, { id: `${id}/${name}/staging`, label: 'Staging', value: staging }],
  })),
})
/** Each month scales every amount by its team's factor, so the change differs from team to team. */
const month = (factors: number[]): SunburstNode => {
  const teams: [string, string, [string, number, number][]][] = [
    ['platform', 'Platform', [['Compute', 6200, 1400], ['Storage', 2100, 500], ['Network', 1500, 300]]],
    ['data', 'Data', [['Warehouse', 4300, 900], ['Pipelines', 2400, 700]]],
    ['payments', 'Payments', [['Compute', 3100, 800], ['Database', 1900, 400]]],
    ['mobile', 'Mobile', [['Builds', 1700, 600], ['Delivery', 900, 200]]],
    ['tools', 'Shared tools', [['Logging', 1300, 300], ['Monitoring', 800, 200]]],
  ]
  return {
    id: 'all',
    label: 'All teams',
    children: teams.map(([id, label, services], i) => team(id, label, services.map(([n, p, st]) => [n, Math.round(p * (factors[i] ?? 1)), Math.round(st * (factors[i] ?? 1))]))),
  }
}
const sampleDatasets: SunburstDataset[] = [
  { id: 'jul', label: 'Jul', subtitle: 'July', data: month([0.88, 0.8, 0.96, 1.04, 0.95]) },
  { id: 'aug', label: 'Aug', subtitle: 'August', data: month([0.95, 0.9, 1.02, 1.08, 0.98]) },
  { id: 'sep', label: 'Sep', subtitle: 'September', data: month([1, 1, 1, 1, 1]) },
]

const money = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`
const GLIDE = (duration.considered * 1000) / 3
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const SHADE = [100, 68, 42, 30]
const percent = (v: number) => `${Math.round(v * 1000) / 10}%`

/** Eases every angle and radius towards its target, so a zoom swings the arcs round, even mid-flight. */
function useGlide(target: number[], instant: boolean) {
  const start = () => target.map((v, i) => (i % 5 === 4 ? 0 : v))
  const [value, setValue] = useState(start)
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
        if (Math.abs(x - y) > 1e-4 * Math.max(1, Math.abs(x))) done = false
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

export type RadialHierarchyProps = {
  /** Periods to switch between, oldest first. Each has a root: { id, label, value?, children? }. A branch's value is the sum of its children. */
  datasets?: SunburstDataset[]
  /** What the chart counts. Shown as the title and names the chart for assistive technology. */
  label?: string
  /** One quiet line under the title. The path takes its place while zoomed in. */
  detail?: string
  /** Formats the headline, ledger and table. */
  formatValue?: (value: number) => string
  /** Which way a change since the previous period is good news. */
  goodDirection?: 'up' | 'down'
  /** Rings shown around the centre at once. Fewer levels below a zoomed node fill the full radius. */
  depth?: number
  /** Largest diameter in pixels. The chart scales down to fit its container. */
  size?: number
  /** Controlled id of the node in the centre. */
  focus?: string
  /** Initial centre when uncontrolled. Defaults to the root. */
  defaultFocus?: string
  /** Called when a segment, path step, ledger row or the centre changes the zoom. */
  onFocusChange?: (id: string) => void
  /** Controlled dataset id. */
  period?: string
  /** Initial dataset id when uncontrolled. */
  defaultPeriod?: string
  /** Called when the dataset changes. */
  onPeriodChange?: (id: string) => void
  /** Shows the ledger of the centre's children with values and shares, synced with the arcs. */
  legend?: boolean
  /** Shown when the total is zero. */
  emptyLabel?: string
  /** Extra class on the card. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

/** A hierarchy in rings: the headline reads whatever is under the pointer, and picking a segment swings the arcs around it. */
export function RadialHierarchy({
  datasets = sampleDatasets,
  label = 'Cloud spend',
  detail = 'By team, service and environment',
  formatValue = money,
  goodDirection = 'down',
  depth = 3,
  size = 320,
  focus: focusProp,
  defaultFocus,
  onFocusChange,
  period: periodProp,
  defaultPeriod = datasets[datasets.length - 1]?.id,
  onPeriodChange,
  legend = true,
  emptyLabel = 'No spend recorded',
  className,
  loading = false,
}: RadialHierarchyProps) {
  const reduced = useReducedMotion()
  const hintId = useId()
  const [stageRef, stageWidth] = useWidth(320)
  const [innerFocus, setInnerFocus] = useState<string | undefined>(defaultFocus)
  const [innerPeriod, setInnerPeriod] = useState(defaultPeriod)
  const [hover, setHover] = useState<string | null>(null)
  const [kb, setKb] = useState<string | null>(null)

  const index = Math.max(0, datasets.findIndex((d) => d.id === (periodProp ?? innerPeriod)))
  const dataset = datasets[index]
  const flat = useMemo(() => (dataset ? flatten(dataset.data) : []), [dataset])
  const byId = useMemo(() => new Map(flat.map((f) => [f.id, f])), [flat])
  const before = datasets[index - 1]
  const previous = useMemo(() => new Map(before ? flatten(before.data).map((f) => [f.id, f.value]) : []), [before])
  const root = flat[0]
  const wanted = focusProp ?? innerFocus
  const focusNode = (wanted && byId.get(wanted)) || root
  const rootTotal = root?.value ?? 0
  const empty = rootTotal <= 0

  // Opening a segment removes the row or step that was pressed, which would drop keyboard focus on the page.
  const ringRef = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)
  useEffect(() => {
    if (refocus.current && document.activeElement === document.body) ringRef.current?.focus({ preventScroll: true })
    refocus.current = false
  }, [focusNode?.id])

  const setFocus = (id: string) => {
    refocus.current = document.activeElement !== document.body
    if (focusProp === undefined) setInnerFocus(id)
    onFocusChange?.(id)
    setKb(null)
    setHover(null)
  }

  const px = clamp(Math.min(stageWidth, size), 200, size)
  const cx = px / 2
  const R = px / 2 - 1
  const hole = R * 0.42
  const levelsBelow = (f: Flat | undefined) => (f ? clamp(flat.reduce((m, n) => (n.chain.includes(f.id) ? Math.max(m, n.depth - f.depth) : m), 0), 1, depth) : 1)
  const levelsNow = levelsBelow(focusNode)

  const target = useMemo(() => {
    const f = focusNode
    if (!f) return []
    const w = (R - hole) / levelsNow
    const span = f.b0 - f.a0
    const vec: number[] = []
    for (const n of flat) {
      if (n.id === f.id || !n.chain.includes(f.id)) {
        vec.push(n.a0, n.b0, hole, hole, 0)
        continue
      }
      const a = span > 0 ? (n.a0 - f.a0) / span : 0
      const b = span > 0 ? (n.b0 - f.a0) / span : 0
      const rel = n.depth - f.depth
      if (rel > levelsNow) vec.push(a, b, R, R, 0)
      else vec.push(a, b, hole + (rel - 1) * w, hole + rel * w, 1)
    }
    return vec
  }, [flat, focusNode, levelsNow, R, hole])
  const vec = useGlide(target, reduced)

  const hot = hover ?? kb
  const hotNode = hot ? byId.get(hot) : undefined
  const read = hotNode ?? focusNode
  const related = (n: Flat) => !hot || n.chain.includes(hot) || (byId.get(hot)?.chain.includes(n.id) ?? false)
  const hueFor = (n: Flat) => (n.top >= 0 && n.top < 4 ? seriesColor(n.top) : 'var(--text-muted)')
  const fillFor = (n: Flat) => `color-mix(in oklab, ${hueFor(n)} ${SHADE[Math.min(n.depth - 1, SHADE.length - 1)] ?? 30}%, var(--surface))`

  const kids = (id: string) => byId.get(id)?.kids ?? []
  const visibleKids = focusNode ? kids(focusNode.id) : []
  const share = (n: Flat, of: Flat | undefined) => (of && of.value > 0 ? n.value / of.value : 0)
  const path = (n: Flat) => n.chain.slice(1).map((c) => byId.get(c)?.node.label).join(', ')

  const describe = (n: Flat) => {
    const parent = n.parent ? byId.get(n.parent) : undefined
    return `${path(n)}: ${formatValue(n.value)}, ${percent(share(n, parent))} of ${parent?.node.label ?? 'the total'}${n.kids.length ? '. Enter opens it' : ''}`
  }
  const announce = kb && byId.get(kb) ? describe(byId.get(kb)!) : ''

  const onKey = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || !focusNode) return
    const cur = kb ? byId.get(kb) : undefined
    const siblings = cur?.parent ? kids(cur.parent) : []
    let handled = true
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowLeft': {
        if (!cur) setKb(visibleKids[0] ?? null)
        else {
          const step = e.key === 'ArrowRight' ? 1 : -1
          setKb(siblings[(siblings.indexOf(cur.id) + step + siblings.length) % siblings.length] ?? cur.id)
        }
        break
      }
      case 'ArrowDown':
        if (!cur) setKb(visibleKids[0] ?? null)
        else if (cur.kids[0] && cur.depth - focusNode.depth < levelsNow) setKb(cur.kids[0])
        break
      case 'ArrowUp':
        if (cur?.parent && cur.parent !== focusNode.id) setKb(cur.parent)
        break
      case 'Enter':
      case ' ':
        if (cur?.kids.length) setFocus(cur.id)
        break
      case 'Escape':
      case 'Backspace':
        if (focusNode.parent) {
          const was = focusNode.id
          setFocus(focusNode.parent)
          setKb(was)
        }
        break
      default:
        handled = false
    }
    if (handled) e.preventDefault()
  }

  const crumbs = focusNode ? focusNode.chain.map((c) => byId.get(c)!).filter(Boolean) : []
  const change = read ? percentChange(read.value, previous.get(read.id)) : null
  const parent = focusNode?.parent ? byId.get(focusNode.parent) : undefined
  const caption = !read ? '' : `${read.depth === 0 ? read.node.label : path(read)}${hotNode ? `, ${percent(share(hotNode, root))} of the total` : ''}${before ? `. Compared with ${before.subtitle ?? before.label}` : ''}`

  return (
    <ChartCard
      title={label}
      className={className}
      detail={crumbs.length > 1 ? (
        <nav aria-label="Where you are">
          <ol className={s.crumbs}>
            {crumbs.map((c, i) => (
              <motion.li key={c.id} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
                {i === crumbs.length - 1 ? (
                  <span className={s.current} aria-current="page">{c.node.label}</span>
                ) : (
                  <>
                    <button type="button" className={s.crumb} onClick={() => setFocus(c.id)}>{c.node.label}</button>
                    <ChevronRight size={iconSize.sm} aria-hidden="true" />
                  </>
                )}
              </motion.li>
            ))}
          </ol>
        </nav>
      ) : <span className={s.detail}>{detail}</span>}
      actions={datasets.length > 1 && (
        <SegmentedControl
          label="Period"
          options={datasets.map((d) => ({ value: d.id, label: d.label }))}
          value={dataset?.id ?? ''}
          onValueChange={(v) => {
            if (periodProp === undefined) setInnerPeriod(v)
            onPeriodChange?.(v)
          }}
        />
      )}
    >
      <ChartHeadline
        loading={loading}
        empty={empty}
        value={read?.value ?? 0}
        text={read ? formatValue(read.value) : undefined}
        goodDirection={goodDirection}
        change={change}
        caption={caption}
      />

      <div className={s.body}>
        <div className={s.stage} ref={stageRef} style={{ minHeight: px }}>
          {loading ? <ChartState state="loading" shape="ring" height={px} /> : empty ? <ChartState state="empty" shape="ring" height={px} message={emptyLabel} /> : (
            <div
              ref={ringRef}
              className={s.ring}
              role="group"
              tabIndex={0}
              aria-label={`${label}, ${dataset?.subtitle ?? dataset?.label ?? ''}`}
              aria-describedby={hintId}
              style={{ width: px, height: px }}
              onKeyDown={onKey}
              onFocus={(e) => e.target === e.currentTarget && e.currentTarget.matches(':focus-visible') && !kb && setKb(visibleKids[0] ?? null)}
              onBlur={() => setKb(null)}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
            >
              <span id={hintId} className={chartStyles.srTable}>
                Left and right arrows move between neighbouring segments. Down arrow goes to the first child, up arrow back to the parent. Enter opens a segment. Escape goes up one level.
              </span>
              <svg className={s.svg} width={px} height={px} viewBox={`0 0 ${px} ${px}`} aria-hidden="true">
                {flat.map((n, idx) => {
                  const o = idx * 5
                  const [a, b, r0, r1, op] = [vec[o] ?? 0, vec[o + 1] ?? 0, vec[o + 2] ?? 0, vec[o + 3] ?? 0, vec[o + 4] ?? 0]
                  if (n.id === focusNode?.id || op < 0.01 || b - a < 0.00005) return null
                  const mid = (a + b) / 2
                  const rm = (r0 + r1) / 2
                  const [x, y] = polar(cx, cx, rm, mid)
                  const flip = mid > 0.25 && mid < 0.75
                  const fits = (b - a) * 2 * Math.PI * rm > n.node.label.length * 7 + 12 && r1 - r0 > 20
                  const zoomable = n.kids.length > 0
                  return (
                    <g key={n.id} className={s.node} data-zoom={zoomable || undefined} data-dim={!related(n) || undefined} onPointerEnter={() => setHover(n.id)} onPointerDown={() => setHover(n.id)} onClick={() => zoomable && setFocus(n.id)}>
                      <path d={arc(cx, cx, r1, r0, a, b)} fill={fillFor(n)} stroke="var(--surface)" strokeWidth={2} opacity={op} />
                      {fits && (
                        <text className={s.label} data-solid={n.depth === 1 || undefined} x={x} y={y} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${mid * 360 + (flip ? 180 : 0)} ${x} ${y})`} opacity={op}>
                          {n.node.label}
                        </text>
                      )}
                    </g>
                  )
                })}
              </svg>
              {focusNode && (parent ? (
                <button type="button" className={s.center} style={{ width: hole * 1.7, height: hole * 1.7 }} aria-label={`Back out to ${parent.node.label}`} onClick={() => setFocus(parent.id)}>
                  <ChevronLeft size={iconSize.md} aria-hidden="true" />
                  <span>{parent.node.label}</span>
                </button>
              ) : (
                <div className={s.center} style={{ width: hole * 1.7, height: hole * 1.7 }} aria-hidden="true">
                  <span className={s.count}>{visibleKids.length}</span>
                  <span>teams</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {legend && !empty && !loading && (
          <ul className={s.list} aria-label="Groups in view">
            {visibleKids.map((id) => {
              const n = byId.get(id)
              if (!n) return null
              const zoomable = n.kids.length > 0
              return (
                <li key={id}>
                  <button
                    type="button"
                    className={s.row}
                    data-zoom={zoomable || undefined}
                    data-on={hot === id || undefined}
                    style={{ '--series': focusNode?.depth ? fillFor(n) : hueFor(n) } as CSSProperties}
                    onClick={() => zoomable && setFocus(id)}
                    onPointerEnter={(e) => e.pointerType !== 'touch' && setHover(id)}
                    onPointerLeave={() => setHover(null)}
                    onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHover(id)}
                    onBlur={() => setHover(null)}
                  >
                    <span className={chartStyles.swatch} aria-hidden="true" />
                    <span className={s.rowName}>{n.node.label}</span>
                    <span className={s.rowValue}>{formatValue(n.value)}</span>
                    <span className={s.rowShare}>{percent(share(n, focusNode))}</span>
                    {zoomable && <span className={chartStyles.srTable}>, open</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className={chartStyles.srTable} role="status" aria-live="polite">{announce}</div>
      <DataTable
        caption={`${label}, ${dataset?.subtitle ?? dataset?.label ?? ''}`}
        head={['Branch', 'Value', 'Portion of the level above']}
        rows={flat.slice(1).map((n) => [path(n), formatValue(n.value), percent(share(n, n.parent ? byId.get(n.parent) : undefined))])}
      />
    </ChartCard>
  )
}

export { RadialHierarchyDemo } from './radial-hierarchy-demo'
