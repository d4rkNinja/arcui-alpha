'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState, type PointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'

const swatches = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)']

/** Moving the pointer leaves a short trail of pictures. A button drops one for keyboard users. */
export function PointerGallery({ images = swatches, spacing = 70 }: { images?: string[]; spacing?: number }) {
  const [trail, setTrail] = useState<{ id: number; x: number; y: number }[]>([])
  const last = useRef({ x: -999, y: -999 })
  const next = useRef(0)
  const reduced = useReducedMotion()
  const drop = (x: number, y: number) => {
    const id = next.current++
    setTrail((t) => [...t.slice(-5), { id, x, y }])
    window.setTimeout(() => setTrail((t) => t.filter((p) => p.id !== id)), 1100)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    if (!reduced && Math.hypot(x - last.current.x, y - last.current.y) > spacing) { last.current = { x, y }; drop(x, y) }
  }
  return (
    <Stack>
      <div className={`${kit.stage} ${kit.center}`} onPointerMove={move} style={{ display: 'grid', placeItems: 'center' }}>
        <span className={kit.muted}>Move across this area</span>
        <AnimatePresence>
          {trail.map((p) => {
            const image = images[p.id % images.length]
            return <motion.span key={p.id} aria-hidden="true" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1, rotate: ((p.id % 5) - 2) * 5 }} exit={{ opacity: 0, scale: 0.9 }} transition={transitions.spring} style={{ position: 'absolute', left: p.x - 40, top: p.y - 50, width: '5rem', height: '6.25rem', borderRadius: 'var(--radius-control)', background: image.startsWith('var(') ? image : `center / cover url(${image})`, boxShadow: 'var(--shadow-raised)', pointerEvents: 'none' }} />
          })}
        </AnimatePresence>
      </div>
      <Button variant="secondary" size="sm" onClick={() => drop(80 + (next.current % 4) * 50, 110)}>Drop a picture</Button>
    </Stack>
  )
}
