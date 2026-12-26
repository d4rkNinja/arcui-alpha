/**
 * The shared motion engine: one named preset per kind of state change.
 * Spread onto a motion element: <motion.div {...enter} />. Variants are for orchestrated children.
 */
import type { Transition, Variants } from 'motion/react'
import { duration, easing, spring, stagger } from '../tokens/tokens'

const enterTween: Transition = { duration: duration.standard, ease: easing.enter }
const exitTween: Transition = { duration: duration.exit, ease: easing.exit }

export const transitions = {
  instant: { duration: duration.instant, ease: easing.standard },
  enter: enterTween,
  exit: exitTween,
  press: spring.snappy,
  spring: spring.smooth,
  layout: spring.morph,
  morph: spring.morph,
  collapse: spring.collapse,
  number: spring.roll,
  gesture: spring.playful,
  chart: spring.smooth,
  page: { duration: duration.considered, ease: easing.enter },
} satisfies Record<string, Transition>

/** Instant feedback and button press. */
export const press = { whileTap: { scale: 0.97 }, transition: spring.snappy } as const
export const lift = { whileHover: { y: -2 }, whileTap: { scale: 0.99 }, transition: spring.snappy } as const

/** Smooth entrance and exit for mounted content. */
export const enter = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4, transition: exitTween },
  transition: enterTween,
} as const
export const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: exitTween },
  transition: enterTween,
} as const
export const pop = {
  initial: { opacity: 0, scale: 0.95 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.97, transition: exitTween },
  transition: spring.snappy,
} as const

/** Expand and collapse (height is the sanctioned layout animation). */
export const collapse = {
  initial: { height: 0, opacity: 0 },
  animate: { height: 'auto', opacity: 1 },
  exit: { height: 0, opacity: 0 },
  transition: spring.collapse,
} as const

/** Staggered entrances: `list` on the parent, `item` on children. */
export const list: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: stagger.item, delayChildren: stagger.item } },
}
export const item: Variants = {
  hidden: { opacity: 0, y: 8 },
  shown: { opacity: 1, y: 0, transition: spring.smooth },
}
export const staggered = { variants: list, initial: 'hidden', animate: 'shown' } as const

/** Overlay transitions. */
export const scrim = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: duration.standard, ease: easing.standard },
} as const
export const sheet = (side: 'left' | 'right' | 'top' | 'bottom') => {
  const off = side === 'left' || side === 'top' ? '-100%' : '100%'
  const axis = side === 'left' || side === 'right' ? 'x' : 'y'
  return { initial: { [axis]: off }, animate: { [axis]: 0 }, exit: { [axis]: off }, transition: spring.smooth }
}

/** Page navigation: direction is -1 or 1. */
export const page = (direction = 1) =>
  ({
    initial: { opacity: 0, x: 16 * direction },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -16 * direction, transition: exitTween },
    transition: transitions.page,
  }) as const

/** Success and error feedback. */
export const success = { initial: { scale: 0.9, opacity: 0 }, animate: { scale: 1, opacity: 1 }, transition: spring.playful } as const
export const shake = { animate: { x: [0, -6, 6, -4, 4, 0] as number[] }, transition: { duration: duration.considered, ease: easing.standard } } as const
export const draw = { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: duration.considered, ease: easing.enter } } as const

/** Drag-to-dismiss and drag-to-reorder feel. */
export const gesture = { dragElastic: 0.18, dragTransition: { bounceStiffness: spring.responsive.stiffness, bounceDamping: spring.responsive.damping } } as const
export const dragging = { scale: 1.02, boxShadow: 'var(--shadow-floating)' } as const
