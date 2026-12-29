'use client'
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { motion } from 'motion/react'
import { GripHorizontal } from 'lucide-react'
import { transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { clamp, cx } from '../../utilities/cx'
import { formatDay, formatTime, formatValue, sampleTime, type AlertDirection, type Breach } from './alert-rules-data'
import s from './alert-rules.module.css'

const W = 1000
const H = 200

export interface PreviewChartProps {
  samples: number[]
  breaches: Breach[]
  threshold: number
  direction: AlertDirection
  unit: string
  step: number
  min: number
  max: number
  endsAt: string
  /** Sample range to pick out, such as the incident under the pointer. */
  focus: { start: number; end: number } | null
  onThreshold: (value: number) => void
}

/**
 * Seven days of readings with the draft threshold over them. Drag the threshold line or use its arrow keys; point at the
 * plot, or focus it and use the arrow keys, to read a single moment.
 */
export function PreviewChart({ samples, breaches, threshold, direction, unit, step, min, max, endsAt, focus, onThreshold }: PreviewChartProps) {
  const reduced = useReducedMotion()
  const plot = useRef<HTMLDivElement>(null)
  const [cursor, setCursor] = useState<number | null>(null)
  const [dragging, setDragging] = useState<{ lo: number; hi: number } | null>(null)
  const n = samples.length

  // The scale follows the data and the threshold, but holds still while the line is being dragged.
  const domain = useMemo(() => {
    const low = Math.min(...samples, threshold)
    const high = Math.max(...samples, threshold)
    const pad = (high - low || 1) * 0.12
    return { lo: Math.max(min, low - pad), hi: Math.min(max, high + pad) }
  }, [samples, threshold, min, max])
  const { lo, hi } = dragging ?? domain
  const x = (i: number) => (i / (n - 1)) * W
  const y = (v: number) => (1 - (v - lo) / (hi - lo || 1)) * H
  const top = (v: number) => `${clamp(1 - (v - lo) / (hi - lo || 1), 0, 1) * 100}%`
  const line = (from: number, to: number) => samples.slice(from, to).map((v, i) => `${i ? 'L' : 'M'}${x(from + i).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  const full = line(0, n)
  const fired = breaches.filter((b) => b.fires)
  const firedPath = fired.map((b) => line(Math.max(0, b.start - 1), Math.min(n, b.end + 1))).join('')
  const morph = reduced || dragging ? transitions.instant : transitions.chart

  const days = useMemo(() => {
    const out: { at: number; label: string }[] = []
    for (let i = 1; i < n; i++) {
      const date = sampleTime(endsAt, i, n)
      if (date.getUTCHours() === 0 && date.getUTCMinutes() === 0) out.push({ at: i / (n - 1), label: formatDay(date) })
    }
    return out
  }, [endsAt, n])

  const set = (value: number) => {
    const snapped = Math.round(value / step) * step
    onThreshold(Number(clamp(snapped, min, max).toFixed(4)))
  }
  const fromPointer = (e: PointerEvent, scale: { lo: number; hi: number }) => {
    const box = plot.current!.getBoundingClientRect()
    set(scale.hi - clamp((e.clientY - box.top) / box.height, 0, 1) * (scale.hi - scale.lo))
  }
  const thresholdKeys = (e: KeyboardEvent) => {
    const big = step * 10
    const delta = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? step : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -step : e.key === 'PageUp' ? big : e.key === 'PageDown' ? -big : 0
    if (!delta) return
    e.preventDefault()
    set(threshold + delta)
  }
  const cursorKeys = (e: KeyboardEvent) => {
    const at = cursor ?? n - 1
    const next = e.key === 'ArrowLeft' ? at - 1 : e.key === 'ArrowRight' ? at + 1 : e.key === 'PageDown' ? at - 96 : e.key === 'PageUp' ? at + 96 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
    if (next === null) return
    e.preventDefault()
    setCursor(clamp(next, 0, n - 1))
  }
  const read = (i: number) => `${formatTime(sampleTime(endsAt, i, n))}, ${formatValue(samples[i], unit)}`
  const at = cursor ?? n - 1

  return (
    <div className={s.chart}>
      <div ref={plot} className={s.plot}>
        {/* reuse-ok: a draggable threshold with window based firing is not something the library charts draw */}
        <motion.svg className={s.svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" initial={reduced ? false : { clipPath: 'inset(0% 100% 0% 0%)' }} animate={{ clipPath: 'inset(-5% -1% -5% 0%)' }} transition={reduced ? transitions.instant : transitions.page}>
          {fired.map((b) => <rect key={b.start} className={s.band} x={x(b.start)} width={Math.max(2, x(Math.min(n - 1, b.end)) - x(b.start))} y={0} height={H} />)}
          {focus && <rect className={s.focusBand} x={x(focus.start)} width={Math.max(4, x(Math.min(n - 1, focus.end)) - x(focus.start))} y={0} height={H} />}
          <motion.path className={s.line} initial={false} animate={{ d: full }} transition={morph} />
          {firedPath && <path className={s.hot} d={firedPath} />}
        </motion.svg>

        <div
          className={s.reader}
          role="slider"
          tabIndex={0}
          aria-label="Read the preview"
          aria-valuemin={0}
          aria-valuemax={n - 1}
          aria-valuenow={at}
          aria-valuetext={read(at)}
          onKeyDown={cursorKeys}
          onFocus={() => setCursor((c) => c ?? n - 1)}
          onBlur={() => setCursor(null)}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect()
            setCursor(Math.round(clamp((e.clientX - box.left) / box.width, 0, 1) * (n - 1)))
          }}
          onPointerLeave={() => setCursor(null)}
        />

        {cursor !== null && !dragging && (
          <>
            <span className={s.cross} style={{ left: `${(cursor / (n - 1)) * 100}%` }} aria-hidden="true" />
            <span className={s.point} style={{ left: `${(cursor / (n - 1)) * 100}%`, top: top(samples[cursor]) }} aria-hidden="true" />
            <span className={s.tip} style={{ left: `${(cursor / (n - 1)) * 100}%`, translate: `${-(cursor / (n - 1)) * 100}% 0` }} aria-hidden="true">
              <span className={s.tipValue}>{formatValue(samples[cursor], unit)}</span>
              <span>{formatTime(sampleTime(endsAt, cursor, n))}</span>
            </span>
          </>
        )}

        <motion.div className={s.threshold} initial={false} animate={{ top: top(threshold) }} transition={morph}>
          <div
            className={s.grab}
            role="slider"
            tabIndex={0}
            aria-label="Threshold on the chart"
            aria-orientation="vertical"
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={threshold}
            aria-valuetext={`Fires ${direction} ${formatValue(threshold, unit)}`}
            onKeyDown={thresholdKeys}
            onPointerDown={(e) => {
              e.preventDefault()
              e.currentTarget.setPointerCapture(e.pointerId)
              setDragging(domain)
            }}
            onPointerMove={(e) => { if (dragging) fromPointer(e, dragging) }}
            onPointerUp={() => setDragging(null)}
            onPointerCancel={() => setDragging(null)}
          >
            <span className={cx(s.handle, dragging && s.handleActive)}>
              <GripHorizontal size={iconSize.sm} aria-hidden="true" />
              {formatValue(threshold, unit)}
            </span>
          </div>
        </motion.div>
      </div>

      <div className={s.strip} aria-hidden="true">
        {breaches.map((b) => (
          <span key={b.start} className={b.fires ? s.markFired : s.markBrief} style={{ left: `${(b.start / (n - 1)) * 100}%`, width: b.fires ? `${((b.end - b.start) / (n - 1)) * 100}%` : undefined }} />
        ))}
      </div>
      <div className={s.axis} aria-hidden="true">
        {days.map((d) => <span key={d.at} style={{ left: `${d.at * 100}%` }}>{d.label}</span>)}
      </div>
    </div>
  )
}
