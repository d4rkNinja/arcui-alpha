'use client'
/**
 * A number that counts to its new value. The markup is the plain value on first render, so server and client agree.
 *
 * useAnimatedNumber(value)  -> { value: MotionValue<number>, text: MotionValue<string> }
 * <RollingNumber value={n}/>  renders `text` in tabular figures.
 *
 * The count is interruptible: a new value starts from wherever the old count had reached.
 * Reduced motion jumps straight to the value.
 */
import { animate, motion, useMotionValue, useTransform, type MotionValue } from 'motion/react'
import { useEffect, type CSSProperties } from 'react'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { spring } from '../tokens/tokens'

export type AnimatedNumberOptions = {
  /** Turns the running number into text. Defaults to `toLocaleString` with `decimals` fraction digits. */
  format?: (n: number) => string
  /** Fraction digits for the default format. */
  decimals?: number
  /** Locale for the default format. Leave unset to follow the browser. */
  locale?: string
}

export function useAnimatedNumber(target: number, { format, decimals = 0, locale }: AnimatedNumberOptions = {}): { value: MotionValue<number>; text: MotionValue<string> } {
  const reduced = useReducedMotion()
  const value = useMotionValue(target)
  const text = useTransform(value, (n) => (format ? format(n) : n.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })))
  useEffect(() => {
    if (reduced) { value.jump(target); return }
    const controls = animate(value, target, spring.roll)
    return () => controls.stop()
  }, [target, reduced, value])
  return { value, text }
}

/** Counts to `value`. Pass `label` when the figure needs a stable accessible name while it moves. */
export function RollingNumber({ value = 1280, decimals = 0, format, locale, prefix = '', suffix = '', className, style, label }: {
  /** The number to show. */
  value?: number
  /** Fraction digits for the default format. */
  decimals?: number
  /** Custom text for the running number. Overrides `decimals`. */
  format?: (n: number) => string
  /** Locale for the default format. */
  locale?: string
  /** Text before the number, such as a currency sign. */
  prefix?: string
  /** Text after the number, such as a unit. */
  suffix?: string
  className?: string
  style?: CSSProperties
  /** Accessible text announced instead of the moving count. Without it the visible count is read as text. */
  label?: string
}) {
  const { text } = useAnimatedNumber(value, { format, decimals, locale })
  const final = format ? format(value) : value.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  return (
    <span className={className} style={{ fontVariantNumeric: 'tabular-nums', ...style }} role="text" aria-label={label ?? `${prefix}${final}${suffix}`}>
      <span aria-hidden="true">
        {prefix}
        <motion.span>{text}</motion.span>
        {suffix}
      </span>
    </span>
  )
}
