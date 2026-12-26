'use client'
import { AnimatePresence, animate, motion, useMotionValue, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { ChevronDown, Table2 } from 'lucide-react'
import { InlineCounter } from '../../components/kit/kit'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { collapse, enter, fade } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { clamp, compact } from '../../utilities/cx'
import { BAR, channels, geometry, HEIGHT, lerpVec, linkDefs, nodeDefs, nodeIndex, nodeName, PAD_X, PLOT, stages, TOP, trace, traceLink, type Geo, type NodeId, type Vec } from './journey-flow-geometry'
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

function Stat({ name, value, share, of }: { name: string; value: number; share: number; of: number }) {
  const reduced = useReducedMotion()
  const ratio = of ? Math.min(1, value / of) : 0
  return (
    <div className={s.stat}>
      <div className={s.statRow}>
        <span className={s.statName}>{name}</span>
        <InlineCounter value={value} />
        <span className={s.statPct}><InlineCounter value={share} decimals={1} suffix="%" /></span>
      </div>
      <div className={s.meter}><motion.div className={s.meterFill} initial={false} animate={{ scaleX: ratio }} transition={reduced ? { duration: 0 } : { duration: duration.considered, ease: easing.enter }} /></div>
    </div>
  )
}

interface Tip { x: number; y: number; flip: boolean; from: string; to: string; value: number; share: number; of: string }

/** A Sankey of visitor journeys that morphs by channel. Hover or select a step to trace its cohort. All counts are sample data. */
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

  const current = channels.find((c) => c.id === channel) ?? channels[0]
  const vec: Vec = current.vec
  const from = useRef<Vec>(vec)
  const to = useRef<Vec>(vec)
  const t = useMotionValue(1)
  const wmv = useMotionValue(560)
  const geo = useTransform([t, wmv], ([p, w]: number[]) => geometry(lerpVec(from.current, to.current, p), w))

  // Morph every band to the new channel: start from whatever is on screen now, so interrupting is smooth.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    from.current = lerpVec(from.current, to.current, t.get())
    to.current = vec
    t.jump(0)
    if (reduced) { t.set(1); return }
    const run = animate(t, 1, { duration: duration.considered * 1.5, ease: easing.enter })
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

  const compactLabels = width < 480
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

  return (
    <section className={`${s.root}${className ? ` ${className}` : ''}`} aria-labelledby={`${uid}-t`} onKeyDown={(e) => { if (e.key === 'Escape' && selected) setSelected(null) }}>
      <header className={s.head}>
        <div>
          <h3 id={`${uid}-t`} className={s.title}>Journeys to a paid plan</h3>
          <p className={s.sub}><strong><InlineCounter value={visits} /></strong> visits in August</p>
        </div>
        <SegmentedControl label="Channel" value={channel} onValueChange={setChannel} options={channels.map((c) => ({ value: c.id, label: c.label }))} />
      </header>

      <div className={s.chartWrap}>
        <div ref={chart} className={s.chart} style={{ height: HEIGHT }}>
          <svg className={s.svg} viewBox={`0 0 ${width} ${HEIGHT}`} width={width} height={HEIGHT} role="img" aria-label={`Journeys to a paid plan, ${current.label}. ${num(visits)} visits, ${num(vec[4])} started a paid plan.`}>
            {columns.map((x, k) => <line key={k} className={s.guide} x1={x + BAR / 2} x2={x + BAR / 2} y1={TOP - 4} y2={TOP + PLOT + 8} />)}
            <line className={s.axis} x1={0} x2={width} y1={TOP + PLOT + 8} y2={TOP + PLOT + 8} />
            {linkDefs.map((l, i) => <Ribbon key={i} geo={geo} i={i} tone={l.to === 'paid' ? 'paid' : 'main'} dim={!!active && !active.links.has(i)} onEnter={enterLink} onMove={move} onLeave={leaveLink} />)}
            {nodeDefs.map((n, i) => <Bar key={n.id} geo={geo} i={i} tone={n.tone} dim={dimNode(n.id)} />)}
            {stages.map((name, k) => (
              <text key={name} className={s.stage} x={k === stages.length - 1 ? columns[k] + BAR : columns[k]} y={HEIGHT - 8} textAnchor={k === stages.length - 1 ? 'end' : 'start'}>{name}</text>
            ))}
          </svg>
          <div className={s.labels} aria-hidden="true">
            {nodeDefs.map((n, i) => {
              const v = value(n.id)
              return (
                <Label key={n.id} geo={geo} i={i} end={n.stage === stages.length - 1} dim={dimNode(n.id)}>
                  <span className={s.labelName}>{n.name}</span>
                  <span className={s.labelVal}>{compactLabels ? compact(v) : <><InlineCounter value={v} /><span>· {pct(v, visits)}%</span></>}</span>
                </Label>
              )
            })}
          </div>
          <div role="toolbar" aria-label="Journey steps" aria-orientation="vertical" className={s.labels} style={{ overflow: 'visible' }}>
            {nodeDefs.map((n, i) => (
              <Hit key={n.id} geo={geo} i={i} label={`${n.name}, ${num(value(n.id))} visits, ${pct(value(n.id), visits)}% of visitors`} pressed={selected === n.id} tab={focusId === n.id} onSelect={() => select(n.id)} onHover={(on) => setHoverNode((cur) => (on ? n.id : cur === n.id ? null : cur))} onKey={(e) => key(e, n.id)} refFn={(node) => { buttons.current[i] = node }} />
            ))}
          </div>
          <AnimatePresence>
            {tip && (
              <motion.div className={s.tip} data-flip={tip.flip || undefined} style={{ left: tip.x, top: tip.y }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : duration.instant }}>
                <div className={s.tipName}>{tip.from} to {tip.to}</div>
                <div className={s.tipMeta}>{num(tip.value)} visits · {tip.share.toFixed(1)}% of {tip.of}</div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <aside className={s.panel} aria-label="Journey breakdown">
        <h4 className={s.panelTitle}><AnimatePresence mode="popLayout" initial={false}><motion.span key={current.label} style={{ display: 'inline-block' }} {...(reduced ? fade : enter)}>{current.label}</motion.span></AnimatePresence></h4>
        <p className={s.hint}>{selDef ? `Tracing ${selDef.name}. Press Escape to clear.` : 'Select a step to trace visits.'}</p>
        <div className={s.big}><AnimatedCounter value={selValue} /></div>
        <p className={s.bigNote}><strong>{pct(selValue, visits, 1)}%</strong> of visitors {selDef ? `reached ${selDef.name.toLowerCase()}` : 'started a paid plan'}</p>
        <div className={s.cols}>
          {selDef ? (
            <>
              <div>
                <h5 className={s.colTitle}>Came from</h5>
                {incoming.length ? incoming.map((l) => <Stat key={l.from} name={nodeName(l.from)} value={l.value(vec)} of={selValue} share={(l.value(vec) / selValue) * 100} />) : <p className={s.empty}>Every journey starts here.</p>}
              </div>
              <div>
                <h5 className={s.colTitle}>Went on to</h5>
                {outgoing.length ? outgoing.map((l) => <Stat key={l.to} name={nodeName(l.to)} value={l.value(vec)} of={selValue} share={(l.value(vec) / selValue) * 100} />) : <p className={s.empty}>End of the journey.</p>}
              </div>
            </>
          ) : (
            <>
              <div>
                <h5 className={s.colTitle}>Largest drop-offs</h5>
                <Stat name="Bounced after visiting" value={vec[0] - vec[1]} of={vec[0]} share={((vec[0] - vec[1]) / vec[0]) * 100} />
                <Stat name="Dropped during setup" value={vec[1] - vec[2]} of={vec[1]} share={((vec[1] - vec[2]) / vec[1]) * 100} />
              </div>
              <div>
                <h5 className={s.colTitle}>Plan after setup</h5>
                <Stat name="Paid" value={vec[4]} of={vec[2]} share={(vec[4] / vec[2]) * 100} />
                <Stat name="Free" value={vec[2] - vec[4]} of={vec[2]} share={((vec[2] - vec[4]) / vec[2]) * 100} />
              </div>
            </>
          )}
        </div>
      </aside>

      <div className={s.foot}>
        <button type="button" className={s.toggle} aria-expanded={tableOpen} aria-controls={`${uid}-table`} onClick={() => setShowTable((o) => !o)}>
          <Table2 size={16} aria-hidden="true" />Flow table<ChevronDown className={s.chev} size={14} aria-hidden="true" />
        </button>
        <AnimatePresence initial={false}>
          {tableOpen && (
            <motion.div id={`${uid}-table`} style={{ overflow: 'hidden' }} {...(reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } } : collapse)}>
              <div className={s.tableWrap}>
                <table className={s.table}>
                  <caption className={s.sr}>Visits between steps, {current.label}</caption>
                  <thead><tr><th scope="col">Flow</th><th scope="col">Visits</th><th scope="col">Share of visitors</th></tr></thead>
                  <tbody>
                    {linkDefs.map((l) => <tr key={`${l.from}-${l.to}`}><td>{nodeName(l.from)} to {nodeName(l.to)}</td><td>{num(l.value(vec))}</td><td>{pct(l.value(vec), visits, 1)}%</td></tr>)}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{current.label}: {num(visits)} visits, {num(vec[4])} started a paid plan.</p>
    </section>
  )
}
