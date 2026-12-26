'use client'
import { animate, motion, useInView, useMotionValue, useMotionValueEvent, type AnimationPlaybackControls } from 'motion/react'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import styles from './product-turntable.module.css'

export interface TurntableMaterial {
  /** Stable id passed to the callbacks. */
  id: string
  /** Label shown in the finish picker. */
  name: string
  /** Describes the object in this finish for assistive tech. */
  alt: string
}

export interface TurntableProduct {
  /** Product name. */
  name: string
  /** Price as formatted text. */
  price: string
  /** One line of copy under the name. */
  description: string
  /** Up to three short specs shown in a row. */
  specs?: { label: string; value: string }[]
}

const defaultProduct: TurntableProduct = {
  name: 'Halden One',
  price: '$690',
  description: 'Hand-blown glass speaker with a machined aluminium base.',
  specs: [
    { label: 'Output', value: '120 W' },
    { label: 'Height', value: '32 cm' },
    { label: 'Weight', value: '4.2 kg' },
  ],
}

const defaultMaterials: TurntableMaterial[] = [
  { id: 'frosted', name: 'Frosted', alt: 'Halden One in frosted glass' },
  { id: 'clear', name: 'Clear', alt: 'Halden One in clear glass' },
  { id: 'smoked', name: 'Smoked', alt: 'Halden One in smoked glass' },
]

/** One view every 7.5 degrees, like a 48 frame turntable. */
const STEP = 7.5
const norm = (deg: number) => ((deg % 360) + 360) % 360
const sideName = (deg: number) => {
  const n = norm(deg)
  if (n < 45 || n >= 315) return 'front'
  if (n < 135) return 'right side'
  if (n < 225) return 'back'
  return 'left side'
}
const label = (deg: number) => {
  const s = sideName(deg)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export interface ProductTurntableProps {
  /** Name, price, copy and specs. */
  product?: TurntableProduct
  /** Finishes offered in the picker. */
  materials?: TurntableMaterial[]
  /** Controlled finish id. */
  material?: string
  /** Starting finish when uncontrolled. */
  defaultMaterial?: string
  /** Called when a finish is picked. */
  onMaterialChange?: (id: string) => void
  /** Plays one slow turn the first time the card scrolls into view. */
  intro?: boolean
  /** Called with the finish id when Add to bag is pressed. */
  onAddToBag?: (id: string) => void
  /** Extra class on the outer wrapper. */
  className?: string
}

/** A box built from four vertical faces so it can turn in CSS 3D. */
function Block({ part, w, d, h, children }: { part: string; w: number; d: number; h: number; children?: ReactNode }) {
  const size = { '--w': `${w}px`, '--d': `${d}px`, '--h': `${h}px` } as CSSProperties
  return (
    <div className={cx(styles.block, styles[part])} style={size} aria-hidden="true">
      <span className={cx(styles.face, styles.front)}>{children}</span>
      <span className={cx(styles.face, styles.back)} />
      <span className={cx(styles.face, styles.side, styles.right)} />
      <span className={cx(styles.face, styles.side, styles.left)} />
    </div>
  )
}

/** A cylinder built from vertical slats around the Y axis. */
function Cylinder({ part, r, h, bottom, n = 28 }: { part: string; r: number; h: number; bottom: number; n?: number }) {
  const sw = (2 * Math.PI * r) / n + 1
  const frame = { '--h': `${h}px`, '--b': `${bottom}px` } as CSSProperties
  return (
    <div className={cx(styles.cyl, styles[part])} style={frame} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const a = (i * 2 * Math.PI) / n
        const slat = {
          '--a': `${((i * 360) / n).toFixed(2)}deg`,
          '--r': `${r}px`,
          '--sw': `${sw.toFixed(2)}px`,
          '--shade': (0.5 + 0.5 * Math.cos(a - 0.6)).toFixed(2),
        } as CSSProperties
        return <span key={i} className={styles.slat} style={slat} />
      })}
    </div>
  )
}

/** Drag, swipe or use the arrow keys to turn a glass speaker drawn in CSS 3D, then pick a finish at the same angle. */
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
  const group = useId()
  const [inner, setInner] = useState(defaultMaterial ?? materials[0]?.id ?? '')
  const current = material ?? inner
  const active = materials.find((m) => m.id === current) ?? materials[0]
  const [added, setAdded] = useState<string[]>([])
  const [touched, setTouched] = useState(false)
  const [deg, setDeg] = useState(0)
  const [byKey, setByKey] = useState(false)
  const angle = useMotionValue(0)
  const stage = useRef<HTMLDivElement>(null)
  const run = useRef<AnimationPlaybackControls | null>(null)
  const drag = useRef<{ x: number; t: number; v: number } | null>(null)
  const touchedRef = useRef(false)
  const played = useRef(false)
  const seen = useInView(stage, { once: true, amount: 0.6 })

  useMotionValueEvent(angle, 'change', (v) => setDeg(Math.round(norm(v))))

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
    run.current = animate(angle, angle.get() + 360, { duration: duration.ambient * 1.5, ease: easing.inOut })
  }, [intro, seen, reduced, angle])

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    touch()
    drag.current = { x: e.clientX, t: e.timeStamp, v: 0 }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const width = stage.current?.clientWidth || 320
    const dx = e.clientX - d.x
    const change = (dx * 180) / width
    angle.set(angle.get() + change)
    const dt = Math.max(1, e.timeStamp - d.t)
    d.v = d.v * 0.6 + (change / dt) * 0.4
    drag.current = { x: e.clientX, t: e.timeStamp, v: d.v }
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    const now = angle.get()
    if (reduced) {
      angle.set(Math.round(now / STEP) * STEP)
      return
    }
    // Image sequence physics: coast on exponential friction (about 340ms), then settle on the nearest view.
    const reach = Math.max(-240, Math.min(240, d.v * 170))
    const target = Math.round((now + reach) / STEP) * STEP
    run.current = animate(angle, target, { duration: duration.considered * 1.2, ease: easing.standard })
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

  const pick = (id: string) => {
    if (material === undefined) setInner(id)
    onMaterialChange?.(id)
  }
  const specs = (product.specs ?? []).slice(0, 3)
  const isAdded = added.includes(current)
  const glide = reduced || byKey ? { duration: 0 } : transitions.morph

  return (
    <div className={cx(styles.wrap, className)}>
      <article className={styles.card} data-finish={current}>
        <div
          ref={stage}
          className={styles.stage}
          role="slider"
          tabIndex={0}
          aria-label={product.name}
          aria-description="Drag, swipe or use the arrow keys to turn the product"
          aria-valuemin={0}
          aria-valuemax={359}
          aria-valuenow={deg}
          aria-valuetext={`${deg} degrees, ${sideName(deg)}`}
          onKeyDown={onKey}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <span className={styles.shadow} aria-hidden="true" />
          <div className={styles.scene} role="img" aria-label={active?.alt}>
            <motion.div className={styles.turn} style={{ rotateY: angle }}>
              <Cylinder part="base" r={78} h={26} bottom={0} n={36} />
              <Cylinder part="rim" r={74} h={6} bottom={26} n={36} />
              <Block part="body" w={80} d={34} h={122}>
                <i className={styles.tweeter} />
                <i className={styles.woofer} />
              </Block>
              <Cylinder part="glass" r={64} h={170} bottom={30} />
              <Cylinder part="glass" r={58} h={8} bottom={200} />
              <Cylinder part="glass" r={46} h={7} bottom={208} />
              <Cylinder part="glass" r={30} h={6} bottom={215} n={20} />
              <Cylinder part="cap" r={11} h={14} bottom={219} n={16} />
            </motion.div>
          </div>
          <div className={styles.hintCell} aria-hidden="true">
            <motion.span className={styles.hint} animate={{ opacity: touched ? 0 : 1 }} transition={reduced ? { duration: 0 } : transitions.enter}>
              <ChevronLeft size={12} />
              <ChevronRight size={12} />
              Drag to turn
            </motion.span>
            <motion.span className={styles.hint} initial={false} animate={{ opacity: touched ? 1 : 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>
              {label(deg)}, {deg}°
            </motion.span>
          </div>
        </div>

        <div className={styles.info}>
          <div className={styles.head}>
            <h3 className={styles.name}>{product.name}</h3>
            <span className={styles.price}>{product.price}</span>
          </div>
          <p className={styles.copy}>{product.description}</p>
        </div>

        {specs.length > 0 && (
          <dl className={styles.specs}>
            {specs.map((s) => (
              <div key={s.label}>
                <dt>{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className={styles.picker} role="radiogroup" aria-label="Finish">
          {materials.map((m) => {
            const on = m.id === current
            return (
              <label key={m.id} className={styles.option} data-on={on || undefined} data-finish={m.id}>
                <input
                  className={styles.radio}
                  type="radio"
                  name={group}
                  value={m.id}
                  checked={on}
                  onKeyDown={() => setByKey(true)}
                  onPointerDown={() => setByKey(false)}
                  onChange={() => pick(m.id)}
                />
                {on && <motion.span layoutId={`${group}-glide`} className={styles.glide} transition={glide} />}
                <span className={styles.swatch} aria-hidden="true" />
                <span className={styles.optionName}>{m.name}</span>
              </label>
            )
          })}
        </div>

        <Button
          size="lg"
          className={styles.add}
          onClick={() => {
            setAdded((a) => (a.includes(current) ? a : [...a, current]))
            onAddToBag?.(current)
          }}
        >
          {isAdded ? (
            <>
              <Check size={16} aria-hidden="true" /> Added to bag
            </>
          ) : (
            'Add to bag'
          )}
        </Button>
        <span className={styles.sr} role="status">
          {isAdded ? `${product.name}, ${active?.name}, added to bag (demo)` : ''}
        </span>
      </article>
    </div>
  )
}
