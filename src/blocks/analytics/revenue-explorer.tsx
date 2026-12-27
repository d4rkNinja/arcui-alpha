'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, animate, motion, useMotionValue, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Switch } from '../../components/inputs/switch/switch'
import { enter, fade, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { clamp } from '../../utilities/cx'
import { added, churn, COUNT, domain, expansion, kpis, LAST, monthLong, monthName, monthOf, net, presets, smooth, stack, total, yearOf, type Win } from './revenue-explorer-data'
import s from './revenue-explorer.module.css'

const H = 236
const PAD = { l: 56, r: 14, t: 12, b: 30 }
const PLOT_H = H - PAD.t - PAD.b
const TICKS = [-400, -200, 0, 200, 400, 600, 800, 1000, 1200]
const FADE_BAND = 60
const series = [
  { key: 'added', label: 'New patrons', swatch: 'var(--series-1)' },
  { key: 'expansion', label: 'Raised pledges', swatch: 'color-mix(in oklab, var(--series-1) 45%, transparent)' },
  { key: 'churn', label: 'Lapsed pledges', swatch: 'var(--danger)' },
] as const
type Key = (typeof series)[number]['key']
const lists: Record<Key, number[]> = { added, expansion, churn }

const k = (v: number) => (v === 0 ? '$0' : `${v < 0 ? '\u2212' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`)
const signed = (v: number, digits: number) => `${v < 0 ? '\u2212' : '+'}${Math.abs(v).toFixed(digits)}`

interface Frame { newArea: string; newLine: string; expArea: string; expLine: string; churnArea: string; churnLine: string; prevNew: string; prevExp: string; prevChurn: string }

function build(A: number, B: number, top: number, bottom: number, W: number, shift: number): Frame {
  const plotW = Math.max(1, W - PAD.l - PAD.r)
  const span = Math.max(0.0001, B - A)
  const range = Math.max(0.0001, top - bottom)
  const sx = (i: number) => PAD.l + ((i - A) / span) * plotW
  const sy = (v: number) => PAD.t + ((top - v) / range) * PLOT_H
  const from = Math.max(0, Math.floor(A) - 1)
  const to = Math.min(LAST, Math.ceil(B) + 1)
  const pts = (values: number[], by = 0): Array<[number, number]> => {
    const out: Array<[number, number]> = []
    for (let i = from; i <= to; i++) if (i - by >= 0) out.push([sx(i), sy(values[i - by])])
    return out
  }
  const y0 = sy(0)
  const down = (p: Array<[number, number]>) => (p.length ? `${smooth(p)}L${p[p.length - 1][0].toFixed(2)} ${y0.toFixed(2)}L${p[0][0].toFixed(2)} ${y0.toFixed(2)}Z` : '')
  const band = (upper: Array<[number, number]>, lower: Array<[number, number]>) => (upper.length ? `${smooth(upper)}${smooth([...lower].reverse()).replace(/^M/, 'L')}Z` : '')
  const pNew = pts(added)
  const pStack = pts(stack)
  const pChurn = pts(churn)
  return {
    newArea: down(pNew), newLine: smooth(pNew),
    expArea: band(pStack, pNew), expLine: smooth(pStack),
    churnArea: down(pChurn), churnLine: smooth(pChurn),
    prevNew: smooth(pts(added, shift)), prevExp: smooth(pts(stack, shift)), prevChurn: smooth(pts(churn, shift)),
  }
}

const sparkY = (v: number) => 3 + ((1100 - v) / 1500) * 34

function useFrameKey(frame: MotionValue<Frame>, key: keyof Frame) {
  return useTransform(frame, (f) => f[key])
}

function YTick({ v, top, bottom, width }: { v: number; top: MotionValue<number>; bottom: MotionValue<number>; width: number }) {
  const y = useTransform([top, bottom], ([t, b]: number[]) => PAD.t + ((t - v) / Math.max(0.0001, t - b)) * PLOT_H)
  const opacity = useTransform([top, bottom], ([t, b]: number[]) => clamp(Math.min(t - v, v - b) / FADE_BAND, 0, 1))
  return (
    <motion.g style={{ y, opacity }}>
      <line className={v === 0 ? s.zero : s.grid} x1={PAD.l} x2={width - PAD.r} y1={0} y2={0} />
      <text className={s.tickText} x={PAD.l - 10} y={4} textAnchor="end">{k(v)}</text>
    </motion.g>
  )
}

function XLabel({ i, a, b, w, show }: { i: number; a: MotionValue<number>; b: MotionValue<number>; w: MotionValue<number>; show: boolean }) {
  const x = useTransform([a, b, w], ([A, B, W]: number[]) => PAD.l + ((i - A) / Math.max(0.0001, B - A)) * (W - PAD.l - PAD.r))
  const opacity = useTransform([a, b], ([A, B]: number[]) => clamp((Math.min(i - A, B - i) + 0.5) * 2, 0, 1))
  return (
    <motion.g style={{ x, opacity }}>
      <text className={s.xText} data-hide={!show || undefined} x={0} y={H - 8}>{monthOf(i) === 0 ? yearOf(i) : monthName(i)}</text>
    </motion.g>
  )
}

function Delta({ good, text, note, inline }: { good: boolean; text: string; note: string; inline?: boolean }) {
  const reduced = useReducedMotion()
  const up = text.startsWith('+')
  return (
    <div className={inline ? s.deltaRow : undefined}>
      <div className={s.delta} data-bad={!good || undefined}>
        {up ? <ArrowUpRight size={iconSize.sm} aria-hidden="true" /> : <ArrowDownRight size={iconSize.sm} aria-hidden="true" />}
        <AnimatePresence mode="popLayout" initial={false}><motion.span key={text} style={{ color: 'inherit' }} {...(reduced ? fade : enter)}>{text}</motion.span></AnimatePresence>
      </div>
      <AnimatePresence mode="popLayout" initial={false}><motion.div key={note} className={s.deltaNote} {...(reduced ? fade : enter)}>{note}</motion.div></AnimatePresence>
    </div>
  )
}

/** Overview strip: drag the window or either handle, or use the arrow keys, to zoom the chart. */
function Brush({ win, onChange, a, b }: { win: Win; onChange: (next: Win) => void; a: MotionValue<number>; b: MotionValue<number> }) {
  const track = useRef<HTMLDivElement>(null)
  const drag = useRef<{ mode: 'move' | 'a' | 'b'; x: number; a: number; b: number } | null>(null)
  const span = win.b - win.a
  const left = useTransform(a, (v) => `${(v / LAST) * 100}%`)
  const width = useTransform([a, b], ([A, B]: number[]) => `${((B - A) / LAST) * 100}%`)
  const rightStart = useTransform(b, (v) => `${(v / LAST) * 100}%`)
  const handleA = useTransform(a, (v) => `${(v / LAST) * 100}%`)
  const handleB = useTransform(b, (v) => `${(v / LAST) * 100}%`)
  const set = (next: Win) => { if (next.a !== win.a || next.b !== win.b) onChange(next) }
  const sparkTop = useMemo(() => smooth(stack.map((v, i) => [i * 10, sparkY(v)] as [number, number])), [])
  const sparkLow = useMemo(() => smooth(churn.map((v, i) => [i * 10, sparkY(v)] as [number, number])), [])
  const sparkFill = `${sparkTop}L230 ${sparkY(0)}L0 ${sparkY(0)}Z`

  const begin = (mode: 'move' | 'a' | 'b') => (e: PointerEvent<HTMLElement>) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { mode, x: e.clientX, a: win.a, b: win.b }
  }
  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current
    const box = track.current?.getBoundingClientRect()
    if (!d || !box) return
    const dm = Math.round(((e.clientX - d.x) / box.width) * LAST)
    if (d.mode === 'move') { const na = clamp(d.a + dm, 0, LAST - (d.b - d.a)); set({ a: na, b: na + (d.b - d.a) }) }
    else if (d.mode === 'a') set({ a: clamp(d.a + dm, 0, d.b - 1), b: d.b })
    else set({ a: d.a, b: clamp(d.b + dm, d.a + 1, LAST) })
  }
  const end = (e: PointerEvent<HTMLElement>) => { drag.current = null; if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId) }
  const jump = (e: PointerEvent<HTMLDivElement>) => {
    const box = track.current?.getBoundingClientRect()
    if (!box) return
    const m = Math.round(((e.clientX - box.left) / box.width) * LAST)
    const na = clamp(m - Math.round(span / 2), 0, LAST - span)
    set({ a: na, b: na + span })
  }
  const keys = (mode: 'move' | 'a' | 'b') => (e: KeyboardEvent<HTMLElement>) => {
    const step = e.shiftKey ? 3 : 1
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0
    if (!dir && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    if (mode === 'move') {
      const na = e.key === 'Home' ? 0 : e.key === 'End' ? LAST - span : clamp(win.a + dir * step, 0, LAST - span)
      set({ a: na, b: na + span })
    } else if (mode === 'a') set({ a: e.key === 'Home' ? 0 : e.key === 'End' ? win.b - 1 : clamp(win.a + dir * step, 0, win.b - 1), b: win.b })
    else set({ a: win.a, b: e.key === 'Home' ? win.a + 1 : e.key === 'End' ? LAST : clamp(win.b + dir * step, win.a + 1, LAST) })
  }

  return (
    <div className={s.brush}>
      <div ref={track} className={s.brushTrack} onPointerDown={jump}>
        <svg className={s.spark} viewBox="0 0 230 40" preserveAspectRatio="none" aria-hidden="true">
          <path className={s.sparkFill} d={sparkFill} />
          <path className={s.sparkLine} d={sparkTop} vectorEffect="non-scaling-stroke" />
          <path className={s.sparkLine} d={sparkLow} vectorEffect="non-scaling-stroke" />
        </svg>
        <motion.div className={s.dim} style={{ left: 0, width: left }} />
        <motion.div className={s.dim} style={{ left: rightStart, right: 0 }} />
        <motion.div
          className={s.win}
          style={{ left, width }}
          role="slider"
          tabIndex={0}
          aria-label="Months shown"
          aria-valuemin={0}
          aria-valuemax={LAST - span}
          aria-valuenow={win.a}
          aria-valuetext={`${monthLong(win.a)} to ${monthLong(win.b)}`}
          onPointerDown={begin('move')}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onKeyDown={keys('move')}
        />
        <motion.div className={s.handle} data-side="a" style={{ left: handleA, translateX: '-50%', marginLeft: 0 }} role="slider" tabIndex={0} aria-label="First month" aria-valuemin={0} aria-valuemax={win.b - 1} aria-valuenow={win.a} aria-valuetext={monthLong(win.a)} onPointerDown={begin('a')} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onKeyDown={keys('a')} />
        <motion.div className={s.handle} data-side="b" style={{ left: handleB, translateX: '-50%', right: 'auto' }} role="slider" tabIndex={0} aria-label="Last month" aria-valuemin={win.a + 1} aria-valuemax={LAST} aria-valuenow={win.b} aria-valuetext={monthLong(win.b)} onPointerDown={begin('b')} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onKeyDown={keys('b')} />
      </div>
      <div className={s.years} aria-hidden="true">
        {Array.from({ length: COUNT }, (_, i) => i).filter((i) => monthOf(i) === 0).map((i) => <span key={i} className={s.year} style={{ left: `${(i / LAST) * 100}%` }}>{yearOf(i)}</span>)}
      </div>
    </div>
  )
}

/** Monthly patron pledges for a choir friends scheme, with series toggles in a side ledger, an earlier period overlay, a hover scrubber and an overview strip that zooms the range. Figures are sample data. */
export function RevenueExplorer() {
  const reduced = useReducedMotion()
  const uid = useId()
  const clip = `${uid.replace(/:/g, '')}-clip`
  const [win, setWin] = useState<Win>(presets[2].win)
  const [on, setOn] = useState<Record<Key, boolean>>({ added: true, expansion: true, churn: true })
  const [compare, setCompare] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const [width, setWidth] = useState(560)
  const plot = useRef<HTMLDivElement>(null)

  const a = useMotionValue(win.a)
  const b = useMotionValue(win.b)
  const top = useMotionValue(1000)
  const bottom = useMotionValue(-360)
  const wmv = useMotionValue(560)
  const shift = useMotionValue(12)
  const cmp = useMotionValue(0)
  const visAdded = useMotionValue(1)
  const visExp = useMotionValue(1)
  const visChurn = useMotionValue(1)
  const frame = useTransform([a, b, top, bottom, wmv, shift], (v: number[]) => build(v[0], v[1], v[2], v[3], v[4], v[5]))
  const dNewArea = useFrameKey(frame, 'newArea')
  const dNewLine = useFrameKey(frame, 'newLine')
  const dExpArea = useFrameKey(frame, 'expArea')
  const dExpLine = useFrameKey(frame, 'expLine')
  const dChurnArea = useFrameKey(frame, 'churnArea')
  const dChurnLine = useFrameKey(frame, 'churnLine')
  const dPrevNew = useFrameKey(frame, 'prevNew')
  const dPrevExp = useFrameKey(frame, 'prevExp')
  const dPrevChurn = useFrameKey(frame, 'prevChurn')

  const dom = useMemo(() => domain(win, on, compare), [win, on, compare])
  const figures = useMemo(() => kpis(win), [win])
  const months = win.b - win.a + 1

  useEffect(() => {
    const moves: Array<[MotionValue<number>, number]> = [[a, win.a], [b, win.b], [top, dom.top], [bottom, dom.bottom]]
    const fades: Array<[MotionValue<number>, number]> = [[cmp, compare ? 1 : 0], [visAdded, on.added ? 1 : 0], [visExp, on.expansion ? 1 : 0], [visChurn, on.churn ? 1 : 0]]
    shift.set(months)
    if (reduced) {
      const all = [...moves, ...fades]
      all.forEach(([mv, v]) => mv.jump(v))
      return undefined
    }
    const runs = [...moves.map(([mv, v]) => animate(mv, v, transitions.chart)), ...fades.map(([mv, v]) => animate(mv, v, transitions.enter))]
    return () => runs.forEach((r) => r.stop())
  }, [win, dom, compare, on, reduced, months, a, b, top, bottom, cmp, visAdded, visExp, visChurn, shift])

  useEffect(() => {
    const node = plot.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width)
      if (w > 0) { setWidth(w); wmv.set(w) }
    })
    watch.observe(node)
    return () => watch.disconnect()
  }, [wmv])

  const plotW = Math.max(1, width - PAD.l - PAD.r)
  const sx = (i: number) => PAD.l + ((i - win.a) / Math.max(0.0001, win.b - win.a)) * plotW
  const sy = (v: number) => PAD.t + ((dom.top - v) / Math.max(0.0001, dom.top - dom.bottom)) * PLOT_H
  const step = Math.max(1, Math.ceil(months / Math.max(2, Math.floor(plotW / 44))))
  const preset = presets.find((p) => p.win.a === win.a && p.win.b === win.b)?.value ?? ''

  const pointer = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const i = Math.round(win.a + ((e.clientX - box.left - PAD.l) / plotW) * (win.b - win.a))
    setHover(clamp(i, win.a, win.b))
  }
  const plotKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') { if (hover !== null) { e.stopPropagation(); setHover(null) } return }
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (dir) { e.preventDefault(); setHover(clamp((hover ?? (dir > 0 ? win.a - 1 : win.b + 1)) + dir, win.a, win.b)) }
    else if (e.key === 'Home') { e.preventDefault(); setHover(win.a) }
    else if (e.key === 'End') { e.preventDefault(); setHover(win.b) }
  }
  const summary = hover === null
    ? `Patron pledges from ${monthLong(win.a)} to ${monthLong(win.b)}. Focus the chart and use the arrow keys to read a month.`
    : `${monthLong(hover)}: new patrons ${k(added[hover])}, raised pledges ${k(expansion[hover])}, lapsed pledges ${k(churn[hover])}, net ${k(net[hover])}.`
  const rangeText = `${monthLong(win.a)} \u2013 ${monthLong(win.b)}`
  const tipX = hover === null ? 0 : sx(hover)
  const flip = tipX > width * 0.55 ? 'left' : 'right'
  const prevLabel = figures.netDelta === null ? `average over ${figures.months} months` : `against the ${figures.months} months before`

  return (
    <section className={s.root} aria-labelledby={`${uid}-t`} data-house>
      <header className={s.head}>
        <div>
          <h3 id={`${uid}-t`} className={s.title}>Friends scheme pledges</h3>
          <p className={s.range}><AnimatePresence mode="popLayout" initial={false}><motion.span key={rangeText} className={s.swap} {...(reduced ? fade : enter)}>{rangeText}</motion.span></AnimatePresence></p>
        </div>
        <SegmentedControl label="Period" value={preset} onValueChange={(v) => { const p = presets.find((x) => x.value === v); if (p) setWin(p.win) }} options={presets.map((p) => ({ value: p.value, label: p.label }))} />
      </header>

      <div className={s.body}>
        <aside className={s.margin} aria-label="Pledge figures">
          <div className={s.kpis}>
            <div className={s.kpi}>
              <div className={s.kpiLabel}>Standing pledges per month</div>
              <div className={s.kpiValue}><InlineCounter value={figures.mrr} prefix="$" /></div>
              <Delta inline good={figures.mrrDelta >= 0} text={`${signed(figures.mrrDelta, 1)}%`} note={`from ${figures.since}`} />
            </div>
            <div className={s.kpi}>
              <div className={s.kpiLabel}>Net change per month</div>
              <div className={s.kpiValue}><InlineCounter value={figures.netAvg} prefix="$" /></div>
              {figures.netDelta === null ? <div className={s.deltaNote}>{prevLabel}</div> : <Delta good={figures.netDelta >= 0} text={`${signed(figures.netDelta, 1)}%`} note={prevLabel} />}
            </div>
            <div className={s.kpi}>
              <div className={s.kpiLabel}>Lapse rate</div>
              <div className={s.kpiValue}><InlineCounter value={figures.churnRate} decimals={2} suffix="%" /></div>
              {figures.churnDelta === null ? <div className={s.deltaNote}>average over {figures.months} months</div> : <Delta good={figures.churnDelta <= 0} text={`${signed(figures.churnDelta, 2)} pts`} note={prevLabel} />}
            </div>
          </div>

          <div className={s.tools}>
            <p className={s.toolsHead}>Shown in the chart, total for the range</p>
            <div className={s.legend} role="group" aria-label="Lines shown">
              {series.map((x) => (
                // reuse-ok: full-width legend row with swatch and total, one hit area.
                <button key={x.key} type="button" className={s.chip} aria-pressed={on[x.key]} style={{ '--swatch': x.swatch } as CSSProperties} onClick={() => setOn((cur) => ({ ...cur, [x.key]: !cur[x.key] }))}>
                  <span className={s.swatch} aria-hidden="true" /><span>{x.label}</span><span className={s.chipSum}>{k(total(lists[x.key], win))}</span>
                </button>
              ))}
            </div>
            <span className={s.compare}><Switch label="Compare with earlier months" checked={compare} onCheckedChange={setCompare} /></span>
          </div>
        </aside>

        <div className={s.main}>
          <div
            ref={plot}
            className={s.plot}
            role="img"
            tabIndex={0}
            aria-label="Patron pledges by month"
            aria-describedby={`${uid}-sum`}
            onPointerMove={pointer}
            onPointerLeave={() => setHover(null)}
            onKeyDown={plotKeys}
            onBlur={() => setHover(null)}
          >
            <svg className={s.svg} viewBox={`0 0 ${width} ${H}`} width={width} height={H} aria-hidden="true">
              <defs><clipPath id={clip}><rect x={PAD.l - 2} y={0} width={plotW + 4} height={H} /></clipPath></defs>
              {TICKS.map((v) => <YTick key={v} v={v} top={top} bottom={bottom} width={width} />)}
              <g clipPath={`url(#${clip})`}>
                <motion.g style={{ opacity: cmp }}>
                  <motion.g style={{ opacity: visExp }}><motion.path className={`${s.prev} ${s.prevExp}`} d={dPrevExp} /></motion.g>
                  <motion.g style={{ opacity: visAdded }}><motion.path className={`${s.prev} ${s.prevNew}`} d={dPrevNew} /></motion.g>
                  <motion.g style={{ opacity: visChurn }}><motion.path className={`${s.prev} ${s.prevChurn}`} d={dPrevChurn} /></motion.g>
                </motion.g>
                <motion.g style={{ opacity: visExp }}><motion.path className={s.fillExp} d={dExpArea} /><motion.path className={`${s.line} ${s.strokeExp}`} d={dExpLine} /></motion.g>
                <motion.g style={{ opacity: visAdded }}><motion.path className={s.fillNew} d={dNewArea} /><motion.path className={`${s.line} ${s.strokeNew}`} d={dNewLine} /></motion.g>
                <motion.g style={{ opacity: visChurn }}><motion.path className={s.fillChurn} d={dChurnArea} /><motion.path className={`${s.line} ${s.strokeChurn}`} d={dChurnLine} /></motion.g>
              </g>
              {Array.from({ length: COUNT }, (_, i) => <XLabel key={i} i={i} a={a} b={b} w={wmv} show={(win.b - i) % step === 0 && i >= win.a && i <= win.b} />)}
              {hover !== null && (
                <g>
                  <line className={s.scrub} x1={tipX} x2={tipX} y1={PAD.t} y2={H - PAD.b} />
                  {on.expansion && <circle className={s.dot} cx={tipX} cy={sy(stack[hover])} r={4} style={{ fill: 'color-mix(in oklab, var(--series-1) 60%, var(--surface))' }} />}
                  {on.added && <circle className={s.dot} cx={tipX} cy={sy(added[hover])} r={4} style={{ fill: 'var(--series-1)' }} />}
                  {on.churn && <circle className={s.dot} cx={tipX} cy={sy(churn[hover])} r={4} style={{ fill: 'var(--danger)' }} />}
                </g>
              )}
            </svg>
            <AnimatePresence>
              {hover !== null && (
                <motion.div className={s.tip} data-flip={flip} style={{ left: tipX }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                  <div className={s.tipHead}>{monthLong(hover)}</div>
                  {on.added && <div className={s.tipRow}><span><i className={s.swatch} style={{ '--swatch': series[0].swatch } as CSSProperties} />New patrons</span><b>{k(added[hover])}</b></div>}
                  {on.expansion && <div className={s.tipRow}><span><i className={s.swatch} style={{ '--swatch': series[1].swatch } as CSSProperties} />Raised pledges</span><b>{k(expansion[hover])}</b></div>}
                  {on.churn && <div className={s.tipRow}><span><i className={s.swatch} style={{ '--swatch': series[2].swatch } as CSSProperties} />Lapsed pledges</span><b>{k(churn[hover])}</b></div>}
                  <div className={`${s.tipRow} ${s.tipNet}`}><span>Net change</span><b>{k(net[hover])}</b></div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <p id={`${uid}-sum`} className={s.sr} role="status" aria-live="polite">{summary}</p>

          <Brush win={win} onChange={setWin} a={a} b={b} />
        </div>
      </div>
    </section>
  )
}
