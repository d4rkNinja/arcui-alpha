'use client'
import { motion } from 'motion/react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'

/**
 * Follows the height of its content, so swapping one view for another resizes the card instead of snapping it.
 * It clips only while it moves, so focus rings and popups are never cut off at rest.
 */
export function Fit({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion()
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  const [moving, setMoving] = useState(false)
  useLayoutEffect(() => {
    const node = inner.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => setHeight(node.offsetHeight || 'auto'))
    watch.observe(node)
    return () => watch.disconnect()
  }, [])
  return (
    <motion.div
      className={className}
      initial={false}
      animate={{ height }}
      transition={reduce ? transitions.instant : transitions.collapse}
      onAnimationStart={() => setMoving(true)}
      onAnimationComplete={() => setMoving(false)}
      style={{ overflow: moving && !reduce ? 'clip' : 'visible' }}
    >
      {/* `flow-root` keeps the margins of the content inside the measured box. */}
      <div ref={inner} style={{ display: 'flow-root', position: 'relative' }}>{children}</div>
    </motion.div>
  )
}
