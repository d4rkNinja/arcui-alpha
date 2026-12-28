'use client'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, type PanInfo, type Transition } from 'motion/react'
import { Bookmark, Check, ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react'
import { createElement, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, spring } from '../../../design-system/tokens/tokens'
import { cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import { FINISH_SWATCHES, WORKSHOP_SCENE } from './product-viewer-art'
import styles from './product-viewer.module.css'

export interface ProductViewerColor {
  /** Stable id. */
  value: string
  /** Finish name shown in the list and beside the heading. */
  label: string
  /** CSS colour of the chip and of the chair wood in the generated artwork. */
  swatch: string
}

export interface ProductViewerSize {
  /** Stable id. */
  value: string
  /** Name of the offer in the list. */
  label: string
  /** Price in whole dollars. */
  price: number
  /** True when unavailable in every finish, or a list of finish values. */
  soldOut?: boolean | string[]
}

export interface ProductViewerProps {
  /** Product name. It also names the photo strip and the large view. */
  name?: string
  /** Finishes with their chip colour. */
  colors?: ProductViewerColor[]
  /** Offers with prices and sold out flags. */
  sizes?: ProductViewerSize[]
  /** Offer whose price shows before one is chosen. */
  defaultPriceSize?: string
  /** Finish selected at first. */
  defaultColor?: string
  /** Magnification of the hover lens and of the large view zoom. */
  zoom?: number
  /** Turns the hover lens on or off. */
  magnifier?: boolean
  /** Width over height of the main photo. */
  aspectRatio?: number
  /** Called when an offer is reserved. */
  onAdd?: (item: { color: string; size: string }) => void
  /** Class on the root. */
  className?: string
}

const STILL: Transition = { type: false }

const COLORS: ProductViewerColor[] = [
  { value: 'natural', label: 'Natural oil', swatch: FINISH_SWATCHES.natural },
  { value: 'walnut', label: 'Dark walnut', swatch: FINISH_SWATCHES.walnut },
  { value: 'ink', label: 'Ink black', swatch: FINISH_SWATCHES.ink },
]
const SIZES: ProductViewerSize[] = [
  { value: 'single', label: 'One chair', price: 160, soldOut: ['ink'] },
  { value: 'pair', label: 'Pair', price: 300 },
  { value: 'four', label: 'Set of four', price: 580 },
  { value: 'six', label: 'Set of six', price: 840 },
  { value: 'eight', label: 'Set of eight', price: 1080, soldOut: true },
]
const VIEWS = [
  { box: '0 0 400 500', label: 'Whole chair' },
  { box: '110 140 180 225', label: 'Back slats' },
  { box: '230 290 100 125', label: 'Clamped joint' },
]

/** Whether an offer is unavailable in a given finish. */
export function isSoldOut(size: ProductViewerSize, color: string): boolean {
  return size.soldOut === true || (Array.isArray(size.soldOut) && size.soldOut.includes(color))
}

/** Workshop artwork. The chair wood takes its colour from the selected finish. */
function Scene({ swatch, box, className }: { swatch: string; box: string; className?: string }) {
  return (
    <svg className={cx(styles.scene, className)} viewBox={box} preserveAspectRatio="xMidYMid slice" style={{ ['--wood' as string]: swatch }} aria-hidden="true">
      {WORKSHOP_SCENE.map((s, i) =>
        createElement(s.tag, {
          key: i,
          ...s.attrs,
          style: { fill: s.fill, stroke: s.stroke, strokeWidth: s.strokeWidth, opacity: s.opacity, strokeLinecap: 'round' as const },
        }),
      )}
    </svg>
  )
}

/** Product media for a restored chair: a hover lens, a captioned photo strip, swipe, a large view with zoom, and finish and set lists beside it. */
export function ProductViewer({
  name = 'Ladder back chair, restored',
  colors = COLORS,
  sizes = SIZES,
  defaultPriceSize = 'pair',
  defaultColor,
  zoom = 2.4,
  magnifier = true,
  aspectRatio = 1,
  onAdd,
  className,
}: ProductViewerProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [color, setColor] = useState(defaultColor ?? colors[0].value)
  const [size, setSize] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const [open, setOpen] = useState(false)
  const [lens, setLens] = useState(false)
  const [held, setHeld] = useState(0)
  const [note, setNote] = useState('')
  const [stage, setStage] = useState({ w: 400, h: 400 })
  const stageRef = useRef<HTMLDivElement>(null)
  const dragged = useRef(false)
  const current = colors.find((c) => c.value === color) ?? colors[0]
  const priceSize = sizes.find((s) => s.value === (size ?? defaultPriceSize)) ?? sizes[0]
  const soldOutNow = sizes.filter((s) => isSoldOut(s, color))
  const R = 56

  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const sx = useSpring(px, spring.responsive)
  const sy = useSpring(py, spring.responsive)
  const lx = reduced ? px : sx
  const ly = reduced ? py : sy
  const lensX = useTransform(lx, (v) => v - R)
  const lensY = useTransform(ly, (v) => v - R)
  const innerX = useTransform(lx, (v) => R - v * zoom)
  const innerY = useTransform(ly, (v) => R - v * zoom)

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const step = (dir: number) => setIndex((i) => (i + dir + VIEWS.length) % VIEWS.length)

  const chooseColor = (value: string) => {
    setColor(value)
    setNote('')
    const sel = sizes.find((s) => s.value === size)
    if (sel && isSoldOut(sel, value)) setSize(null)
  }

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !magnifier) return
    const r = e.currentTarget.getBoundingClientRect()
    px.set(e.clientX - r.left)
    py.set(e.clientY - r.top)
    if (!lens) {
      if (!reduced) { sx.jump(e.clientX - r.left); sy.jump(e.clientY - r.top) }
      setLens(true)
    }
  }
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (Math.abs(info.offset.x) > 48 || Math.abs(info.velocity.x) > 500) { dragged.current = true; step(info.offset.x < 0 ? 1 : -1) }
    window.setTimeout(() => { dragged.current = false }, 0)
  }
  const onPhotoKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
  }

  const reserve = () => {
    if (!size) { setNote('Choose a set before reserving.'); return }
    setNote('')
    setHeld((n) => n + 1)
    onAdd?.({ color, size })
  }

  /** Roving radiogroup keys: arrows move and select, skipping unavailable options. */
  const rove = <T,>(e: KeyboardEvent<HTMLElement>, items: T[], at: number, ok: (item: T) => boolean, pick: (item: T) => void) => {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    const edge = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : null
    if (!dir && edge === null) return
    e.preventDefault()
    let i = edge ?? at
    for (let n = 0; n < items.length; n++) {
      i = edge !== null ? (n === 0 ? edge : i + (edge === 0 ? 1 : -1)) : (i + dir + items.length) % items.length
      if (i < 0 || i >= items.length) return
      if (ok(items[i])) { pick(items[i]); const group = e.currentTarget.parentElement; group?.querySelectorAll<HTMLElement>('[role]')[i]?.focus(); return }
    }
  }

  const photoFade = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: STILL }
    : { initial: { opacity: 0, scale: 0.985 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0 }, transition: transitions.enter }

  const label = `${name}, ${current.label.toLowerCase()}`
  const move = reduced ? STILL : transitions.layout

  return (
    <div className={cx(styles.root, className)} data-house>
      <header className={styles.titleRow}>
        <h3 className={styles.name}>{name}</h3>
        <span className={styles.held} role="status" aria-label={`Reserved, ${held} ${held === 1 ? 'offer' : 'offers'}`}>
          <Bookmark size={iconSize.sm} aria-hidden="true" />
          <span aria-hidden="true">Reserved</span>
          <InlineCounter value={held} label="Offers reserved" />
        </span>
      </header>

      <div className={styles.body}>
        <div className={styles.media}>
          <div
            ref={stageRef}
            className={styles.stage}
            style={{ aspectRatio }}
            onPointerMove={onMove}
            onPointerLeave={() => setLens(false)}
          >
            <AnimatePresence initial={false}>
              <motion.div
                key={`${color}-${index}`}
                className={styles.photo}
                {...photoFade}
                drag={reduced ? false : 'x'}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.2}
                dragSnapToOrigin
                onDragEnd={onDragEnd}
              >
                <Scene swatch={current.swatch} box={VIEWS[index].box} />
              </motion.div>
            </AnimatePresence>
            <button
              type="button"
              className={styles.open}
              aria-label={`${label}, ${VIEWS[index].label.toLowerCase()}, photo ${index + 1} of ${VIEWS.length}. Open the large view`}
              onKeyDown={onPhotoKey}
              onClick={() => { if (!dragged.current) setOpen(true) }}
            />
            <span className={styles.expand} aria-hidden="true"><Maximize2 size={iconSize.md} /></span>
            {magnifier && (
              <motion.div
                className={styles.lens}
                aria-hidden="true"
                style={{ x: lensX, y: lensY, width: R * 2, height: R * 2 }}
                initial={false}
                animate={{ opacity: lens ? 1 : 0, scale: lens ? 1 : 0.9 }}
                transition={reduced ? STILL : transitions.spring}
              >
                <motion.div className={styles.lensInner} style={{ x: innerX, y: innerY, width: stage.w * zoom, height: stage.h * zoom }}>
                  <Scene swatch={current.swatch} box={VIEWS[index].box} />
                </motion.div>
              </motion.div>
            )}
          </div>
          <div className={styles.strip} role="tablist" aria-label={`${name} photos`}>
            {VIEWS.map((v, i) => (
              <button
                key={v.label}
                type="button"
                role="tab"
                aria-selected={index === i}
                tabIndex={index === i ? 0 : -1}
                className={cx(styles.thumb, index === i && styles.thumbOn)}
                onClick={() => setIndex(i)}
                onKeyDown={(e) => rove(e, VIEWS, i, () => true, (item) => setIndex(VIEWS.indexOf(item)))}
              >
                <span className={styles.thumbFrame}>
                  <Scene swatch={current.swatch} box={v.box} className={styles.thumbArt} />
                  {index === i && <motion.span layoutId={`${uid}-thumb`} className={styles.thumbRing} transition={move} />}
                </span>
                <span className={styles.thumbText}>{v.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={styles.panel}>
          <p className={styles.price}>
            <span className={styles.amount}><InlineCounter value={priceSize.price} prefix="$" /></span>
            <span className={styles.set}>{priceSize.label}</span>
          </p>

          <div className={styles.field}>
            <div className={styles.fieldHead} id={`${uid}-color`}>
              <span className={styles.fieldName}>Finish</span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={current.value} className={styles.fieldValue} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? STILL : transitions.instant}>{current.label}</motion.span>
              </AnimatePresence>
            </div>
            <div className={styles.choices} role="radiogroup" aria-labelledby={`${uid}-color`}>
              {colors.map((c, i) => (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={color === c.value}
                  tabIndex={color === c.value ? 0 : -1}
                  className={styles.choice}
                  onClick={() => chooseColor(c.value)}
                  onKeyDown={(e) => rove(e, colors, i, () => true, (item) => chooseColor(item.value))}
                >
                  {color === c.value && <motion.span layoutId={`${uid}-finish`} className={styles.mark} transition={move} />}
                  <span className={styles.chip} style={{ background: c.swatch }} aria-hidden="true" />
                  <span className={styles.choiceText}>{c.label}</span>
                  {color === c.value && <Check size={iconSize.sm} className={styles.tick} aria-hidden="true" />}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.field}>
            <div className={styles.fieldHead} id={`${uid}-size`}>
              <span className={styles.fieldName}>Set</span>
              <span className={styles.fieldValue}>{sizes.find((s) => s.value === size)?.label ?? 'None chosen'}</span>
            </div>
            <div className={styles.choices} role="radiogroup" aria-labelledby={`${uid}-size`}>
              {sizes.map((s, i) => {
                const out = isSoldOut(s, color)
                const first = size ? size === s.value : sizes.findIndex((x) => !isSoldOut(x, color)) === i
                return (
                  <button
                    key={s.value}
                    type="button"
                    role="radio"
                    aria-checked={size === s.value}
                    aria-disabled={out || undefined}
                    tabIndex={first ? 0 : -1}
                    className={cx(styles.choice, out && styles.out)}
                    onClick={() => { if (!out) { setSize(s.value); setNote('') } }}
                    onKeyDown={(e) => rove(e, sizes, i, (item) => !isSoldOut(item, color), (item) => setSize(item.value))}
                  >
                    {size === s.value && <motion.span layoutId={`${uid}-set`} className={styles.mark} transition={move} />}
                    <span className={styles.choiceText}>{s.label}</span>
                    <span className={styles.cost}>{out ? 'Sold out' : `$${s.price}`}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className={styles.actions}>
            <button type="button" className={styles.add} onClick={reserve}>Reserve</button>
            <p className={cx(styles.foot, note && styles.footNote)} role={note ? 'alert' : undefined}>
              {note || (soldOutNow.length ? `Unavailable in ${current.label.toLowerCase()}: ${soldOutNow.map((s) => s.label).join(', ')}` : '\u00a0')}
            </p>
          </div>
        </div>
      </div>

      <Viewer open={open} onOpenChange={setOpen} index={index} step={step} setIndex={setIndex} swatch={current.swatch} label={label} zoom={zoom} reduced={reduced} />
    </div>
  )
}

function Viewer({ open, onOpenChange, index, step, setIndex, swatch, label, zoom, reduced }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  index: number
  step: (dir: number) => void
  setIndex: (i: number) => void
  swatch: string
  label: string
  zoom: number
  reduced: boolean
}): ReactNode {
  const [zoomed, setZoomed] = useState(false)
  const [origin, setOrigin] = useState({ x: 50, y: 50 })
  const content = useRef<HTMLDivElement>(null)
  const close = (next: boolean) => { if (!next) setZoomed(false); onOpenChange(next) }
  const pan = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setOrigin({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 })
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
  }
  return (
    <DialogPrimitive.Root open={open} onOpenChange={close}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={styles.scrim} data-house />
        <DialogPrimitive.Content
          ref={content}
          className={styles.viewer}
          data-house
          aria-describedby={undefined}
          onKeyDown={onKey}
          onEscapeKeyDown={(e) => { if (zoomed) { e.preventDefault(); setZoomed(false) } }}
          onOpenAutoFocus={(e) => { e.preventDefault(); content.current?.querySelector<HTMLElement>('[data-close]')?.focus() }}
        >
          <div className={styles.vhead}>
            <DialogPrimitive.Title className={styles.vtitle}>{label}</DialogPrimitive.Title>
            <div className={styles.pager} role="group" aria-label="Photos">
              {VIEWS.map((v, i) => (
                <button key={v.label} type="button" className={cx(styles.pip, index === i && styles.pipOn)} aria-label={`Photo ${i + 1}`} aria-current={index === i} onClick={() => setIndex(i)}>{i + 1}</button>
              ))}
            </div>
            <DialogPrimitive.Close className={styles.close} data-close><X size={iconSize.md} aria-hidden="true" />Close</DialogPrimitive.Close>
          </div>
          <p className={styles.hint}>{VIEWS[index].label}. {zoomed ? 'Move to pan, select to zoom out.' : 'Select the photo to zoom in.'}</p>
          <div className={styles.viewport} onPointerMove={zoomed ? pan : undefined}>
            <button type="button" className={cx(styles.zoomBtn, zoomed && styles.zoomed)} aria-label={zoomed ? 'Zoom out' : 'Zoom in'} aria-pressed={zoomed} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOrigin({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }); setZoomed(!zoomed) }}>
              <motion.div className={styles.zoomLayer} animate={{ scale: zoomed ? zoom : 1 }} transition={reduced ? STILL : transitions.spring} style={{ transformOrigin: `${origin.x}% ${origin.y}%` }}>
                <Scene swatch={swatch} box={VIEWS[index].box} />
              </motion.div>
            </button>
            <button type="button" className={cx(styles.nav, styles.navPrev)} aria-label="Previous photo" onClick={() => step(-1)}><ChevronLeft size={iconSize.lg} aria-hidden="true" /></button>
            <button type="button" className={cx(styles.nav, styles.navNext)} aria-label="Next photo" onClick={() => step(1)}><ChevronRight size={iconSize.lg} aria-hidden="true" /></button>
          </div>
          <p className={styles.srOnly} role="status" aria-live="polite">Photo {index + 1} of {VIEWS.length}, {VIEWS[index].label}</p>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

/** A sample restoration catalogue moment. The large viewer stays closed until someone chooses the photo. */
export function ProductViewerDemo() {
  return (
    <div data-house className={styles.demo}>
      <div className={styles.demoContext}>
        <p className={styles.demoPlace}>Workshop catalogue</p>
        <p className={styles.demoMetaText}>Restoration batch 12 · sample listing</p>
      </div>
      <ProductViewer />
      <p className={styles.demoNote}>Sample listing. Reservations stay in this preview.</p>
    </div>
  )
}
