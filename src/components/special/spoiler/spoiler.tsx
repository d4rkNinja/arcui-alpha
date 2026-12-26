'use client'
import { duration } from '../../../design-system/tokens/tokens'
import { motion } from 'motion/react'
import { useMemo, useState, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { seeded } from '../../../utilities/cx'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit } from '../../kit/kit'

/** Hidden content under drifting grain. Activating reveals it; activating again hides it. */
export function Spoiler({ children = 'The lighthouse keeper was the narrator all along.', label = 'Spoiler' }: { children?: ReactNode; label?: string }) {
  const [shown, setShown] = useState(false)
  const reduced = useReducedMotion()
  const dots = useMemo(() => { const r = seeded(11); return Array.from({ length: 60 }, () => ({ x: r() * 100, y: r() * 100, dx: (r() - 0.5) * 30, dy: (r() - 0.5) * 30 })) }, [])
  return (
    <button type="button" className={kit.choice} aria-pressed={shown} aria-label={shown ? undefined : `${label} hidden. Activate to reveal.`} onClick={() => setShown(!shown)} style={{ overflow: 'hidden', background: 'var(--surface)', borderColor: 'var(--border)' }}>
      <motion.span aria-hidden={!shown} initial={false} animate={{ opacity: 1 }} transition={transitions.enter}>{shown ? children : <span style={{ display: 'block', width: '14rem', maxWidth: '100%', height: 'var(--space-4)', borderRadius: 'var(--radius-pill)', background: 'var(--surface-muted)' }} />}</motion.span>
      {dots.map((d, i) => (
        <motion.span key={i} aria-hidden="true" initial={false} animate={shown ? { opacity: 0, x: d.dx, y: d.dy } : { opacity: 0.7, x: reduced ? 0 : [0, d.dx / 4, 0], y: 0 }} transition={shown || reduced ? transitions.spring : { duration: duration.ambient + (i % 5) / 3, repeat: Infinity }} style={{ position: 'absolute', left: `${d.x}%`, top: `${d.y}%`, width: 'var(--space-1)', height: 'var(--space-1)', borderRadius: '50%', background: 'var(--text-muted)', pointerEvents: 'none' }} />
      ))}
    </button>
  )
}
