'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { morphFade } from '../../../design-system/motion/motion-tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { InlineCounter } from '../../kit/kit'
import { ExpandableCard } from '../expandable-card/expandable-card'
import s from '../expandable-card/details.module.css'
import { Battery, Bluetooth, Fingerprint, Mic, Star } from 'lucide-react'
import { QuantityStepper } from '../../inputs/quantity-stepper/quantity-stepper'
import { storeArt } from '../../actions/add-to-cart/add-to-cart-art'

export interface ProductShowcaseCardProps {
  /** Product name displayed above the price. */
  name?: string
  /** Product photo or illustration. */
  image?: string
  /** Unit price in US dollars. */
  price?: number
  /** Called when the sample cart quantity changes. */
  onQuantityChange?: (quantity: number) => void
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/** Reveal headphone features and adjust the cart without opening a separate product page. */
export function ProductShowcaseCard({ name = 'Sony headphones', image = storeArt.headphones, price = 129.99, onQuantityChange }: ProductShowcaseCardProps = {}) {
  const [quantity, setQuantity] = useState(0)
  const reduced = useReducedMotion()
  return (
    <ExpandableCard className={s.card} width={388} expandedWidth={504} title={name} description={dollars.format(price)}
      media={<img className={s.art} src={image} alt="" />}
      meta={<span className={s.meta}><Star aria-hidden="true" fill="currentColor" />5.0 (128 reviews)</span>}>
      <div className={s.details}>
        <p>Over-ear headphones with noise cancellation for travel and focused work.</p>
        <ul className={s.features}>
          <li className={s.line}><Battery aria-hidden="true" />30 hours of playback</li>
          <li className={s.line}><Bluetooth aria-hidden="true" />Bluetooth 5.0</li>
          <li className={s.line}><Fingerprint aria-hidden="true" />Touch controls</li>
          <li className={s.line}><Mic aria-hidden="true" />Voice assistant</li>
        </ul>
        <div className={s.actions}>
          <span role="status" className={s.total}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={quantity ? 'subtotal' : 'shipping'} {...morphFade(reduced)}>
                {quantity ? <>Subtotal <InlineCounter value={price * quantity} prefix="$" decimals={2} /></> : 'Free shipping'}
              </motion.span>
            </AnimatePresence>
          </span>
          <QuantityStepper label={name} value={quantity} addLabel="Add to cart" onValueChange={next => { setQuantity(next); onQuantityChange?.(next) }} />
        </div>
        <p className={s.note}>Sample product and cart. Returns within 30 days.</p>
      </div>
    </ExpandableCard>
  )
}
