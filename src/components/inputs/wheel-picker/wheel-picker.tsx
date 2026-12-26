'use client'
import { motion } from 'motion/react'
import { useRef, useState, type KeyboardEvent, type WheelEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { clamp } from '../../../utilities/cx'
import { kit, Row, Stack } from '../../kit/kit'

function Wheel({ label, options, index, onIndex }: { label: string; options: string[]; index: number; onIndex: (i: number) => void }) {
  const start = useRef(0)
  const set = (i: number) => onIndex(clamp(i, 0, options.length - 1))
  const key = (e: KeyboardEvent) => {
    const d = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[e.key]
    if (d) { e.preventDefault(); set(index + d) }
    if (e.key === 'Home') set(0)
    if (e.key === 'End') set(options.length - 1)
  }
  return (
    <div role="spinbutton" tabIndex={0} aria-label={label} aria-valuenow={index} aria-valuemin={0} aria-valuemax={options.length - 1} aria-valuetext={options[index]} onKeyDown={key} onWheel={(e: WheelEvent) => set(index + Math.sign(e.deltaY))} onPointerDown={(e) => { start.current = e.clientY }} onPointerUp={(e) => set(index + Math.round((start.current - e.clientY) / 32))} className={kit.grow} style={{ position: 'relative', height: '10rem', overflow: 'hidden', perspective: '30rem', touchAction: 'none', cursor: 'ns-resize', userSelect: 'none' }}>
      <span aria-hidden="true" style={{ position: 'absolute', insetInline: 0, top: '4rem', height: '2rem', borderRadius: 'var(--radius-control)', background: 'var(--accent-subtle)' }} />
      {options.map((o, i) => {
        const d = i - index
        return Math.abs(d) > 3 ? null : (
          <motion.span key={o} aria-hidden="true" onClick={() => set(i)} initial={false} animate={{ y: d * 30, rotateX: d * -22, scale: 1 - Math.abs(d) * 0.08 }} transition={transitions.layout} style={{ position: 'absolute', insetInline: 0, top: '4rem', height: '2rem', display: 'grid', placeItems: 'center', fontVariantNumeric: 'tabular-nums', color: d ? 'var(--text-muted)' : 'var(--foreground)' }}>{o}</motion.span>
        )
      })}
    </div>
  )
}

const days = Array.from({ length: 14 }, (_, i) => `Day ${i + 1}`)
const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const minutes = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'))

/** Momentum-style wheels for day, hour and minute with full keyboard support. */
export function WheelPicker({ dayOptions = days, onChange }: { dayOptions?: string[]; onChange?: (value: string) => void }) {
  const [v, setV] = useState([0, 9, 6])
  const label = (a: number[]) => `${dayOptions[a[0]]}, ${hours[a[1]]}:${minutes[a[2]]}`
  const set = (k: number) => (i: number) => { const next = v.map((x, j) => (j === k ? i : x)); setV(next); onChange?.(label(next)) }
  return (
    <Stack style={{ maxWidth: 'var(--width-popover)' }}>
      <Row>
        <Wheel label="Day" options={dayOptions} index={v[0]} onIndex={set(0)} />
        <Wheel label="Hour" options={hours} index={v[1]} onIndex={set(1)} />
        <Wheel label="Minute" options={minutes} index={v[2]} onIndex={set(2)} />
      </Row>
      <span role="status" className={kit.muted}>{label(v)}</span>
    </Stack>
  )
}
