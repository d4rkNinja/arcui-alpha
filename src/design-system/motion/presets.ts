/**
 * The shared motion engine: one named preset per kind of state change.
 * Spread onto a motion element: <motion.div {...enter} />. Variants are for orchestrated children.
 *
 * Choosing: feedback -> press/lift. Something appears -> enter/pop/reveal. A surface opens -> popover/dialog/sheet.
 * Selection moves -> <ElasticIndicator/>. Focus moves through rows -> <GlideHighlight/>. Content changes in place -> swap.
 */
import type { Transition, Variants } from 'motion/react'
import { blur, delay, distance, duration, easing, scale, spring, stagger } from '../tokens/tokens'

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
  glide: spring.glide,
} satisfies Record<string, Transition>

/** Instant feedback and button press. */
export const press = { whileTap: { scale: scale.press }, transition: spring.snappy } as const
export const pressIcon = { whileTap: { scale: scale['press-icon'] }, transition: spring.snappy } as const
export const lift = { whileHover: { y: -distance.nudge }, whileTap: { scale: scale['press-wide'] }, transition: spring.snappy } as const

/** Smooth entrance and exit for mounted content. */
export const enter = {
  initial: { opacity: 0, y: distance.md },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -distance.sm, transition: exitTween },
  transition: enterTween,
} as const
export const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: exitTween },
  transition: enterTween,
} as const
export const pop = {
  initial: { opacity: 0, scale: scale.enter },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: scale['press-wide'], transition: exitTween },
  transition: spring.snappy,
} as const

/** Content that comes into focus: for headline values and results worth noticing. */
export const reveal = {
  initial: { opacity: 0, y: distance.sm, filter: `blur(${blur.soft}px)` },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  exit: { opacity: 0, filter: `blur(${blur.subtle}px)`, transition: exitTween },
  transition: { duration: duration.considered, ease: easing.enter },
} as const

/** One value replacing another in place. `direction` 1 rolls up (next, more), -1 rolls down. Use inside AnimatePresence mode="popLayout". */
export const swap = (direction: 1 | -1 = 1) =>
  ({
    initial: { opacity: 0, y: distance.md * direction, filter: `blur(${blur.subtle}px)` },
    animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
    exit: { opacity: 0, y: -distance.md * direction, filter: `blur(${blur.subtle}px)`, transition: exitTween },
    transition: spring.snappy,
  }) as const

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
  shown: { transition: { staggerChildren: stagger.item, delayChildren: delay.follow } },
}
export const item: Variants = {
  hidden: { opacity: 0, y: distance.md },
  shown: { opacity: 1, y: 0, transition: spring.smooth },
}
export const staggered = { variants: list, initial: 'hidden', animate: 'shown' } as const
/** Entrance delay for a row by index. Rows past `cap` share one delay, so long lists never make people wait. */
export const cascade = (index: number, cap = 8) => ({ ...enterTween, delay: Math.min(index, cap) * stagger.item })

/** Overlay transitions. */
export const scrim = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: duration.standard, ease: easing.standard },
} as const
/** A dialog settles into place from just below. It leaves faster than it arrived. */
export const dialog = {
  initial: { opacity: 0, scale: scale.enter, y: distance.lg },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: scale['press-wide'], y: distance.sm, transition: exitTween },
  transition: spring.smooth,
} as const
/** A menu or popover grows out of its trigger. Set `transformOrigin` to the trigger side. */
export const popover = (side: 'top' | 'bottom' | 'left' | 'right' = 'bottom') => {
  const sign = side === 'top' || side === 'left' ? 1 : -1
  const axis = side === 'top' || side === 'bottom' ? 'y' : 'x'
  return {
    initial: { opacity: 0, scale: scale.enter, [axis]: distance.sm * sign },
    animate: { opacity: 1, scale: 1, [axis]: 0 },
    exit: { opacity: 0, scale: scale['press-wide'], transition: exitTween },
    transition: spring.snappy,
  }
}
export const sheet = (side: 'left' | 'right' | 'top' | 'bottom') => {
  const off = side === 'left' || side === 'top' ? '-100%' : '100%'
  const axis = side === 'left' || side === 'right' ? 'x' : 'y'
  return { initial: { [axis]: off }, animate: { [axis]: 0 }, exit: { [axis]: off }, transition: spring.smooth }
}

/** Page navigation: direction is -1 or 1. */
export const page = (direction = 1) =>
  ({
    initial: { opacity: 0, x: distance.lg * direction },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -distance.lg * direction, transition: exitTween },
    transition: transitions.page,
  }) as const

/** Success and error feedback. */
export const success = { initial: { scale: scale.enter, opacity: 0 }, animate: { scale: 1, opacity: 1 }, transition: spring.playful } as const
export const shake = { animate: { x: [0, -6, 6, -4, 4, 0] as number[] }, transition: { duration: duration.considered, ease: easing.standard } } as const
export const draw = { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: duration.considered, ease: easing.enter } } as const

/** Drag-to-dismiss and drag-to-reorder feel. */
export const gesture = { dragElastic: 0.18, dragTransition: { bounceStiffness: spring.responsive.stiffness, bounceDamping: spring.responsive.damping } } as const
export const dragging = { scale: scale.drag, boxShadow: 'var(--shadow-floating)' } as const
