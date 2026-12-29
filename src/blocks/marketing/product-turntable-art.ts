/**
 * The turning speaker: a small orthographic renderer over plain SVG. A rounded cabinet on a perforated base is
 * projected at any angle, shaded from one fixed light. Colour literals live here so the style sheet stays tokens only.
 */

/** Light and shade per finish id. */
export const FINISH_TONES: Record<string, Record<string, string>> = {
  chalk: { '--hi': '#ffffff', '--lo': '#8d9199' },
  graphite: { '--hi': '#80868f', '--lo': '#15181c' },
  sage: { '--hi': '#c5d8cd', '--lo': '#34544a' },
}

/** Returns the colours for a finish, falling back to chalk for ids the art does not know. */
export function finishTones(id: string): Record<string, string> {
  return FINISH_TONES[id] ?? FINISH_TONES.chalk
}

/** Elevation of the camera. */
const E = (11 * Math.PI) / 180
const COS = Math.cos(E)
const SIN = Math.sin(E)
const SAMPLES = 120

type Point = { x: number; z: number; nx: number; nz: number }

/** Cross section |x/a|^n + |z/b|^n = 1 with its outward normals. */
function section(a: number, b: number, n: number): Point[] {
  return Array.from({ length: SAMPLES }, (_, i) => {
    const t = (i / SAMPLES) * Math.PI * 2
    const c = Math.cos(t)
    const s = Math.sin(t)
    const x = Math.sign(c) * a * Math.abs(c) ** (2 / n)
    const z = Math.sign(s) * b * Math.abs(s) ** (2 / n)
    const gx = (Math.sign(x) * Math.abs(x / a) ** (n - 1)) / a
    const gz = (Math.sign(z) * Math.abs(z / b) ** (n - 1)) / b
    const length = Math.hypot(gx, gz) || 1
    return { x, z, nx: gx / length, nz: gz / length }
  })
}

const BODY = section(62, 50, 4.5)
const BASE = section(74, 62, 4)

export const HEIGHT = { base: 24, body: 168 }
const DEPTH = 50

const turn = (x: number, z: number, angle: number) => ({ x: x * Math.cos(angle) + z * Math.sin(angle), z: -x * Math.sin(angle) + z * Math.cos(angle) })
const screen = (x: number, y: number, z: number) => [x, -y * COS + z * SIN] as const
const fixed = (v: number) => v.toFixed(2)
const toPath = (points: (readonly [number, number])[]) => `M${points.map(([x, y]) => `${fixed(x)} ${fixed(y)}`).join('L')}Z`

/** How bright a surface facing (nx, nz) is, 0 to 100. The light sits up and to the left of the camera. */
export function shade(nx: number, nz: number): number {
  const diffuse = Math.max(0, nx * -0.5 + nz * 0.866)
  const glint = Math.max(0, nx * -0.26 + nz * 0.966) ** 40
  const rim = Math.max(0, nx * 0.96 + nz * 0.28) ** 14
  return Math.round(Math.min(100, 22 + diffuse * 58 + glint * 22 + rim * 26))
}

export interface Prism {
  /** The side wall seen by the camera. */
  wall: string
  /** The top face. */
  top: string
  /** Gradient stops across the wall, left to right. */
  stops: { at: number; light: number }[]
  /** Left and right edge of the wall. */
  left: number
  right: number
}

function prism(points: Point[], y0: number, y1: number, angle: number): Prism {
  const turned = points.map((p) => ({ ...turn(p.x, p.z, angle), n: turn(p.nx, p.nz, angle) }))
  const front = turned.filter((p) => p.n.z >= -0.02).sort((a, b) => a.x - b.x)
  const left = front[0].x
  const right = front[front.length - 1].x
  const width = right - left || 1
  const upper = front.map((p) => screen(p.x, y1, p.z))
  const lower = front.map((p) => screen(p.x, y0, p.z)).reverse()
  return {
    wall: toPath([...upper, ...lower]),
    top: toPath(turned.map((p) => screen(p.x, y1, p.z))),
    stops: front.filter((_, i) => i % 2 === 0 || i === front.length - 1).map((p) => ({ at: (p.x - left) / width, light: shade(p.n.x, p.n.z) })),
    left,
    right,
  }
}

/** A circle or rounded shape lying on the front (side 1) or back (side -1) face. */
function onFace(angle: number, side: 1 | -1, cx: number, cy: number, rx: number, ry = rx, power = 2): string {
  return toPath(
    Array.from({ length: 48 }, (_, i) => {
      const t = (i / 48) * Math.PI * 2
      const c = Math.cos(t)
      const s = Math.sin(t)
      const x = cx + side * Math.sign(c) * rx * Math.abs(c) ** (2 / power)
      const y = cy + Math.sign(s) * ry * Math.abs(s) ** (2 / power)
      const p = turn(x, side * (DEPTH + 0.6), angle)
      return screen(p.x, y, p.z)
    }),
  )
}

export interface SpeakerView {
  base: Prism
  body: Prism
  /** Perforations in the base. */
  holes: { x: number; y: number; r: number }[]
  /** Front details, with how squarely they face the camera. */
  front: { facing: number; baffle: string; woofer: string; cone: string; cap: string; tweeter: string; dome: string }
  back: { facing: number; plate: string; port: string; posts: string[] }
  /** The volume dial on top. */
  dial: { side: string; top: string; mark: string }
}

export function speakerView(degrees: number): SpeakerView {
  const angle = (degrees * Math.PI) / 180
  const floor = HEIGHT.base
  const roof = floor + HEIGHT.body

  const holes = BASE.flatMap((p, i) => {
    if (i % 2) return []
    const at = turn(p.x * 1.004, p.z * 1.004, angle)
    const n = turn(p.nx, p.nz, angle)
    if (n.z < 0.12) return []
    return [7, 12, 17].map((y, row) => {
      const [x, sy] = screen(at.x, y + (row % 2) * 0.001, at.z)
      return { x, y: sy, r: 1.25 * Math.max(0.3, n.z) }
    })
  })

  const dialAt = turn(28, -4, angle)
  const ring = (y: number, r: number) =>
    toPath(Array.from({ length: 36 }, (_, i) => screen(dialAt.x + Math.cos((i / 36) * Math.PI * 2) * r, y, dialAt.z + Math.sin((i / 36) * Math.PI * 2) * r)))
  const half = Array.from({ length: 19 }, (_, i) => (i / 18) * Math.PI)
  const dialSide = toPath([
    ...half.map((t) => screen(dialAt.x + Math.cos(Math.PI - t) * 12, roof + 9, dialAt.z + Math.sin(t) * 12)),
    ...half.map((t) => screen(dialAt.x + Math.cos(t) * 12, roof, dialAt.z + Math.sin(t) * 12)),
  ])
  const markEnd = turn(28, 6, angle)
  const [mx1, my1] = screen(dialAt.x, roof + 9, dialAt.z)
  const [mx2, my2] = screen(markEnd.x, roof + 9, markEnd.z)

  return {
    base: prism(BASE, 0, floor, angle),
    body: prism(BODY, floor, roof, angle),
    holes,
    front: {
      facing: Math.cos(angle),
      baffle: onFace(angle, 1, 0, floor + 86, 45, 72, 6),
      woofer: onFace(angle, 1, 0, floor + 62, 34),
      cone: onFace(angle, 1, 0, floor + 62, 25),
      cap: onFace(angle, 1, 0, floor + 62, 9),
      tweeter: onFace(angle, 1, 0, floor + 128, 17),
      dome: onFace(angle, 1, 0, floor + 128, 7),
    },
    back: {
      facing: -Math.cos(angle),
      plate: onFace(angle, -1, 0, floor + 46, 30, 26, 6),
      port: onFace(angle, -1, 0, floor + 120, 15),
      posts: [-12, 12].map((x) => onFace(angle, -1, x, floor + 44, 6)),
    },
    dial: { side: dialSide, top: ring(roof + 9, 12), mark: `M${fixed(mx1)} ${fixed(my1)}L${fixed(mx2)} ${fixed(my2)}` },
  }
}
