'use client'
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, useSpring, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import SegmentedControl from '../segmented-control/segmented-control'
import s from './precision-range.module.css'

type Range = [number, number]

export interface PrecisionPreset {
  value: number
  label: string
}

export interface PrecisionRangeProps {
  /** Visible name of the range. It labels the group and, unless thumbLabels is set, the two thumbs. */
  label?: string
  /** Controlled range. Pair with onValueChange. */
  value?: Range
  /** Starting range when uncontrolled. */
  defaultValue?: Range
  /** Runs on every change while dragging, pressing keys or choosing a preset. */
  onValueChange?: (value: Range) => void
  /** Runs once a drag is released, a key changes the value or a preset is pressed. */
  onValueCommit?: (value: Range) => void
  /** Lowest value. */
  min?: number
  /** Highest value. */
  max?: number
  /** Values snap to this step, counted from min. */
  step?: number
  /** How far Page Up, Page Down and Shift with an arrow move a thumb. Defaults to a tenth of the span. */
  largeStep?: number
  /** The closest the two values may sit, in steps. */
  minStepsBetweenThumbs?: number
  /** Values with a soft detent, drawn as dots on the track with named marks above the ruler. */
  presets?: readonly PrecisionPreset[]
  /** How far a preset reaches, in px. 0 turns the detents off. */
  magnet?: number
  /** Formats the readouts, the mark names and the spoken values. */
  format?: (value: number) => string
  /** Accessible names of the two thumbs. */
  thumbLabels?: [string, string]
  /** Submits the range with a form as two hidden inputs of this name, lower value first. */
  name?: string
  /** Dims the control and ignores pointer, keys and presets. */
  disabled?: boolean
  /** Class on the root element. */
  className?: string
}

const budgetPresets: PrecisionPreset[] = [
  { value: 12000, label: 'Small' },
  { value: 32000, label: 'Median' },
  { value: 60000, label: 'Large' },
]
const money = (v: number) => `$${Number((v / 1000).toFixed(1))}k`
const SIGMA = 28
const HALF_BUBBLE = 28
const TICK = 28

function Tick({ x0, p1, p2, lens }: { x0: number; p1: MotionValue<number>; p2: MotionValue<number>; lens: MotionValue<number> }) {
  const x = useTransform([p1, p2, lens], ([a, b, l]: number[]) => {
    const d = 0.45 * l
    let out = x0
    for (const t of [a, b]) { const u = x0 - t; out += d * u * Math.exp(-(u * u) / (2 * SIGMA * SIGMA)) }
    return out - 1
  })
  const scaleY = useTransform([p1, p2, lens], ([a, b, l]: number[]) => {
    const reach = (9 + 4 * l) * (Math.exp(-((x0 - a) ** 2) / (2 * SIGMA * SIGMA)) + Math.exp(-((x0 - b) ** 2) / (2 * SIGMA * SIGMA)))
    return Math.min(TICK, 10 + reach) / TICK
  })
  const background = useTransform([p1, p2], ([a, b]: number[]) => (x0 >= Math.min(a, b) && x0 <= Math.max(a, b) ? 'var(--link-accent)' : 'var(--border)'))
  return <motion.span className={s.tick} style={{ x, scaleY, background }} />
}

/** A two thumb range along a fine ruler that swells under each thumb. Value bubbles ride above the thumbs and fuse when they meet, and named marks below the track pull gently. */
export function PrecisionRange({
  label = 'Budget',
  value,
  defaultValue = [24000, 48000],
  onValueChange,
  onValueCommit,
  min = 5000,
  max = 80000,
  step = 500,
  largeStep,
  minStepsBetweenThumbs = 0,
  presets = budgetPresets,
  magnet = 16,
  format = money,
  thumbLabels,
  name,
  disabled = false,
  className,
}: PrecisionRangeProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const track = useRef<HTMLDivElement>(null)
  const [inner, setInner] = useState<Range>(defaultValue)
  const current = value ?? inner
  const [w, setW] = useState(416)
  const wRef = useRef(416)
  const [dragging, setDragging] = useState(false)
  const [merged, setMerged] = useState(false)
  const span = max - min
  const gap = minStepsBetweenThumbs * step
  const big = largeStep ?? Math.max(step, Math.round(span / 10 / step) * step)
  const pxOf = (v: number) => ((v - min) / span) * wRef.current
  const valueOf = (x: number) => min + (x / wRef.current) * span
  const snap = (v: number) => clamp(min + Math.round((v - min) / step) * step, min, max)

  const p1 = useMotionValue(pxOf(current[0]))
  const p2 = useMotionValue(pxOf(current[1]))
  const lens = useMotionValue(1)
  const drag = useRef<{ i: 0 | 1; off: number; left: number } | null>(null)
  const runs = useRef<{ stop: () => void }[]>([])
  const hover = useRef(false)
  const focused = useRef(false)
  const valueRef = useRef<Range>(current)
  valueRef.current = current

  const lag1 = useSpring(p1, spring.gentle)
  const lag2 = useSpring(p2, spring.gentle)
  const b1 = reduced ? p1 : lag1
  const b2 = reduced ? p2 : lag2
  const bx1 = useTransform(b1, (v) => clamp(v, HALF_BUBBLE, Math.max(HALF_BUBBLE, w - HALF_BUBBLE)))
  const bx2 = useTransform(b2, (v) => clamp(v, HALF_BUBBLE, Math.max(HALF_BUBBLE, w - HALF_BUBBLE)))
  const mid = useTransform([b1, b2], ([a, b]: number[]) => clamp((a + b) / 2, HALF_BUBBLE * 1.6, Math.max(HALF_BUBBLE * 1.6, w - HALF_BUBBLE * 1.6)))
  const fillLeft = useTransform(p1, (v) => v)
  const fillWidth = useTransform([p1, p2], ([a, b]: number[]) => Math.max(0, b - a))
  const thumbX1 = useTransform(p1, (v) => v)
  const thumbX2 = useTransform(p2, (v) => v)
  useMotionValueEvent(p1, 'change', () => setMerged(Math.abs(p2.get() - p1.get()) < HALF_BUBBLE * 2.2))
  useMotionValueEvent(p2, 'change', () => setMerged(Math.abs(p2.get() - p1.get()) < HALF_BUBBLE * 2.2))

  useLayoutEffect(() => {
    const node = track.current
    if (!node) return
    const measure = () => {
      const next = node.getBoundingClientRect().width
      if (!next || next === wRef.current) return
      wRef.current = next
      setW(next)
      p1.set(pxOf(valueRef.current[0]))
      p2.set(pxOf(valueRef.current[1]))
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(node)
    return () => observer?.disconnect()
    // pxOf reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const stopRuns = () => { runs.current.forEach((r) => r.stop()); runs.current = [] }
  const lensTo = (v: number) => { if (reduced) lens.set(v); else animate(lens, v, spring.smooth) }
  const refreshLens = () => lensTo(drag.current ? 2 : hover.current || focused.current ? 1.5 : 1)

  const glideTo = (a: number, b: number) => {
    stopRuns()
    if (reduced) { p1.set(a); p2.set(b); return }
    runs.current = [animate(p1, a, spring.smooth), animate(p2, b, spring.smooth)]
  }

  useEffect(() => {
    if (drag.current) return
    const a = pxOf(current[0])
    const b = pxOf(current[1])
    if (Math.abs(a - p1.get()) > 0.5 || Math.abs(b - p2.get()) > 0.5) glideTo(a, b)
    // glideTo reads refs and motion values only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current[0], current[1]])

  useEffect(() => () => stopRuns(), [])

  const commit = (next: Range, final: boolean) => {
    if (next[0] === valueRef.current[0] && next[1] === valueRef.current[1]) { if (final) onValueCommit?.(next); return }
    valueRef.current = next
    if (value === undefined) setInner(next)
    onValueChange?.(next)
    if (final) onValueCommit?.(next)
  }

  const bounds = (i: 0 | 1, v: Range = valueRef.current): [number, number] => (i === 0 ? [min, v[1] - gap] : [v[0] + gap, max])

  const moveTo = (raw: number) => {
    const d = drag.current
    if (!d) return
    const [loV, hiV] = bounds(d.i)
    const lo = pxOf(loV)
    const hi = pxOf(hiV)
    const x = clamp(raw, lo, hi)
    let v = snap(valueOf(x))
    let shown = x
    if (magnet > 0) {
      for (const pr of presets) {
        const xp = pxOf(pr.value)
        const dist = x - xp
        if (Math.abs(dist) < magnet) {
          shown = xp + Math.sign(dist) * magnet * Math.pow(Math.abs(dist) / magnet, 3)
          if (Math.abs(dist) < magnet * 0.6 && pr.value >= loV && pr.value <= hiV) v = pr.value
          break
        }
      }
    }
    ;(d.i === 0 ? p1 : p2).set(clamp(shown, lo, hi))
    const next: Range = d.i === 0 ? [clamp(v, loV, hiV), valueRef.current[1]] : [valueRef.current[0], clamp(v, loV, hiV)]
    commit(next, false)
  }

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const thumb = (e.target as HTMLElement).closest<HTMLElement>('[data-thumb]')
    let i: 0 | 1
    let off = 0
    if (thumb) { i = Number(thumb.dataset.thumb) as 0 | 1; off = x - (i === 0 ? p1.get() : p2.get()) }
    else i = Math.abs(x - p1.get()) < Math.abs(x - p2.get()) || (p1.get() === p2.get() && x < p1.get()) ? 0 : 1
    e.currentTarget.setPointerCapture?.(e.pointerId)
    stopRuns()
    drag.current = { i, off, left: rect.left }
    setDragging(true)
    refreshLens()
    e.currentTarget.querySelector<HTMLElement>(`[data-thumb="${i}"]`)?.focus({ preventScroll: true })
    if (!thumb) {
      const [loV, hiV] = bounds(i)
      const v = clamp(snap(valueOf(x)), loV, hiV)
      const next: Range = i === 0 ? [v, valueRef.current[1]] : [valueRef.current[0], v]
      commit(next, false)
      const target = pxOf(v)
      if (reduced) (i === 0 ? p1 : p2).set(target)
      else runs.current = [animate(i === 0 ? p1 : p2, target, spring.smooth)]
    }
  }

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    if (runs.current.length) stopRuns()
    moveTo(e.clientX - d.left - d.off)
  }

  const onUp = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    setDragging(false)
    refreshLens()
    const v = valueRef.current
    if (reduced) { p1.set(pxOf(v[0])); p2.set(pxOf(v[1])) } else runs.current = [animate(d.i === 0 ? p1 : p2, pxOf(v[d.i]), spring.smooth)]
    onValueCommit?.(v)
  }

  const onKey = (i: 0 | 1) => (e: KeyboardEvent<HTMLElement>) => {
    if (disabled) return
    const [lo, hi] = bounds(i)
    const size = e.shiftKey || e.key === 'PageUp' || e.key === 'PageDown' ? big : step
    const cur = valueRef.current[i]
    let next = cur
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageUp') next = cur + size
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown') next = cur - size
    else if (e.key === 'Home') next = lo
    else if (e.key === 'End') next = hi
    else return
    e.preventDefault()
    next = clamp(snap(next), lo, hi)
    commit(i === 0 ? [next, valueRef.current[1]] : [valueRef.current[0], next], true)
  }

  const pickPreset = (pr: PrecisionPreset) => {
    if (disabled) return
    const v = valueRef.current
    const i: 0 | 1 = Math.abs(pr.value - v[0]) <= Math.abs(pr.value - v[1]) ? 0 : 1
    const [lo, hi] = bounds(i)
    const next = clamp(pr.value, lo, hi)
    commit(i === 0 ? [next, v[1]] : [v[0], next], true)
  }

  const count = Math.max(8, Math.floor(w / 7))
  const xs = Array.from({ length: count }, (_, k) => (k / (count - 1)) * w)

  // Preset labels sit under their stops and are nudged apart when they would overlap.
  const lefts = (() => {
    const items = [...presets].sort((a, b) => a.value - b.value).map((p) => ({ p, width: p.label.length * 7 + 8, x: pxOf(p.value) }))
    const out = new Map<string, number>()
    let edge = -Infinity
    for (const it of items) {
      let left = clamp(it.x - it.width / 2, 0, Math.max(0, w - it.width))
      if (left < edge + 6) left = edge + 6
      out.set(it.p.label, left)
      edge = left + it.width
    }
    return out
  })()

  const names: [string, string] = thumbLabels ?? [`${label}, minimum`, `${label}, maximum`]
  /* Short enough that the two single bubbles never ghost beside the fused one. */
  const fuse = reduced ? transitions.instant : { duration: duration.instant, ease: easing.standard }
  const vars = { '--w': `${w}px` } as CSSProperties

  return (
    <div className={cx(s.root, className)} role="group" aria-labelledby={`${uid}-label`} data-house data-disabled={disabled || undefined} style={vars}>
      <span id={`${uid}-label`} className={s.label}>{label}</span>
      <div
        className={s.scale}
        onPointerEnter={() => { hover.current = true; refreshLens() }}
        onPointerLeave={() => { hover.current = false; refreshLens() }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        data-dragging={dragging || undefined}
      >
        <div className={s.bubbles} aria-hidden="true">
          <motion.span className={s.bubble} style={{ x: bx1 }} animate={{ opacity: merged ? 0 : 1 }} transition={fuse}>{format(current[0])}</motion.span>
          <motion.span className={s.bubble} style={{ x: bx2 }} animate={{ opacity: merged ? 0 : 1 }} transition={fuse}>{format(current[1])}</motion.span>
          <AnimatePresence>
            {merged && (
              <motion.span key="fused" className={s.bubble} style={{ x: mid }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fuse}>
                {current[0] === current[1] ? format(current[0]) : `${format(current[0])} to ${format(current[1])}`}
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        <div className={s.ticks} aria-hidden="true">
          {xs.map((x0, k) => <Tick key={k} x0={x0} p1={p1} p2={p2} lens={lens} />)}
        </div>

        <div ref={track} className={s.track} aria-hidden="true">
          <motion.span className={s.fill} style={{ x: fillLeft, width: fillWidth }} />
        </div>

        {/* Each named mark gets a short notch under the baseline, so the word below it has something to point at. */}
        <div className={s.stops} aria-hidden="true">
          {presets.map((pr) => <span key={pr.label} className={s.stop} style={{ left: pxOf(pr.value) }} />)}
        </div>

        {([0, 1] as const).map((i) => {
          const [lo, hi] = bounds(i)
          return (
            <motion.div
              key={i}
              className={s.thumb}
              style={{ x: i === 0 ? thumbX1 : thumbX2 }}
              data-thumb={i}
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label={names[i]}
              aria-valuemin={lo}
              aria-valuemax={hi}
              aria-valuenow={current[i]}
              aria-valuetext={format(current[i])}
              aria-disabled={disabled || undefined}
              onKeyDown={onKey(i)}
              onFocus={() => { focused.current = true; refreshLens() }}
              onBlur={() => { focused.current = false; refreshLens() }}
            />
          )
        })}

        <div className={s.labels}>
          {presets.map((pr) => (
            <button key={pr.label} type="button" data-on={current.includes(pr.value) || undefined} className={s.preset} style={{ left: lefts.get(pr.label) }} disabled={disabled} aria-label={`${pr.label}, ${format(pr.value)}`} onClick={() => pickPreset(pr)} onPointerDown={(e) => e.stopPropagation()}>
              {pr.label}
            </button>
          ))}
        </div>
      </div>
      {name && <><input type="hidden" name={name} value={current[0]} /><input type="hidden" name={name} value={current[1]} /></>}
    </div>
  )
}

/** Share of sample proposals priced inside a range, from a bell curve centred on $32k. */
const bell = (z: number) => 0.5 * (1 + Math.tanh(0.7978845608 * (z + 0.044715 * z ** 3)))
const share = (a: number, b: number) => Math.round((bell((b - 32000) / 15000) - bell((a - 32000) / 15000)) * 100)
const perMonth = (v: number) => `$${Number((v / 6000).toFixed(1))}k`

/** A budget for a quote request: the range, a total or monthly reading, and the share of sample proposals it covers. */
export function PrecisionRangeDemo() {
  const [unit, setUnit] = useState('total')
  const [band, setBand] = useState<Range>([24000, 48000])
  const monthly = unit === 'monthly'
  return (
    <section className={s.card} data-house aria-label="Budget for a website redesign">
      <header className={s.cardHead}>
        <div className={s.heading}>
          <h3 className={s.title}>Website redesign</h3>
          <p className={s.subtitle}>Six month project</p>
        </div>
        <SegmentedControl label="Show budget as" value={unit} onValueChange={setUnit} options={[{ value: 'total', label: 'Total' }, { value: 'monthly', label: 'Monthly' }]} />
      </header>
      <PrecisionRange label="Budget range" value={band} onValueChange={setBand} format={monthly ? perMonth : money} thumbLabels={['Lowest budget', 'Highest budget']} />
      <p className={s.includes}>
        <span className={s.pct}><InlineCounter value={share(band[0], band[1])} suffix="%" label="Share of proposals" /></span> of sample proposals fall in this range
      </p>
    </section>
  )
}

export default PrecisionRange
