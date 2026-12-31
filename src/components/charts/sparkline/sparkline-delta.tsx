'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { Pill } from '../../kit/kit'

export interface SparklineDeltaProps {
  /** The signed difference. Its sign picks the arrow and, with `goodDirection`, the tone. */
  change: number
  /** The formatted change, such as "+12.4%". */
  text: string
  /** Which way is good news. Use "down" for spend, errors and durations. */
  goodDirection?: 'up' | 'down'
}

/** The change beside a headline value: an arrow, the amount and a tone, so it never rests on colour alone. */
export function SparklineDelta({ change = 0.124, text = '+12.4%', goodDirection = 'up' }: SparklineDeltaProps) {
  const flat = change === 0
  const Arrow = flat ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <Pill tone={flat ? 'neutral' : change > 0 === (goodDirection === 'up') ? 'success' : 'danger'}>
      {/* Arrow and amount leave together before the new pair arrives, so old text never sits beside a new arrow. */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={`${Math.sign(change)} ${text}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 'inherit' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.instant }} transition={transitions.instant}>
          <Arrow size={iconSize.sm} aria-hidden="true" />
          {text}
        </motion.span>
      </AnimatePresence>
    </Pill>
  )
}

const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' })
/** Relative change from `before` to `now`, ready to print. Null when there is nothing to compare with. */
export function percentChange(now: number, before: number | undefined) {
  if (!before) return null
  const change = (now - before) / before
  return { change, text: percent.format(change) }
}
