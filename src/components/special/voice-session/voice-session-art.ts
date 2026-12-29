/* Artwork for the voice session: a soft orb that follows the voice, drawn on a canvas.
   Colour channel numbers live here so the component and its stylesheet only use semantic tokens. */

export type Rgb = [number, number, number]
/** Shape parameters that spring toward each voice state. */
export type Params = { amp: number; wob: number; swirl: number; ripple: number; bright: number; scale: number; band: number; calm: number }

export const FOAM: Rgb = [250, 252, 253]
export const DEEP: Rgb = [8, 24, 40]
export const FALLBACK_TINT: Rgb = [24, 98, 120]
const TAU = Math.PI * 2

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
const channel = 'rgba'
export const css = (c: Rgb, a: number) => `${channel}(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${clamp01(a).toFixed(3)})`

let scratch: HTMLCanvasElement | null = null
/** Reads a CSS custom property chain as RGB by letting the browser resolve the colour, then sampling one pixel. */
export function resolveTint(host: HTMLElement, names: string[], fallback: Rgb): Rgb {
  const probe = document.createElement('span')
  probe.style.color = names.reduceRight((inner, n) => `var(${n}, ${inner})`, 'var(--accent)')
  probe.style.display = 'none'
  host.appendChild(probe)
  const resolved = getComputedStyle(probe).color
  probe.remove()
  scratch ??= document.createElement('canvas')
  scratch.width = scratch.height = 1
  const ctx = scratch.getContext('2d', { willReadFrequently: true })
  if (!ctx) return fallback
  ctx.clearRect(0, 0, 1, 1)
  ctx.fillStyle = 'black'
  ctx.fillStyle = resolved
  ctx.fillRect(0, 0, 1, 1)
  const d = ctx.getImageData(0, 0, 1, 1).data
  return d[3] === 0 ? fallback : [d[0], d[1], d[2]]
}

/** A closed organic outline: a circle pushed in and out by two travelling waves. */
function blob(ctx: CanvasRenderingContext2D, c: number, r: number, wobble: number, phase: number, lobes: number) {
  ctx.beginPath()
  const steps = 96
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * TAU
    const rr = r * (1 + wobble * (0.6 * Math.sin(lobes * a + phase) + 0.4 * Math.sin((lobes + 2) * a - phase * 1.7)))
    const x = c + rr * Math.cos(a), y = c + rr * Math.sin(a)
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y)
  }
  ctx.closePath()
}

/** A soft patch of colour inside the orb. */
function patch(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: Rgb, alpha: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, css(color, alpha)); g.addColorStop(1, css(color, 0))
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

/** Draws one frame of the orb. Level from 0 to 1 swells the outline and its echoes, the band is an arc that circles while thinking. */
export function drawOrb(ctx: CanvasRenderingContext2D, size: number, p: Params, t: number, level: number, tint: Rgb, tint2: Rgb) {
  ctx.clearRect(0, 0, size, size)
  const c = size / 2
  const gray = (x: Rgb): Rgb => { const l = x[0] * 0.3 + x[1] * 0.59 + x[2] * 0.11; return mix(x, [l, l, l], p.calm * 0.8) }
  const base = gray(tint), second = gray(tint2)
  const R = size * 0.3 * p.scale * (1 + p.amp * Math.sin(t * 1.9) + level * 0.08)
  const wobble = p.wob * (0.5 + level * 0.9)
  const phase = t * p.swirl * 1.8
  /* Two echoes of the outline that open out with the voice. */
  blob(ctx, c, R * (1.12 + level * 0.24), wobble * 1.3, -phase * 0.8 + 2, 3)
  ctx.fillStyle = css(base, 0.07 + level * 0.06); ctx.fill()
  blob(ctx, c, R * (1.06 + level * 0.12), wobble * 1.1, phase * 0.9 + 4, 2)
  ctx.fillStyle = css(base, 0.12 + level * 0.08); ctx.fill()
  /* Rings spreading out while listening. */
  if (p.ripple > 0.02) {
    for (let k = 0; k < 2; k++) {
      const ph = (t * 0.5 + k * 0.5) % 1
      ctx.beginPath(); ctx.arc(c, c, R * (1.1 + ph * 0.5), 0, TAU)
      ctx.lineWidth = 1.5; ctx.strokeStyle = css(base, (1 - ph) * 0.4 * p.ripple * (0.4 + level))
      ctx.stroke()
    }
  }
  /* The body: a slowly turning gradient with two patches drifting through it. */
  ctx.save()
  blob(ctx, c, R, wobble, phase, 3)
  ctx.clip()
  const turn = t * p.swirl * 0.5 - 2.2
  const g = ctx.createLinearGradient(c + Math.cos(turn) * R, c + Math.sin(turn) * R, c - Math.cos(turn) * R, c - Math.sin(turn) * R)
  g.addColorStop(0, css(mix(base, FOAM, 0.5), p.bright)); g.addColorStop(0.5, css(base, 1)); g.addColorStop(1, css(mix(second, DEEP, 0.3), 1))
  ctx.fillStyle = g
  ctx.fillRect(c - R * 1.5, c - R * 1.5, R * 3, R * 3)
  patch(ctx, c + Math.cos(phase * 0.7 + 1) * R * 0.45, c + Math.sin(phase * 0.9) * R * 0.45, R * 0.95, mix(base, FOAM, 0.75), 0.65 * p.bright)
  patch(ctx, c + Math.cos(-phase * 0.6 + 4) * R * 0.5, c + Math.sin(-phase * 0.8 + 2) * R * 0.5, R * 0.8, mix(second, base, 0.4), 0.7)
  ctx.restore()
  /* An arc circling the orb while the reply is prepared. */
  if (p.band > 0.02) {
    const at = t * 2.6
    ctx.lineWidth = 2.5; ctx.lineCap = 'round'
    for (let i = 0; i < 12; i++) {
      ctx.beginPath(); ctx.arc(c, c, R * 1.3, at - (i + 1) * 0.14, at - i * 0.14)
      ctx.strokeStyle = css(base, p.band * (1 - i / 12) * 0.9); ctx.stroke()
    }
  }
}
