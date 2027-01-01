/** Positions for the agents and the cubic arcs between them, in pixels of the stage. */
export interface ArcShape {
  d: string
  /** Start, two controls and end. */
  points: [number, number][]
  /** True when the receiver sits earlier in the row, so the arc runs under it. */
  back: boolean
  /** True when the work was returned to whoever had passed it on. Coloured and labelled as sent back. */
  rework: boolean
  /** Stroke width in pixels, from the tokens carried. */
  weight: number
}

export interface ArcLayout {
  vertical: boolean
  height: number
  nodes: { x: number; y: number }[]
  arcs: ArcShape[]
}

/** Below this width the row of names no longer fits, so agents stack into a column. */
const NARROW = 440
/** Half the size of an agent mark, where arcs attach. */
const EDGE = 22

export function arcGeometry(width: number, ids: string[], handoffs: { from: string; to: string; tokens: number; sentBack?: boolean }[]): ArcLayout {
  const vertical = width < NARROW
  const count = ids.length
  const most = Math.max(1, ...handoffs.map((h) => h.tokens))
  const seen: Record<string, number> = {}
  // How far each arc bulges: longer jumps go higher, repeats of a pair nest outside each other.
  const reach = handoffs.map((h) => {
    const span = Math.max(1, Math.abs(ids.indexOf(h.to) - ids.indexOf(h.from)))
    const key = `${h.from}>${h.to}`
    const repeat = seen[key] ?? 0
    seen[key] = repeat + 1
    return vertical ? Math.min(width / 2 - EDGE - 8, 28 + span * 22 + repeat * 18) : 26 + span * 24 + repeat * 22
  })
  const backs = handoffs.map((h) => ids.indexOf(h.to) < ids.indexOf(h.from))
  // A cubic with both controls at the same distance peaks at three quarters of it.
  const above = Math.max(0, ...reach.filter((_, i) => !backs[i])) * 0.75
  const below = Math.max(0, ...reach.filter((_, i) => backs[i])) * 0.75

  const row = 92
  const nodes = ids.map((_, i) =>
    vertical ? { x: width / 2, y: EDGE + 4 + i * row } : { x: (width / count) * (i + 0.5), y: above + EDGE + 8 },
  )
  const height = vertical ? count * row : above + below + EDGE * 2 + 36

  const arcs = handoffs.map((h, i): ArcShape => {
    const a = nodes[Math.max(0, ids.indexOf(h.from))]
    const b = nodes[Math.max(0, ids.indexOf(h.to))]
    const back = backs[i]
    const rework = h.sentBack ?? (back && handoffs.slice(0, i).some((earlier) => earlier.from === h.to && earlier.to === h.from))
    const weight = 2 + (h.tokens / most) * 5
    let points: [number, number][]
    if (vertical) {
      const side = back ? -1 : 1
      const lean = a.y < b.y ? 7 : -7
      const x = a.x + side * EDGE
      const out = x + side * reach[i]
      points = [[x, a.y + lean], [out, a.y + lean], [out, b.y - lean], [x, b.y - lean]]
    } else {
      // Work sent back leaves from under the names.
      const y = back ? a.y + EDGE + 26 : a.y - EDGE
      const lean = a.x < b.x ? 9 : -9
      const out = back ? y + reach[i] : y - reach[i]
      points = [[a.x + lean, y], [a.x + lean, out], [b.x - lean, out], [b.x - lean, y]]
    }
    const [p0, p1, p2, p3] = points
    return { d: `M${p0[0]} ${p0[1]} C${p1[0]} ${p1[1]} ${p2[0]} ${p2[1]} ${p3[0]} ${p3[1]}`, points, back, rework, weight }
  })

  return { vertical, height, nodes, arcs }
}

/** The point a fraction of the way along an arc, by curve parameter. */
export function pointOnArc(arc: ArcShape, t: number) {
  const u = 1 - t
  const at = (axis: 0 | 1) =>
    u * u * u * arc.points[0][axis] + 3 * u * u * t * arc.points[1][axis] + 3 * u * t * t * arc.points[2][axis] + t * t * t * arc.points[3][axis]
  return { x: at(0), y: at(1) }
}
