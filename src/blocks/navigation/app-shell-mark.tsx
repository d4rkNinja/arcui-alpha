'use client'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useLayoutEffect, useRef } from 'react'
import { spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'

type Box = { left: number; top: number; width: number; height: number }

/**
 * The elastic mark of a vertical list: it follows the row with `aria-current`, its leading edge arriving first and the
 * trailing edge catching up. A child of the positioned list, the same way ElasticIndicator is used for rows.
 */
export function AppShellMark({ instant, className }: { /** Jump without travelling, for keyboard moves. */ instant?: boolean; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const reduced = useReducedMotion()
  const start = useMotionValue(0)
  const end = useMotionValue(0)
  const left = useMotionValue(0)
  const width = useMotionValue(0)
  const opacity = useMotionValue(0)
  const height = useTransform(() => Math.max(0, end.get() - start.get()))
  const last = useRef<Box | null>(null)
  const still = useRef(false)
  still.current = Boolean(instant || reduced)

  useLayoutEffect(() => {
    const host = ref.current?.parentElement
    if (!host) return
    const read = () => {
      const node = host.querySelector<HTMLElement>('[aria-current="page"]')
      if (!node) {
        last.current = null
        opacity.jump(0)
        return
      }
      // Layout offsets within the positioned list, not screen rects: a pressed or sliding row must not move the mark.
      const box = { left: node.offsetLeft, top: node.offsetTop, width: node.offsetWidth, height: node.offsetHeight }
      const prev = last.current
      if (prev && prev.top === box.top && prev.height === box.height && prev.width === box.width && prev.left === box.left) return
      last.current = box
      left.jump(box.left)
      width.jump(box.width)
      opacity.jump(1)
      if (!prev || still.current || prev.top === box.top) {
        start.jump(box.top)
        end.jump(box.top + box.height)
        return
      }
      const down = box.top > prev.top
      animate(start, box.top, down ? spring.trail : spring.lead)
      animate(end, box.top + box.height, down ? spring.lead : spring.trail)
    }
    read()
    const mutations = new MutationObserver(read)
    mutations.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current'] })
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read)
    resize?.observe(host)
    return () => {
      mutations.disconnect()
      resize?.disconnect()
    }
  }, [start, end, left, width, opacity])

  return <motion.span ref={ref} aria-hidden="true" data-indicator="" className={className} style={{ position: 'absolute', left: 0, top: 0, x: left, y: start, width, height, opacity, pointerEvents: 'none' }} />
}
