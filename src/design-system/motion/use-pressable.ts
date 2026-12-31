'use client'
/**
 * Press state for anything that is not a native button, or when CSS `:active` is not enough.
 *
 *   const { pressed, bind, motionProps } = usePressable({ disabled })
 *   <motion.div {...bind} {...motionProps} data-pressed={pressed || undefined} />
 *
 * Pointer, touch and keyboard (Space and Enter) all count. The press ends when the pointer leaves, so a drag off
 * the element never leaves it stuck down. `motionProps` carries the press scale and is empty under reduced motion.
 */
import { useCallback, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { pressProps } from './primitives'

export function usePressable({ disabled = false, keys = [' ', 'Enter'] }: { /** Ignore presses. */ disabled?: boolean; /** Keyboard keys that press. */ keys?: string[] } = {}) {
  const reduced = useReducedMotion()
  const [pressed, setPressed] = useState(false)
  const start = useCallback(() => { if (!disabled) setPressed(true) }, [disabled])
  const end = useCallback(() => setPressed(false), [])
  const bind = useMemo(
    () => ({
      onPointerDown: (_event: PointerEvent) => start(),
      onPointerUp: end,
      onPointerLeave: end,
      onPointerCancel: end,
      onBlur: end,
      onKeyDown: (event: KeyboardEvent) => { if (keys.includes(event.key) && !event.repeat) start() },
      onKeyUp: (event: KeyboardEvent) => { if (keys.includes(event.key)) end() },
    }),
    [start, end, keys],
  )
  return { pressed: pressed && !disabled, bind, motionProps: pressProps(reduced, disabled) }
}
