'use client'
import { duration } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useAsyncAction } from '../../../hooks/use-timers'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { Swap } from '../../kit/kit'
import { Button } from '../button/button'

const pieces = Array.from({ length: 14 }, (_, i) => ({ i, a: (i / 14) * Math.PI * 2, color: `var(--series-${(i % 4) + 1})` }))

/** A primary action that celebrates a rare success with a single short burst. */
export function SuccessBurst({ label = 'Publish release', doneLabel = 'Published', onRun }: { label?: string; doneLabel?: string; onRun?: () => Promise<unknown> }) {
  const action = useAsyncAction(onRun)
  const [burst, setBurst] = useState(0)
  const reduced = useReducedMotion()
  const click = async () => {
    if (action.state === 'done') return action.reset()
    await action.run()
    setBurst((b) => b + 1)
  }
  return (
    <span style={{ position: 'relative', display: 'inline-block' }}>
      <Button loading={action.state === 'pending'} onClick={click}><Swap id={action.state === 'done' ? 'd' : 'i'}>{action.state === 'done' ? doneLabel : label}</Swap></Button>
      {action.state === 'error' && <span role="alert"> Failed. Try again.</span>}
      {!reduced && (
        <AnimatePresence>
          {action.state === 'done' && pieces.map((p) => (
            <motion.span key={`${burst}-${p.i}`} aria-hidden="true" initial={{ x: 0, y: 0, opacity: 1, scale: 1 }} animate={{ x: Math.cos(p.a) * 72, y: Math.sin(p.a) * 48 + 16, opacity: 0, scale: 0.4, rotate: p.i * 40 }} transition={{ ...transitions.page, duration: duration.considered * 2.5 }} style={{ position: 'absolute', left: '50%', top: '50%', width: 'var(--space-2)', height: 'var(--space-2)', background: p.color, borderRadius: p.i % 2 ? '50%' : 0, pointerEvents: 'none' }} />
          ))}
        </AnimatePresence>
      )}
    </span>
  )
}
