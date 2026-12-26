'use client'
import { motion, useMotionValue, useSpring } from 'motion/react'
import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { spring } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { clamp } from '../../../utilities/cx'
import { kit, Stack } from '../../kit/kit'

const sample = (
  <div style={{ padding: 'var(--space-6)' }}>
    {Array.from({ length: 6 }, (_, i) => <p key={i} className={kit.secondary}>Line {i + 1}: the fine print is easier to read under the lens.</p>)}
  </div>
)

/** A round lens that follows the pointer, or arrow keys, and magnifies whatever is under it. */
export function ZoomLens({ children = sample, zoom = 2, radius = 64 }: { children?: ReactNode; zoom?: number; radius?: number }) {
  const [pos, setPos] = useState({ x: 120, y: 90 })
  const [shown, setShown] = useState(false)
  const x = useSpring(useMotionValue(pos.x - radius), spring.resize)
  const y = useSpring(useMotionValue(pos.y - radius), spring.resize)
  const moveTo = (px: number, py: number) => { setPos({ x: px, y: py }); x.set(px - radius); y.set(py - radius); setShown(true) }
  const move = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); moveTo(e.clientX - r.left, e.clientY - r.top) }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const d: Record<string, [number, number]> = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }
    if (e.key === 'Escape') return setShown(false)
    if (!d[e.key]) return
    e.preventDefault()
    const r = e.currentTarget.getBoundingClientRect()
    moveTo(clamp(pos.x + d[e.key][0], 0, r.width || 400), clamp(pos.y + d[e.key][1], 0, r.height || 300))
  }
  return (
    <Stack>
      <div className={kit.stage} tabIndex={0} role="group" aria-label="Magnifiable content. Use arrow keys to move the lens." onPointerMove={move} onPointerLeave={() => setShown(false)} onKeyDown={key}>
        {children}
        <motion.div aria-hidden="true" inert animate={{ opacity: shown ? 1 : 0, scale: shown ? 1 : 0.8 }} transition={transitions.press} style={{ position: 'absolute', left: 0, top: 0, x, y, width: radius * 2, height: radius * 2, borderRadius: '50%', overflow: 'hidden', background: 'var(--surface)', boxShadow: 'var(--shadow-floating), inset 0 0 0 var(--border-width) var(--border-strong)', pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', width: '24rem', transformOrigin: '0 0', transform: `translate(${radius - pos.x * zoom}px, ${radius - pos.y * zoom}px) scale(${zoom})` }}>{children}</div>
        </motion.div>
      </div>
    </Stack>
  )
}
