/* Artwork for the voice session: a round porthole with a sea surface inside it, drawn on a canvas.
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

/** One layer of water: a wavy surface line filled down to the bottom of the porthole. */
function water(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number, line: number, amp: number, freq: number, phase: number, top: Rgb, bottom: Rgb, alpha: number) {
  ctx.beginPath()
  const steps = 48
  for (let i = 0; i <= steps; i++) {
    const x = cx - R + (i / steps) * R * 2
    const y = line + amp * Math.sin(freq * ((x - cx) / R) * Math.PI + phase) + amp * 0.4 * Math.sin(freq * 1.9 * ((x - cx) / R) * Math.PI - phase * 1.3)
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y)
  }
  ctx.lineTo(cx + R, cy + R); ctx.lineTo(cx - R, cy + R); ctx.closePath()
  const g = ctx.createLinearGradient(0, line - amp, 0, cy + R)
  g.addColorStop(0, css(top, alpha)); g.addColorStop(1, css(bottom, alpha))
  ctx.fillStyle = g
  ctx.fill()
}

/** Draws one frame of the porthole. Level from 0 to 1 raises the swell, the band is a radar arm that sweeps while thinking. */
export function drawPorthole(ctx: CanvasRenderingContext2D, size: number, p: Params, t: number, level: number, tint: Rgb, tint2: Rgb) {
  ctx.clearRect(0, 0, size, size)
  const cx = size / 2, cy = size / 2
  const gray = (c: Rgb): Rgb => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return mix(c, [l, l, l], p.calm * 0.75) }
  const base = gray(tint), second = gray(tint2)
  const R = size * 0.35 * p.scale * (1 + p.amp * Math.sin(t * 1.9) + level * 0.05)
  /* Rings spreading out from the glass while listening. */
  if (p.ripple > 0.02) {
    for (let k = 0; k < 2; k++) {
      const ph = (t * 0.5 + k * 0.5) % 1
      ctx.beginPath(); ctx.arc(cx, cy, R * (1.04 + ph * 0.36), 0, TAU)
      ctx.lineWidth = 1.5; ctx.strokeStyle = css(base, (1 - ph) * 0.45 * p.ripple * (0.5 + level))
      ctx.stroke()
    }
  }
  ctx.save()
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip()
  /* Sky behind the water. */
  ctx.fillStyle = css(mix(base, FOAM, 0.84), 1)
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2)
  /* Two layers of water. The swell grows with the wobble and the live level. */
  const line = cy + R * 0.12 - level * R * 0.18
  const amp = R * (0.03 + p.wob * 0.9 + level * 0.1)
  water(ctx, cx, cy, R, line - R * 0.04, amp * 0.8, 1.1, t * p.swirl * 1.2 + 1.7, second, mix(second, DEEP, 0.4), 0.85 * p.bright)
  water(ctx, cx, cy, R, line + R * 0.06, amp, 1.4, -t * p.swirl * 1.6, base, mix(base, DEEP, 0.6), Math.min(1, p.bright))
  /* Radar arm sweeping round while the desk checks the charts. */
  if (p.band > 0.02) {
    const a = t * 2.2
    for (let i = 0; i < 10; i++) {
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a - (i + 1) * 0.1, a - i * 0.1); ctx.closePath()
      ctx.fillStyle = css(FOAM, 0.34 * p.band * (1 - i / 10) * 0.6); ctx.fill()
    }
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * Math.cos(a), cy + R * Math.sin(a))
    ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.strokeStyle = css(FOAM, 0.8 * p.band); ctx.stroke()
  }
  ctx.restore()
  /* A heavy outer ring and a thin inner ring. */
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU)
  ctx.lineWidth = 4; ctx.strokeStyle = css(mix(base, DEEP, 0.6), 1); ctx.stroke()
  ctx.beginPath(); ctx.arc(cx, cy, R - 4, 0, TAU)
  ctx.lineWidth = 1; ctx.strokeStyle = css(FOAM, 0.5); ctx.stroke()
}
