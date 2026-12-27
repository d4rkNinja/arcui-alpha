'use client'
import { animate, motion, useInView, useMotionValue, useMotionValueEvent, type AnimationPlaybackControls } from 'motion/react'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { finishTones, SHADE_TONES } from './product-turntable-art'
import styles from './product-turntable.module.css'

export interface TurntableMaterial {
  /** Stable id passed to the callbacks. */
  id: string
  /** Label shown in the finish list. */
  name: string
  /** Describes the object in this finish for assistive tech. */
  alt: string
}

export interface TurntableProduct {
  /** Product name. */
  name: string
  /** Price as formatted text. */
  price: string
  /** A short paragraph about the product. */
  description: string
  /** Up to three short specs listed as rows. */
  specs?: { label: string; value: string }[]
}

const defaultProduct: TurntableProduct = {
  name: 'Tarn path lantern',
  price: '$240',
  description: 'A hand-set stone lantern for the walk down to the upper bath. It holds one candle and has four paper-screened windows.',
  specs: [
    { label: 'Height', value: '54 cm' },
    { label: 'Weight', value: '9 kg' },
    { label: 'Candle burn', value: '14 h' },
  ],
}

const defaultMaterials: TurntableMaterial[] = [
  { id: 'basalt', name: 'Basalt', alt: 'Tarn path lantern in dark basalt' },
  { id: 'pumice', name: 'Pumice', alt: 'Tarn path lantern in pale pumice' },
  { id: 'moss', name: 'Mossed stone', alt: 'Tarn path lantern in green mossed stone' },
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
  /** Finishes offered in the list. */
  materials?: TurntableMaterial[]
  /** Controlled finish id. */
  material?: string
  /** Starting finish when uncontrolled. */
  defaultMaterial?: string
  /** Called when a finish is picked. */
  onMaterialChange?: (id: string) => void
  /** Plays one slow turn the first time the lantern scrolls into view. */
  intro?: boolean
  /** Called with the finish id when Add to order is pressed. */
  onAddToBag?: (id: string) => void
  /** Extra class on the outer wrapper. */
  className?: string
}

/** A box built from four vertical faces so it can turn in CSS 3D. Each face carries the same children, such as a window. */
function Block({ part, w, d, h, bottom, children }: { part: string; w: number; d: number; h: number; bottom: number; children?: ReactNode }) {
  const size = { '--w': `${w}px`, '--d': `${d}px`, '--h': `${h}px`, '--bt': `${bottom}px` } as CSSProperties
  return (
    <div className={cx(styles.block, styles[part])} style={size} aria-hidden="true">
      <span className={cx(styles.face, styles.front)}>{children}</span>
      <span className={cx(styles.face, styles.back)}>{children}</span>
      <span className={cx(styles.face, styles.side, styles.right)}>{children}</span>
      <span className={cx(styles.face, styles.side, styles.left)}>{children}</span>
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

/** Drag, swipe or use the arrow keys to turn a stone lantern drawn in CSS 3D, then choose its stone from a list. */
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
    // Coast on exponential friction, then settle on the nearest view.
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
  const labelId = `${group}-finish`
  const panelTones = { ...SHADE_TONES, ...finishTones(current) } as CSSProperties
  const turnStyle = { '--turn': `${(deg / 360) * 100}%` } as CSSProperties

  return (
    <div className={cx(styles.wrap, className)} data-house>
      <article className={styles.panel} style={panelTones}>
        <header className={styles.band}>
          <div className={styles.titleGroup}>
            <h3 className={styles.name}>{product.name}</h3>
            <span className={styles.chip}>Lodge shop sample</span>
          </div>
          <div className={styles.buy}>
            <span className={styles.price}>{product.price}</span>
            <Button
              size="sm"
              className={styles.add}
              onClick={() => {
                setAdded((a) => (a.includes(current) ? a : [...a, current]))
                onAddToBag?.(current)
              }}
            >
              {isAdded ? (
                <>
                  <Check size={iconSize.sm} aria-hidden="true" /> Added to order
                </>
              ) : (
                'Add to order'
              )}
            </Button>
          </div>
        </header>

        <div className={styles.body}>
          <div
            ref={stage}
            className={styles.stage}
            role="slider"
            tabIndex={0}
            aria-label={product.name}
            aria-description="Drag, swipe or use the arrow keys to walk around the lantern"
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
              <motion.div className={styles.turn} style={{ rotateX: -8, rotateY: angle }}>
                <Cylinder part="base" r={70} h={14} bottom={0} n={36} />
                <Cylinder part="pillar" r={13} h={70} bottom={14} n={16} />
                <Cylinder part="plinth" r={38} h={10} bottom={84} n={32} />
                <Block part="lamp" w={62} d={62} h={64} bottom={94}>
                  <i className={styles.window} />
                </Block>
                <Cylinder part="roof" r={54} h={8} bottom={158} n={36} />
                <Cylinder part="roof" r={38} h={8} bottom={166} n={32} />
                <Cylinder part="roof" r={22} h={8} bottom={174} n={24} />
                <Cylinder part="roof" r={7} h={12} bottom={182} n={12} />
              </motion.div>
            </div>
            <div className={styles.track} style={turnStyle} aria-hidden="true">
              <span className={styles.notch} />
            </div>
            <div className={styles.hintCell} aria-hidden="true">
              <motion.span className={styles.hint} animate={{ opacity: touched ? 0 : 1 }} transition={reduced ? { duration: 0 } : transitions.enter}>
                <ChevronLeft size={iconSize.xs} />
                <ChevronRight size={iconSize.xs} />
                Drag to walk around
              </motion.span>
              <motion.span className={styles.hint} initial={false} animate={{ opacity: touched ? 1 : 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>
                {label(deg)}, {deg}°
              </motion.span>
            </div>
          </div>

          <div className={styles.aside}>
            <p className={styles.copy}>{product.description}</p>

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

            <p className={styles.groupLabel} id={labelId}>
              Stone finish
            </p>
            <div className={styles.picker} role="radiogroup" aria-labelledby={labelId}>
              {materials.map((m) => {
                const on = m.id === current
                return (
                  <label key={m.id} className={styles.option} data-on={on || undefined}>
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
                    <span className={styles.swatch} style={finishTones(m.id) as CSSProperties} aria-hidden="true" />
                    <span className={styles.optionName}>{m.name}</span>
                    <span className={styles.mark} aria-hidden="true">
                      {on && <Check size={iconSize.sm} />}
                    </span>
                  </label>
                )
              })}
            </div>
          </div>
        </div>
        <span className={styles.sr} role="status">
          {isAdded ? `${product.name}, ${active?.name}, added to order (sample)` : ''}
        </span>
      </article>
    </div>
  )
}
