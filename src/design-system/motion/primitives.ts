/**
 * Shared motion primitives. Additive to `presets.ts`: nothing here replaces an existing preset.
 *
 * pressFeedback      tap feedback for anything pressable (scale .97, snappy spring)
 * staggerContainer   parent variants; staggerItem child variants; staggerDelay(i) for a manual delay
 * originAware        popover, menu, select, tooltip and hover card grow from their trigger side
 * slideVariants      direction-aware slide for steps, tabs and carousels, driven by `custom`
 * pathDraw           SVG path draws for checks, strokes and charts
 * sheetDrag          drag-to-dismiss props for a bottom, top, left or right sheet
 *
 * Every function takes `reduced` (from `useReducedMotion`) and returns a version without movement when true.
 */
import type { PanInfo, Transition, Variants } from 'motion/react'
import { delay, distance, duration, easing, gestureThreshold, scale, spring, springSet, stagger } from '../tokens/tokens'

/** The tuned spring set by feel. `minimal` keeps a hint of bounce for confirmations. */
export const springs = springSet
/** Easing curves as arrays for Motion. The same curves are CSS variables: `var(--ease-emphasized)` and so on. */
export const curves = easing
/** An instant change for reduced motion: state still changes, nothing travels. */
export const instantTransition: Transition = { duration: 0 }

/* ───────────────────────────── press ───────────────────────────── */

/** Spread on a `motion.*` element: <motion.button {...pressFeedback} />. */
export const pressFeedback = { whileTap: { scale: scale['press-firm'] }, transition: springSet.snappy } as const
/** The same, safe for reduced motion. */
export const pressProps = (reduced = false, disabled = false) =>
  reduced || disabled ? ({} as const) : pressFeedback

/* ───────────────────────────── stagger ───────────────────────────── */

/**
 * Delay for the item at `index`. Rows past `cap` share one delay so a long list never makes anyone wait.
 * `step` defaults to the item stagger token.
 */
export const staggerDelay = (index: number, { step = stagger.item as number, cap = 8, start = 0 }: { step?: number; cap?: number; start?: number } = {}) => start + Math.min(index, cap) * step

/** Parent variants: `<motion.ul variants={staggerContainer()} initial="hidden" animate="shown">`. */
export const staggerContainer = ({ step = stagger.item, start = delay.follow, reduced = false, reverseExit = true } = {}): Variants => ({
  hidden: {},
  shown: { transition: { staggerChildren: reduced ? 0 : step, delayChildren: reduced ? 0 : start } },
  exit: { transition: { staggerChildren: reduced ? 0 : step / 2, staggerDirection: reverseExit ? -1 : 1 } },
})
/** Child variants for `staggerContainer`. `axis` is the direction the child travels from. */
export const staggerItem = ({ reduced = false, axis = 'y' as 'x' | 'y', offset = distance.md }: { reduced?: boolean; axis?: 'x' | 'y'; offset?: number } = {}): Variants => ({
  hidden: reduced ? { opacity: 0 } : ({ opacity: 0, [axis]: offset } as Record<string, number>),
  shown: { opacity: 1, ...(reduced ? {} : ({ [axis]: 0 } as Record<string, number>)), transition: reduced ? instantTransition : springSet.smooth },
  exit: { opacity: 0, transition: reduced ? instantTransition : { duration: duration.exit, ease: easing.exit } },
})
/** A per-index transition for children that cannot use variants (for example inside `map` with `custom`). */
export const staggerTransition = (index: number, reduced = false, options?: { step?: number; cap?: number; start?: number }): Transition =>
  reduced ? instantTransition : { ...springSet.smooth, delay: staggerDelay(index, options) }

/* ───────────────────────────── origin-aware overlays ───────────────────────────── */

export type OverlayKind = 'popover' | 'dropdown-menu' | 'context-menu' | 'menubar' | 'select' | 'tooltip' | 'hover-card' | 'combobox'
/**
 * Radix publishes the point on the content nearest the trigger as a CSS variable. Scaling from it makes the surface
 * grow out of the trigger. Falls back to the centre outside Radix.
 */
export const radixOrigin = (kind: OverlayKind = 'popover') => `var(--radix-${kind === 'combobox' ? 'popover' : kind}-content-transform-origin, 50% 50%)`

/**
 * Props for a `motion.*` overlay body: <motion.div {...originAware('dropdown-menu')} />.
 * Use inside AnimatePresence with Radix `forceMount`, or as the Content child with `asChild`.
 */
export const originAware = (kind: OverlayKind = 'popover', reduced = false) => ({
  style: { transformOrigin: radixOrigin(kind) },
  initial: reduced ? { opacity: 0 } : { opacity: 0, scale: scale.enter },
  animate: { opacity: 1, scale: 1 },
  exit: reduced ? { opacity: 0, transition: instantTransition } : { opacity: 0, scale: scale.exit, transition: { duration: duration.exit, ease: easing.exit } },
  transition: reduced ? instantTransition : springSet.snappy,
})
/** Style to merge into a CSS-driven overlay (data-state animations): `style={originStyle('select')}`. */
export const originStyle = (kind: OverlayKind = 'popover') => ({ transformOrigin: radixOrigin(kind) })

/* ───────────────────────────── directional slide ───────────────────────────── */

/**
 * Direction-aware slide. Pass the direction as `custom` on both AnimatePresence and the motion child, so an exiting
 * element reads the *new* direction: <AnimatePresence custom={dir}><motion.div custom={dir} variants={slideVariants()} />.
 * `dir` is 1 for forward (next, right) and -1 for back.
 */
export const slideVariants = ({ axis = 'x' as 'x' | 'y', offset = distance.xl, reduced = false } = {}): Variants => ({
  enter: (dir: 1 | -1 = 1) => (reduced ? { opacity: 0 } : { opacity: 0, [axis]: offset * dir }),
  center: { opacity: 1, x: 0, y: 0, transition: reduced ? instantTransition : springSet.smooth },
  exit: (dir: 1 | -1 = 1) => (reduced ? { opacity: 0, transition: instantTransition } : { opacity: 0, [axis]: -offset * dir, transition: { duration: duration.exit, ease: easing.exit } }),
})
/** Sign of a move between two indices, for `custom`. */
export const slideDirection = (from: number, to: number): 1 | -1 => (to >= from ? 1 : -1)

/* ───────────────────────────── path draw ───────────────────────────── */

/**
 * SVG stroke draw: <motion.path {...pathDraw()} />. `index` offsets a series so strokes draw in order.
 * Reduced motion shows the finished stroke.
 */
export const pathDraw = ({ reduced = false, index = 0, length = duration.considered, wait = 0 } = {}) =>
  reduced
    ? ({ initial: false as const, animate: { pathLength: 1, opacity: 1 }, transition: instantTransition } as const)
    : ({
        initial: { pathLength: 0, opacity: 0 },
        animate: { pathLength: 1, opacity: 1 },
        exit: { pathLength: 0, opacity: 0, transition: { duration: duration.exit, ease: easing.exit } },
        transition: {
          pathLength: { duration: length, ease: easing.enter, delay: wait + staggerDelay(index, { step: stagger.line }) },
          opacity: { duration: duration.instant, delay: wait + staggerDelay(index, { step: stagger.line }) },
        },
      } as const)

/* ───────────────────────────── sheet drag ───────────────────────────── */

export type SheetSide = 'left' | 'right' | 'top' | 'bottom'
/**
 * Drag-to-dismiss for a sheet: <motion.div {...sheetDrag('bottom', { onDismiss, size })} />.
 * It drags along its own axis only, resists dragging away from the edge, and closes when it passes a distance
 * (a share of `size`, or the token minimum) or is flicked fast enough. Otherwise it springs back.
 * Provide a keyboard close (Escape or a close button) as well; drag is a shortcut, not the only path.
 */
export const sheetDrag = (side: SheetSide, { onDismiss, size, reduced = false }: { onDismiss: () => void; /** Sheet extent in px along the drag axis. */ size?: number; reduced?: boolean }) => {
  const axis = side === 'left' || side === 'right' ? 'x' : 'y'
  // Moving toward the edge the sheet is attached to is the close direction.
  const sign = side === 'right' || side === 'bottom' ? 1 : -1
  const distanceLimit = Math.max(gestureThreshold.dismissDistance, (size ?? 0) * gestureThreshold.dismissRatio)
  return {
    drag: reduced ? (false as const) : axis,
    dragDirectionLock: true,
    dragSnapToOrigin: true,
    dragMomentum: false,
    dragElastic: { top: sign === -1 && axis === 'y' ? 0.6 : 0, bottom: sign === 1 && axis === 'y' ? 0.6 : 0, left: sign === -1 && axis === 'x' ? 0.6 : 0, right: sign === 1 && axis === 'x' ? 0.6 : 0 },
    dragConstraints: { top: 0, bottom: 0, left: 0, right: 0 },
    dragTransition: { bounceStiffness: spring.responsive.stiffness, bounceDamping: spring.responsive.damping },
    onDragEnd: (_: unknown, info: PanInfo) => {
      const travelled = info.offset[axis] * sign
      const speed = info.velocity[axis] * sign
      if (travelled > distanceLimit || speed > gestureThreshold.dismissVelocity) onDismiss()
    },
  }
}
