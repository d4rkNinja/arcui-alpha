'use client'
import { AnimatePresence, animate, motion, useMotionValue, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { ChevronDown, Table2, X } from 'lucide-react'
import { InlineCounter } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { SortableDataTable } from '../../components/data-display/sortable-data-table/sortable-data-table'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, enter, fade, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { clamp, compact, cx } from '../../utilities/cx'
import { BAR, channels, geometry, HEIGHT, lerpVec, linkDefs, nodeDefs, nodeIndex, nodeName, PAD_X, PLOT, stages, TOP, trace, traceLink, type Geo, type NodeId, type Vec } from './journey-flow-geometry'
import s from './journey-flow.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

const HIT = 32
const num = (n: number) => new Intl.NumberFormat('en-US').format(Math.round(n))
const pct = (n: number, of: number, digits = 0) => (of ? ((n / of) * 100).toFixed(digits) : '0')

function Ribbon({ geo, i, tone, stage, dim, lit, onEnter, onMove, onLeave }: { geo: MotionValue<Geo>; i: number; tone: string; stage: number; dim: boolean; lit: boolean; onEnter: (i: number) => void; onMove: (i: number, e: PointerEvent<SVGPathElement>) => void; onLeave: () => void }) {
  const d = useTransform(geo, (g) => g.links[i].d)
  return <motion.path className={s.ribbon} data-tone={tone} data-stage={stage} data-dim={dim || undefined} data-lit={lit || undefined} d={d} onPointerEnter={() => onEnter(i)} onPointerMove={(e) => onMove(i, e)} onPointerLeave={onLeave} />
}

function Bar({ geo, i, tone, dim }: { geo: MotionValue<Geo>; i: number; tone: string; dim: boolean }) {
  const x = useTransform(geo, (g) => g.nodes[i].x)
  const y = useTransform(geo, (g) => g.nodes[i].y)
  const h = useTransform(geo, (g) => g.nodes[i].h)
  return <motion.rect className={s.bar} data-tone={tone} data-dim={dim || undefined} x={x} y={y} width={BAR} height={h} rx={2} />
}

function Label({ geo, i, children, end, dim }: { geo: MotionValue<Geo>; i: number; children: ReactNode; end: boolean; dim: boolean }) {
  const x = useTransform(geo, (g) => g.nodes[i].x + (end ? BAR : 0))
  const y = useTransform(geo, (g) => g.nodes[i].y - 38)
  return <motion.div className={s.label} data-dim={dim || undefined} style={{ x, y }}><span className={end ? s.labelEnd : s.labelStart}>{children}</span></motion.div>
}

function Hit({ geo, i, label, pressed, tab, onSelect, onHover, onKey, refFn }: { geo: MotionValue<Geo>; i: number; label: string; pressed: boolean; tab: boolean; onSelect: () => void; onHover: (on: boolean) => void; onKey: (e: KeyboardEvent<HTMLButtonElement>) => void; refFn: (n: HTMLButtonElement | null) => void }) {
  const x = useTransform(geo, (g) => g.nodes[i].x - (HIT - BAR) / 2)
  const y = useTransform(geo, (g) => g.nodes[i].y - 4)
  const h = useTransform(geo, (g) => Math.max(HIT, g.nodes[i].h + 8))
  return <motion.button ref={refFn} type="button" className={s.hit} style={{ x, y, height: h }} aria-label={label} aria-pressed={pressed} tabIndex={tab ? 0 : -1} onClick={onSelect} onPointerEnter={() => onHover(true)} onPointerLeave={() => onHover(false)} onFocus={() => onHover(true)} onBlur={() => onHover(false)} onKeyDown={onKey} />
}

interface Row { id: NodeId; name: string; value: number; share: number }
interface Tip { x: number; y: number; flip: boolean; link: number }

export interface JourneyFlowProps {
  /** Heading of the block. */
  title?: string
  /** Channel shown first: all, organic, paid or referral. */
  defaultChannel?: string
  /** Appended to the root element. */
  className?: string
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

/** Where visitors go on the way to a paid plan, as flows that morph when the channel changes. Trace any step, read the largest drop offs and open the numbers as a table. Sample data. */
export function JourneyFlow({ status = 'ready', onRetry, title = 'Journey flow', defaultChannel = 'all', className }: JourneyFlowProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [channel, setChannel] = useState(defaultChannel)
  const [width, setWidth] = useState(640)
  const [selected, setSelected] = useState<NodeId | null>(null)
  const [hoverNode, setHoverNode] = useState<NodeId | null>(null)
  const [focusId, setFocusId] = useState<NodeId>('visited')
  const [tip, setTip] = useState<Tip | null>(null)
  const [showTable, setShowTable] = useState(false)
  const chart = useRef<HTMLDivElement>(null)
  const buttons = useRef<Array<HTMLButtonElement | null>>([])

  const current = channels.find((c) => c.id === channel) ?? channels[0]
  const vec: Vec = current.vec
  const from = useRef<Vec>(vec)
  const to = useRef<Vec>(vec)
  const t = useMotionValue(1)
  const wmv = useMotionValue(640)
  const geo = useTransform([t, wmv], ([p, w]: number[]) => geometry(lerpVec(from.current, to.current, p), w))

  // Morph every band to the new channel: start from whatever is on screen now, so interrupting is smooth.
  useEffect(() => {
    if (to.current === vec) return undefined
    from.current = lerpVec(from.current, to.current, t.get())
    to.current = vec
    t.jump(0)
    if (reduced) { t.set(1); return undefined }
    const run = animate(t, 1, transitions.layout)
    return () => run.stop()
  }, [vec, reduced, t])

  useEffect(() => {
    const node = chart.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width)
      if (w > 0) { setWidth(w); wmv.set(w) }
    })
    watch.observe(node)
    return () => watch.disconnect()
  }, [wmv])

  const narrow = width < 520
  const value = (id: NodeId) => nodeDefs[nodeIndex(id)].value(vec)
  const visits = vec[0]
  const activeNode = hoverNode ?? selected
  const active = tip ? traceLink(tip.link) : activeNode ? trace([activeNode]) : null
  const dimNode = (id: NodeId) => !!active && !active.nodes.has(id)
  const usable = Math.max(1, width - PAD_X * 2 - BAR)
  const columns = stages.map((_, k) => PAD_X + (k * usable) / (stages.length - 1))

  const select = (id: NodeId) => { setSelected((cur) => (cur === id ? null : id)); setFocusId(id) }
  const move = (link: number, e: PointerEvent<SVGPathElement>) => {
    const box = chart.current?.getBoundingClientRect()
    if (!box) return
    const x = e.clientX - box.left
    setTip({ x, y: e.clientY - box.top, flip: x > box.width * 0.55, link })
  }

  const key = (e: KeyboardEvent<HTMLButtonElement>, id: NodeId) => {
    const g = geo.get()
    const me = nodeIndex(id)
    const stage = nodeDefs[me].stage
    const centre = (i: number) => g.nodes[i].y + g.nodes[i].h / 2
    let next = -1
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const same = nodeDefs.map((n, i) => ({ n, i })).filter(({ n }) => n.stage === stage).map(({ i }) => i)
      next = same[clamp(same.indexOf(me) + (e.key === 'ArrowDown' ? 1 : -1), 0, same.length - 1)]
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const target = stage + (e.key === 'ArrowRight' ? 1 : -1)
      const pool = nodeDefs.map((n, i) => ({ n, i })).filter(({ n }) => n.stage === target)
      if (pool.length) next = pool.reduce((best, c) => (Math.abs(centre(c.i) - centre(me)) < Math.abs(centre(best.i) - centre(me)) ? c : best)).i
    } else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = nodeDefs.length - 1
    if (next < 0) return
    e.preventDefault()
    setFocusId(nodeDefs[next].id)
    buttons.current[next]?.focus()
  }

  const selDef = selected ? nodeDefs[nodeIndex(selected)] : null
  const headline = selected ? value(selected) : vec[4]
  const row = (id: NodeId, n: number, of: number): Row => ({ id, name: nodeName(id), value: n, share: of ? n / of : 0 })
  const groups: { title: string; rows: Row[]; empty?: string }[] = selected
    ? [
        { title: 'Came from', rows: linkDefs.filter((l) => l.to === selected).map((l) => row(l.from, l.value(vec), headline)), empty: 'Every journey starts here.' },
        { title: 'Went on to', rows: linkDefs.filter((l) => l.from === selected).map((l) => row(l.to, l.value(vec), headline)), empty: 'The journey ends here.' },
      ]
    : [
        { title: 'Largest drop offs', rows: ([['bounced', 'visited'], ['dropped', 'signed'], ['stalled', 'onboarded']] as const).map(([id, of]) => row(id, value(id), value(of))).sort((a, b) => b.share - a.share) },
        { title: 'Plan after activation', rows: [row('paid', vec[4], vec[3]), row('free', vec[3] - vec[4], vec[3])] },
      ]
  const link = tip ? linkDefs[tip.link] : null
  const expand = reduced ? fade : collapse

  return (
    <section className={cx(s.root, className)} data-house="" aria-labelledby={`${uid}-t`} onKeyDown={(e) => { if (e.key === 'Escape' && selected) setSelected(null) }}>
      <header className={s.head}>
        <div className={s.intro}>
          <h3 id={`${uid}-t`} className={s.title}>{title}</h3>
          <p className={s.sub}><InlineCounter value={visits} /> visitors in the last 30 days. Sample data.</p>
        </div>
        <SegmentedControl label="Channel" value={channel} onValueChange={(v) => { setChannel(v); setTip(null) }} options={channels.map((c) => ({ value: c.id, label: c.label }))} />
      </header>

      <BlockState status={status} onRetry={onRetry} subject="the journey" className={s.data} emptyTitle="No visits yet" emptyDescription="Paths appear once visitors arrive.">
      <div className={s.body}>
        <div className={s.chartWrap}>
          <div ref={chart} className={s.chart} style={{ height: HEIGHT + 24 }}>
            <svg className={s.svg} viewBox={`0 0 ${width} ${HEIGHT + 24}`} width={width} height={HEIGHT + 24} role="img" aria-label={`${title}, ${current.label}. ${num(visits)} visitors, ${num(vec[4])} upgraded.`}>
              {columns.map((x, k) => <line key={k} className={s.guide} x1={x + BAR / 2} x2={x + BAR / 2} y1={TOP} y2={TOP + PLOT + 16} />)}
              {linkDefs.map((l, i) => <Ribbon key={i} geo={geo} i={i} stage={nodeDefs[nodeIndex(l.from)].stage} tone={l.to === 'paid' ? 'paid' : 'main'} dim={!!active && !active.links.has(i)} lit={!!active && active.links.has(i)} onEnter={() => undefined} onMove={move} onLeave={() => setTip(null)} />)}
              {nodeDefs.map((n, i) => <Bar key={n.id} geo={geo} i={i} tone={n.tone} dim={dimNode(n.id)} />)}
              {stages.map((name, k) => (
                <text key={name} className={s.stage} x={k === stages.length - 1 ? columns[k] + BAR : columns[k]} y={HEIGHT + 16} textAnchor={k === stages.length - 1 ? 'end' : 'start'}>{narrow && name === 'First week' ? 'Week 1' : name}</text>
              ))}
            </svg>
            <div className={s.labels} aria-hidden="true">
              {nodeDefs.map((n, i) => {
                const v = value(n.id)
                const side = n.tone === 'drop' || n.tone === 'free'
                return (
                  <Label key={n.id} geo={geo} i={i} end={n.stage === stages.length - 1} dim={dimNode(n.id)}>
                    {(!narrow || side) && <span className={s.labelName}>{n.name}</span>}
                    {!(narrow && side) && <span className={s.labelVal}>{narrow ? compact(v) : <InlineCounter value={v} />}</span>}
                  </Label>
                )
              })}
            </div>
            <div role="toolbar" aria-label="Journey steps" className={s.labels}>
              {nodeDefs.map((n, i) => (
                <Hit key={n.id} geo={geo} i={i} label={`${n.name}, ${num(value(n.id))} people, ${pct(value(n.id), visits)}% of visitors`} pressed={selected === n.id} tab={focusId === n.id} onSelect={() => select(n.id)} onHover={(on) => setHoverNode((cur) => (on ? n.id : cur === n.id ? null : cur))} onKey={(e) => key(e, n.id)} refFn={(node) => { buttons.current[i] = node }} />
              ))}
            </div>
            <AnimatePresence>
              {tip && link && (
                <motion.div className={s.tip} data-flip={tip.flip || undefined} style={{ left: tip.x, top: tip.y }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                  <span>{nodeName(link.from)} to {nodeName(link.to)}</span>
                  <strong>{num(link.value(vec))} people</strong>
                  <span>{pct(link.value(vec), value(link.from), 1)}% of {nodeName(link.from).toLowerCase()}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <aside className={s.panel} aria-label="Step breakdown">
          <div className={s.panelHead}>
            <h4 className={s.panelTitle}>{selDef ? selDef.name : 'Upgraded to paid'}</h4>
            {selected && <Button variant="ghost" size="sm" iconOnly aria-label="Clear step" onClick={() => setSelected(null)}><X size={iconSize.md} aria-hidden="true" /></Button>}
          </div>
          <p className={s.big}><InlineCounter value={headline} /></p>
          <p className={s.sub}>{pct(headline, visits, 1)}% of visitors{selected ? '' : '. Select a step to trace it.'}</p>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={selected ?? 'overview'} className={s.groups} {...(reduced ? fade : enter)}>
              {groups.map((group) => (
                <div key={group.title}>
                  <h5 className={s.groupTitle}>{group.title}</h5>
                  {group.rows.length === 0 && <p className={s.sub}>{group.empty}</p>}
                  {group.rows.length > 0 && (
                    <ul className={s.rows}>
                      <GlideHighlight hover="li" className={s.glide} />
                      {group.rows.map((r) => (
                        <li key={r.id}>
                          {/* reuse-ok: a full width data row with its bar that traces the step. */}
                          <button type="button" className={s.row} onClick={() => select(r.id)}>
                            <span>{r.name}</span>
                            <span className={s.rowValue}><InlineCounter value={r.value} /></span>
                            <span className={s.rowShare}>{Math.round(r.share * 100)}%</span>
                            <span className={s.track} aria-hidden="true"><motion.span className={s.fill} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: r.share }} transition={reduced ? transitions.instant : transitions.layout} /></span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </motion.div>
          </AnimatePresence>
        </aside>
      </div>

      <div className={s.foot}>
        <Button variant="secondary" size="sm" aria-expanded={showTable} aria-controls={`${uid}-table`} onClick={() => setShowTable((o) => !o)}>
          <Table2 size={iconSize.md} aria-hidden="true" />Flow as a table<ChevronDown className={s.chev} data-open={showTable || undefined} size={iconSize.sm} aria-hidden="true" />
        </Button>
        <AnimatePresence initial={false}>
          {showTable && (
            <motion.div id={`${uid}-table`} className={s.collapse} {...expand}>
              <div className={s.tableWrap}>
                <SortableDataTable
                  caption={`People moving between steps, ${current.label}`}
                  rowKey="id"
                  rows={linkDefs.map((l) => ({ id: `${l.from}-${l.to}`, step: `${nodeName(l.from)} to ${nodeName(l.to)}`, people: l.value(vec), share: `${pct(l.value(vec), visits, 1)}%` }))}
                  columns={[{ key: 'step', label: 'Step', sortable: false }, { key: 'people', label: 'People', sortable: false, numeric: true, render: (v) => num(v as number) }, { key: 'share', label: 'Of visitors', sortable: false, numeric: true }]}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      </BlockState>
      <p className={s.sr} role="status" aria-live="polite">{current.label}: {num(visits)} visitors, {num(vec[4])} upgraded.{selDef ? ` ${selDef.name}: ${num(headline)} people.` : ''}</p>
    </section>
  )
}
