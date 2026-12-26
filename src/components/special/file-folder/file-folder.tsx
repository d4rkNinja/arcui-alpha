'use client'
import { AnimatePresence, motion, type Transition } from 'motion/react'
import { X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { spring } from '../../../design-system/tokens/tokens'
import { art } from '../../../utilities/art'
import { cx } from '../../../utilities/cx'
import styles from './file-folder.module.css'

export interface FolderStackItem {
  /** Stable id. */
  id: string
  /** Image source. */
  src: string
  /** Alternative text. */
  alt: string
  /** Short file name. Names the file button and captions the preview. */
  title?: string
}

export interface FolderStackProps {
  /** Files in the folder. The first maxVisible are fanned; the label counts all of them. */
  items?: FolderStackItem[]
  /** Folder name, shown under the folder and used for its accessible name. */
  label?: string
  /** Controlled open state. */
  open?: boolean
  /** Initial open state when uncontrolled. */
  defaultOpen?: boolean
  /** Called when hover, click or Escape asks to open or close. */
  onOpenChange?: (open: boolean) => void
  /** Opens while a mouse rests on the folder and closes when it leaves, unless the folder was clicked open. */
  openOnHover?: boolean
  /** Called with the file that opened as a preview, and with null when the preview closes. */
  onPreview?: (item: FolderStackItem | null) => void
  /** Most files fanned at once. */
  maxVisible?: number
  /** Extra class on the stage. Set --folder-stack-height to change its height. */
  className?: string
}

const SAMPLE: FolderStackItem[] = [
  { id: 'chair', src: art.chair, alt: 'Blue lounge chair in a warm room', title: 'lounge-chair.jpg' },
  { id: 'lamp', src: art.lamp, alt: 'Glowing table lamp', title: 'table-lamp.jpg' },
  { id: 'stone', src: art.stone, alt: 'Pale stone coast', title: 'stone-coast.jpg' },
  { id: 'coast', src: art.coast, alt: 'Green coast under a blue sky', title: 'coast.jpg' },
  { id: 'vase', src: art.vase, alt: 'Deep blue ceramic vase', title: 'ceramic-vase.jpg' },
  { id: 'throw', src: art.throw, alt: 'Folded yellow throws', title: 'linen-throw.jpg' },
  { id: 'desk', src: art.desk, alt: 'Desk with a monitor', title: 'desk.jpg' },
]

const FOLDER_W = 200
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** A folder that falls open and fans its photos out like a hand of cards, with a fly-out preview. */
export function FolderStack({ items = SAMPLE, label = 'Moodboard', open: openProp, defaultOpen = false, onOpenChange, openOnHover = true, onPreview, maxVisible = 5, className }: FolderStackProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [own, setOwn] = useState(defaultOpen)
  const open = openProp ?? own
  const pinned = useRef(defaultOpen)
  const [picked, setPicked] = useState<string | null>(null)
  const [hot, setHot] = useState<number | null>(null)
  const [width, setWidth] = useState(560)
  const stage = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const cards = useRef<Record<string, HTMLButtonElement | null>>({})
  const shown = items.slice(0, maxVisible)
  const count = items.length

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    setWidth(el.clientWidth)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const setOpen = useCallback((next: boolean) => {
    if (openProp === undefined) setOwn(next)
    onOpenChange?.(next)
  }, [openProp, onOpenChange])

  const s = clamp(width / 520, 0.55, 1)
  const cw = Math.round(128 * s)
  const ch = Math.round(150 * s)
  const gapX = 76 * s
  const fanned = open && !picked
  const pickedItem = items.find((i) => i.id === picked) ?? null

  const choose = (item: FolderStackItem | null) => {
    setPicked(item?.id ?? null)
    onPreview?.(item)
  }
  useEffect(() => { if (picked) requestAnimationFrame(() => close.current?.focus()) }, [picked])

  const closePreview = () => {
    const id = picked
    choose(null)
    if (id) requestAnimationFrame(() => cards.current[id]?.focus())
  }

  const onStageKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape') return
    if (picked) { e.preventDefault(); closePreview() }
    else if (open) { e.preventDefault(); pinned.current = false; setOpen(false); trigger.current?.focus() }
  }
  const onCardKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    cards.current[shown[(i + step + shown.length) % shown.length].id]?.focus()
  }
  const onEnter = (e: PointerEvent) => { if (openOnHover && e.pointerType === 'mouse' && !open) setOpen(true) }
  const onLeave = (e: PointerEvent) => { if (openOnHover && e.pointerType === 'mouse' && open && !pinned.current && !picked) setOpen(false) }

  const pose = (i: number) => {
    const d = i - (shown.length - 1) / 2
    if (!fanned) return { x: 0, y: 3 * s, rotate: d * 2, scale: 0.8, opacity: 1 }
    const nudge = hot === null || hot === i ? 0 : (i < hot ? -1 : 1) * 12 * s
    const lift = hot === i ? -14 * s : 0
    return { x: d * gapX + nudge, y: -(ch + 8 * s) + Math.abs(d) ** 2 * 5 * s + lift, rotate: d * 8, scale: 1, opacity: 1 }
  }
  const flow = (i: number): Transition => {
    if (reduced) return { duration: 0 }
    if (hot !== null) return spring.responsive
    const d = Math.abs(i - (shown.length - 1) / 2)
    return fanned ? { ...spring.playful, delay: d * 0.035 } : { ...spring.smooth, delay: (shown.length - 1 - d) * 0.01 }
  }

  return (
    <div ref={stage} className={cx(styles.stage, className)} onKeyDown={onStageKey}>
      <div className={styles.group} style={{ width: FOLDER_W }} onPointerEnter={onEnter} onPointerLeave={onLeave}>
        <span className={styles.shadow} aria-hidden="true" />
        <span className={styles.tab} aria-hidden="true" />
        <span className={styles.back} aria-hidden="true" />
        <ul id={`${uid}-files`} className={styles.files} inert={!open}>
          {shown.map((it, i) => (
            <li key={it.id} className={styles.slot} style={{ width: cw, height: ch, left: (FOLDER_W - cw) / 2, zIndex: hot === i ? 5 : 1 }}>
              {picked !== it.id && (
                <motion.button
                  ref={(el) => { cards.current[it.id] = el }}
                  layoutId={reduced ? undefined : `${uid}-${it.id}`}
                  type="button"
                  className={styles.card}
                  aria-label={`Preview ${it.title ?? it.alt}`}
                  tabIndex={open ? 0 : -1}
                  initial={false}
                  animate={pose(i)}
                  transition={flow(i)}
                  onPointerEnter={() => setHot(i)}
                  onPointerLeave={() => setHot((h) => (h === i ? null : h))}
                  onFocus={() => setHot(i)}
                  onBlur={() => setHot((h) => (h === i ? null : h))}
                  onKeyDown={(e) => onCardKey(e, i)}
                  onClick={() => { setHot(null); choose(it) }}
                >
                  <img className={styles.img} src={it.src} alt="" draggable={false} />
                </motion.button>
              )}
            </li>
          ))}
        </ul>
        <motion.span
          className={styles.flap}
          aria-hidden="true"
          initial={false}
          animate={fanned || open ? { rotateX: -24, scaleX: 1.1, scaleY: 0.95 } : { rotateX: 0, scaleX: 1, scaleY: 1 }}
          transition={reduced ? { duration: 0 } : open ? spring.playful : spring.smooth}
        />
        <button
          ref={trigger}
          type="button"
          className={styles.trigger}
          aria-expanded={open}
          aria-controls={`${uid}-files`}
          aria-label={`${label}, ${count} ${count === 1 ? 'file' : 'files'}`}
          onClick={() => { pinned.current = !open; setOpen(!open) }}
        />
      </div>
      <p className={styles.caption}><span className={styles.label}>{label}</span><span className={styles.count}>{count} {count === 1 ? 'file' : 'files'}</span></p>

      <AnimatePresence>
        {pickedItem && (
          <motion.div
            key="scrim"
            className={styles.scrim}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduced ? { duration: 0 } : transitions.enter}
            onClick={closePreview}
          />
        )}
        {pickedItem && (
          <div key="preview" className={styles.previewWrap} role="dialog" aria-label={pickedItem.title ?? pickedItem.alt}>
            <motion.figure className={styles.preview} layoutId={reduced ? undefined : `${uid}-${pickedItem.id}`} transition={reduced ? { duration: 0 } : transitions.morph} initial={reduced ? { opacity: 0 } : false} animate={{ opacity: 1 }} exit={reduced ? { opacity: 0 } : undefined} style={{ width: Math.min(width * 0.6, 300) }}>
              <img className={styles.previewImg} src={pickedItem.src} alt={pickedItem.alt} draggable={false} />
              <figcaption className={styles.previewTitle}>{pickedItem.title ?? pickedItem.alt}</figcaption>
              <button ref={close} type="button" className={styles.close} aria-label="Close preview" onClick={closePreview}><X size={16} aria-hidden="true" /></button>
            </motion.figure>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** A folder that opens and fans its photos out; pick one to preview. */
export function FileFolder({ name = 'Moodboard', files, ...rest }: Omit<FolderStackProps, 'items' | 'label'> & {
  /** Folder name. */
  name?: string
  /** Files in the folder. */
  files?: FolderStackItem[]
}) {
  return <FolderStack label={name} items={files} {...rest} />
}
