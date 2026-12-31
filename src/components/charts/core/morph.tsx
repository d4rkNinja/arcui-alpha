'use client'
import { animate } from 'motion/react'
import { useLayoutEffect, useRef, useState, type SVGProps } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { areaPath, linePath } from './scale'

export type Point = [number, number]

/** Where each vertex sits along its line, from 0 to 1. */
const stops = (count: number) => Array.from({ length: count }, (_, i) => (count === 1 ? 0 : i / (count - 1)))

/** The point on a polyline at `t` in 0..1, measured by vertex index. */
function sample(points: Point[], t: number): Point {
  const at = t * (points.length - 1)
  const a = Math.floor(at)
  const b = Math.min(points.length - 1, a + 1)
  return [points[a][0] + (points[b][0] - points[a][0]) * (at - a), points[a][1] + (points[b][1] - points[a][1]) * (at - a)]
}

/**
 * Blends one polyline into another with a different number of points. Both are read at the vertices of both, so the
 * first and last frame are exactly the shapes given and nothing snaps when the range changes from 12 points to 30.
 */
export function blendPoints(from: Point[], to: Point[]): (t: number) => Point[] {
  if (!from.length || !to.length) return () => to
  const along = from.length === to.length ? stops(to.length) : [...new Set([...stops(from.length), ...stops(to.length)])].sort((a, b) => a - b)
  const a = along.map((t) => sample(from, t))
  const b = along.map((t) => sample(to, t))
  return (k) => b.map((p, i) => [a[i][0] + (p[0] - a[i][0]) * k, a[i][1] + (p[1] - a[i][1]) * k] as Point)
}

export type MorphPathProps = Omit<SVGProps<SVGPathElement>, 'd' | 'points'> & {
  /** The line, or the top edge of the area. */
  points: Point[]
  /** The bottom edge. When given, the path is a closed area. */
  base?: Point[]
  /** Jump to the new shape without travelling. */
  instant?: boolean
  /** The plot's size. A change here is a resize, which redraws in place instead of travelling. */
  frame?: number
}

/** A line or area that travels from the shape on screen to the next one, even when the number of points changes. */
export function MorphPath({ points, base, instant = false, frame, ...props }: MorphPathProps) {
  const reduced = useReducedMotion()
  const ref = useRef<SVGPathElement>(null)
  const shown = useRef<{ top: Point[]; base?: Point[] } | null>(null)
  const d = base ? areaPath(points, base) : linePath(points)
  // Only the first shape comes from React, so a later render never overwrites a frame in flight.
  const [first] = useState(d)
  const still = instant || reduced
  const size = useRef(frame)

  useLayoutEffect(() => {
    const path = ref.current
    if (!path) return
    const from = shown.current
    const to = { top: points, base }
    const resized = size.current !== frame
    size.current = frame
    if (still || resized || !from || path.getAttribute('d') === d) {
      shown.current = to
      path.setAttribute('d', d)
      return
    }
    const top = blendPoints(from.top, points)
    const bottom = base && blendPoints(from.base ?? base, base)
    const run = animate(0, 1, {
      ...transitions.chart,
      onUpdate: (k) => {
        const now = { top: top(k), base: bottom?.(k) }
        shown.current = now
        path.setAttribute('d', now.base ? areaPath(now.top, now.base) : linePath(now.top))
      },
      onComplete: () => {
        shown.current = to
        path.setAttribute('d', d)
      },
    })
    return () => run.stop()
    // `d` is the whole shape, so it stands in for `points` and `base`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, still])

  return <path ref={ref} d={first} {...props} />
}
