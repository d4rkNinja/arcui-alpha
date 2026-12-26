'use client'
import { motion, useMotionValueEvent, useScroll } from 'motion/react'
import { useRef, useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Panel } from '../../components/kit/kit'
import { Slider } from '../../components/inputs/slider/slider'

const layers = ['Background', 'Content', 'Controls', 'Overlay', 'Feedback']

/** Scroll or drag to separate an interface into its layers, then reassemble. */
export function LayeredShowcase({ names = layers }: { names?: string[] }) {
  const [spread, setSpread] = useState(40)
  const box = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ container: box })
  useMotionValueEvent(scrollYProgress, 'change', (v) => setSpread(Math.round(v * 100)))
  const focus = Math.min(names.length - 1, Math.floor((spread / 101) * names.length))
  return (
    <Panel title="Anatomy">
      <div ref={box} className={kit.scroll} tabIndex={0} role="region" aria-label="Scroll to separate the layers" style={{ height: '18rem' }}>
        <div style={{ height: '200%' }}>
          <div style={{ position: 'sticky', top: 0, height: '18rem', display: 'grid', placeItems: 'center', perspective: '60rem' }}>
            <div style={{ position: 'relative', width: '8rem', height: '12rem', transformStyle: 'preserve-3d', transform: `rotateX(${spread * 0.5}deg) rotateZ(${-spread * 0.3}deg)` }}>
              {names.map((n, i) => (
                <motion.div key={n} animate={{ z: i * spread * 0.45 }} transition={transitions.layout} style={{ position: 'absolute', inset: 0, borderRadius: 'var(--radius-panel)', border: `var(--border-width) solid ${i === focus && spread > 0 ? 'var(--accent)' : 'var(--border-strong)'}`, background: `color-mix(in oklab, var(--series-${(i % 4) + 1}) 18%, var(--surface))`, display: 'flex', alignItems: 'flex-end', padding: 'var(--space-2)', color: 'var(--foreground)' }}>{spread > 15 && n}</motion.div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <Slider label="Separation" value={spread} onValueChange={setSpread} format={(v) => `${v}%`} />
      <p role="status" className={kit.muted}>Focused layer: {names[focus]}</p>
    </Panel>
  )
}
