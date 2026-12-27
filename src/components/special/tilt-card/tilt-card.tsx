'use client'
import { animate, motion, useMotionValue, useSpring, useTransform, type MotionStyle } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { duration, easing, spring } from '../../../design-system/tokens/tokens'
import { cx } from '../../../utilities/cx'
import { GLITTER_MASK, plotMap } from './tilt-card-art'
import styles from './tilt-card.module.css'

export interface HoloCardProps {
  /** The face. Fill the whole card; it is clipped to the rounded shape. */
  front: ReactNode
  /** The back. Leave it out for a tilt only card that is not a button. */
  back?: ReactNode
  /** Controlled flipped state. */
  flipped?: boolean
  /** Initial flipped state when uncontrolled. */
  defaultFlipped?: boolean
  /** Called when the card is flipped. */
  onFlippedChange?: (flipped: boolean) => void
  /** Largest lean in degrees. */
  maxTilt?: number
  /** Strength of foil, glitter and glare from 0 to 1. */
  intensity?: number
  /** Follows device tilt on touch screens. On iOS permission is asked on the first tap. */
  gyroscope?: boolean
  /** Accessible name. */
  label?: string
  /** Class on the root. Set width here; the card keeps a 5:7 ratio. */
  className?: string
  /** Inline style on the root. */
  style?: CSSProperties
}

interface OrientationCtor { requestPermission?: () => Promise<'granted' | 'denied'> }

/** A two sided card that leans toward the pointer. A foil, a sparkle layer and a glare follow the angle. Click it, or press Enter or Space, to turn it over. */
export function HoloCard({ front, back, flipped: flippedProp, defaultFlipped = false, onFlippedChange, maxTilt = 14, intensity = 1, gyroscope = true, label, className, style }: HoloCardProps) {
  const reduced = useReducedMotion()
  const [own, setOwn] = useState(defaultFlipped)
  const flipped = flippedProp ?? own
  const turns = useRef(defaultFlipped ? 1 : 0)
  const spin = useMotionValue(turns.current * 180)
  const sweep = useMotionValue(0)
  const side = useRef(1)
  const down = useRef(false)

  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const tx = useSpring(px, spring.gentle)
  const ty = useSpring(py, spring.gentle)
  const lx = useSpring(px, { stiffness: spring.gentle.stiffness / 3, damping: spring.gentle.damping * 0.7 })
  const ly = useSpring(py, { stiffness: spring.gentle.stiffness / 3, damping: spring.gentle.damping * 0.7 })
  const rotX = useTransform(ty, [-0.5, 0.5], [maxTilt, -maxTilt])
  const rotY = useTransform(tx, [-0.5, 0.5], [-maxTilt, maxTilt])
  const spinY = useSpring(spin, { stiffness: spring.gentle.stiffness * 0.7, damping: spring.gentle.damping * 0.55 })
  const faceY = reduced ? spin : spinY
  const lightX = useTransform(lx, [-0.5, 0.5], ['0%', '100%'])
  const lightY = useTransform(ly, [-0.5, 0.5], ['0%', '100%'])
  const foilX = useTransform([lx, sweep], ([a, s]: number[]) => `${(a + 0.5) * 100 + s * 80}%`)
  const hue = useTransform(lx, [-0.5, 0.5], ['-50deg', '50deg'])
  const shadowX = useTransform(tx, [-0.5, 0.5], [24, -24])
  const shadowY = useTransform(ty, [-0.5, 0.5], [-8, 8])

  const lean = useCallback((x: number, y: number) => { px.set(x); py.set(y) }, [px, py])

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduced) return
    if (e.pointerType === 'touch' && !down.current) return
    const r = e.currentTarget.getBoundingClientRect()
    lean(Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5)), Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5)))
  }

  const toggle = (towards: number) => {
    if (!back) return
    side.current = towards
    const next = !flipped
    turns.current += next ? towards : -towards
    spin.set(turns.current * 180)
    if (!reduced) { sweep.set(0); animate(sweep, [0, 1, 0], { duration: duration.considered * 2, ease: easing.standard }) }
    if (flippedProp === undefined) setOwn(next)
    onFlippedChange?.(next)
  }

  // Keep the spin target in step with a controlled flipped value.
  useEffect(() => {
    const want = flipped ? 1 : 0
    const have = Math.abs(turns.current % 2)
    if (have !== want) { turns.current += side.current; spin.set(turns.current * 180) }
  }, [flipped, spin])

  useEffect(() => {
    if (!gyroscope || reduced || !window.matchMedia('(hover: none)').matches) return
    const on = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.beta === null) return
      lean(Math.max(-0.5, Math.min(0.5, e.gamma / 60)), Math.max(-0.5, Math.min(0.5, (e.beta - 45) / 60)))
    }
    window.addEventListener('deviceorientation', on)
    return () => window.removeEventListener('deviceorientation', on)
  }, [gyroscope, reduced, lean])

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const ctor = (window as unknown as { DeviceOrientationEvent?: OrientationCtor }).DeviceOrientationEvent
    if (gyroscope && typeof ctor?.requestPermission === 'function') void ctor.requestPermission().catch(() => undefined)
    const r = e.currentTarget.getBoundingClientRect()
    toggle(e.clientX - r.left < r.width / 2 ? -1 : 1)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(1) } }

  const vars = { '--k': intensity, '--lx': lightX, '--ly': lightY, '--fx': foilX, '--hr': hue } as MotionStyle
  const interactive = back !== undefined

  return (
    <div className={cx(styles.root, className)} style={style} data-house>
      {!reduced && <motion.span className={styles.shadow} aria-hidden="true" style={{ x: shadowX, y: shadowY }} />}
      <div className={styles.perspective}>
        <motion.div
          className={cx(styles.card, interactive && styles.button)}
          role={interactive ? 'button' : undefined}
          tabIndex={interactive ? 0 : undefined}
          aria-roledescription={interactive ? 'flip card' : undefined}
          aria-pressed={interactive ? flipped : undefined}
          aria-label={label}
          style={{ ...vars, rotateX: reduced ? 0 : rotX, rotateY: reduced ? 0 : rotY }}
          onPointerMove={onMove}
          onPointerDown={(e) => { down.current = true; onMove(e) }}
          onPointerUp={() => { down.current = false }}
          onPointerLeave={() => { down.current = false; lean(0, 0) }}
          onPointerCancel={() => { down.current = false; lean(0, 0) }}
          onClick={interactive ? onClick : undefined}
          onKeyDown={interactive ? onKey : undefined}
        >
          <motion.div className={styles.flip} style={{ rotateY: reduced ? 0 : faceY }}>
            <div className={cx(styles.face, reduced && styles.fade, reduced && flipped && styles.hidden)} aria-hidden={flipped || undefined}>
              {front}
              <Shine />
            </div>
            {back !== undefined && (
              <div className={cx(styles.face, styles.backFace, reduced && styles.fade, reduced && !flipped && styles.hidden)} aria-hidden={!flipped || undefined}>
                {back}
                <Shine />
              </div>
            )}
          </motion.div>
        </motion.div>
      </div>
    </div>
  )
}

function Shine() {
  return (
    <>
      <span className={styles.foil} aria-hidden="true" />
      <span className={styles.glitter} aria-hidden="true"><span className={styles.dots} style={{ maskImage: GLITTER_MASK, WebkitMaskImage: GLITTER_MASK }} /></span>
      <span className={styles.glare} aria-hidden="true" />
    </>
  )
}

/** Small sprouting seedling used as the society mark. */
function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21v-9" />
      <path d="M12 12c0-4 2.5-6.5 7-6.5 0 4-2.5 6.5-7 6.5Z" />
      <path d="M12 15c0-3-2-5-6-5 0 3 2 5 6 5Z" />
    </svg>
  )
}

/** A plot holder card for an allotment society. It leans toward the pointer with a foil sheen and turns over to show the plot rules. */
export function TiltCard({
  name = 'Halvard Peeters',
  tier = 'Bed steward, north terrace',
  code = 'greenacre-row.example/plots/n14',
  badge = 'Plot N14',
  since = '2019',
  shipped = '63',
  ...rest
}: Omit<HoloCardProps, 'front' | 'back'> & {
  /** Plot holder name. */
  name?: string
  /** Role line under the name. */
  tier?: string
  /** Address printed at the foot of the back. */
  code?: string
  /** Plot number shown in the chip. */
  badge?: string
  /** Year the holder took the plot. */
  since?: string
  /** Number of harvest logs filed. */
  shipped?: string
}) {
  return (
    <HoloCard
      {...rest}
      front={
        <div className={styles.front}>
          <div className={styles.band}>
            <span className={styles.society}><Mark size={18} />Greenacre Row</span>
            <span className={styles.badge}>{badge}</span>
          </div>
          <div className={styles.body}>
            <img className={styles.map} src={plotMap} alt="" width={200} height={110} />
            <div className={styles.identity}><span className={styles.name}>{name}</span><span className={styles.tier}>{tier}</span></div>
            <dl className={styles.ledger}>
              <div><dt>Holder since</dt><dd>{since}</dd></div>
              <div><dt>Harvest logs</dt><dd>{shipped}</dd></div>
            </dl>
          </div>
        </div>
      }
      back={
        <div className={styles.front}>
          <div className={styles.band}><span className={styles.society}>Plot rules</span></div>
          <div className={styles.body}>
            <ol className={styles.rules}>
              <li>Water butts are shared. Refill what you use.</li>
              <li>Fires only on the first Saturday of the month.</li>
              <li>Keep the paths wide enough for a barrow.</li>
              <li>Label every compost bay you fill.</li>
            </ol>
            <span className={styles.url}>{code}</span>
          </div>
        </div>
      }
    />
  )
}

