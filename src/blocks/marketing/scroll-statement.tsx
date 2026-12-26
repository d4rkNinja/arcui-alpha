'use client'
import { motion, useMotionValueEvent, useScroll } from 'motion/react'
import { useRef, useState } from 'react'
import { draw, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { kit, Panel } from '../../components/kit/kit'

/** Large type whose words light up as you scroll the frame, ending with a drawn flourish. */
export function ScrollStatement({ text = 'We build tools that get out of the way. They respond at once. They explain what changed. They respect the person using them.' }: { text?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ container: box })
  const reduced = useReducedMotion()
  const [p, setP] = useState(0)
  useMotionValueEvent(scrollYProgress, 'change', setP)
  const words = text.split(' ')
  const lit = reduced ? words.length : Math.round(p * words.length * 1.1)
  return (
    <Panel title="Manifesto">
      <div ref={box} className={kit.scroll} tabIndex={0} role="region" aria-label="Scroll to read" style={{ height: 'var(--height-chart)' }}>
        <div style={{ minHeight: '200%' }}>
          <p className={kit.title} style={{ position: 'sticky', top: 0, margin: 0 }}>
            {words.map((w, i) => <motion.span key={i} initial={false} animate={{ y: i < lit ? 0 : 6 }} transition={transitions.enter} style={{ display: 'inline-block', marginInlineEnd: '0.25em', color: i < lit ? 'var(--foreground)' : 'var(--text-muted)', transition: 'color var(--duration-standard) var(--ease-standard)' }}>{w}</motion.span>)}
            {lit >= words.length && <svg viewBox="0 0 120 30" width="140" aria-hidden="true" style={{ display: 'block' }}><motion.path d="M5 22c12-20 18-18 14-4s8 6 18-6-2 20 14 10 16-14 20-4 14 4 40-6" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" {...draw} /></svg>}
          </p>
        </div>
      </div>
    </Panel>
  )
}
