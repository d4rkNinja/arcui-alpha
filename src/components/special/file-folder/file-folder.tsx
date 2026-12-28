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
  /** Files in the folder. The first maxVisible are fanned out. The folder front counts all of them. */
  items?: FolderStackItem[]
  /** Folder name, printed on the folder front and used for its accessible name. */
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
  { id: 'beans', src: folderArt.beans, alt: 'Bean wigwam of three poles with red flowers', title: 'Bean wigwam' },
  { id: 'tomatoes', src: folderArt.tomatoes, alt: 'A row of staked tomato plants with ripe fruit', title: 'Tomato row' },
  { id: 'compost', src: folderArt.compost, alt: 'Three timber compost bays at different fill levels', title: 'Compost bays' },
  { id: 'butt', src: folderArt.butt, alt: 'Blue water butt with a brass tap', title: 'Water butt' },
  { id: 'shed', src: folderArt.shed, alt: 'Wooden tool shed with a green door', title: 'Tool shed' },
  { id: 'sunflowers', src: folderArt.sunflowers, alt: 'Four tall sunflowers along the fence', title: 'Sunflower edge' },
  { id: 'tunnel', src: folderArt.tunnel, alt: 'Polytunnel with seedlings in a bed', title: 'Polytunnel' },
]

const FOLDER_W = 220
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** A paper folder that tips open and fans its index cards out above it. Pick a card to read it in a preview panel. */
export function FolderStack({ items = SAMPLE, label = 'Spring inspections', open: openProp, defaultOpen = false, onOpenChange, openOnHover = true, onPreview, maxVisible = 5, className }: FolderStackProps) {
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
  const gapX = 92 * s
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
          onClick={() => { pinned.current = !open; setOpen(!open) }}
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
            <motion.figure className={styles.preview} layoutId={reduced ? undefined : `${uid}-${pickedItem.id}`} transition={reduced ? { duration: 0 } : transitions.morph} initial={reduced ? { opacity: 0 } : false} animate={{ opacity: 1 }} exit={reduced ? { opacity: 0 } : undefined} style={{ width: Math.min(width * 0.8, 340) }}>
              <div className={styles.previewHead}>
                <span className={styles.previewTitle}>{pickedItem.title ?? pickedItem.alt}</span>
                <button ref={close} type="button" className={styles.close} aria-label="Close preview" onClick={closePreview}><X size={iconSize.md} aria-hidden="true" /></button>
              </div>
              <img className={styles.previewImg} src={pickedItem.src} alt={pickedItem.alt} draggable={false} />
              <figcaption className={styles.previewNote}>{pickedItem.alt}</figcaption>
            </motion.figure>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** A paper folder that opens and fans its index cards out. Pick a card to preview it. */
export function FileFolder({ name = 'Spring inspections', files, ...rest }: Omit<FolderStackProps, 'items' | 'label'> & {
  /** Folder name printed on the front. */
  name?: string
  /** Files in the folder. */
  files?: FolderStackItem[]
}) {
  return <FolderStack label={name} items={files} {...rest} />
}

/** Preview: the paper folder sits on a records desk with room above it for the fan. It stays shut until hovered or pressed. */
export function FileFolderDemo() {
  const uid = useId()
  return (
    <section className={styles.demo} data-house aria-labelledby={`${uid}-title`}>
      <header className={styles.demoHead}>
        <div className={styles.demoHeading}>
          <h3 id={`${uid}-title`} className={styles.demoTitle}>Allotment inspection records</h3>
          <p className={styles.demoSub}>Spring photo batch · north plot</p>
        </div>
        <span className={styles.demoCount}>7 files</span>
      </header>
      <div className={styles.demoWorkspace}>
        <div className={styles.workspaceNote}>
          <span className={styles.workspaceTitle}>Photo folder</span>
          <span className={styles.workspaceHint}>Hover or press the folder to fan the cards. Pick one to inspect it.</span>
        </div>
        <FileFolder className={styles.demoFolder} />
      </div>
      <p className={styles.sampleNote}>Sample records. Previews stay inside this scene.</p>
    </section>
  )
}
