'use client'
import { useCallback, useEffect, useRef } from 'react'
import { blur, staticColor } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import styles from './generation-canvas.module.css'

export type DotMode = 'loading' | 'done' | 'idle'

export interface DotFieldProps {
  /** Image the dots take their colours from and that resolves at the end. */
  src: string
  /** Generation progress from 0 to 1. */
  progress: number
  /** loading runs the halftone wave, done shows the photo, idle draws a still neutral grid. */
  mode: DotMode
  /** Position of the upscale band from 0 to 1, or null when no upscale runs. */
  band: number | null
  /** Distance between dot centres in CSS pixels. */
  pitch: number
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Draws `img` cover fitted into a w by h box. */
function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number) {
  const iw = img.naturalWidth || img.width || 1
  const ih = img.naturalHeight || img.height || 1
  const scale = Math.max(w / iw, h / ih)
  const dw = iw * scale
  const dh = ih * scale
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
}

const lumaCache = new Map<string, Float32Array>()

/** The photo downscaled to the grid, as luminance per cell. Cached per source and grid size. */
function sampleLuma(img: HTMLImageElement, key: string, cols: number, rows: number): Float32Array | null {
  const id = `${key}|${cols}|${rows}`
  const hit = lumaCache.get(id)
  if (hit) return hit
  const probe = document.createElement('canvas')
  probe.width = cols
  probe.height = rows
  const ctx = probe.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  drawCover(ctx, img, cols, rows)
  try {
    const data = ctx.getImageData(0, 0, cols, rows).data
    const luma = new Float32Array(cols * rows)
    for (let i = 0; i < luma.length; i++) {
      const o = i * 4
      luma[i] = (0.2126 * (data[o] ?? 0) + 0.7152 * (data[o + 1] ?? 0) + 0.0722 * (data[o + 2] ?? 0)) / 255
    }
    lumaCache.set(id, luma)
    return luma
  } catch {
    return null
  }
}

/**
 * A dot matrix that forms an image. While loading, a soft halftone wave moves across neutral dots; from 20% the dots take the
 * colours of the coming photo and grow by its darkness; over the last fifth they blur away into the sharp photo.
 * An upscale band sweeps sharp and halftone dots left to right. Loops run only while the field is on screen.
 */
export function DotField({ src, progress, mode, band, pitch }: DotFieldProps) {
  const reduced = useReducedMotion()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const sharpRef = useRef<HTMLImageElement>(null)
  const softRef = useRef<HTMLImageElement>(null)
  const maskRef = useRef<HTMLCanvasElement | null>(null)
  const photoRef = useRef<HTMLImageElement | null>(null)
  const size = useRef({ w: 0, h: 0, dpr: 1 })
  const ink = useRef('currentColor')
  const visible = useRef(true)
  const live = useRef({ progress, mode, band, reduced, pitch, src })

  useEffect(() => {
    live.current = { progress, mode, band, reduced, pitch, src }
  })

  const draw = useCallback((time: number) => {
    const canvas = canvasRef.current
    const { w, h, dpr } = size.current
    if (!canvas || !w || !h) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const L = live.current
    const p = L.progress

    // Photo layers.
    const sharp = sharpRef.current
    const soft = softRef.current
    const sweeping = L.mode === 'done' && L.band !== null
    const dissolve = L.mode === 'loading' ? (L.reduced ? p : smooth(0.8, 1, p)) : L.mode === 'done' ? 1 : 0
    if (sharp) {
      if (sweeping) {
        sharp.style.opacity = '1'
        sharp.style.filter = 'none'
        sharp.style.transform = 'none'
        sharp.style.clipPath = `inset(0 ${(1 - (L.band ?? 0)) * 100}% 0 0)`
      } else {
        const soften = L.reduced || dissolve >= 1
        sharp.style.opacity = String(dissolve)
        sharp.style.filter = soften ? 'none' : `blur(${(1 - dissolve) * blur.image}px)`
        sharp.style.transform = soften ? 'none' : `scale(${1 + 0.04 * (1 - dissolve)})`
        sharp.style.clipPath = 'none'
      }
    }
    if (soft) soft.style.opacity = sweeping ? '1' : '0'

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    if (L.mode === 'done' && !sweeping) return

    const pitchPx = L.pitch
    const cols = Math.max(1, Math.ceil(w / pitchPx))
    const rows = Math.max(1, Math.ceil(h / pitchPx))
    const photo = photoRef.current
    const luma = photo ? sampleLuma(photo, L.src, cols, rows) : null
    const t = L.reduced ? 0 : time / 1000
    const mx = L.reduced ? 0.5 : 0.5 + 0.32 * Math.sin(t * 0.7)
    const my = L.reduced ? 0.5 : 0.5 + 0.28 * Math.cos(t * 0.53)
    const colour = L.mode === 'loading' ? smooth(0.2, 0.5, p) : 0
    const grow = L.mode === 'loading' ? smooth(0.2, 0.78, p) : 0
    const fade = 1 - dissolve
    const bandAt = L.band ?? 0

    // Neutral dots with the wave.
    if (!sweeping && fade > 0) {
      ctx.fillStyle = ink.current
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const nx = ((i + 0.5) * pitchPx) / w
          const ny = ((j + 0.5) * pitchPx) / h
          let wave = 0
          if (L.mode === 'loading') {
            const d2 = (nx - mx) ** 2 + (ny - my) ** 2
            wave = Math.exp(-d2 * 9) * (L.reduced ? 0.35 : 0.6 + 0.4 * Math.sin(t * 1.6 - d2 * 14))
          }
          const r = Math.min(0.5, 0.14 + 0.32 * wave * (1 - 0.7 * grow)) * pitchPx
          ctx.globalAlpha = (L.mode === 'idle' ? 0.4 : 0.3 + 0.65 * wave) * (1 - colour) * fade
          if (ctx.globalAlpha <= 0.01) continue
          ctx.beginPath()
          ctx.arc((i + 0.5) * pitchPx, (j + 0.5) * pitchPx, r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalAlpha = 1
      if (L.mode === 'loading' && !L.reduced && colour < 1) {
        // A blurred twin of the wave glows like a lens.
        ctx.filter = `blur(${blur.lens}px)`
        ctx.globalAlpha = 0.45 * (1 - colour) * fade
        ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, w, h)
        ctx.filter = 'none'
        ctx.globalAlpha = 1
      }
    }

    // Coloured dots: draw them as a mask, then fill the mask with the photo.
    const showColour = photo && (sweeping || colour > 0)
    if (showColour) {
      let mask = maskRef.current
      if (!mask) {
        mask = document.createElement('canvas')
        maskRef.current = mask
      }
      if (mask.width !== canvas.width || mask.height !== canvas.height) {
        mask.width = canvas.width
        mask.height = canvas.height
      }
      const mctx = mask.getContext('2d')
      if (mctx) {
        mctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        mctx.globalCompositeOperation = 'source-over'
        mctx.clearRect(0, 0, w, h)
        mctx.fillStyle = staticColor.white
        for (let j = 0; j < rows; j++) {
          for (let i = 0; i < cols; i++) {
            const nx = ((i + 0.5) * pitchPx) / w
            const ny = ((j + 0.5) * pitchPx) / h
            const lum = luma ? (luma[j * cols + i] ?? 0.5) : 0.5
            let r: number
            if (sweeping) {
              const near = 1 - Math.min(1, Math.abs(nx - bandAt) / 0.07)
              if (near <= 0) continue
              r = Math.min(0.5, 0.42 * near * (1 - lum * 0.5)) * pitchPx
            } else {
              const d2 = (nx - mx) ** 2 + (ny - my) ** 2
              const wave = Math.exp(-d2 * 9) * 0.5
              r = Math.min(0.5, 0.13 + 0.1 * wave * (1 - grow) + 0.36 * grow * (1 - lum) ** 0.8 + 0.04) * pitchPx
            }
            mctx.beginPath()
            mctx.arc((i + 0.5) * pitchPx, (j + 0.5) * pitchPx, r, 0, Math.PI * 2)
            mctx.fill()
          }
        }
        mctx.globalCompositeOperation = 'source-in'
        drawCover(mctx, photo, w, h)
        mctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = sweeping ? 1 : colour * fade
        ctx.drawImage(mask, 0, 0, mask.width, mask.height, 0, 0, w, h)
        ctx.globalAlpha = 1
      }
    }
  }, [])

  // Load the photo for sampling.
  useEffect(() => {
    if (!src) {
      photoRef.current = null
      return
    }
    const img = new Image()
    img.onload = () => {
      photoRef.current = img
      draw(0)
    }
    img.src = src
    return () => {
      img.onload = null
      photoRef.current = null
    }
  }, [src, draw])

  // Size the backing store and read the neutral ink.
  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const readInk = () => {
      ink.current = getComputedStyle(wrap).color || 'currentColor'
    }
    const measure = () => {
      const rect = wrap.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      size.current = { w: rect.width, h: rect.height, dpr }
      canvas.width = Math.max(1, Math.round(rect.width * dpr))
      canvas.height = Math.max(1, Math.round(rect.height * dpr))
      readInk()
      draw(0)
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(wrap)
    const theme = new MutationObserver(() => {
      readInk()
      draw(0)
    })
    theme.observe(document.documentElement, { attributes: true })
    let seen: IntersectionObserver | undefined
    if (typeof IntersectionObserver !== 'undefined') {
      seen = new IntersectionObserver(([entry]) => {
        visible.current = entry?.isIntersecting ?? true
      })
      seen.observe(wrap)
    }
    return () => {
      resize.disconnect()
      theme.disconnect()
      seen?.disconnect()
    }
  }, [draw])

  // Still frames: draw whenever an input changes.
  useEffect(() => {
    draw(0)
  }, [progress, mode, band, reduced, pitch, draw])

  // The wave loop runs only while this image generates, on screen, and motion is allowed.
  useEffect(() => {
    if (mode !== 'loading' || reduced) return
    let raf = 0
    const tick = (time: number) => {
      if (visible.current && !document.hidden) draw(time)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [mode, reduced, draw])

  return (
    <div ref={wrapRef} className={styles.field}>
      {src && <img ref={softRef} className={styles.soft} src={src} alt="" draggable={false} />}
      {src && <img ref={sharpRef} className={styles.sharp} src={src} alt="" draggable={false} />}
      <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
    </div>
  )
}
