'use client'
import { motion } from 'motion/react'
import { Eye, EyeOff } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, staticColor } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx, seeded } from '../../../utilities/cx'
import { POOL_PHOTO } from './spoiler-art'
import styles from './spoiler.module.css'

/* ---------- dust engine: one canvas and one loop per scope ---------- */

const WAVE = 900
const SOFT = 40
const SETTLED = -1e9
const GRAIN_W = 3.2
const GRAIN_H = 1.2

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

interface Entry {
  id: string
  seed: number
  el: HTMLElement
  veil: HTMLElement | null
  media: boolean
  revealed: boolean
  t0: number
  ox: number
  oy: number
  rects: Rect[]
  gx: Float32Array
  gy: Float32Array
  gp: Float32Array
  gr: Float32Array
  gj: Float32Array
  gb: Uint8Array
  color: string
  maxR: number
  mask: string
}

interface Scope {
  register: (entry: Entry) => void
  unregister: (id: string) => void
  toggle: (id: string, revealed: boolean, client: { x: number; y: number } | null) => void
  announce: (message: string) => void
}

const ScopeContext = createContext<Scope | null>(null)

export interface SpoilerDustProps {
  /** Your own content with Spoiler elements anywhere inside it. Leave it out to render the sample pool log. */
  children?: ReactNode
  /** Multiplies how many dust grains cover each spoiler, from about 0.4 to 1.6. */
  density?: number
  /** Multiplies how fast the dust drifts and twinkles. */
  speed?: number
  /** Freezes the drift and twinkle. Reveals, hides and the pointer still move the dust. */
  paused?: boolean
  /** Color of the marker beside uncovered cells in the sample pool log. Defaults to the accent. */
  accent?: string
  /** Extra class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

/** A scope for spoilers: everything marked with Spoiler inside it sits under shimmering dust that parts around the pointer and blows away on a tap. */
export function SpoilerDust({ children, density = 1, speed = 1, paused = false, accent, className, style }: SpoilerDustProps) {
  const reduced = useReducedMotion()
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const entries = useRef(new Map<string, Entry>())
  const raf = useRef(0)
  const visible = useRef(true)
  const pointer = useRef({ x: -1e4, y: -1e4, vx: 0, vy: 0, at: -1e9 })
  const size = useRef({ w: 0, h: 0, dpr: 1 })
  const seedCounter = useRef(1)
  const queue = useRef<string[]>([])
  const [message, setMessage] = useState('')
  const settings = useRef({ density, speed, paused, reduced })
  useEffect(() => {
    settings.current = { density, speed, paused, reduced }
  })

  const layoutEntry = useCallback((e: Entry, base: DOMRect) => {
    const raw = e.media ? [e.el.getBoundingClientRect()] : Array.from(e.el.getClientRects())
    const rects = raw.filter((r) => r.width > 1 && r.height > 1).map((r) => ({ x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height }))
    e.rects = rects.slice(0, 255)
    const perPx = (e.media ? 0.012 : 0.07) * clamp(settings.current.density, 0.4, 1.6)
    const total = Math.min(1400, Math.round(rects.reduce((n, r) => n + r.w * r.h, 0) * perPx))
    const area = rects.reduce((n, r) => n + r.w * r.h, 0) || 1
    const gx = new Float32Array(total)
    const gy = new Float32Array(total)
    const gp = new Float32Array(total)
    const gr = new Float32Array(total)
    const gj = new Float32Array(total)
    const gb = new Uint8Array(total)
    const rand = seeded(e.seed * 7919)
    let k = 0
    e.rects.forEach((r, ri) => {
      const count = Math.round((r.w * r.h) / area * total)
      for (let i = 0; i < count && k < total; i += 1, k += 1) {
        gx[k] = r.x + rand() * Math.max(r.w - GRAIN_W, 0)
        gy[k] = r.y + rand() * Math.max(r.h - GRAIN_H, 0)
        gp[k] = rand() * Math.PI * 2
        gr[k] = 0.8 + rand() * 1.6
        gj[k] = rand() * 0.12
        gb[k] = ri
      }
    })
    e.gx = gx.subarray(0, k)
    e.gy = gy.subarray(0, k)
    e.gp = gp
    e.gr = gr
    e.gj = gj
    e.gb = gb
    e.color = e.media ? staticColor.white : getComputedStyle(e.el).color
    const cx0 = e.ox
    const cy0 = e.oy
    e.maxR = e.rects.reduce((m, r) => Math.max(m, Math.hypot(Math.max(Math.abs(cx0 - r.x), Math.abs(cx0 - r.x - r.w)), Math.max(Math.abs(cy0 - r.y), Math.abs(cy0 - r.y - r.h)))), 0) + SOFT
  }, [])

  const layoutAll = useCallback(() => {
    const node = root.current
    const cv = canvas.current
    if (!node || !cv) return
    const rect = node.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (size.current.w !== rect.width || size.current.h !== rect.height || size.current.dpr !== dpr) {
      size.current = { w: rect.width, h: rect.height, dpr }
      cv.width = Math.round(rect.width * dpr)
      cv.height = Math.round(rect.height * dpr)
    }
    entries.current.forEach((e) => layoutEntry(e, rect))
  }, [layoutEntry])

  const draw = useCallback((now: number): boolean => {
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return false
    const { speed: spd, paused: hold, reduced: calm } = settings.current
    const { dpr, w, h } = size.current
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const tt = (now / 1000) * spd
    const ptr = pointer.current
    const pointerLive = now - ptr.at < 900
    const still = hold || calm
    let busy = false
    entries.current.forEach((e) => {
      const age = (now - e.t0) / 1000
      const moving = e.t0 > SETTLED / 2 && age < e.maxR / WAVE + 1.2
      if (moving) busy = true
      if (!e.revealed && !still) busy = true
      ctx.fillStyle = e.color
      const n = e.gx.length
      for (let i = 0; i < n; i += 1) {
        const r = e.rects[e.gb[i]]
        if (!r) continue
        let x = e.gx[i]
        let y = e.gy[i]
        if (!still) {
          x += Math.sin(tt * e.gr[i] + e.gp[i]) * 3.5
          y += Math.cos(tt * e.gr[i] * 0.8 + e.gp[i]) * 1
        }
        x = clamp(x, r.x, r.x + r.w - GRAIN_W)
        y = clamp(y, r.y, r.y + r.h - GRAIN_H)
        const dist = Math.hypot(x - e.ox, y - e.oy) || 1
        const s = (now - e.t0) / 1000 - dist / WAVE - e.gj[i]
        let alpha = 1
        if (e.revealed) {
          if (s > 0) {
            alpha = 1 - s / 0.55
            if (alpha <= 0) continue
            const k = 1 - Math.exp(-s * 4)
            x += ((x - e.ox) / dist) * k * 46
            y += ((y - e.oy) / dist) * k * 46
          }
        } else if (s <= 0) {
          continue
        } else {
          const k = Math.min(1, s / 0.3)
          alpha = k
          x -= ((x - e.ox) / dist) * (1 - k) * 6
          y -= ((y - e.oy) / dist) * (1 - k) * 6
        }
        const twinkle = still ? 0.8 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(tt * e.gr[i] * 1.7 + e.gp[i] * 2))
        if (pointerLive && !calm) {
          const dx = x - ptr.x
          const dy = y - ptr.y
          const d = Math.hypot(dx, dy)
          if (d < 44 && d > 0.01) {
            const f = (1 - d / 44) ** 2
            x += (dx / d) * f * 16 + ptr.vx * f * 0.05
            y += (dy / d) * f * 16 + ptr.vy * f * 0.05
          }
        }
        ctx.globalAlpha = Math.round(alpha * twinkle * 7) / 7
        ctx.fillRect(x, y, GRAIN_W, GRAIN_H)
      }
      ctx.globalAlpha = 1
      if (e.veil) {
        const rect = e.rects[0]
        let mask = 'none'
        let hidden = false
        if (rect) {
          const px = e.ox - rect.x
          const py = e.oy - rect.y
          if (e.t0 < SETTLED / 2) hidden = e.revealed
          else if (e.revealed) {
            const r = age * WAVE
            if (r - SOFT >= e.maxR) hidden = true
            else mask = `radial-gradient(circle at ${px.toFixed(0)}px ${py.toFixed(0)}px, transparent ${Math.max(r - SOFT, 0).toFixed(0)}px, black ${Math.max(r, 1).toFixed(0)}px)`
          } else {
            const r = age * WAVE
            if (r - SOFT < e.maxR) mask = `radial-gradient(circle at ${px.toFixed(0)}px ${py.toFixed(0)}px, black ${Math.max(r - SOFT, 0).toFixed(0)}px, transparent ${Math.max(r, 1).toFixed(0)}px)`
          }
        }
        const key = `${hidden}|${mask}`
        if (key !== e.mask) {
          e.mask = key
          e.veil.style.visibility = hidden ? 'hidden' : 'visible'
          e.veil.style.setProperty('mask-image', mask)
          e.veil.style.setProperty('-webkit-mask-image', mask)
        }
      }
    })
    return busy || pointerLive
  }, [])

  const wake = useCallback(() => {
    if (raf.current) return
    const frame = (now: number) => {
      raf.current = 0
      const go = draw(now)
      if (go && visible.current && !document.hidden) raf.current = requestAnimationFrame(frame)
    }
    raf.current = requestAnimationFrame(frame)
  }, [draw])

  const flush = useCallback(() => {
    const items = queue.current.splice(0)
    if (items.length) setMessage(items.join('. '))
  }, [])

  const scope = useMemo<Scope>(
    () => ({
      register: (entry) => {
        entry.seed = seedCounter.current
        seedCounter.current += 1
        entries.current.set(entry.id, entry)
        layoutAll()
        wake()
      },
      unregister: (id) => {
        entries.current.delete(id)
        wake()
      },
      toggle: (id, revealed, client) => {
        const e = entries.current.get(id)
        const node = root.current
        if (!e || !node) return
        layoutAll()
        const base = node.getBoundingClientRect()
        const box = e.el.getBoundingClientRect()
        e.ox = (client ? client.x : box.left + box.width / 2) - base.left
        e.oy = (client ? client.y : box.top + box.height / 2) - base.top
        e.revealed = revealed
        e.t0 = settings.current.reduced ? SETTLED : performance.now()
        e.mask = ''
        layoutAll()
        wake()
      },
      announce: (message) => {
        if (queue.current.length === 0) queueMicrotask(flush)
        queue.current.push(message)
      },
    }),
    [layoutAll, wake, flush],
  )

  useLayoutEffect(() => {
    const node = root.current
    if (!node) return
    layoutAll()
    wake()
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        layoutAll()
        wake()
      })
    })
    observer.observe(node)
    entries.current.forEach((e) => observer.observe(e.el))
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting
      if (entry.isIntersecting) wake()
    })
    io?.observe(node)
    const onVisibility = () => wake()
    document.addEventListener('visibilitychange', onVisibility)
    void document.fonts?.ready.then(() => {
      layoutAll()
      wake()
    })
    return () => {
      observer.disconnect()
      io?.disconnect()
      cancelAnimationFrame(frame)
      cancelAnimationFrame(raf.current)
      raf.current = 0
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [layoutAll, wake])

  useEffect(() => {
    layoutAll()
    wake()
  }, [density, speed, paused, reduced, layoutAll, wake])

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch' || !root.current) return
    const rect = root.current.getBoundingClientRect()
    const p = pointer.current
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    p.vx = x - (p.x < -1000 ? x : p.x)
    p.vy = y - (p.y < -1000 ? y : p.y)
    p.x = x
    p.y = y
    p.at = performance.now()
    wake()
  }
  const onPointerLeave = () => {
    pointer.current = { x: -1e4, y: -1e4, vx: 0, vy: 0, at: -1e9 }
    wake()
  }

  return (
    <ScopeContext.Provider value={scope}>
      <div
        ref={root}
        data-house=""
        className={cx(styles.scope, className)}
        style={{ ...(accent ? ({ '--spoiler-accent': accent } as CSSProperties) : null), ...style }}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
      >
        {children ?? <PoolLog />}
        <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
        <span className={styles.srOnly} role="status" aria-live="polite">{message}</span>
      </div>
    </ScopeContext.Provider>
  )
}

/* ---------- spoiler ---------- */

export interface SpoilerProps {
  /** The hidden content: a few words inline, or a block such as an image when media is set. */
  children?: ReactNode
  /** Controlled revealed state. Changing it from outside plays the reveal or hide from the center of the spoiler. */
  revealed?: boolean
  /** Initial state when uncontrolled. */
  defaultRevealed?: boolean
  /** Called with the new state when someone taps, clicks, or presses Enter or Space on the spoiler. */
  onRevealedChange?: (revealed: boolean) => void
  /** Covers a block, such as an image, with a frosted veil under the dust instead of hiding words. */
  media?: boolean
  /** What is hidden, used as "Reveal <label>" for the accessible name and in announcements. */
  label?: string
  /** Extra class on the spoiler element. */
  className?: string
  /** Inline styles on the spoiler element. */
  style?: CSSProperties
}

/** A hidden run of text, or with media a hidden block such as a photo, under drifting dust. Must sit inside SpoilerDust, otherwise it makes its own scope. */
export function Spoiler(props: SpoilerProps) {
  const scope = useContext(ScopeContext)
  const { children = 'The violet sea slug sits under the north ledge.' } = props
  if (!scope) {
    return (
      <SpoilerDust>
        <p className={styles.standalone}>
          <SpoilerInner {...props}>{children}</SpoilerInner>
        </p>
      </SpoilerDust>
    )
  }
  return <SpoilerInner {...props}>{children}</SpoilerInner>
}

function SpoilerInner({ children, revealed, defaultRevealed = false, onRevealedChange, media = false, label = 'spoiler', className, style }: SpoilerProps) {
  const scope = useContext(ScopeContext)
  const reduced = useReducedMotion()
  const id = useId()
  const [inner, setInner] = useState(defaultRevealed)
  const shown = revealed ?? inner
  const el = useRef<HTMLSpanElement>(null)
  const veil = useRef<HTMLSpanElement>(null)
  const origin = useRef<{ x: number; y: number } | null>(null)
  const delay = useRef(0)
  const first = useRef(true)
  const initial = useRef(shown)

  useLayoutEffect(() => {
    const node = el.current
    if (!scope || !node) return
    const entry: Entry = {
      id,
      seed: 0,
      el: node,
      veil: veil.current,
      media,
      revealed: initial.current,
      t0: SETTLED,
      ox: 0,
      oy: 0,
      rects: [],
      gx: new Float32Array(0),
      gy: new Float32Array(0),
      gp: new Float32Array(0),
      gr: new Float32Array(0),
      gj: new Float32Array(0),
      gb: new Uint8Array(0),
      color: staticColor.white,
      maxR: 0,
      mask: '',
    }
    scope.register(entry)
    return () => scope.unregister(id)
  }, [scope, id, media])

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    scope?.toggle(id, shown, origin.current)
    scope?.announce(`${label.charAt(0).toUpperCase()}${label.slice(1)} ${shown ? 'revealed' : 'hidden'}`)
    origin.current = null
  }, [shown, scope, id, label])

  const flip = (client: { x: number; y: number } | null) => {
    const next = !shown
    origin.current = client
    const box = el.current?.getBoundingClientRect()
    const from = client ?? (box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : { x: 0, y: 0 })
    delay.current = box ? Math.min(Math.hypot(from.x - (box.left + box.width / 2), from.y - (box.top + box.height / 2)) / 900, 0.35) : 0
    if (revealed === undefined) setInner(next)
    onRevealedChange?.(next)
  }
  const onClick = (event: MouseEvent<HTMLSpanElement>) => flip(event.detail === 0 ? null : { x: event.clientX, y: event.clientY })
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      flip(null)
    }
  }

  return (
    <span
      ref={el}
      role="button"
      tabIndex={0}
      aria-pressed={shown}
      aria-label={shown ? undefined : `Reveal ${label}`}
      className={cx(styles.spoiler, media && styles.media, className)}
      data-hidden={!shown || undefined}
      style={style}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      {media ? (
        <>
          <span className={styles.block} aria-hidden={!shown}>{children}</span>
          <span ref={veil} className={styles.veil} aria-hidden="true" />
        </>
      ) : (
        <motion.span
          className={styles.content}
          aria-hidden={!shown}
          initial={false}
          animate={{ opacity: shown ? 1 : 0 }}
          transition={reduced ? transitions.instant : { ...transitions.enter, delay: shown ? delay.current : 0 }}
        >
          {children}
        </motion.span>
      )}
    </span>
  )
}

/* ---------- sample drop sheet ---------- */

const KEYS = ['photo', 'peg', 'find', 'window'] as const
type Key = (typeof KEYS)[number]
const CLOSED: { [K in Key]: boolean } = { photo: false, peg: false, find: false, window: false }
const SHORT: { [K in Key]: string } = { photo: 'Pool photo', peg: 'Peg number', find: 'Rarest find', window: 'Viewing window' }

function PoolLog() {
  const [open, setOpen] = useState<{ [K in Key]: boolean }>(CLOSED)
  const count = KEYS.filter((k) => open[k]).length
  const set = (k: Key, v: boolean) => setOpen((o) => ({ ...o, [k]: v }))
  const bind = (k: Key) => ({ revealed: open[k], onRevealedChange: (v: boolean) => set(k, v) })
  return (
    <section className={styles.log} aria-label="Skerry Point pool log">
      <dl className={styles.cells}>
        <div className={styles.cell} data-wide="" data-open={open.photo || undefined}>
          <dt className={styles.term}>Pool 3 at low tide</dt>
          <dd className={styles.detail}>
            <Spoiler media label="pool photo" className={styles.photo} {...bind('photo')}>
              <img className={styles.image} src={POOL_PHOTO} alt="A tide pool at first light with a red starfish, a pink anemone and a violet sea slug on the rock" width={480} height={210} />
            </Spoiler>
          </dd>
        </div>
        <div className={styles.cell} data-open={open.peg || undefined}>
          <dt className={styles.term}>Transect marker</dt>
          <dd className={styles.detail}>
            <Spoiler label="peg number" {...bind('peg')}>Peg 41B</Spoiler>
          </dd>
        </div>
        <div className={styles.cell} data-open={open.find || undefined}>
          <dt className={styles.term}>Rarest find</dt>
          <dd className={styles.detail}>
            <Spoiler label="rarest find" {...bind('find')}>a violet sea slug under the north ledge</Spoiler>
          </dd>
        </div>
        <div className={styles.cell} data-wide="" data-open={open.window || undefined}>
          <dt className={styles.term}>Best viewing window</dt>
          <dd className={styles.detail}>
            <Spoiler label="viewing window" {...bind('window')}>Tuesday, 6:10 am, forty minutes before low tide</Spoiler>
          </dd>
        </div>
      </dl>
      <nav className={styles.rail} aria-label="Pool log controls">
        <h3 className={styles.logTitle}>Skerry Point log</h3>
        <p className={styles.logNote}>Survey 12, sample notes</p>
        <ul className={styles.picks}>
          {KEYS.map((k) => (
            <li key={k}>
              <button type="button" className={styles.pick} aria-pressed={open[k]} onClick={() => set(k, !open[k])}>
                {open[k] ? <Eye size={iconSize.sm} aria-hidden="true" /> : <EyeOff size={iconSize.sm} aria-hidden="true" />}
                {SHORT[k]}
              </button>
            </li>
          ))}
        </ul>
        <p className={styles.count}>{count} of {KEYS.length} uncovered</p>
        <button type="button" className={styles.coverAll} disabled={count === 0} onClick={() => setOpen(CLOSED)}>
          Cover everything
        </button>
      </nav>
    </section>
  )
}

/** Preview of the dust scope with its sample pool log. */
export function SpoilerDemo() {
  return <SpoilerDust />
}
