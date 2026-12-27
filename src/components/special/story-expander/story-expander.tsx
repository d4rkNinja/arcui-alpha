'use client'
import * as Dialog from '@radix-ui/react-dialog'
import { AnimatePresence, animate, motion, useDragControls, useMotionValue, useTransform, type PanInfo } from 'motion/react'
import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type UIEvent, type WheelEvent } from 'react'
import { scrim, transitions } from '../../../design-system/motion/presets'
import { iconSize, duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import { noteArt } from './story-expander-art'
import styles from './story-expander.module.css'

export interface ArticleItem {
  /** Unique id. */
  id: string
  /** Headline of the note. */
  title: string
  /** Short label in the chip on the row. */
  tag?: string
  /** Reading time or similar, shown under the title. */
  meta?: string
  /** Picture address. Keep every picture at the aspectRatio so the morph never distorts. */
  image: string
  /** Description of the picture. */
  imageAlt?: string
  /** Note content. */
  body: ReactNode
  /** Author shown in the margin column beside the body. */
  author?: { name: string; date?: string }
}

/** Earlier name of ArticleItem. */
export type Story = ArticleItem

export interface StoryExpanderProps {
  /** Each item has id, title, image, imageAlt, body, and optional tag, meta and author. */
  items?: ArticleItem[]
  /** Id of the open note. Leave it out for uncontrolled use. */
  value?: string | null
  /** Initially open note when uncontrolled. */
  defaultValue?: string | null
  /** Called when a note opens or closes. */
  onValueChange?: (id: string | null) => void
  /** Ratio of the row thumbnail and the note picture. They match, so the morph is a pure scale. */
  aspectRatio?: number
  /** Accessible name of the close button. */
  closeLabel?: string
  /** Extra class on the root. */
  className?: string
}

const sample: ArticleItem[] = [
  {
    id: 'dome', tag: 'Maintenance', title: 'Why the dome stopped turning', meta: '7 min to read', image: noteArt.dome, imageAlt: 'The observatory dome at dusk with its slit open',
    author: { name: 'Ingrid Solberg', date: 'Oct 4, 2026' },
    body: (
      <>
        <p>On the first cold night of the season the dome gave a low grind and stopped a quarter turn short of its target. The telescope was pointed at a patch of wall.</p>
        <p>The cause was a rail joint that had shrunk in the frost. We shimmed it with a strip of brass and let the rollers settle for a day before trying again.</p>
        <blockquote>A slow dome is a warning. A silent one is a fault.</blockquote>
        <p>We now log the motor current at the start of every session. A rising number tells us about trouble weeks before the sky does.</p>
      </>
    ),
  },
  {
    id: 'comet', tag: 'Observing', title: 'Catching the comet before dawn', meta: '2 min to read', image: noteArt.comet, imageAlt: 'A comet with a long pale tail low over a dark ridge',
    author: { name: 'Tobias Wren', date: 'Oct 11, 2026' },
    body: (
      <>
        <p>The comet clears the eastern ridge about ninety minutes before sunrise. After that the sky brightens quickly and the tail is gone.</p>
        <p>We set the first frame at 4:10 and took twelve more at thirty second intervals. The last three were already washed out, so the useful stack is the first ten.</p>
        <blockquote>Plan for the short window, not the long night.</blockquote>
        <p>Next time we will frame wider. The tail ran off the edge of the sensor on every exposure.</p>
      </>
    ),
  },
  {
    id: 'plates', tag: 'Archive', title: 'Scanning the glass plates', meta: '9 min to read', image: noteArt.plates, imageAlt: 'A glass plate negative with a ruled grid and one circled star',
    author: { name: 'Anneke Vos', date: 'Oct 18, 2026' },
    body: (
      <>
        <p>The cellar holds about two thousand plates from the first decades of the observatory. Each one is a sheet of glass wrapped in paper that has gone brittle.</p>
        <p>We scan them flat on a light table, one at a time, and note every handwritten label before the paper falls apart.</p>
        <blockquote>The circled star on plate 118 is the one our founder spent a winter chasing.</blockquote>
        <p>Scans are stored beside the catalogue entry, so anyone can compare an old plate with last night's frame.</p>
      </>
    ),
  },
  {
    id: 'trails', tag: 'Technique', title: 'A long exposure that held still', meta: '5 min to read', image: noteArt.trails, imageAlt: 'Curved star trails over a dark hill',
    author: { name: 'Rafael Quintero', date: 'Oct 25, 2026' },
    body: (
      <>
        <p>Star trails need two things: a clear sky and a mount that does not wander. We spent an evening on the second.</p>
        <p>Tightening the tripod collar and hanging a sandbag from the centre column cut the drift to less than a pixel an hour.</p>
        <blockquote>Most blur comes from the ground, not the lens.</blockquote>
        <p>The final frame is a stack of ninety exposures. Each arc is a star crossing the sky while the mount stayed put.</p>
      </>
    ),
  },
]

/** A ledger of field notes. The thumbnail of a note grows into the picture of a bottom sheet and shrinks back into its row. */
export function StoryExpander({
  items = sample, value, defaultValue = null, onValueChange, aspectRatio = 4 / 3, closeLabel = 'Close note', className,
}: StoryExpanderProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const [inner, setInner] = useState<string | null>(defaultValue)
  const openId = value === undefined ? inner : value
  const open = items.find((i) => i.id === openId) ?? null
  const rowRefs = useRef(new Map<string, HTMLButtonElement>())
  const lastOpened = useRef<string | null>(null)
  const controls = useDragControls()
  const pull = useMotionValue(0)
  const pullScale = useTransform(pull, [0, 320], [1, 0.9])
  const progress = useMotionValue(0)

  const set = (id: string | null) => {
    if (id) lastOpened.current = id
    setInner(id)
    onValueChange?.(id)
  }
  const morph = reduced ? transitions.instant : transitions.layout
  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    const max = el.scrollHeight - el.clientHeight
    progress.set(max > 0 ? el.scrollTop / max : 0)
  }
  const wheelPull = useRef(0)
  const wheelTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(wheelTimer.current), [])
  /** Trackpad: pulling past the top shrinks and drops the sheet, then closes past a threshold. */
  const onWheel = (e: WheelEvent<HTMLElement>) => {
    const el = e.currentTarget
    if (el.scrollTop > 0 && wheelPull.current === 0) return
    if (e.deltaY >= 0 && wheelPull.current === 0) return
    wheelPull.current = Math.max(0, wheelPull.current - e.deltaY)
    pull.set(wheelPull.current * 0.6)
    window.clearTimeout(wheelTimer.current)
    wheelTimer.current = window.setTimeout(() => {
      const total = wheelPull.current
      wheelPull.current = 0
      if (total > 200) set(null)
      else animate(pull, 0, reduced ? transitions.instant : transitions.enter)
    }, 140)
  }
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 600) set(null)
  }

  return (
    <Dialog.Root open={!!open} onOpenChange={(o) => { if (!o) set(null) }}>
      <section className={cx(styles.root, className)} style={{ '--ratio': aspectRatio } as CSSProperties} data-house="" aria-label="Field notes">
        <header className={styles.head}>
          <h2 className={styles.heading}>Field notes</h2>
          <span className={styles.chip}>Sample notes</span>
        </header>
        <ul className={styles.list}>
          {items.map((item, index) => (
            <li key={item.id} className={styles.item}>
              <button
                ref={(n) => { if (n) rowRefs.current.set(item.id, n); else rowRefs.current.delete(item.id) }}
                type="button"
                className={styles.row}
                aria-haspopup="dialog"
                aria-expanded={openId === item.id}
                onClick={() => set(item.id)}
              >
                <span className={styles.index} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <motion.span layoutId={`${uid}-${item.id}`} transition={morph} className={styles.thumb} style={{ borderRadius: 'var(--frame-radius)' }}>
                  <img className={styles.photo} src={item.image} alt="" draggable={false} />
                </motion.span>
                <span className={styles.text}>
                  <span className={styles.title}>{item.title}</span>
                  {item.meta && <span className={styles.meta}>{item.meta}</span>}
                </span>
                {item.tag && <span className={styles.tag}>{item.tag}</span>}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div {...scrim} className={styles.scrim} data-house="" />
            </Dialog.Overlay>
            <Dialog.Content
              asChild
              forceMount
              aria-describedby={undefined}
              onCloseAutoFocus={(e) => { e.preventDefault(); const id = lastOpened.current; if (id) rowRefs.current.get(id)?.focus() }}
            >
              <div className={styles.stage} style={{ '--ratio': aspectRatio } as CSSProperties} data-house="">
                <motion.article
                  className={styles.sheet}
                  style={{ y: pull, scale: pullScale }}
                  initial={reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={transitions.enter}
                  drag="y"
                  dragControls={controls}
                  dragListener={false}
                  dragConstraints={{ top: 0, bottom: 0 }}
                  dragElastic={{ top: 0, bottom: 0.7 }}
                  onDragEnd={onDragEnd}
                  onScroll={onScroll}
                  onWheel={onWheel}
                >
                  <div className={styles.band}>
                    <div className={styles.grab} onPointerDown={(e) => controls.start(e)}>
                      <Dialog.Title className={styles.sheetTitle}>{open.title}</Dialog.Title>
                    </div>
                    <Dialog.Close asChild>
                      <motion.button
                        type="button"
                        className={styles.close}
                        aria-label={closeLabel}
                        initial={reduced ? false : { opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ ...transitions.enter, delay: reduced ? 0 : duration.considered }}
                      >
                        <X size={iconSize.md} aria-hidden="true" />
                      </motion.button>
                    </Dialog.Close>
                    <motion.div className={styles.progress} style={{ scaleX: progress }} aria-hidden="true" />
                  </div>
                  <motion.div
                    layoutId={`${uid}-${open.id}`}
                    transition={morph}
                    className={styles.hero}
                    style={{ borderRadius: 'var(--frame-radius)' }}
                    onPointerDown={(e) => controls.start(e)}
                  >
                    <img className={styles.photo} src={open.image} alt={open.imageAlt ?? ''} draggable={false} />
                  </motion.div>
                  <motion.div
                    className={styles.article}
                    initial={reduced ? false : { opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...transitions.page, delay: reduced ? 0 : duration.standard }}
                  >
                    <dl className={styles.margin}>
                      {open.author && (
                        <>
                          <dt className={styles.label}>Written by</dt>
                          <dd className={styles.byline}>
                            <img className={styles.avatar} src={v2Avatar(open.author.name)} alt="" />
                            <span className={styles.author}>{open.author.name}</span>
                          </dd>
                          {open.author.date && (
                            <>
                              <dt className={styles.label}>Filed</dt>
                              <dd className={styles.value}>{open.author.date}</dd>
                            </>
                          )}
                        </>
                      )}
                      {open.tag && (
                        <>
                          <dt className={styles.label}>Topic</dt>
                          <dd className={styles.value}>{open.tag}</dd>
                        </>
                      )}
                      {open.meta && (
                        <>
                          <dt className={styles.label}>Length</dt>
                          <dd className={styles.value}>{open.meta}</dd>
                        </>
                      )}
                    </dl>
                    <div className={styles.prose}>{open.body}</div>
                  </motion.div>
                </motion.article>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  )
}
