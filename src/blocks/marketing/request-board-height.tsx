'use client'
import { animate, motion, useMotionValue } from 'motion/react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'

/** Springs to the height of its content, so a list that is filtered shrinks and grows instead of snapping. */
export function HeightFollow({ children }: { children: ReactNode }) {
  const content = useRef<HTMLDivElement>(null)
  const height = useMotionValue<number | 'auto'>('auto')
  const reduced = useReducedMotion()

  useLayoutEffect(() => {
    const node = content.current
    if (!node || reduced || typeof ResizeObserver === 'undefined') { height.jump('auto'); return }
    let last = node.offsetHeight
    const observer = new ResizeObserver(() => {
      const next = node.offsetHeight
      if (next === last) return
      const now = height.get()
      height.jump(typeof now === 'number' ? now : last)
      last = next
      void animate(height, next, transitions.collapse).then(() => height.jump('auto'))
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [height, reduced])

  return (
    <motion.div style={{ height, overflow: 'clip', overflowClipMargin: 'var(--space-2)' }}>
      <div ref={content}>{children}</div>
    </motion.div>
  )
}
