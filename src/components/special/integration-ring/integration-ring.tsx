'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Stack, Swap } from '../../kit/kit'

const sample = [{ name: 'Mail', about: 'Send digests' }, { name: 'Chat', about: 'Post alerts' }, { name: 'Drive', about: 'Sync files' }, { name: 'Code', about: 'Link commits' }, { name: 'Calendar', about: 'Plan launches' }]

/** Integrations orbiting a product mark. Hover or focus pauses the orbit and explains one. */
export function IntegrationRing({ items = sample, radius = 104 }: { items?: { name: string; about: string }[]; radius?: number }) {
  const [active, setActive] = useState<number | null>(null)
  const reduced = useReducedMotion()
  const spin = active === null && !reduced
  // Orbit radius as a percentage of the box, so the ring shrinks with narrow screens.
  const orbit = (radius / (radius * 2 + 80)) * 92
  const turn = { duration: duration.ambient * 25, ease: 'linear' as const, repeat: Infinity }
  return (
    <Stack className={kit.center}>
      <div style={{ position: 'relative', width: radius * 2 + 80, maxWidth: '100%', aspectRatio: '1', overflow: 'clip' }}>
        <svg aria-hidden="true" viewBox="-50 -50 100 100" style={{ position: 'absolute', inset: 0 }}><circle r={(radius / (radius * 2 + 80)) * 100} fill="none" stroke="var(--border-strong)" strokeWidth="0.3" strokeDasharray="1 2" /></svg>
        <div className={`${kit.panel} ${kit.center}`} style={{ position: 'absolute', inset: '38%', padding: 0 }}>App</div>
        <motion.ul animate={spin ? { rotate: 360 } : { rotate: 0 }} transition={spin ? turn : { duration: 0 }} style={{ position: 'absolute', inset: 0, margin: 0, padding: 0, listStyle: 'none' }}>
          {items.map((it, i) => {
            const a = (i / items.length) * Math.PI * 2
            return (
              <li key={it.name} style={{ position: 'absolute', left: `${50 + Math.cos(a) * orbit}%`, top: `${50 + Math.sin(a) * orbit}%`, transform: 'translate(-50%, -50%)' }}>
                <motion.button type="button" className={kit.choice} animate={spin ? { rotate: -360 } : { rotate: 0 }} transition={spin ? turn : { duration: 0 }} onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} style={{ borderRadius: 'var(--radius-pill)', width: 'auto' }}>{it.name}</motion.button>
              </li>
            )
          })}
        </motion.ul>
      </div>
      <span role="status" className={kit.muted}><Swap id={active ?? 'none'}>{active === null ? `${items.length} integrations` : `${items[active].name}: ${items[active].about}`}</Swap></span>
    </Stack>
  )
}
