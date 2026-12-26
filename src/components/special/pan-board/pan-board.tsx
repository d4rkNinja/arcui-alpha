'use client'
import { motion, useMotionValue, animate } from 'motion/react'
import { useState, type KeyboardEvent } from 'react'
import { fade, transitions } from '../../../design-system/motion/presets'
import { kit, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'

const tiles = Array.from({ length: 24 }, (_, i) => ({ id: i, x: (i % 6) * 150, y: Math.floor(i / 6) * 150 + (i % 2) * 30, color: `var(--series-${(i % 4) + 1})` }))

/** A board you can throw around with momentum, or move with arrow keys; click a tile to focus it. */
export function PanBoard() {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const [focus, setFocus] = useState<number | null>(null)
  const key = (e: KeyboardEvent) => {
    const d: Record<string, [number, number]> = { ArrowLeft: [120, 0], ArrowRight: [-120, 0], ArrowUp: [0, 120], ArrowDown: [0, -120] }
    if (e.key === 'Escape') return setFocus(null)
    if (!d[e.key]) return
    e.preventDefault()
    animate(x, x.get() + d[e.key][0], transitions.spring)
    animate(y, y.get() + d[e.key][1], transitions.spring)
  }
  return (
    <Stack>
      <Button variant="ghost" size="sm" onClick={() => { animate(x, 0, transitions.spring); animate(y, 0, transitions.spring) }}>Recentre</Button>
      <div className={kit.stage} tabIndex={0} role="group" aria-label="Board. Drag or use arrow keys to move." onKeyDown={key} style={{ height: 'var(--height-chart)' }}>
        <motion.div drag dragConstraints={{ left: -600, right: 60, top: -460, bottom: 60 }} dragElastic={0.1} style={{ x, y, position: 'relative', width: 900, height: 640, cursor: 'grab' }}>
          {tiles.map((t) => <motion.button key={t.id} type="button" aria-label={`Tile ${t.id + 1}`} aria-pressed={focus === t.id} onClick={() => setFocus(t.id)} whileHover={{ scale: 1.05 }} transition={transitions.press} className={kit.bare} style={{ position: 'absolute', left: t.x + 16, top: t.y + 16, width: 128, height: 128, borderRadius: 'var(--radius-panel)', background: t.color }} />)}
        </motion.div>
        {focus !== null && (
          <motion.div {...fade} style={{ position: 'absolute', inset: 'var(--space-4)', borderRadius: 'var(--radius-surface)', background: tiles[focus].color, boxShadow: 'var(--shadow-floating)', display: 'grid', placeItems: 'end', padding: 'var(--space-3)' }}>
            <Button size="sm" onClick={() => setFocus(null)}>Close tile {focus + 1}</Button>
          </motion.div>
        )}
      </div>
    </Stack>
  )
}
