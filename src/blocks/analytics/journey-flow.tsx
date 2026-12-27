'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, animate, motion, useMotionValue, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { ChevronDown, Table2 } from 'lucide-react'
import { InlineCounter } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { SortableDataTable } from '../../components/data-display/sortable-data-table/sortable-data-table'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { collapse, enter, fade, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { clamp, compact } from '../../utilities/cx'
import { BAR, channels, geometry, HEAD_RULE, HEIGHT, lerpVec, linkDefs, nodeDefs, nodeIndex, nodeName, PAD_X, PLOT, stages, TOP, trace, traceLink, type Geo, type NodeId, type Vec } from './journey-flow-geometry'
import s from './journey-flow.module.css'

const HIT = 24
const num = (n: number) => new Intl.NumberFormat('en-US').format(Math.round(n))
const pct = (n: number, of: number, digits = 0) => (of ? ((n / of) * 100).toFixed(digits) : '0')

function Ribbon({ geo, i, tone, dim, onEnter, onMove, onLeave }: { geo: MotionValue<Geo>; i: number; tone: string; dim: boolean; onEnter: (i: number) => void; onMove: (e: PointerEvent<SVGPathElement>) => void; onLeave: () => void }) {
  const d = useTransform(geo, (g) => g.links[i].d)
  return <motion.path className={s.ribbon} data-tone={tone} data-dim={dim || undefined} d={d} onPointerEnter={() => onEnter(i)} onPointerMove={onMove} onPointerLeave={onLeave} />
}

function Bar({ geo, i, tone, dim }: { geo: MotionValue<Geo>; i: number; tone: string; dim: boolean }) {
  const x = useTransform(geo, (g) => g.nodes[i].x)
  const y = useTransform(geo, (g) => g.nodes[i].y)
  const h = useTransform(geo, (g) => g.nodes[i].h)
  return <motion.rect className={s.bar} data-tone={tone} data-dim={dim || undefined} x={x} y={y} width={BAR} height={h} rx={2} />
}

function Label({ geo, i, children, end, dim }: { geo: MotionValue<Geo>; i: number; children: ReactNode; end: boolean; dim: boolean }) {
  const x = useTransform(geo, (g) => g.nodes[i].x + (end ? BAR : 0))
  const y = useTransform(geo, (g) => g.nodes[i].y - 34)
  return <motion.div className={s.label} data-dim={dim || undefined} style={{ x, y }}><span className={end ? s.labelEnd : undefined} style={{ display: 'block' }}>{children}</span></motion.div>
}

function Hit({ geo, i, label, pressed, tab, onSelect, onHover, onKey, refFn }: { geo: MotionValue<Geo>; i: number; label: string; pressed: boolean; tab: boolean; onSelect: () => void; onHover: (on: boolean) => void; onKey: (e: KeyboardEvent<HTMLButtonElement>) => void; refFn: (n: HTMLButtonElement | null) => void }) {
  const x = useTransform(geo, (g) => g.nodes[i].x - (HIT - BAR) / 2)
  const y = useTransform(geo, (g) => g.nodes[i].y - 4)
  const h = useTransform(geo, (g) => g.nodes[i].h + 8)
  return <motion.button ref={refFn} type="button" className={s.hit} style={{ x, y, height: h, pointerEvents: 'auto' }} aria-label={label} aria-pressed={pressed} tabIndex={tab ? 0 : -1} onClick={onSelect} onPointerEnter={() => onHover(true)} onPointerLeave={() => onHover(false)} onFocus={() => onHover(true)} onBlur={() => onHover(false)} onKeyDown={onKey} />
}

const stageNodes: NodeId[] = ['visited', 'signed', 'onboarded', 'activated', 'paid']

interface Tip { x: number; y: number; flip: boolean; from: string; to: string; value: number; share: number; of: string }

/** A Sankey of how people who ask about joining a choir reach its tour, morphing by the route they came in through. A route list on the left switches the data, a strip under the chart gives each stage's count and hold rate, and a note panel traces the step you select. All counts are sample data. */
export function JourneyFlow({ className }: {
  /** Appended to the root element. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [channel, setChannel] = useState('all')
  const [width, setWidth] = useState(560)
  const [selected, setSelected] = useState<NodeId | null>(null)
  const [hoverNode, setHoverNode] = useState<NodeId | null>(null)
  const [hoverLink, setHoverLink] = useState<number | null>(null)
  const [focusId, setFocusId] = useState<NodeId>('visited')
  const [tip, setTip] = useState<Tip | null>(null)
  const [showTable, setShowTable] = useState(false)
  const chart = useRef<HTMLDivElement>(null)
  const buttons = useRef<Array<HTMLButtonElement | null>>([])
  const routeButtons = useRef<Array<HTMLButtonElement | null>>([])

  const current = channels.find((c) => c.id === channel) ?? channels[0]
  const vec: Vec = current.vec
  const from = useRef<Vec>(vec)
  const to = useRef<Vec>(vec)
  const t = useMotionValue(1)
  const wmv = useMotionValue(560)
  const geo = useTransform([t, wmv], ([p, w]: number[]) => geometry(lerpVec(from.current, to.current, p), w))

  // Morph every band to the new route: start from whatever is on screen now, so interrupting is smooth.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return undefined }
    from.current = lerpVec(from.current, to.current, t.get())
    to.current = vec
    t.jump(0)
    if (reduced) { t.set(1); return undefined }
    const run = animate(t, 1, transitions.page)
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

  const compactLabels = width < 440
  const value = (id: NodeId) => nodeDefs[nodeIndex(id)].value(vec)
  const visits = vec[0]
  const activeNode = hoverNode ?? selected
  const active = hoverLink !== null ? traceLink(hoverLink) : activeNode ? trace([activeNode]) : null
  const dimNode = (id: NodeId) => !!active && !active.nodes.has(id)
  const usable = Math.max(1, width - PAD_X * 2 - BAR)
  const columns = stages.map((_, k) => PAD_X + (k * usable) / (stages.length - 1))

  const select = (id: NodeId) => { setSelected((cur) => (cur === id ? null : id)); setFocusId(id) }
  const move = (e: PointerEvent<SVGPathElement>) => {
    const box = chart.current?.getBoundingClientRect()
    const i = hoverLink
    if (!box || i === null) return
    const l = linkDefs[i]
    const x = e.clientX - box.left
    setTip({ x, y: e.clientY - box.top, flip: x > box.width * 0.6, from: nodeName(l.from), to: nodeName(l.to), value: l.value(vec), share: (l.value(vec) / value(l.from)) * 100, of: nodeName(l.from) })
  }
  const enterLink = (i: number) => setHoverLink(i)
  const leaveLink = () => { setHoverLink(null); setTip(null) }

  const key = (e: KeyboardEvent<HTMLButtonElement>, id: NodeId) => {
    if (e.key === 'Escape') { if (selected) { e.stopPropagation(); setSelected(null) } return }
    const g = geo.get()
    const me = nodeIndex(id)
    const stage = nodeDefs[me].stage
    const centre = (i: number) => g.nodes[i].y + g.nodes[i].h / 2
    let next = -1
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const same = nodeDefs.map((n, i) => ({ n, i })).filter(({ n }) => n.stage === stage).map(({ i }) => i)
      const at = same.indexOf(me)
      next = same[clamp(at + (e.key === 'ArrowDown' ? 1 : -1), 0, same.length - 1)]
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

  const sel = selected
  const selDef = sel ? nodeDefs[nodeIndex(sel)] : null
  const selValue = sel ? value(sel) : vec[4]
  const incoming = sel ? linkDefs.filter((l) => l.to === sel) : []
  const outgoing = sel ? linkDefs.filter((l) => l.from === sel) : []
  const tableOpen = showTable
  const expand = reduced ? fade : collapse
  const counts = vec
  const routeKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = channels.findIndex((c) => c.id === channel)
    let next = -1
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (at + 1) % channels.length
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (at - 1 + channels.length) % channels.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = channels.length - 1
    if (next < 0) return
    e.preventDefault()
    setChannel(channels[next].id)
    routeButtons.current[next]?.focus()
  }

  return (
    <section className={`${s.root}${className ? ` ${className}` : ''}`} data-house aria-labelledby={`${uid}-t`} onKeyDown={(e) => { if (e.key === 'Escape' && selected) setSelected(null) }}>
      <header className={s.head}>
        <h3 id={`${uid}-t`} className={s.title}>From first question to the tour coach</h3>
        <p className={s.sub}><strong><InlineCounter value={visits} /></strong> people asked about joining this season</p>
      </header>

      <div className={s.body}>
        <nav className={s.rail} aria-label="Route in">
          <div className={s.railHead}><h4 className={s.railTitle} id={`${uid}-r`}>Route in</h4></div>
          <div className={s.routes} role="radiogroup" aria-labelledby={`${uid}-r`} onKeyDown={routeKey}>
            <ElasticIndicator selector={`.${s.route}[aria-checked='true']`} className={s.routeMark} />
            {channels.map((c, i) => (
              // reuse-ok: two-line route row with a count, one hit area; RadioGroup draws radio dots and framed rows.
              <button key={c.id} ref={(n) => { routeButtons.current[i] = n }} type="button" role="radio" aria-checked={c.id === channel} tabIndex={c.id === channel ? 0 : -1} className={s.route} onClick={() => setChannel(c.id)}>
                <span className={s.routeName}>{c.label}</span>
                <span className={s.routeCount}>{num(c.vec[0])} asked</span>
              </button>
            ))}
          </div>
        </nav>
        <div className={s.left}>
          <div className={s.chartWrap}>
            <div ref={chart} className={s.chart} style={{ height: HEIGHT }}>
              <svg className={s.svg} viewBox={`0 0 ${width} ${HEIGHT}`} width={width} height={HEIGHT} role="img" aria-label={`From first question to the tour coach, ${current.label}. ${num(visits)} people asked, ${num(vec[4])} travelled.`}>
                {columns.map((x, k) => <line key={k} className={s.guide} x1={x + BAR / 2} x2={x + BAR / 2} y1={HEAD_RULE} y2={TOP + PLOT + 8} />)}
                <line className={s.axis} x1={0} x2={width} y1={HEAD_RULE} y2={HEAD_RULE} />
                {linkDefs.map((l, i) => <Ribbon key={i} geo={geo} i={i} tone={l.to === 'paid' ? 'paid' : 'main'} dim={!!active && !active.links.has(i)} onEnter={enterLink} onMove={move} onLeave={leaveLink} />)}
                {nodeDefs.map((n, i) => <Bar key={n.id} geo={geo} i={i} tone={n.tone} dim={dimNode(n.id)} />)}
                {stages.map((name, k) => (
                  <text key={name} className={s.stage} x={k === stages.length - 1 ? columns[k] + BAR : columns[k]} y={14} textAnchor={k === stages.length - 1 ? 'end' : 'start'}>{name}</text>
                ))}
              </svg>
              <div className={s.labels} aria-hidden="true">
                {nodeDefs.map((n, i) => {
                  const v = value(n.id)
                  return (
                    <Label key={n.id} geo={geo} i={i} end={n.stage === stages.length - 1} dim={dimNode(n.id)}>
                      {(!compactLabels || n.tone === 'drop' || n.tone === 'free') && <span className={s.labelName}>{n.name}</span>}
                      {!(compactLabels && (n.tone === 'drop' || n.tone === 'free')) && <span className={s.labelVal}>{compactLabels ? compact(v) : <><InlineCounter value={v} /><span>· {pct(v, visits)}%</span></>}</span>}
                    </Label>
                  )
                })}
              </div>
              <div role="toolbar" aria-label="Journey stages" aria-orientation="vertical" className={s.labels} style={{ overflow: 'visible' }}>
                {nodeDefs.map((n, i) => (
                  <Hit key={n.id} geo={geo} i={i} label={`${n.name}, ${num(value(n.id))} people, ${pct(value(n.id), visits)}% of those who asked`} pressed={selected === n.id} tab={focusId === n.id} onSelect={() => select(n.id)} onHover={(on) => setHoverNode((cur) => (on ? n.id : cur === n.id ? null : cur))} onKey={(e) => key(e, n.id)} refFn={(node) => { buttons.current[i] = node }} />
                ))}
              </div>
              <AnimatePresence>
                {tip && (
                  <motion.div className={s.tip} data-flip={tip.flip || undefined} style={{ left: tip.x, top: tip.y }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                    <div className={s.tipName}>{tip.from} to {tip.to}</div>
                    <div className={s.tipMeta}>{num(tip.value)} people · {tip.share.toFixed(1)}% of {tip.of}</div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          <ol className={s.strip} aria-label="Hold rate at each stage">
            {stages.map((name, k) => {
              const id = stageNodes[k]
              const n = counts[k]
              const prev = k === 0 ? n : counts[k - 1]
              const on = selected === id
              return (
                <li key={name} className={s.cell}>
                  {/* reuse-ok: the whole stage tile with its figure and bar is one hit area. */}
                  <button type="button" className={s.cellBtn} aria-pressed={on} onClick={() => select(id)}>
                    <span className={s.cellName}>{name}</span>
                    <span className={s.cellValue}><InlineCounter value={n} /></span>
                    <span className={s.cellRate}>{k === 0 ? 'Everyone who asked' : <><InlineCounter value={(n / prev) * 100} decimals={0} suffix="%" /> of the stage before</>}</span>
                    <span className={s.cellTrack} aria-hidden="true"><motion.span className={s.cellFill} initial={false} animate={{ scaleX: n / visits }} transition={reduced ? transitions.instant : transitions.page} /></span>
                  </button>
                </li>
              )
            })}
          </ol>

          <div className={s.note} aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              {selDef ? (
                <motion.div key={selDef.id} className={s.noteBody} {...(reduced ? fade : enter)}>
                  <p className={s.noteHead}><strong>{selDef.name}</strong>: <InlineCounter value={selValue} /> people, {pct(selValue, visits, 1)}% of those who asked. Press Escape to clear.</p>
                  <dl className={s.noteLists}>
                    <div>
                      <dt>Came from</dt>
                      {incoming.length ? incoming.map((l) => <dd key={l.from}>{nodeName(l.from)}: <InlineCounter value={l.value(vec)} /> ({pct(l.value(vec), selValue)}%)</dd>) : <dd>Everyone starts here.</dd>}
                    </div>
                    <div>
                      <dt>Went on to</dt>
                      {outgoing.length ? outgoing.map((l) => <dd key={l.to}>{nodeName(l.to)}: <InlineCounter value={l.value(vec)} /> ({pct(l.value(vec), selValue)}%)</dd>) : <dd>The journey ends here.</dd>}
                    </div>
                  </dl>
                </motion.div>
              ) : (
                <motion.p key="idle" className={s.noteHead} {...(reduced ? fade : enter)}>Select a step in the chart or the strip to see where its people came from and where they went.</motion.p>
              )}
            </AnimatePresence>
          </div>

          <div className={s.foot}>
            <Button variant="secondary" size="sm" aria-expanded={tableOpen} aria-controls={`${uid}-table`} onClick={() => setShowTable((o) => !o)}>
              <Table2 size={iconSize.md} aria-hidden="true" />Show as a table<ChevronDown className={s.chev} data-open={tableOpen || undefined} size={iconSize.sm} aria-hidden="true" />
            </Button>
            <AnimatePresence initial={false}>
              {tableOpen && (
                <motion.div id={`${uid}-table`} style={{ overflow: 'hidden' }} {...expand}>
                  <div className={s.tableWrap}>
                    <SortableDataTable
                      caption={`People moving between steps, ${current.label}`}
                      rowKey="id"
                      rows={linkDefs.map((l) => ({ id: `${l.from}-${l.to}`, step: `${nodeName(l.from)} to ${nodeName(l.to)}`, people: l.value(vec), share: `${pct(l.value(vec), visits, 1)}%` }))}
                      columns={[{ key: 'step', label: 'Step to step', sortable: false }, { key: 'people', label: 'People', sortable: false, render: (v) => num(v as number) }, { key: 'share', label: 'Share of those who asked', sortable: false, numeric: true }]}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{current.label}: {num(visits)} people asked, {num(vec[4])} travelled.</p>
    </section>
  )
}
