'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { DataTable, useWidth } from '../core/chart'
import { arc, polar, seriesColor } from '../core/scale'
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

const leafScale = (n: SunburstNode, k: { i: number }): SunburstNode =>
  n.children ? { ...n, children: n.children.map((c) => leafScale(c, k)) } : { ...n, value: Math.round(((n.value ?? 0) * (0.86 + 0.05 * ((k.i++ * 3) % 5))) / 10) * 10 }

const sampleData: SunburstNode = {
  id: 'all',
  label: 'All teams',
  children: [
    { id: 'platform', label: 'Platform', children: [
      { id: 'platform/compute', label: 'Compute', children: [{ id: 'api', label: 'api-cluster', value: 18910 }, { id: 'batch', label: 'batch-workers', value: 8160 }, { id: 'spot', label: 'spot-pool', value: 4280 }] },
      { id: 'platform/storage', label: 'Storage', children: [{ id: 'object', label: 'object-store', value: 5170 }, { id: 'snap', label: 'snapshots', value: 3500 }] },
      { id: 'platform/network', label: 'Network', children: [{ id: 'egress', label: 'egress', value: 6100 }, { id: 'inter', label: 'inter-region', value: 3680 }] },
    ] },
    { id: 'data', label: 'Data', children: [
      { id: 'data/warehouse', label: 'Warehouse', children: [{ id: 'wh', label: 'analytics-wh', value: 19000 }, { id: 'etl', label: 'etl-jobs', value: 8020 }, { id: 'adhoc', label: 'ad-hoc', value: 4000 }] },
      { id: 'data/pipelines', label: 'Pipelines', children: [{ id: 'stream', label: 'streaming', value: 7000 }, { id: 'betl', label: 'batch-etl', value: 5100 }] },
      { id: 'data/lake', label: 'Lake', children: [{ id: 'lake-store', label: 'lake-store', value: 4000 }, { id: 'catalog', label: 'catalog', value: 2980 }] },
    ] },
    { id: 'ml', label: 'ML', children: [
      { id: 'ml/training', label: 'Training', children: [{ id: 'gpu', label: 'gpu-train', value: 28000 }, { id: 'tune', label: 'tuning', value: 10400 }] },
      { id: 'ml/inference', label: 'Inference', children: [{ id: 'endpoints', label: 'endpoints', value: 9800 }, { id: 'binf', label: 'batch-infer', value: 5800 }] },
      { id: 'ml/experiments', label: 'Experiments', children: [{ id: 'notebooks', label: 'notebooks', value: 4800 }, { id: 'tracking', label: 'tracking', value: 3000 }] },
    ] },
    { id: 'product', label: 'Product', children: [
      { id: 'product/web', label: 'Web', children: [{ id: 'cdn', label: 'cdn', value: 5200 }, { id: 'app', label: 'app-servers', value: 4200 }] },
      { id: 'product/mobile', label: 'Mobile', children: [{ id: 'push', label: 'push', value: 3400 }, { id: 'mbackend', label: 'backend', value: 4800 }] },
    ] },
    { id: 'security', label: 'Security', children: [
      { id: 'security/monitoring', label: 'Monitoring', children: [{ id: 'siem', label: 'siem', value: 3300 }, { id: 'audit', label: 'audit-logs', value: 2000 }] },
      { id: 'security/identity', label: 'Identity', children: [{ id: 'sso', label: 'sso', value: 2100 }, { id: 'vault', label: 'vault', value: 1500 }] },
    ] },
  ],
}
const sampleDatasets: SunburstDataset[] = [
  { id: 'aug', label: 'Aug', subtitle: 'August 2026', data: leafScale(sampleData, { i: 0 }) },
  { id: 'sep', label: 'Sep', subtitle: 'September 2026', data: sampleData },
]

const money = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${(v / 1e3).toFixed(1)}K`)
const GLIDE = (duration.considered * 1000) / 3
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const SHADE = [100, 72, 48, 34]
const percent = (v: number) => `${Math.round(v * 1000) / 10}%`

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
        if (Math.abs(d) > 1e-4 * Math.max(1, Math.abs(x))) done = false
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

export type RadialHierarchyProps = {
  /** Datasets to switch between. Each has a root: { id, label, value?, children? }. A branch's value is the sum of its children. */
  datasets?: SunburstDataset[]
  /** What the chart shows. Shown as the title and names the chart for assistive technology. */
  label?: string
  /** Formats the centre value, legend, tooltip and table. */
  formatValue?: (value: number) => string
  /** Rings shown around the centre at once. Fewer levels below a zoomed node fill the full radius. */
  depth?: number
  /** Largest diameter in pixels. The chart scales down to fit its container. */
  size?: number
  /** Controlled id of the node in the centre. */
  focus?: string
  /** Initial centre when uncontrolled. Defaults to the root. */
  defaultFocus?: string
  /** Called when a segment, breadcrumb, legend row or the centre zooms. */
  onFocusChange?: (id: string) => void
  /** Controlled dataset id. */
  period?: string
  /** Initial dataset id when uncontrolled. */
  defaultPeriod?: string
  /** Called when the dataset changes. */
  onPeriodChange?: (id: string) => void
  /** Lists the children of the centre with values and shares, synced with the arcs. */
  legend?: boolean
  /** Shown in the centre when the total is zero. */
  emptyLabel?: string
  /** Extra class on the root. */
  className?: string
}

/** A hierarchy in rings: choose a segment and every arc swings around it as the new centre, with a breadcrumb back and a rolling total. */
export function RadialHierarchy({
  datasets = sampleDatasets,
  label = 'Cloud spend',
  formatValue = money,
  depth = 3,
  size = 340,
  focus: focusProp,
  defaultFocus,
  onFocusChange,
  period: periodProp,
  defaultPeriod = datasets[datasets.length - 1]?.id,
  onPeriodChange,
  legend = true,
  emptyLabel = 'No data yet',
  className,
}: RadialHierarchyProps) {
  const reduced = useReducedMotion()
  const hintId = useId()
  const [stageRef, stageWidth] = useWidth(340)
  const ringRef = useRef<HTMLDivElement>(null)
  const [innerFocus, setInnerFocus] = useState<string | undefined>(defaultFocus)
  const [innerPeriod, setInnerPeriod] = useState(defaultPeriod)
  const [hover, setHover] = useState<string | null>(null)
  const [kb, setKb] = useState<string | null>(null)
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)

  const dataset = datasets.find((d) => d.id === (periodProp ?? innerPeriod)) ?? datasets[0]
  const flat = useMemo(() => (dataset ? flatten(dataset.data) : []), [dataset])
  const byId = useMemo(() => new Map(flat.map((f) => [f.id, f])), [flat])
  const root = flat[0]
  const wanted = focusProp ?? innerFocus
  const focusNode = (wanted && byId.get(wanted)) || root
  const rootTotal = root?.value ?? 0

  const setFocus = (id: string) => {
    if (focusProp === undefined) setInnerFocus(id)
    onFocusChange?.(id)
    setKb(null)
  }

  const px = clamp(Math.min(stageWidth, size), 200, size)
  const cx = px / 2
  const R = px / 2 - 2
  const hole = R * 0.42

  const target = useMemo(() => {
    const f = focusNode
    if (!f) return [0]
    const height = flat.reduce((m, n) => (n.chain.includes(f.id) ? Math.max(m, n.depth - f.depth) : m), 0)
    const levels = Math.max(1, Math.min(depth, height))
    const w = (R - hole) / levels
    const span = f.b0 - f.a0
    const vec: number[] = []
    for (const n of flat) {
      const inside = n.id !== f.id && n.chain.includes(f.id)
      if (!inside) {
        const collapsed = n.id === f.id ? hole : hole
        vec.push(n.a0, n.b0, collapsed, collapsed, 0)
        continue
      }
      const a = span > 0 ? (n.a0 - f.a0) / span : 0
      const b = span > 0 ? (n.b0 - f.a0) / span : 0
      const rel = n.depth - f.depth
      if (rel > levels) vec.push(a, b, R, R, 0)
      else vec.push(a, b, hole + (rel - 1) * w, hole + rel * w, 1)
    }
    vec.push(f.value)
    return vec
  }, [flat, focusNode, depth, R, hole])
  const initial = useMemo(() => (reduced ? target : target.map((v, i) => (i % 5 === 4 || i === target.length - 1 ? 0 : i % 5 >= 2 ? hole : v))), []) // eslint-disable-line react-hooks/exhaustive-deps
  const vec = useGlide(target, reduced, initial)
  const centreValue = vec[vec.length - 1] ?? 0

  const hot = hover ?? kb
  const related = (n: Flat) => !hot || n.chain.includes(hot) || (byId.get(hot)?.chain.includes(n.id) ?? false)
  const hueFor = (n: Flat) => (n.top >= 0 && n.top < 4 ? seriesColor(n.top) : 'var(--text-muted)')
  const fillFor = (n: Flat) => `color-mix(in oklab, ${hueFor(n)} ${SHADE[Math.min(n.depth - 1, SHADE.length - 1)] ?? 34}%, var(--surface))`

  const kids = (id: string) => byId.get(id)?.kids ?? []
  const visibleKids = focusNode ? kids(focusNode.id) : []
  const share = (n: Flat, of: Flat | undefined) => (of && of.value > 0 ? n.value / of.value : 0)
  const levelsNow = (() => {
    if (!focusNode) return 1
    const height = flat.reduce((m, n) => (n.chain.includes(focusNode.id) ? Math.max(m, n.depth - focusNode.depth) : m), 0)
    return Math.max(1, Math.min(depth, height))
  })()

  const describe = (n: Flat) => {
    const parent = n.parent ? byId.get(n.parent) : undefined
    const path = n.chain.map((c) => byId.get(c)?.node.label).join(', ')
    return `${path}, ${formatValue(n.value)}, ${percent(share(n, parent))} of ${parent?.node.label ?? 'total'}${n.kids.length ? ', press Enter to zoom in' : ''}`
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
          const i = siblings.indexOf(cur.id)
          const step = e.key === 'ArrowRight' ? 1 : -1
          setKb(siblings[(i + step + siblings.length) % siblings.length] ?? cur.id)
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

  const track = (e: PointerEvent) => {
    const box = ringRef.current?.getBoundingClientRect()
    if (box) setPointer({ x: e.clientX - box.left + Math.max(0, (stageWidth - px) / 2), y: e.clientY - box.top })
  }

  const hoverNode = hover ? byId.get(hover) : undefined
  const crumbs = focusNode ? focusNode.chain.map((c) => byId.get(c)!).filter(Boolean) : []
  const empty = rootTotal <= 0
  const centreSub = !focusNode ? '' : focusNode.parent ? `${percent(share(focusNode, root))} of total` : `${visibleKids.length} groups`
  const fade = reduced ? transitions.instant : transitions.enter

  return (
    <div className={[s.root, className].filter(Boolean).join(' ')}>
      <figure className={s.card}>
        <figcaption className={s.head}>
          <div>
            <h3 className={s.title}>{label}</h3>
            {dataset?.subtitle && <p className={s.subtitle}>{dataset.subtitle}</p>}
          </div>
          {datasets.length > 1 && (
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
        </figcaption>

        <nav aria-label="Breadcrumb">
          <ol className={s.crumbs}>
            {crumbs.map((c, i) => (
              <motion.li key={c.id} initial={reduced ? false : { opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={fade}>
                {i === crumbs.length - 1 ? (
                  <span className={s.current} aria-current="page">{c.node.label}</span>
                ) : (
                  <button type="button" className={s.crumb} onClick={() => setFocus(c.id)}>{c.node.label}</button>
                )}
              </motion.li>
            ))}
          </ol>
        </nav>

        <div className={s.body}>
          <div className={s.stage} ref={stageRef} style={{ height: px }}>
            <div
              ref={ringRef}
              className={s.ring}
              role="group"
              tabIndex={0}
              aria-label={`${label}, ${dataset?.label ?? ''}`}
              aria-describedby={hintId}
              style={{ width: px, height: px }}
              onKeyDown={onKey}
              onFocus={(e) => e.target === e.currentTarget && !kb && setKb(visibleKids[0] ?? null)}
              onBlur={() => setKb(null)}
              onPointerMove={track}
              onPointerLeave={() => {
                setHover(null)
                setPointer(null)
              }}
            >
              <span id={hintId} className={s.live}>
                Left and right arrows move between segments. Down arrow goes to the first child, up arrow to the parent. Enter zooms in. Escape zooms out.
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
                  const fits = (b - a) * 2 * Math.PI * rm > n.node.label.length * 6.4 + 10 && r1 - r0 > 20
                  const zoomable = n.kids.length > 0
                  return (
                    <g
                      key={n.id}
                      className={[s.node, zoomable ? s.zoomable : ''].filter(Boolean).join(' ')}
                      style={{ opacity: related(n) ? 1 : 0.4 }}
                      onPointerEnter={() => setHover(n.id)}
                      onClick={() => zoomable && setFocus(n.id)}
                    >
                      <path d={arc(cx, cx, r1, r0, a, b)} fill={fillFor(n)} stroke="var(--surface)" strokeWidth={2} opacity={op} />
                      {fits && (
                        <text className={s.label} x={x} y={y} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${mid * 360 + (flip ? 180 : 0)} ${x} ${y})`} opacity={op}>
                          {n.node.label}
                        </text>
                      )}
                    </g>
                  )
                })}
              </svg>
              {focusNode &&
                (() => {
                  const content = (
                    <>
                      <span className={s.cText}>
                        <AnimatePresence initial={false}>
                          <motion.span
                            key={focusNode.id}
                            className={s.cLabel}
                            initial={reduced ? false : { opacity: 0, y: 6, filter: 'blur(4px)' }}
                            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                            exit={{ opacity: 0 }}
                            transition={fade}
                          >
                            {focusNode.node.label}
                          </motion.span>
                        </AnimatePresence>
                      </span>
                      {empty ? <span className={s.empty}>{emptyLabel}</span> : <span className={s.cValue}>{formatValue(centreValue)}</span>}
                      <span className={s.cText}>
                        <AnimatePresence initial={false}>
                          <motion.span key={centreSub} className={s.cSub} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={fade}>
                            {centreSub}
                          </motion.span>
                        </AnimatePresence>
                      </span>
                    </>
                  )
                  const style: CSSProperties = { width: hole * 1.8, height: hole * 1.8 }
                  return focusNode.parent ? (
                    <button type="button" className={s.center} style={style} aria-label={`Zoom out to ${byId.get(focusNode.parent)?.node.label ?? ''}`} onClick={() => setFocus(focusNode.parent!)}>
                      {content}
                    </button>
                  ) : (
                    <div className={s.center} style={style}>{content}</div>
                  )
                })()}
            </div>
            <AnimatePresence>
              {hoverNode && pointer && (
                <motion.div
                  key="tip"
                  className={s.tip}
                  style={{ left: pointer.x, top: pointer.y }}
                  initial={reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={reduced ? transitions.instant : transitions.press}
                  aria-hidden="true"
                >
                  <b>{hoverNode.node.label}</b> {formatValue(hoverNode.value)}, {percent(share(hoverNode, hoverNode.parent ? byId.get(hoverNode.parent) : undefined))} of {hoverNode.parent ? byId.get(hoverNode.parent)?.node.label : 'total'}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {legend && (
            <ul className={s.list} aria-label="Segments">
              {visibleKids.map((id) => {
                const n = byId.get(id)
                if (!n) return null
                const zoomable = n.kids.length > 0
                return (
                  <li key={id}>
                    <button
                      type="button"
                      className={[s.row, zoomable ? s.rowZoom : '', hot === id ? s.rowOn : ''].filter(Boolean).join(' ')}
                      style={{ '--hue': fillFor(n) } as CSSProperties}
                      onClick={() => zoomable && setFocus(id)}
                      onPointerEnter={() => setHover(id)}
                      onPointerLeave={() => setHover(null)}
                      onFocus={() => setHover(id)}
                      onBlur={() => setHover(null)}
                    >
                      <span className={s.dot} aria-hidden="true" />
                      <span className={s.rowName}>{n.node.label}</span>
                      <span className={s.rowValue}>{formatValue(n.value)}</span>
                      <span className={s.rowShare}>{percent(share(n, focusNode))}</span>
                      {zoomable && <span className={s.srText}>, zoom in</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className={s.live} role="status" aria-live="polite">
          {announce}
        </div>
        <DataTable
          caption={`${label}, ${dataset?.label ?? ''}`}
          head={['Path', 'Value', 'Share of parent']}
          rows={flat.slice(1).map((n) => [n.chain.map((c) => byId.get(c)?.node.label).join(' / '), formatValue(n.value), percent(share(n, n.parent ? byId.get(n.parent) : undefined))])}
        />
      </figure>
    </div>
  )
}
