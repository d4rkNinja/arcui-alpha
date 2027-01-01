'use client'
import { AnimatePresence, motion, type Transition } from 'motion/react'
import { X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, spring, stagger } from '../../../design-system/tokens/tokens'
import { folderArt } from './file-folder-art'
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
  /** Files in the folder. The first maxVisible are fanned out. The line under the folder counts all of them. */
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
  /** Called with the file opened in the preview panel, and with null when the panel closes. */
  onPreview?: (item: FolderStackItem | null) => void
  /** Most files fanned at once. */
  maxVisible?: number
  /** Extra class on the stage. Set --folder-stack-height to change its height. */
  className?: string
}

const SAMPLE: FolderStackItem[] = [
  { id: 'coast', src: folderArt.coast, alt: 'A sandy shore and a low sun', title: 'Coast' },
  { id: 'dunes', src: folderArt.dunes, alt: 'Orange dunes under a warm sky', title: 'Dunes' },
  { id: 'towers', src: folderArt.towers, alt: 'Three coloured tower blocks', title: 'Towers' },
  { id: 'meadow', src: folderArt.meadow, alt: 'Green hills with yellow flowers', title: 'Meadow' },
  { id: 'night', src: folderArt.night, alt: 'Dark peaks under a full moon', title: 'Night' },
  { id: 'still', src: folderArt.still, alt: 'A green vase beside two fruits', title: 'Still life' },
  { id: 'arches', src: folderArt.arches, alt: 'Two terracotta arches', title: 'Arches' },
]

const FOLDER_W = 240
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** A folder that tips open and fans its pictures out above it like a hand of cards. Pick one to see it large. */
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
  const gapX = 88 * s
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
    // Closed, the pictures stand up out of the folder a little, so it reads as full.
    if (!fanned) return { x: d * 22 * s, y: (-34 + Math.abs(d) * 6) * s, rotate: d * 5, scale: 0.86, opacity: 1 }
    const nudge = hot === null || hot === i ? 0 : (i < hot ? -1 : 1) * 12 * s
    const lift = hot === i ? -14 * s : 0
    return { x: d * gapX + nudge, y: -(ch + 8 * s) + Math.abs(d) ** 2 * 5 * s + lift, rotate: d * 8, scale: 1, opacity: 1 }
  }
  const flow = (i: number): Transition => {
    if (reduced) return { duration: 0 }
    if (hot !== null) return spring.responsive
    const d = Math.abs(i - (shown.length - 1) / 2)
    return fanned ? { ...spring.playful, delay: d * stagger.item } : { ...spring.smooth, delay: (shown.length - 1 - d) * stagger.word / 4 }
  }

  return (
    <div ref={stage} className={cx(styles.stage, className)} onKeyDown={onStageKey} data-house>
      <div className={styles.group} style={{ width: FOLDER_W }} onPointerEnter={onEnter} onPointerLeave={onLeave}>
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
                  <span className={styles.tag}>{it.title ?? it.alt}</span>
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
          // A click on a folder that hover already opened keeps it open; the next click closes it.
          onClick={() => { if (open && !pinned.current) { pinned.current = true; return } pinned.current = !open; setOpen(!open) }}
        >
          <span className={styles.label}>{label}</span>
          <span className={styles.count}>{count} {count === 1 ? 'file' : 'files'}</span>
        </button>
      </div>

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
            <motion.figure className={styles.preview} layoutId={reduced ? undefined : `${uid}-${pickedItem.id}`} transition={reduced ? { duration: 0 } : transitions.morph} initial={reduced ? { opacity: 0 } : false} animate={{ opacity: 1 }} exit={reduced ? { opacity: 0 } : undefined} style={{ width: Math.min(width * 0.82, 300) }}>
              <img className={styles.previewImg} src={pickedItem.src} alt={pickedItem.alt} draggable={false} />
              <figcaption className={styles.previewNote}>
                <span className={styles.previewTitle}>{pickedItem.title ?? pickedItem.alt}</span>
                <button ref={close} type="button" className={styles.close} aria-label="Close preview" onClick={closePreview}><X size={iconSize.md} aria-hidden="true" /></button>
              </figcaption>
            </motion.figure>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** A folder that opens and fans its pictures out. Pick one to preview it. */
export function FileFolder({ name = 'Moodboard', files, ...rest }: Omit<FolderStackProps, 'items' | 'label'> & {
  /** Folder name shown under the folder. */
  name?: string
  /** Files in the folder. */
  files?: FolderStackItem[]
}) {
  return <FolderStack label={name} items={files} {...rest} />
}

/** Preview: the folder alone, with room above it for the fan. */
export function FileFolderDemo() {
  return (
    <div className={styles.demo} data-house="">
      <FileFolder />
      <p className={styles.sampleNote}>Sample pictures.</p>
    </div>
  )
}
