'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ShoppingBag } from 'lucide-react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useTimeout } from '../../../hooks/use-timers'
import { kit, Row, Swap } from '../../kit/kit'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import { Button } from '../button/button'

/** Add button with a parcel that travels to a counting bag, so the person sees where the item went. */
export function AddToCart({ product = 'Ceramic mug', onAdd }: { product?: string; onAdd?: (count: number) => void }) {
  const [count, setCount] = useState(0)
  const [flights, setFlights] = useState<number[]>([])
  const [added, setAdded] = useState(false)
  const later = useTimeout()
  const add = () => {
    const next = count + 1
    setCount(next)
    setFlights((f) => [...f, next])
    setAdded(true)
    later(() => setAdded(false), 1400)
    onAdd?.(next)
  }
  return (
    <Row>
      <Button onClick={add} aria-label={added ? `Added ${product}` : `Add to bag: ${product}`}>
        <Swap id={added ? 'y' : 'n'}>{added ? 'Added' : 'Add to bag'}</Swap>
      </Button>
      <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
        <motion.span key={count} initial={count ? { scale: 1.3 } : false} animate={{ scale: 1 }} transition={transitions.gesture} style={{ display: 'inline-flex' }}>
          <ShoppingBag aria-hidden="true" size={20} />
        </motion.span>
        <span className={kit.num} role="status" aria-label={`${count} in bag`}>
          <AnimatedCounter value={count} />
        </span>
        <AnimatePresence>
          {flights.map((id) => (
            <motion.span
              key={id}
              aria-hidden="true"
              style={{ position: 'absolute', left: 0, width: 'var(--space-3)', height: 'var(--space-3)', borderRadius: '50%', background: 'var(--accent)' }}
              initial={{ x: '-6rem', y: 0, opacity: 1 }}
              animate={{ x: '.25rem', y: [0, -28, 0], opacity: [1, 1, 0] }}
              transition={transitions.page}
              onAnimationComplete={() => setFlights((f) => f.filter((v) => v !== id))}
            />
          ))}
        </AnimatePresence>
      </span>
    </Row>
  )
}
