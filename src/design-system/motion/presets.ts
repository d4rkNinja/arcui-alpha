/**
 * The shared motion engine: one named preset per kind of state change.
 * Spread onto a motion element: <motion.div {...enter} />. Variants are for orchestrated children.
 *
 * Choosing: feedback -> press/lift. Something appears -> enter/pop/reveal. A surface opens -> popover/dialog/sheet.
 * Selection moves -> <ElasticIndicator/>. Focus moves through rows -> <GlideHighlight/>. Content changes in place -> swap.
 *
 * The signature is a focus pull: things arrive soft and sharpen as they settle, and leave by losing focus a little.
 */
import type { Transition, Variants } from 'motion/react'
import { blur, delay, distance, duration, easing, scale, spring, stagger } from '../tokens/tokens'

const enterTween: Transition = { duration: duration.standard, ease: easing.enter }
const exitTween: Transition = { duration: duration.exit, ease: easing.exit }

/** A blur for the focus pull. Reduced motion keeps the fade and drops the blur. Read it at render, not at module load. */
export function defocus(px: number = blur.enter): string {
  return `blur(${reducedNow() ? 0 : px}px)`
}
function reducedNow() {
  return typeof document !== 'undefined' && (document.documentElement.dataset.motion === 'reduced' || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false))
}
/* `transitionEnd` removes the filter once settled: a leftover `blur(0px)` still traps fixed children and nested backdrop filters. */
const sharp = { filter: 'blur(0px)', transitionEnd: { filter: 'none' } }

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
  get initial() { return { opacity: 0, y: distance.md, filter: defocus() } },
  animate: { opacity: 1, y: 0, ...sharp },
  get exit() { return { opacity: 0, y: distance.nudge, filter: defocus(blur.exit), transition: exitTween } },
  transition: enterTween,
}
export const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: exitTween },
  transition: enterTween,
} as const
export const pop = {
  get initial() { return { opacity: 0, scale: scale.enter, filter: defocus(blur.soft) } },
  animate: { opacity: 1, scale: 1, ...sharp },
  get exit() { return { opacity: 0, scale: scale.exit, filter: defocus(blur.exit), transition: exitTween } },
  transition: { ...spring.snappy, opacity: transitions.instant },
}

/** Content that comes into focus: for headline values and results worth noticing. */
export const reveal = {
  get initial() { return { opacity: 0, y: distance.sm, filter: defocus() } },
  animate: { opacity: 1, y: 0, ...sharp },
  get exit() { return { opacity: 0, filter: defocus(blur.exit), transition: exitTween } },
  transition: { duration: duration.considered, ease: easing.enter },
}

/** One value replacing another in place. `direction` 1 rolls up (next, more), -1 rolls down. Use inside AnimatePresence mode="popLayout". */
export const swap = (direction: 1 | -1 = 1) =>
  ({
    initial: { opacity: 0, y: distance.md * direction, filter: defocus(blur.soft) },
    animate: { opacity: 1, y: 0, ...sharp },
    exit: { opacity: 0, y: -distance.md * direction, filter: defocus(blur.soft), transition: transitions.instant },
    // The new value waits a moment to appear, so two long labels are never legible on top of each other.
    transition: { ...spring.snappy, opacity: { duration: duration.fast, delay: duration.instant } },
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
  get hidden() { return { opacity: 0, y: distance.md, filter: defocus(blur.soft) } },
  shown: { opacity: 1, y: 0, ...sharp, transition: spring.smooth },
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
  get initial() { return { opacity: 0, scale: scale.enter, y: distance.md, filter: defocus() } },
  animate: { opacity: 1, scale: 1, y: 0, ...sharp },
  get exit() { return { opacity: 0, scale: scale.exit, y: distance.sm, filter: defocus(blur.exit), transition: exitTween } },
  transition: spring.smooth,
}
/** A menu or popover grows out of its trigger. Set `transformOrigin` to the trigger side. */
export const popover = (side: 'top' | 'bottom' | 'left' | 'right' = 'bottom') => {
  const sign = side === 'top' || side === 'left' ? 1 : -1
  const axis = side === 'top' || side === 'bottom' ? 'y' : 'x'
  return {
    initial: { opacity: 0, scale: scale.enter, [axis]: distance.sm * sign, filter: defocus(blur.soft) },
    animate: { opacity: 1, scale: 1, [axis]: 0, ...sharp },
    exit: { opacity: 0, scale: scale.exit, filter: defocus(blur.exit), transition: exitTween },
    // A floating surface is glass: a slow fade shows the page through its own text, so opacity lands first.
    transition: { ...spring.snappy, opacity: transitions.instant },
  }
}
export const sheet = (side: 'left' | 'right' | 'top' | 'bottom') => {
  const off = side === 'left' || side === 'top' ? '-100%' : '100%'
  const axis = side === 'left' || side === 'right' ? 'x' : 'y'
  return { initial: { [axis]: off }, animate: { [axis]: 0 }, exit: { [axis]: off }, transition: spring.smooth }
}

/** Page navigation: direction is -1 or 1. */
export const page = (direction = 1) => {
  const shift = reducedNow() ? 0 : distance.lg * direction
  return {
    initial: { opacity: 0, x: shift, filter: defocus(blur.soft) },
    animate: { opacity: 1, x: 0, ...sharp },
    // The old view is gone before the new one is legible, so two pages of text never cross.
    exit: { opacity: 0, x: -shift, filter: defocus(blur.soft), transition: transitions.instant },
    transition: { ...transitions.page, opacity: { duration: duration.standard, delay: duration.instant } },
  } as const
}

/** Success and error feedback. */
export const success = { initial: { scale: scale.enter, opacity: 0 }, animate: { scale: 1, opacity: 1 }, transition: spring.playful } as const
export const shake = { animate: { x: [0, -6, 6, -4, 4, 0] as number[] }, transition: { duration: duration.considered, ease: easing.standard } } as const
export const draw = { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: duration.considered, ease: easing.enter } } as const

/** Drag-to-dismiss and drag-to-reorder feel. */
export const gesture = { dragElastic: 0.18, dragTransition: { bounceStiffness: spring.responsive.stiffness, bounceDamping: spring.responsive.damping } } as const
export const dragging = { scale: scale.drag, boxShadow: 'var(--shadow-floating)' } as const
