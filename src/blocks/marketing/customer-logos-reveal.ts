'use client'
import { useInView } from 'motion/react'
import { useRef, useSyncExternalStore } from 'react'
import { useReducedMotion } from '../../hooks/use-reduced-motion'

const never = () => () => {}

/**
 * One entrance for a marketing section. Put `ref` and `data-reveal` on a wrapper: it reads "waiting" until the wrapper
 * first scrolls into view and "shown" from then on. The stylesheet staggers the wrapper's children by movement only:
 * a waiting child sits a little low but is fully opaque, so a full-page capture or a page nobody scrolls still shows it.
 * Reduced motion and server markup get no attribute.
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null)
  const inView = useInView(ref, { once: true, amount: 0.15 })
  const reduced = useReducedMotion()
  // False in server markup and while hydrating, true from the first client render otherwise.
  const mounted = useSyncExternalStore(never, () => true, () => false)
  return { ref, 'data-reveal': reduced || !mounted ? undefined : inView ? 'shown' : 'waiting' } as const
}
