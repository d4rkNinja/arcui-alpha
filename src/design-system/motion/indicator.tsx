'use client'
/**
 * The two travelling marks of the system. Both are single absolutely positioned elements placed as a child of a
 * positioned container, so any list, tab bar or menu gets them without restructuring its items.
 *
 * <ElasticIndicator/>  follows the *selected* item. Its leading edge arrives first and the trailing edge catches up.
 * <GlideHighlight/>    follows *attention*: the hovered or keyboard-highlighted row.
 */
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { duration, easing, spring } from '../tokens/tokens'

type Box = { left: number; top: number; width: number; height: number }

/** Layout offsets, not screen rects: a container that is still scaling in would otherwise be measured too small. */
function boxWithin(node: HTMLElement, host: HTMLElement): Box {
  let left = 0
  let top = 0
  for (let at: HTMLElement | null = node; at && at !== host; at = at.offsetParent as HTMLElement | null) {
    left += at.offsetLeft
    top += at.offsetTop
    if (!host.contains(at.offsetParent)) break
  }
  return { left, top, width: node.offsetWidth, height: node.offsetHeight }
}

/** Calls `read` when the container's children, state attributes or size change. */
function useWatch(mark: RefObject<HTMLElement | null>, read: (host: HTMLElement) => void) {
  const latest = useRef(read)
  useLayoutEffect(() => { latest.current = read })
  useLayoutEffect(() => {
    const host = mark.current?.parentElement
    if (!host) return
    const run = () => latest.current(host)
    run()
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(run)
    resize?.observe(host)
    for (const child of host.children) if (child !== mark.current) resize?.observe(child)
    const mutations = new MutationObserver((records) => {
      // A replacement tab or menu row may resize later as its label or icon loads.
      // Its siblings can move even when the container keeps the same width.
      for (const record of records) {
        if (!resize || record.type !== 'childList' || record.target !== host) continue
        for (const node of record.removedNodes) if (node instanceof Element) resize.unobserve(node)
        for (const node of record.addedNodes) if (node instanceof Element && node !== mark.current) resize.observe(node)
      }
      if (records.some((r) => r.target !== mark.current)) run()
    })
    mutations.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected', 'aria-checked', 'aria-current', 'aria-pressed', 'data-state', 'data-highlighted', 'data-active', 'data-selected', 'hidden'] })
    return () => {
      mutations.disconnect()
      resize?.disconnect()
    }
  }, [mark])
}

const SELECTED = '[aria-selected="true"], [aria-checked="true"], [aria-current]:not([aria-current="false"]), [aria-pressed="true"], [data-state="active"]'

export function ElasticIndicator({ selector = SELECTED, instant, className }: { /** Matches the selected item inside the container. */ selector?: string; /** Jump without travelling: keyboard moves and other very frequent changes. */ instant?: boolean; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const reduced = useReducedMotion()
  const start = useMotionValue(0)
  const end = useMotionValue(0)
  const top = useMotionValue(0)
  const bottom = useMotionValue(0)
  const height = useTransform(() => Math.max(0, bottom.get() - top.get()))
  const opacity = useMotionValue(0)
  const width = useTransform(() => Math.max(0, end.get() - start.get()))
  const last = useRef<Box | null>(null)
  const marked = useRef<HTMLElement | null>(null)

  useWatch(ref, (host) => {
    const node = host.querySelector<HTMLElement>(selector)
    if (!node || node.offsetParent === null) {
      last.current = null
      opacity.jump(0)
      // Collapse it too: a hidden mark left at its old size would hold a narrowed page open.
      for (const value of [start, end, top, bottom]) value.jump(0)
      return
    }
    const box = boxWithin(node, host)
    const prev = last.current
    if (prev && prev.left === box.left && prev.width === box.width && prev.top === box.top && prev.height === box.height) return
    last.current = box
    // Stretch along one axis only. Wrapped tabs and grid diagonals change lanes instantly.
    const vertical = prev && box.left === prev.left && box.top !== prev.top
    const jump = !prev || reduced || instant || marked.current === node || (!vertical && prev.top !== box.top)
    marked.current = node
    opacity.jump(1)
    if (jump || !vertical) {
      top.jump(box.top)
      bottom.jump(box.top + box.height)
    }
    if (jump || vertical) {
      start.jump(box.left)
      end.jump(box.left + box.width)
      if (!jump && prev) {
        const forward = box.top > prev.top
        animate(top, box.top, forward ? spring.trail : spring.lead)
        animate(bottom, box.top + box.height, forward ? spring.lead : spring.trail)
      }
      return
    }
    const forward = box.left > prev.left
    animate(start, box.left, forward ? spring.trail : spring.lead)
    animate(end, box.left + box.width, forward ? spring.lead : spring.trail)
  })

  return <motion.span ref={ref} aria-hidden="true" data-indicator="" className={className} style={{ position: 'absolute', left: 0, top: 0, x: start, y: top, width, height, opacity, pointerEvents: 'none' }} />
}

export function GlideHighlight({ selector = '[data-highlighted]', hover, className }: { /** Matches the row that has keyboard or menu focus. */ selector?: string; /** Also follow the pointer over rows matching this, when nothing matches `selector`. */ hover?: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const reduced = useReducedMotion()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const width = useMotionValue(0)
  const height = useMotionValue(0)
  const opacity = useMotionValue(0)
  const pointed = useRef<HTMLElement | null>(null)
  const shown = useRef(false)
  const under = useRef<HTMLElement | null>(null)
  const destination = useRef<Box | null>(null)

  const read = (host: HTMLElement) => {
    const node = host.querySelector<HTMLElement>(selector) ?? (host.contains(pointed.current) ? pointed.current : null)
    if (!node || node.offsetParent === null) {
      if (!shown.current) {
        // A later resize collapses the faded mark, which would otherwise hold a narrowed page open at its old size.
        for (const value of [x, y, width, height]) value.jump(0)
        return
      }
      shown.current = false
      if (reduced) opacity.jump(0)
      else animate(opacity, 0, { duration: duration.fast, ease: easing.standard })
      return
    }
    const box = boxWithin(node, host)
    const prev = destination.current
    // Ignore repeated hover and mutation events while the spring is still travelling.
    if (shown.current && under.current === node && prev && prev.left === box.left && prev.top === box.top && prev.width === box.width && prev.height === box.height) return
    destination.current = box
    const jump = !shown.current || reduced || under.current === node || node.matches(':focus-visible')
    shown.current = true
    under.current = node
    for (const [value, next] of [[x, box.left], [y, box.top], [width, box.width], [height, box.height]] as const) {
      if (jump) value.jump(next)
      else animate(value, next, spring.glide)
    }
    opacity.jump(1)
  }
  useWatch(ref, read)

  useLayoutEffect(() => {
    const host = ref.current?.parentElement
    if (!host || !hover) return
    const over = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      const row = (event.target as HTMLElement).closest<HTMLElement>(hover)
      if (row === pointed.current || !row || !host.contains(row)) return
      pointed.current = row
      read(host)
    }
    const leave = () => {
      pointed.current = null
      read(host)
    }
    const focus = () => read(host)
    host.addEventListener('focusin', focus)
    host.addEventListener('focusout', focus)
    host.addEventListener('pointerover', over)
    host.addEventListener('pointerleave', leave)
    return () => {
      host.removeEventListener('focusin', focus)
      host.removeEventListener('focusout', focus)
      host.removeEventListener('pointerover', over)
      host.removeEventListener('pointerleave', leave)
    }
  })

  return <motion.span ref={ref} aria-hidden="true" data-glide="" className={className} style={{ position: 'absolute', left: 0, top: 0, x, y, width, height, opacity, pointerEvents: 'none' }} />
}
