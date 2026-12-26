'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Minus, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { pop, shake, transitions } from '../../../design-system/motion/presets'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import { Button } from '../../actions/button/button'
import { kit } from '../../kit/kit'

/** An add button that becomes a bounded stepper; presses past the limit shake instead of failing silently. */
export function QuantityStepper({ label = 'Notebook', max = 5, value, onChange }: { label?: string; max?: number; value?: number; onChange?: (n: number) => void }) {
  const [inner, setInner] = useState(0)
  const [refused, setRefused] = useState(0)
  const count = value ?? inner
  const set = (n: number) => {
    if (n > max) return setRefused((r) => r + 1)
    setInner(n)
    onChange?.(n)
  }
  return (
    <motion.div key={refused} {...(refused ? shake : {})} style={{ display: 'inline-flex' }}>
      <motion.div layout className={kit.row} transition={transitions.layout} role="group" aria-label={`Quantity of ${label}`} style={{ borderRadius: 'var(--radius-pill)' }}>
        <AnimatePresence mode="popLayout" initial={false}>
          {count === 0 ? (
            <motion.span key="add" {...pop}><Button onClick={() => set(1)}>Add {label}</Button></motion.span>
          ) : (
            <motion.span key="step" className={kit.row} {...pop}>
              <Button iconOnly variant="secondary" aria-label={count === 1 ? 'Remove' : 'Decrease'} onClick={() => set(count - 1)}>
                {count === 1 ? <Trash2 size={16} aria-hidden="true" /> : <Minus size={16} aria-hidden="true" />}
              </Button>
              <span role="status" aria-label={`${count}`} className={kit.heading} style={{ minWidth: '2ch', textAlign: 'center' }}><AnimatedCounter value={count} /></span>
              <Button iconOnly variant="secondary" aria-label="Increase" aria-disabled={count >= max || undefined} onClick={() => set(count + 1)}>
                <Plus size={16} aria-hidden="true" />
              </Button>
            </motion.span>
          )}
        </AnimatePresence>
      </motion.div>
      {count >= max && <span className={`${kit.muted} ${kit.small}`} role="status" style={{ alignSelf: 'center', marginInlineStart: 'var(--space-2)' }}>Limit {max}</span>}
    </motion.div>
  )
}
