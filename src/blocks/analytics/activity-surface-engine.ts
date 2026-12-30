import { advanceRoll } from '../../components/data-display/animated-counter/animated-counter'
import { DAYS, HOURS, hourLabel } from './activity-surface-data'

/** A small 2D canvas renderer for the activity terrain: perspective bars you can orbit, zoom and fly to. */
export interface Palette {
  /** Six intensity steps, light to strong, each with a top and two side faces. */
  levels: Array<{ top: string; left: string; right: string }>
  label: string
  edge: string
  ring: string
  tipBg: string
  tipBorder: string
  tipText: string
  fontFamily: string
  fontSize: number
}

export interface Cell {
  day: number
  hour: number
}

interface Spring {
  x: number
  v: number
  t: number
}
const spring = (value: number): Spring => ({ x: value, v: 0, t: value })

const DEG = Math.PI / 180
export const VIEW = { perspective: { yaw: 26.8 * DEG, pitch: 58 * DEG }, top: { yaw: 0, pitch: 90 * DEG } } as const
const DEPTH = 0.75
const TILE = 0.86
const MIN_H = 0.25
const MAX_H = 8
const LEVEL_STOPS = [0.08, 0.22, 0.4, 0.58, 0.78]

export const levelOf = (value: number, peak: number) => {
  if (peak <= 0) return 0
  const r = value / peak
  let lv = 0
  for (const stop of LEVEL_STOPS) if (r > stop) lv += 1
  return lv
}

interface Poly {
  idx: number
  pts: number[]
}

export class TerrainEngine {
  private ctx: CanvasRenderingContext2D | null
  private w = 0
  private h = 0
  private dpr = 1
  private yaw = spring(VIEW.perspective.yaw)
  private pitch = spring(VIEW.perspective.pitch)
  private zoom = spring(1)
  private focus = spring(0)
  private focusAt: Cell = { day: 3, hour: 12 }
  private heights = Array.from({ length: 7 * HOURS }, () => ({ x: 0, v: 0, t: 0, wait: 0 }))
  private values = new Array<number>(7 * HOURS).fill(0)
  private peak = 1
  private baseZoom = 20
  private palette: Palette | null = null
  private hover: Cell | null = null
  private selected: Cell | null = null
  private unit = 'sessions'
  private polys: Poly[] = []
  private raf = 0
  private last = 0
  private dragging = false
  private disposed = false
  private canvas: HTMLCanvasElement
  reduced = false

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
  }

  setPalette(p: Palette) {
    this.palette = p
    this.schedule()
  }

  setUnit(unit: string) {
    this.unit = unit
    this.schedule()
  }

  setSize(w: number, h: number, dpr: number) {
    this.w = w
    this.h = h
    this.dpr = Math.min(2, dpr)
    this.canvas.width = Math.round(w * this.dpr)
    this.canvas.height = Math.round(h * this.dpr)
    // Fit the default view: the grid spans about 24 hours across and 14 units of depth and height.
    this.baseZoom = Math.min((w * 0.82) / 23.8, (h * 0.8) / 12.2)
    this.schedule()
  }

  /** Sets new values. With a wave, columns rise from the front-left corner outward. */
  setData(grid: number[][], wave: boolean) {
    this.peak = Math.max(1, ...grid.flat())
    grid.forEach((row, d) => row.forEach((value, hr) => {
      const i = d * HOURS + hr
      this.values[i] = value
      const target = MIN_H + (value / this.peak) * (MAX_H - MIN_H)
      const bar = this.heights[i]
      bar.t = target
      bar.wait = wave && !this.reduced ? ((HOURS - 1 - hr) * 0.012 + d * 0.02) : 0
      if (this.reduced || !wave) { bar.x = target; bar.v = 0 }
    }))
    this.schedule()
  }

  setView(mode: keyof typeof VIEW) {
    this.yaw.t = VIEW[mode].yaw
    this.pitch.t = VIEW[mode].pitch
    this.schedule()
  }

  setHighlight(hover: Cell | null, selected: Cell | null) {
    this.hover = hover
    this.selected = selected
    this.schedule()
  }

  flyTo(cell: Cell | null) {
    if (cell) {
      this.focusAt = cell
      this.focus.t = 1
      this.zoom.t = 1.7
    } else {
      this.focus.t = 0
      this.zoom.t = 1
    }
    this.schedule()
  }

  zoomBy(factor: number) {
    this.zoom.t = Math.min(3, Math.max(0.6, this.zoom.t * factor))
    this.schedule()
  }

  /** Orbit by angles in radians. While dragging the camera follows the pointer directly. */
  orbit(dyaw: number, dpitch: number, direct: boolean) {
    this.yaw.t += dyaw
    this.pitch.t = Math.min(82 * DEG, Math.max(24 * DEG, this.pitch.t + dpitch))
    if (direct) {
      this.yaw.x = this.yaw.t
      this.yaw.v = 0
      this.pitch.x = this.pitch.t
      this.pitch.v = 0
    }
    this.schedule()
  }

  /** Springs the camera back to the resting angle and zoom of a view. */
  resetOrbit(mode: keyof typeof VIEW) {
    this.zoom.t = 1
    this.setView(mode)
  }

  beginDrag() { this.dragging = true }
  endDrag(vyaw: number, vpitch: number) {
    this.dragging = false
    if (!this.reduced) this.orbit(vyaw, vpitch, false)
  }

  get isTop() { return this.pitch.t > 85 * DEG }

  private project(u: number, w: number, h: number): [number, number] {
    const yaw = this.yaw.x
    const pitch = this.pitch.x
    const cosY = Math.cos(yaw)
    const sinY = Math.sin(yaw)
    const R = u * cosY - w * sinY
    const d = u * sinY + w * cosY
    const up = d * Math.sin(pitch) + h * Math.cos(pitch)
    const z = this.baseZoom * this.zoom.x
    let panR = 0
    let panUp = 0
    if (this.focus.x > 0.001) {
      const fu = this.focusAt.hour + 0.5 - HOURS / 2
      const fw = (3 - this.focusAt.day) * DEPTH
      panR = (fu * cosY - fw * sinY) * this.focus.x
      panUp = (fu * sinY + fw * cosY) * Math.sin(pitch) * this.focus.x
    }
    return [this.w / 2 + (R - panR) * z, this.h * 0.52 - (up - panUp) * z]
  }

  /** Returns the cell whose drawn faces are under a point, front most first. */
  pick(x: number, y: number): Cell | null {
    for (let i = this.polys.length - 1; i >= 0; i--) {
      const { pts, idx } = this.polys[i]
      let inside = false
      for (let a = 0, b = pts.length - 2; a < pts.length; b = a, a += 2) {
        const xi = pts[a]
        const yi = pts[a + 1]
        const xj = pts[b]
        const yj = pts[b + 1]
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
      }
      if (inside) return { day: Math.floor(idx / HOURS), hour: idx % HOURS }
    }
    return null
  }

  private step(dt: number): boolean {
    let moving = false
    const sims = [this.yaw, this.pitch, this.zoom, this.focus]
    for (const sp of sims) {
      if (this.dragging && (sp === this.yaw || sp === this.pitch)) continue
      if (this.reduced) { sp.x = sp.t; sp.v = 0; continue }
      advanceRoll(sp, sp.t, dt)
      if (Math.abs(sp.x - sp.t) > 0.0005 || Math.abs(sp.v) > 0.0005) moving = true
      else { sp.x = sp.t; sp.v = 0 }
    }
    for (const bar of this.heights) {
      if (this.reduced) { bar.x = bar.t; bar.v = 0; continue }
      if (bar.wait > 0) { bar.wait -= dt; moving = true; continue }
      advanceRoll(bar, bar.t, dt)
      if (Math.abs(bar.x - bar.t) > 0.002 || Math.abs(bar.v) > 0.002) moving = true
      else { bar.x = bar.t; bar.v = 0 }
    }
    return moving
  }

  private schedule() {
    if (this.raf || this.disposed) return
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  private tick = (now: number) => {
    this.raf = 0
    const dt = Math.min(0.05, (now - this.last) / 1000)
    const moving = this.step(dt)
    this.draw()
    if (moving || this.dragging) this.schedule()
  }

  draw() {
    const ctx = this.ctx
    const pal = this.palette
    if (!ctx || !pal || !this.w) return
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, this.w, this.h)
    this.polys = []
    const cosY = Math.cos(this.yaw.x)
    const sinY = Math.sin(this.yaw.x)
    const showPosU = sinY < -1e-6
    const showNegU = sinY > 1e-6
    const showPosW = cosY < -1e-6
    const showNegW = cosY > 1e-6
    const order = this.heights.map((_, i) => i)
    const depth = (i: number) => {
      const day = Math.floor(i / HOURS)
      const hr = i % HOURS
      return (hr + 0.5 - HOURS / 2) * sinY + (3 - day) * DEPTH * cosY
    }
    order.sort((a, b) => depth(b) - depth(a))
    const inset = (1 - TILE) / 2
    ctx.lineJoin = 'round'
    ctx.lineWidth = 1
    for (const i of order) {
      const day = Math.floor(i / HOURS)
      const hr = i % HOURS
      const level = pal.levels[levelOf(this.values[i], this.peak)]
      const hgt = this.heights[i].x
      const u0 = hr - HOURS / 2 + inset
      const u1 = hr - HOURS / 2 + 1 - inset
      const wc = (3 - day) * DEPTH
      const w0 = wc - (DEPTH * TILE) / 2
      const w1 = wc + (DEPTH * TILE) / 2
      const P = (u: number, w: number, h: number) => this.project(u, w, h)
      const faces: Array<{ pts: number[]; fill: string }> = []
      if (showPosU) faces.push({ pts: [...P(u1, w0, 0), ...P(u1, w1, 0), ...P(u1, w1, hgt), ...P(u1, w0, hgt)], fill: level.right })
      if (showNegU) faces.push({ pts: [...P(u0, w0, 0), ...P(u0, w1, 0), ...P(u0, w1, hgt), ...P(u0, w0, hgt)], fill: level.left })
      if (showPosW) faces.push({ pts: [...P(u0, w1, 0), ...P(u1, w1, 0), ...P(u1, w1, hgt), ...P(u0, w1, hgt)], fill: level.left })
      if (showNegW) faces.push({ pts: [...P(u0, w0, 0), ...P(u1, w0, 0), ...P(u1, w0, hgt), ...P(u0, w0, hgt)], fill: level.right })
      faces.push({ pts: [...P(u0, w0, hgt), ...P(u1, w0, hgt), ...P(u1, w1, hgt), ...P(u0, w1, hgt)], fill: level.top })
      const active = (this.hover && this.hover.day === day && this.hover.hour === hr) || (this.selected && this.selected.day === day && this.selected.hour === hr)
      ctx.strokeStyle = active ? pal.ring : pal.edge
      ctx.lineWidth = active ? 2 : 0.75
      for (const f of faces) {
        ctx.beginPath()
        ctx.moveTo(f.pts[0], f.pts[1])
        for (let k = 2; k < f.pts.length; k += 2) ctx.lineTo(f.pts[k], f.pts[k + 1])
        ctx.closePath()
        ctx.fillStyle = f.fill
        ctx.fill()
        ctx.stroke()
        this.polys.push({ idx: i, pts: f.pts })
      }
    }

    // Axis labels sit just outside the front and left edges.
    ctx.fillStyle = pal.label
    ctx.font = `${pal.fontSize}px ${pal.fontFamily}`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    const frontW = -3.6 * DEPTH - 0.5
    const every = this.baseZoom * 3 < 36 ? 6 : 3
    for (let hr = 0; hr < HOURS; hr += every) {
      const [x, y] = this.project(hr - HOURS / 2 + 0.5, frontW, 0)
      ctx.fillText(hourLabel(hr), x + (this.isTop ? 0 : 14), y + (this.isTop ? 4 : 8))
    }
    ctx.textAlign = 'right'
    const allDays = this.isTop && this.baseZoom * this.zoom.x * DEPTH >= pal.fontSize
    for (const d of allDays ? [0, 1, 2, 3, 4, 5, 6] : [0, 3, 6]) {
      const [x, y] = this.project(-HOURS / 2 - 0.5, (3 - d) * DEPTH, 0)
      ctx.fillText(DAYS[d], Math.max(ctx.measureText(DAYS[d]).width + 4, x - 4), y + 2)
    }

    const tip = this.hover ?? this.selected
    if (tip) {
      const i = tip.day * HOURS + tip.hour
      const [x, y] = this.project(tip.hour + 0.5 - HOURS / 2, (3 - tip.day) * DEPTH, this.heights[i].x)
      const l1 = `${DAYS[tip.day]} ${hourLabel(tip.hour)}`
      const l2 = `${this.values[i].toLocaleString('en-US')} ${this.unit}`
      ctx.font = `${pal.fontSize}px ${pal.fontFamily}`
      const tw = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) + 20
      const th = pal.fontSize * 2 + 18
      const tx = Math.min(this.w - tw - 4, Math.max(4, x - tw / 2))
      const ty = Math.max(4, y - th - 10)
      ctx.beginPath()
      ctx.roundRect(tx, ty, tw, th, 8)
      ctx.fillStyle = pal.tipBg
      ctx.fill()
      ctx.strokeStyle = pal.tipBorder
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.fillStyle = pal.tipText
      ctx.textAlign = 'left'
      ctx.fillText(l1, tx + 10, ty + 8 + pal.fontSize * 0.5 + 1)
      ctx.fillText(l2, tx + 10, ty + 10 + pal.fontSize * 1.5 + 2)
    }
  }

  dispose() {
    this.disposed = true
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = 0
  }
}

/** Resolves CSS colours (including color-mix and variables) to strings the canvas understands. */
export function resolvePalette(host: HTMLElement): Palette {
  const probe = document.createElement('span')
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none'
  host.appendChild(probe)
  const color = (expr: string) => {
    probe.style.color = ''
    probe.style.color = expr
    return getComputedStyle(probe).color
  }
  const mixes = [0, 22, 40, 58, 78, 100]
  const levels = mixes.map((pct, i) => {
    const base = i === 0 ? 'color-mix(in oklab, var(--foreground) 7%, var(--surface-muted))' : `color-mix(in oklab, var(--accent) ${pct}%, color-mix(in oklab, var(--foreground) 7%, var(--surface-muted)))`
    return {
      top: color(base),
      left: color(`color-mix(in oklab, ${base} 84%, black)`),
      right: color(`color-mix(in oklab, ${base} 70%, black)`),
    }
  })
  probe.style.fontSize = 'var(--text-xs)'
  const fontSize = parseFloat(getComputedStyle(probe).fontSize) || 12
  const fontFamily = getComputedStyle(host).fontFamily || 'sans-serif' // token-ok: canvas cannot resolve var(), used only if no computed family
  const palette: Palette = {
    levels,
    label: color('var(--text-secondary)'),
    edge: color('color-mix(in oklab, var(--surface) 70%, transparent)'),
    ring: color('var(--foreground)'),
    tipBg: color('var(--surface-raised)'),
    tipBorder: color('var(--border)'),
    tipText: color('var(--foreground)'),
    fontFamily,
    fontSize,
  }
  probe.remove()
  return palette
}
