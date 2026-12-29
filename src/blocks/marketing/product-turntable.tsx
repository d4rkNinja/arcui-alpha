'use client'
import { animate, useInView, useMotionValue, useMotionValueEvent, type AnimationPlaybackControls } from 'motion/react'
import { MoveHorizontal, ShoppingBag } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { ToggleGroup } from '../../components/inputs/toggle-group/toggle-group'
import { InlineCounter } from '../../components/kit/kit'
import { iconSize, duration, easing, spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { finishTones, speakerView, type Prism } from './product-turntable-art'
import styles from './product-turntable.module.css'

export interface TurntableMaterial {
  /** Stable id passed to the callbacks. */
  id: string
  /** Label shown in the finish choice. */
  name: string
  /** Describes the object in this finish for assistive tech. */
  alt: string
}

export interface TurntableProduct {
  /** Product name. */
  name: string
  /** Price as formatted text. */
  price: string
  /** A short line about the product. */
  description: string
  /** Up to three short specs shown side by side. */
  specs?: { label: string; value: string }[]
}

const defaultProduct: TurntableProduct = {
  name: 'Aster One',
  price: '$349',
  description: 'A compact table speaker with a two way driver set and a single dial on top.',
  specs: [
    { label: 'Output', value: '90 W' },
    { label: 'Height', value: '24 cm' },
    { label: 'Weight', value: '3.8 kg' },
  ],
}

const defaultMaterials: TurntableMaterial[] = [
  { id: 'chalk', name: 'Chalk', alt: 'Aster One speaker in chalk white' },
  { id: 'graphite', name: 'Graphite', alt: 'Aster One speaker in dark graphite' },
  { id: 'sage', name: 'Sage', alt: 'Aster One speaker in sage green' },
]

/** One view every 7.5 degrees, like a 48 frame turntable. */
const STEP = 7.5
const HOME = -24
const norm = (deg: number) => ((deg % 360) + 360) % 360
const sideName = (deg: number) => {
  const n = norm(deg)
  if (n < 45 || n >= 315) return 'front'
  if (n < 135) return 'right side'
  if (n < 225) return 'back'
  return 'left side'
}

export interface ProductTurntableProps {
  /** Name, price, copy and specs. */
  product?: TurntableProduct
  /** Finishes offered under the specs. */
  materials?: TurntableMaterial[]
  /** Controlled finish id. */
  material?: string
  /** Starting finish when uncontrolled. */
  defaultMaterial?: string
  /** Called when a finish is picked. */
  onMaterialChange?: (id: string) => void
  /** Plays one slow turn the first time the product scrolls into view. */
  intro?: boolean
  /** Called with the finish id when Add to bag is pressed. */
  onAddToBag?: (id: string) => void
  /** Extra class on the outer wrapper. */
  className?: string
}

function mix(light: number) {
  return `color-mix(in oklab, var(--hi) ${light}%, var(--lo))`
}

function Wall({ id, shape, top }: { id: string; shape: Prism; top: number }) {
  return (
    <>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={shape.left} x2={shape.right} y1="0" y2="0">
        {shape.stops.map((stop, i) => <stop key={i} offset={stop.at.toFixed(3)} className={styles.stop} style={{ stopColor: mix(stop.light) }} />)}
      </linearGradient>
      <path d={shape.wall} fill={`url(#${id})`} />
      <path d={shape.top} className={styles.tone} style={{ fill: mix(top) }} />
    </>
  )
}

function Speaker({ deg, id }: { deg: number; id: string }) {
  const view = useMemo(() => speakerView(deg), [deg])
  const fade = (facing: number) => Math.max(0, Math.min(1, (facing - 0.08) / 0.3))
  return (
    <svg className={styles.art} viewBox="-120 -224 240 252" aria-hidden="true" focusable="false">
      <ellipse className={styles.shadow} cx="0" cy="6" rx="96" ry="17" />
      <Wall id={`${id}-base`} shape={view.base} top={46} />
      <g className={styles.holes}>{view.holes.map((h, i) => <circle key={i} cx={h.x} cy={h.y} r={h.r} />)}</g>
      <Wall id={`${id}-body`} shape={view.body} top={84} />
      {view.front.facing > 0.08 && (
        <g opacity={fade(view.front.facing)}>
          <path d={view.front.baffle} className={styles.baffle} />
          <path d={view.front.woofer} className={styles.surround} />
          <path d={view.front.cone} className={styles.cone} />
          <path d={view.front.cap} className={styles.cap} />
          <path d={view.front.tweeter} className={styles.surround} />
          <path d={view.front.dome} className={styles.cap} />
        </g>
      )}
      {view.back.facing > 0.08 && (
        <g opacity={fade(view.back.facing)}>
          <path d={view.back.port} className={styles.surround} />
          <path d={view.back.plate} className={styles.baffle} />
          {view.back.posts.map((d, i) => <path key={i} d={d} className={styles.cap} />)}
        </g>
      )}
      <path d={view.dial.side} className={styles.tone} style={{ fill: mix(34) }} />
      <path d={view.dial.top} className={styles.tone} style={{ fill: mix(70) }} />
      <path d={view.dial.mark} className={styles.mark} />
    </svg>
  )
}

/** A product card with a speaker that turns: drag, swipe or use the arrow keys, pick a finish at the same angle and add it to the bag. */
export function ProductTurntable({
  product = defaultProduct,
  materials = defaultMaterials,
  material,
  defaultMaterial,
  onMaterialChange,
  intro = true,
  onAddToBag,
  className,
}: ProductTurntableProps) {
  const reduced = useReducedMotion()
  const id = useId().replace(/:/g, '')
  const later = useTimeout()
  const [inner, setInner] = useState(defaultMaterial ?? materials[0]?.id ?? '')
  const current = material ?? inner
  const active = materials.find((m) => m.id === current) ?? materials[0]
  const [bag, setBag] = useState(0)
  const [added, setAdded] = useState(false)
  const [touched, setTouched] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [deg, setDeg] = useState(norm(HOME))
  const angle = useMotionValue(HOME)
  const stage = useRef<HTMLDivElement>(null)
  const run = useRef<AnimationPlaybackControls | null>(null)
  const drag = useRef<{ x: number; t: number; v: number } | null>(null)
  const touchedRef = useRef(false)
  const played = useRef(false)
  const seen = useInView(stage, { once: true, amount: 0.6 })

  useMotionValueEvent(angle, 'change', (v) => setDeg(Math.round(norm(v) * 2) / 2))

  const stop = useCallback(() => {
    run.current?.stop()
    run.current = null
  }, [])
  useEffect(() => stop, [stop])

  const touch = useCallback(() => {
    touchedRef.current = true
    setTouched(true)
    stop()
  }, [stop])

  useEffect(() => {
    if (!intro || !seen || played.current || reduced || touchedRef.current) return
    played.current = true
    run.current = animate(angle, HOME + 360, { duration: duration.ambient * 1.5, ease: easing.inOut })
  }, [intro, seen, reduced, angle])

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    touch()
    setDragging(true)
    drag.current = { x: e.clientX, t: e.timeStamp, v: 0 }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const width = stage.current?.clientWidth || 320
    const change = ((e.clientX - d.x) * 220) / width
    angle.set(angle.get() + change)
    const dt = Math.max(1, e.timeStamp - d.t)
    drag.current = { x: e.clientX, t: e.timeStamp, v: d.v * 0.5 + (change / dt) * 500 }
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    setDragging(false)
    if (!d) return
    const now = angle.get()
    if (reduced) {
      angle.set(Math.round(now / STEP) * STEP)
      return
    }
    // Carry the release velocity into a spring that lands on the nearest view.
    const reach = Math.max(-240, Math.min(240, d.v * 0.2))
    run.current = animate(angle, Math.round((now + reach) / STEP) * STEP, { ...spring.smooth, velocity: d.v })
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const now = angle.get()
    let next: number | null = null
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = now + STEP
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = now - STEP
    else if (e.key === 'PageUp') next = now + 90
    else if (e.key === 'PageDown') next = now - 90
    else if (e.key === 'Home') next = Math.round(now / 360) * 360
    else if (e.key === 'End') next = Math.round(now / 360) * 360 + 180
    if (next === null) return
    e.preventDefault()
    touch()
    angle.set(Math.round(next / STEP) * STEP)
  }

  const pick = (next: string) => {
    if (material === undefined) setInner(next)
    onMaterialChange?.(next)
  }
  const add = () => {
    setBag((n) => n + 1)
    setAdded(true)
    later(() => setAdded(false), 1800)
    onAddToBag?.(current)
  }
  const specs = (product.specs ?? []).slice(0, 3)
  const side = sideName(deg)
  const whole = Math.round(deg) % 360

  return (
    <div className={cx(styles.wrap, className)} data-house="">
      <article className={styles.card} style={finishTones(current) as CSSProperties}>
        <div
          ref={stage}
          className={styles.stage}
          data-dragging={dragging || undefined}
          role="slider"
          tabIndex={0}
          aria-label={`Turn ${product.name}`}
          aria-description="Drag, swipe or use the arrow keys to turn the product"
          aria-valuemin={0}
          aria-valuemax={359}
          aria-valuenow={whole}
          aria-valuetext={`${whole} degrees, ${side}`}
          onKeyDown={onKey}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <Speaker deg={deg} id={id} />
          <span className={styles.srOnly}>{active?.alt}</span>
          <p className={styles.hint} aria-hidden="true">
            <MoveHorizontal size={iconSize.sm} />
            {touched ? <span>{side.charAt(0).toUpperCase() + side.slice(1)}, {whole}°</span> : <span>Drag to turn</span>}
          </p>
        </div>

        <div className={styles.info}>
          <header className={styles.head}>
            <h3 className={styles.name}>{product.name}</h3>
            <span className={styles.price}>{product.price}</span>
          </header>
          <p className={styles.copy}>{product.description}</p>

          {specs.length > 0 && (
            <dl className={styles.specs}>
              {specs.map((spec) => (
                <div key={spec.label}>
                  <dt>{spec.label}</dt>
                  <dd>{spec.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <ToggleGroup label="Finish" value={current} onValueChange={pick} className={styles.finishes}>
            {materials.map((m) => (
              <ToggleGroup.Item key={m.id} value={m.id}>
                <span className={styles.option}>
                  <span className={styles.swatch} style={finishTones(m.id) as CSSProperties} aria-hidden="true" />
                  {m.name}
                </span>
              </ToggleGroup.Item>
            ))}
          </ToggleGroup>

          <Button type="button" size="lg" className={styles.add} status={added ? 'success' : undefined} successLabel="Added to bag" onClick={add}>
            <ShoppingBag size={iconSize.md} aria-hidden="true" /> Add to bag
          </Button>
          <p className={styles.bag} role="status">
            {bag > 0 ? <><InlineCounter value={bag} label="In your bag:" /> in your bag. Sample shop, nothing is ordered.</> : 'Sample shop, nothing is ordered.'}
          </p>
        </div>
      </article>
    </div>
  )
}
