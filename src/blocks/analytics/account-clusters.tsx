'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { motion } from 'motion/react'
import { ArrowLeft, Hammer, ShieldCheck, TriangleAlert, Wrench, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { InlineCounter } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Select } from '../../components/inputs/select/select'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { cx, seeded } from '../../utilities/cx'
import styles from './account-clusters.module.css'

type GroupDim = 'plan' | 'region' | 'health' | 'industry'
type Dim = 'all' | GroupDim
type Metric = 'volume' | 'trees'

interface ConditionDef {
  id: 'healthy' | 'expanding' | 'watch' | 'risk'
  label: string
  /** Sample repair hours at the default asset count. */
  volume: number
  /** Sample asset count at the default asset count. */
  trees: number
  icon: LucideIcon
}
const BASE = 1860
const CONDITION: ConditionDef[] = [
  { id: 'healthy', label: 'Holding up', volume: 1480, trees: 1010, icon: ShieldCheck },
  { id: 'expanding', label: 'Fresh work', volume: 275, trees: 190, icon: Hammer },
  { id: 'watch', label: 'Wearing', volume: 1120, trees: 410, icon: Wrench },
  { id: 'risk', label: 'Failing', volume: 905, trees: 250, icon: TriangleAlert },
]
/** Legend order, left to right. */
const LEGEND = [3, 2, 0, 1]
const NAMES: Record<GroupDim, string[]> = {
  plan: ['Drain dip', 'Pipe culvert', 'Stone steps', 'Plank bridge'],
  region: ['Heron Marsh loop', 'Tallow Creek path', 'Cinder Quarry spur', 'Old Kiln grade'],
  health: CONDITION.map((c) => c.label),
  industry: ['Within a week', 'Within a month', 'Within a quarter', 'Within a year', 'Over a year ago', 'Never inspected'],
}
/** Singular words used in headings and aria text. */
const WORD: Record<Dim, string> = { all: 'condition', plan: 'asset type', region: 'trail', health: 'condition', industry: 'last inspection' }
const INDEX: { value: Dim; label: string }[] = [
  { value: 'all', label: 'Condition only' },
  { value: 'plan', label: 'Asset type' },
  { value: 'region', label: 'Trail' },
  { value: 'health', label: 'Condition, then type' },
  { value: 'industry', label: 'Last inspection' },
]
/** Height of a group's title band in the treemap, in pixels. */
const HEAD = 28

interface Asset {
  condition: number
  kind: number
  trail: number
  checked: number
  hours: number
}
const pick = (asset: Asset, dim: GroupDim) => (dim === 'plan' ? asset.kind : dim === 'region' ? asset.trail : dim === 'health' ? asset.condition : asset.checked)

function makeAssets(count: number): Asset[] {
  const rand = seeded(83)
  const gauss = () => (rand() + rand() + rand() - 1.5) / 0.5
  const scale = count / BASE
  const counts = CONDITION.map((c) => Math.round(c.trees * scale))
  counts[0] += count - counts.reduce((a, b) => a + b, 0)
  const list: Asset[] = []
  CONDITION.forEach((c, condition) => {
    const raw = Array.from({ length: counts[condition] }, () => Math.exp(gauss() * 0.45))
    const total = raw.reduce((a, b) => a + b, 0)
    raw.forEach((r) => {
      const p = rand()
      const q = rand()
      list.push({
        condition,
        kind: p < 0.35 ? 0 : p < 0.65 ? 1 : p < 0.88 ? 2 : 3,
        trail: q < 0.22 ? 0 : q < 0.55 ? 1 : q < 0.82 ? 2 : 3,
        checked: Math.floor(rand() * NAMES.industry.length),
        hours: (r / total) * c.volume * scale,
      })
    })
  })
  return list
}

interface Rect { x: number; y: number; w: number; h: number }

/** Balanced binary treemap: split the sorted values into two halves of near equal weight, cutting the longer side. Returns one rectangle per value, in input order. */
function treemap(values: number[], area: Rect): Rect[] {
  const out: Rect[] = values.map(() => ({ x: area.x, y: area.y, w: 0, h: 0 }))
  const items = values.map((v, i) => ({ v: Math.max(v, 0.0001), i })).sort((a, b) => b.v - a.v)
  const place = (list: typeof items, r: Rect) => {
    if (list.length === 1) {
      out[list[0].i] = r
      return
    }
    const total = list.reduce((a, b) => a + b.v, 0)
    let acc = 0
    let cut = 1
    let best = Infinity
    for (let k = 1; k < list.length; k += 1) {
      acc += list[k - 1].v
      const gap = Math.abs(acc - total / 2)
      if (gap < best) {
        best = gap
        cut = k
      }
    }
    const left = list.slice(0, cut)
    const right = list.slice(cut)
    const f = left.reduce((a, b) => a + b.v, 0) / total
    if (r.w >= r.h) {
      place(left, { x: r.x, y: r.y, w: r.w * f, h: r.h })
      place(right, { x: r.x + r.w * f, y: r.y, w: r.w * (1 - f), h: r.h })
    } else {
      place(left, { x: r.x, y: r.y, w: r.w, h: r.h * f })
      place(right, { x: r.x, y: r.y + r.h * f, w: r.w, h: r.h * (1 - f) })
    }
  }
  if (items.length) place(items, area)
  return out
}

interface Tally { assets: number; hours: number }
interface Group extends Tally { gi: number; name: string; leaves: Array<Tally & { ii: number; name: string }> }

const hoursOf = (v: number) => ({ value: Math.round(v), suffix: '\u00a0h' })
const hoursText = (v: number) => `${Math.round(v).toLocaleString('en-US')} h`

export interface AccountClustersProps {
  /** Number of sample trail assets in the survey. */
  count?: number
  /** Grouping shown first: all (condition only), plan (asset type), region (trail), health (condition, then type) or industry (last inspection). */
  defaultGroup?: Dim
  /** Class on the root. */
  className?: string
}

/** A treemap of a sample trail upkeep backlog: each block is a group of drain dips, culverts, stone steps and plank bridges, sized by repair hours or asset count and tinted by condition. Regroup it, switch the size measure and open a block to fill the frame. Sample data. */
export function AccountClusters({ count = BASE, defaultGroup = 'all', className }: AccountClustersProps) {
  const reduced = useReducedMotion()
  const assets = useMemo(() => makeAssets(count), [count])
  const [dim, setDim] = useState<Dim>(defaultGroup)
  const [sel, setSel] = useState<number | null>(null)
  const [metric, setMetric] = useState<Metric>('volume')
  const [size, setSize] = useState({ w: 640, h: 360 })
  const [tip, setTip] = useState<{ x: number; y: number; title: string; text: string } | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const heads = useRef<Array<HTMLButtonElement | null>>([])

  const flat = dim === 'all'
  const top: GroupDim = flat ? 'health' : dim
  const inner: GroupDim | null = flat ? null : top === 'health' ? 'plan' : 'health'

  useEffect(() => {
    const node = stage.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => {
      const box = node.getBoundingClientRect()
      if (box.width < 10 || box.height < 10) return
      setSize((s) => (Math.round(box.width) === s.w && Math.round(box.height) === s.h ? s : { w: Math.round(box.width), h: Math.round(box.height) }))
    })
    watch.observe(node)
    return () => watch.disconnect()
  }, [])

  const groups = useMemo<Group[]>(
    () =>
      NAMES[top].map((name, gi) => {
        const members = assets.filter((a) => pick(a, top) === gi)
        const leaves = inner
          ? NAMES[inner].map((leafName, ii) => {
              const part = members.filter((a) => pick(a, inner) === ii)
              return { ii, name: leafName, assets: part.length, hours: part.reduce((s, a) => s + a.hours, 0) }
            })
          : []
        return { gi, name, assets: members.length, hours: members.reduce((s, a) => s + a.hours, 0), leaves }
      }),
    [assets, top, inner],
  )
  const valueOf = (t: Tally) => (metric === 'volume' ? t.hours : t.assets)

  // Rectangles for every group and leaf. A chosen group takes the whole frame; the others stay put and fade out.
  const boxes = useMemo(() => {
    const area: Rect = { x: 0, y: 0, w: size.w, h: size.h }
    const normal = treemap(groups.map(valueOf), area)
    return groups.map((g, gi) => {
      const rect = sel === gi ? area : normal[gi]
      const body: Rect = { x: 0, y: flat ? 0 : HEAD, w: rect.w, h: Math.max(0, rect.h - (flat ? 0 : HEAD)) }
      const leaves = g.leaves.length ? treemap(g.leaves.map(valueOf), body) : []
      return { rect, leaves }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, size, sel, metric, flat])

  const scope = sel === null ? groups : [groups[sel]]
  const totalHours = scope.reduce((s, g) => s + g.hours, 0)
  const totalAssets = scope.reduce((s, g) => s + g.assets, 0)
  const conditionHours = (ci: number) =>
    assets.filter((a) => a.condition === ci && (sel === null || pick(a, top) === sel)).reduce((s, a) => s + a.hours, 0)
  const leader = groups.reduce((best, g) => (g.hours > best.hours ? g : best), groups[0])
  const scopeName = sel === null ? 'All assets' : groups[sel].name
  const grand = groups.reduce((s, g) => s + g.hours, 0)

  const choose = (gi: number | null) => {
    setSel(gi)
    setTip(null)
  }
  const changeDim = (next: Dim) => {
    setDim(next)
    setSel(null)
    setTip(null)
  }
  const showTip = (event: ReactPointerEvent<HTMLElement>, title: string, text: string) => {
    const box = stage.current?.getBoundingClientRect()
    if (!box) return
    setTip({ x: event.clientX - box.left, y: event.clientY - box.top, title, text })
  }
  const stageKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && sel !== null) {
      choose(null)
      heads.current[sel]?.focus()
      event.preventDefault()
    }
  }
  const headKey = (event: KeyboardEvent<HTMLButtonElement>, gi: number) => {
    const last = groups.length - 1
    const to = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? Math.min(last, gi + 1) : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? Math.max(0, gi - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? last : -1
    if (to >= 0 && sel === null) {
      heads.current[to]?.focus()
      event.preventDefault()
    } else if ((event.key === '+' || event.key === '=') && sel === null) {
      choose(gi)
      event.preventDefault()
    } else if (event.key === '-' && sel !== null) {
      choose(null)
      event.preventDefault()
    }
  }

  const spring = reduced ? transitions.instant : transitions.layout
  const figure = (t: Tally) => (metric === 'volume' ? hoursText(t.hours) : `${t.assets.toLocaleString('en-US')} assets`)
  const toneOf = (g: Group) => (top === 'health' ? CONDITION[g.gi].id : undefined)

  return (
    <section className={cx(styles.root, className)} data-house="" aria-label="Trail upkeep backlog">
      <header className={styles.head}>
        <h3 className={styles.title}>Trail upkeep backlog</h3>
        <div className={styles.pickers}>
          <div className={styles.field}>
            <span aria-hidden="true">Group blocks by</span>
            <Select
              label="Group blocks by"
              variant="inline"
              value={dim}
              onValueChange={(value) => changeDim(value as Dim)}
              options={INDEX.map((o) => ({ value: o.value, label: o.label }))}
            />
          </div>
          <SegmentedControl
            label="Block size shows"
            value={metric}
            onValueChange={(v) => setMetric(v as Metric)}
            options={[
              { value: 'volume', label: 'Hours' },
              { value: 'trees', label: 'Assets' },
            ]}
          />
        </div>
      </header>

      <div className={styles.layout}>
        <aside className={styles.rail} aria-label="Backlog summary">
          <div className={styles.railHead}>
            <h4 className={styles.railTitle}>{scopeName}</h4>
            {sel !== null && (
              <Button variant="secondary" size="xs" onClick={() => choose(null)}>
                <ArrowLeft size={iconSize.sm} aria-hidden="true" />
                All blocks
              </Button>
            )}
          </div>
          <dl className={styles.facts}>
            <div className={styles.lead}>
              <dt>Repair hours owed</dt>
              <dd className={styles.big}>
                <InlineCounter label="Repair hours" {...hoursOf(totalHours)} />
              </dd>
            </div>
            <div>
              <dt>Assets</dt>
              <dd>
                <InlineCounter value={totalAssets} />
              </dd>
            </div>
            <div data-health="risk">
              <dt>
                <i className={styles.bubble} aria-hidden="true" />
                Failing
              </dt>
              <dd>
                <InlineCounter {...hoursOf(conditionHours(3))} />
              </dd>
            </div>
            <div data-health="expanding">
              <dt>
                <i className={styles.bubble} aria-hidden="true" />
                Fresh work
              </dt>
              <dd>
                <InlineCounter {...hoursOf(conditionHours(1))} />
              </dd>
            </div>
            <div>
              <dt>Heaviest {WORD[flat ? 'health' : dim]}</dt>
              <dd>{leader.name}</dd>
            </div>
          </dl>
          <ul className={styles.legend} aria-label="Condition colours">
            {LEGEND.map((i) => (
              <li key={CONDITION[i].id} data-health={CONDITION[i].id}>
                <i className={styles.bubble} aria-hidden="true" />
                {CONDITION[i].label}
              </li>
            ))}
          </ul>
        </aside>

        <div className={styles.main}>
          <div
            ref={stage}
            className={styles.stage}
            role="group"
            aria-label={`Treemap of ${count.toLocaleString('en-US')} sample trail assets grouped by ${WORD[dim]}. Tab moves between blocks, arrow keys step to the next one, Enter opens a block, Escape goes back.`}
            onKeyDown={stageKey}
            onPointerLeave={() => setTip(null)}
          >
            {groups.map((g, gi) => {
              const box = boxes[gi]
              const away = sel !== null && sel !== gi
              const target = { x: box.rect.x, y: box.rect.y, width: box.rect.w, height: box.rect.h }
              return (
                <motion.div
                  key={`${dim}-${g.gi}`}
                  className={styles.group}
                  data-flat={flat || undefined}
                  data-health={toneOf(g)}
                  data-open={sel === gi || undefined}
                  initial={reduced ? false : { ...target, opacity: 0 }}
                  animate={{ ...target, opacity: away ? 0 : 1 }}
                  transition={spring}
                  style={{ zIndex: sel === gi ? 2 : 1, pointerEvents: away ? 'none' : undefined }}
                  inert={away ? true : undefined}
                >
                  {box.leaves.map((r, li) => {
                    const leaf = g.leaves[li]
                    const showName = r.w > 74 && r.h > 36
                    const tone = inner === 'health' ? CONDITION[leaf.ii].id : undefined
                    return (
                      <motion.div
                        key={leaf.ii}
                        className={styles.leaf}
                        data-health={tone}
                        data-shade={top === 'health' ? leaf.ii : undefined}
                        initial={false}
                        animate={{ x: r.x, y: r.y, width: r.w, height: r.h }}
                        transition={spring}
                        aria-hidden="true"
                        onPointerMove={(event) => showTip(event, `${g.name}, ${leaf.name.toLowerCase()}`, `${leaf.assets.toLocaleString('en-US')} assets, ${hoursText(leaf.hours)} of repairs`)}
                      >
                        {showName && (
                          <span className={styles.leafText}>
                            <span>{leaf.name}</span>
                            {r.h > 54 && <span>{figure(leaf)}</span>}
                          </span>
                        )}
                      </motion.div>
                    )
                  })}
                  {/* reuse-ok: group label placed on the treemap itself, part of the chart canvas. */}
                  <button
                    ref={(node) => {
                      heads.current[gi] = node
                    }}
                    type="button"
                    className={styles.groupHead}
                    style={flat ? undefined : { height: HEAD }}
                    aria-pressed={sel === gi}
                    aria-label={`${g.name}, ${metric === 'volume' ? `${hoursText(g.hours)} of repairs, ${g.assets.toLocaleString('en-US')} assets` : `${figure(g)}, ${hoursText(g.hours)} of repairs`}`}
                    onClick={() => choose(sel === gi ? null : gi)}
                    onKeyDown={(event) => headKey(event, gi)}
                    onPointerMove={flat ? (event) => showTip(event, g.name, `${g.assets.toLocaleString('en-US')} assets, ${hoursText(g.hours)} of repairs`) : undefined}
                  >
                    <span className={styles.gName}>{g.name}</span>{' '}
                    <span className={styles.gFig}>{figure(g)}</span>
                  </button>
                </motion.div>
              )
            })}
            {tip && (
              <div className={styles.tip} aria-hidden="true" data-flip={tip.x > size.w / 2 || undefined} style={{ left: tip.x, top: tip.y }}>
                <strong>{tip.title}</strong>
                <span>{tip.text}</span>
              </div>
            )}
          </div>
          <p className={styles.hint}>Select a block to open it. Escape steps back.</p>

          <div className={styles.tableWrap}>
            <GlideHighlight hover={`${styles.table} tbody tr`} className={styles.glide} />
            {/* reuse-ok: these rows drive and mirror the single selection on the treemap; SortableDataTable only offers checkbox multi-selection. */}
            <table className={styles.table}>
            <caption className={styles.caption}>Backlog by {WORD[flat ? 'health' : dim]}</caption>
            <thead>
              <tr>
                <th scope="col">{flat ? 'Condition' : WORD[dim][0].toUpperCase() + WORD[dim].slice(1)}</th>
                <th scope="col" className={styles.num}>Assets</th>
                <th scope="col" className={styles.num}>Repair hours</th>
                <th scope="col" className={cx(styles.num, styles.optional)}>Share of hours</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const Icon = top === 'health' ? CONDITION[g.gi].icon : null
                return (
                  <tr key={g.name} data-on={sel === g.gi || undefined} data-health={toneOf(g)}>
                    <th scope="row">
                      {/* reuse-ok: text-only row selector inside a header cell; Button padding and height would break the column alignment. */}
                      <button type="button" className={styles.rowBtn} aria-pressed={sel === g.gi} onClick={() => choose(sel === g.gi ? null : g.gi)}>
                        {Icon ? <Icon size={iconSize.md} aria-hidden="true" /> : null}
                        {g.name}
                      </button>
                    </th>
                    <td className={styles.num}>
                      <InlineCounter value={g.assets} />
                    </td>
                    <td className={styles.num}>
                      <InlineCounter {...hoursOf(g.hours)} />
                    </td>
                    <td className={cx(styles.num, styles.optional)}>{grand ? Math.round((g.hours / grand) * 100) : 0}%</td>
                  </tr>
                )
              })}
            </tbody>
            </table>
          </div>
        </div>
      </div>
      <span className={styles.srOnly} role="status">
        {scopeName}: {totalAssets.toLocaleString('en-US')} assets, {hoursText(totalHours)} of repairs
      </span>
    </section>
  )
}
