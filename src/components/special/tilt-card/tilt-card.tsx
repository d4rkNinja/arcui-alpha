'use client'
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { useState, type PointerEvent } from 'react'
import { spring } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Row, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** A member card that leans toward the pointer and flips to its back. */
export function TiltCard({ name = 'Sample Member', tier = 'Founding member', code = 'DEMO-0042' }: { name?: string; tier?: string; code?: string }) {
  const reduced = useReducedMotion()
  const [flipped, setFlipped] = useState(false)
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const rx = useSpring(useTransform(py, [-0.5, 0.5], [10, -10]), spring.gentle)
  const ry = useSpring(useTransform(px, [-0.5, 0.5], [-12, 12]), spring.gentle)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType === 'touch') return
    const r = e.currentTarget.getBoundingClientRect()
    px.set((e.clientX - r.left) / r.width - 0.5)
    py.set((e.clientY - r.top) / r.height - 0.5)
  }
  const face = { position: 'absolute' as const, inset: 0, backfaceVisibility: 'hidden' as const, justifyContent: 'space-between', borderRadius: 'var(--radius-surface)', background: 'var(--arc-gradient)', color: 'var(--arc-gradient-foreground)' }
  return (
    <Stack style={{ maxWidth: '20rem' }}>
      <div onPointerMove={move} onPointerLeave={() => { px.set(0); py.set(0) }} style={{ perspective: '50rem' }}>
        <motion.div style={{ rotateX: rx, rotateY: ry, transformStyle: 'preserve-3d' }}>
          <motion.div animate={{ rotateY: flipped ? 180 : 0 }} transition={transitions.layout} style={{ position: 'relative', aspectRatio: '1.6', transformStyle: 'preserve-3d' }}>
            <div className={kit.panel} aria-hidden={flipped} style={face}><span>{tier}</span><span className={kit.title}>{name}</span></div>
            <div className={kit.panel} aria-hidden={!flipped} style={{ ...face, transform: 'rotateY(180deg)' }}><span>Member code</span><span className={kit.title}>{code}</span></div>
          </motion.div>
        </motion.div>
      </div>
      <Row><Button variant="secondary" aria-pressed={flipped} onClick={() => setFlipped(!flipped)}>Flip card</Button></Row>
    </Stack>
  )
}
