/** Pure chart maths. Scales never distort data: bar domains always include zero. */
export const linear = (d0: number, d1: number, r0: number, r1: number) => (v: number) => (d1 === d0 ? (r0 + r1) / 2 : r0 + ((v - d0) / (d1 - d0)) * (r1 - r0))

export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0]
  if (min === max) max = min + 1
  const raw = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  // Quarter steps (0.25, 0.5, 0.75) read as 0.3 and 0.8 once a label rounds to one decimal, so 2.5 starts at whole units.
  const step = [1, 2, 2.5, 5, 10].filter((m) => m !== 2.5 || mag >= 1).map((m) => m * mag).find((s) => s >= raw)!
  const start = Math.floor(min / step) * step
  const ticks: number[] = []
  for (let v = start; v < max + step * 0.999; v += step) ticks.push(Number(v.toFixed(10)))
  return ticks
}

export const linePath = (pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join('')

export const areaPath = (top: [number, number][], bottom: [number, number][]) => (top.length ? `${linePath(top)}${linePath([...bottom].reverse()).replace('M', 'L')}Z` : '')

export const polar = (cx: number, cy: number, r: number, turn: number): [number, number] => [cx + r * Math.sin(turn * Math.PI * 2), cy - r * Math.cos(turn * Math.PI * 2)]

/** Ring segment from `a` to `b`, expressed in turns (0..1). */
export function arc(cx: number, cy: number, outer: number, inner: number, a: number, b: number) {
  b = Math.min(b, a + 0.9999)
  const large = b - a > 0.5 ? 1 : 0
  const [p0, p1, p2, p3] = [polar(cx, cy, outer, a), polar(cx, cy, outer, b), polar(cx, cy, inner, b), polar(cx, cy, inner, a)]
  return `M${p0}A${outer},${outer} 0 ${large} 1 ${p1}L${p2}A${inner},${inner} 0 ${large} 0 ${p3}Z`
}

export const seriesColor = (i: number) => `var(--series-${(i % 4) + 1})`
