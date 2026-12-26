'use client'
import { motion } from 'motion/react'
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Panel, Row } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const finishes: Record<string, string> = { frosted: 'var(--series-1)', smoked: 'var(--text-muted)', amber: 'var(--series-3)' }

/** Drag or use arrow keys to rotate a product drawn in CSS 3D, and switch finishes at the same angle. */
export function ProductTurntable({ name = 'Sample speaker' }: { name?: string }) {
  const [angle, setAngle] = useState(20)
  const [finish, setFinish] = useState('frosted')
  const last = useRef<number | null>(null)
  const move = (e: PointerEvent) => { if (last.current === null) return; setAngle((a) => a + (e.clientX - last.current!) * 0.8); last.current = e.clientX }
  const key = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') setAngle((a) => a - 15); if (e.key === 'ArrowRight') setAngle((a) => a + 15) }
  const normal = ((Math.round(angle) % 360) + 360) % 360
  const side = ['Front', 'Right', 'Back', 'Left'][Math.round(normal / 90) % 4]
  return (
    <Panel title={name}>
      <div className={kit.stage} role="slider" tabIndex={0} aria-label="Rotation" aria-valuemin={0} aria-valuemax={359} aria-valuenow={normal} aria-valuetext={`${side}, ${normal} degrees`} onKeyDown={key} onPointerDown={(e) => { last.current = e.clientX; e.currentTarget.setPointerCapture?.(e.pointerId) }} onPointerMove={move} onPointerUp={() => (last.current = null)} style={{ display: 'grid', placeItems: 'center', perspective: '50rem', height: '16rem', cursor: 'ew-resize' }}>
        <motion.div animate={{ rotateY: angle }} transition={transitions.press} style={{ position: 'relative', width: '7rem', height: '10rem', transformStyle: 'preserve-3d' }}>
          {Array.from({ length: 12 }, (_, i) => <span key={i} aria-hidden="true" style={{ position: 'absolute', inset: 0, margin: '0 auto', width: '1.95rem', transform: `rotateY(${i * 30}deg) translateZ(3.6rem)`, background: `color-mix(in oklab, ${finishes[finish]} ${i === 0 ? 85 : 45 + (i % 3) * 12}%, var(--surface))`, transition: 'background-color var(--duration-considered) var(--ease-standard)', borderRadius: 'var(--space-1)' }} />)}
        </motion.div>
      </div>
      <Row between><span role="status">{side}, {normal}°</span><SegmentedControl label="Finish" value={finish} onValueChange={setFinish} options={Object.keys(finishes).map((f) => ({ value: f, label: f }))} /></Row>
    </Panel>
  )
}
