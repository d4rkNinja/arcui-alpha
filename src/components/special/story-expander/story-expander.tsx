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
import { articleArt } from './story-expander-art'
import styles from './story-expander.module.css'

export interface ArticleItem {
  /** Unique id. */
  id: string
  /** Headline of the article. */
  title: string
  /** Short label in the chip on the card. */
  tag?: string
  /** Reading time or similar, shown under the title. */
  meta?: string
  /** Picture address. Keep every picture at the aspectRatio so the morph never distorts. */
  image: string
  /** Description of the picture. */
  imageAlt?: string
  /** Article content. */
  body: ReactNode
  /** Author shown above the body. */
  author?: { name: string; date?: string }
}

/** Earlier name of ArticleItem. */
export type Story = ArticleItem

export interface StoryExpanderProps {
  /** Each item has id, title, image, imageAlt, body, and optional tag, meta and author. */
  items?: ArticleItem[]
  /** Id of the open article. Leave it out for uncontrolled use. */
  value?: string | null
  /** Initially open article when uncontrolled. */
  defaultValue?: string | null
  /** Called when an article opens or closes. */
  onValueChange?: (id: string | null) => void
  /** Ratio of the card and the picture at the top of the article. They match, so the morph is a pure scale. */
  aspectRatio?: number
  /** Accessible name of the close button. */
  closeLabel?: string
  /** Extra class on the root. */
  className?: string
}

const sample: ArticleItem[] = [
  {
    id: 'release', tag: 'Planning', title: 'Planning the spring release', meta: '6 min read', image: articleArt.ridges, imageAlt: 'Layered hills under an orange sunset',
    author: { name: 'Maya Chen', date: 'Mar 4' },
    body: (
      <>
        <p>We start a release by writing down what we will not do. This spring that list is longer than the plan, which is how we like it.</p>
        <p>Three projects made the cut: shared views, a faster import and a calmer notification inbox. Each has one owner and a date for its first demo.</p>
        <blockquote>If a project has no demo date, it is still an idea.</blockquote>
        <p>We review the plan every other Friday. Anything that slips twice gets smaller before it gets a new date.</p>
      </>
    ),
  },
  {
    id: 'offsite', tag: 'Team', title: 'Three days by the water', meta: '4 min read', image: articleArt.harbour, imageAlt: 'A row of painted houses along a harbour',
    author: { name: 'Tomas Ortega', date: 'Feb 19' },
    body: (
      <>
        <p>Our offsite had one rule: no slides before lunch. Mornings were for walking and talking through the problems that never fit in a meeting.</p>
        <p>Afternoons were for building. Two pairs swapped areas for a day and both came back with a list of rough edges the owners had stopped noticing.</p>
        <blockquote>Borrowing someone else's screen for a day is the cheapest review we have.</blockquote>
        <p>We will do the swap again in June, this time without leaving the office.</p>
      </>
    ),
  },
  {
    id: 'views', tag: 'Changelog', title: 'Shared views are here', meta: '2 min read', image: articleArt.desk, imageAlt: 'A desk with a screen, a lamp and a plant by a window',
    author: { name: 'Priya Nair', date: 'Feb 12' },
    body: (
      <>
        <p>You can now save a filtered list and share it with your team. The view keeps its filters, sort order and visible columns.</p>
        <p>Anyone with access to the project can open a shared view. Only the person who made it, or a project admin, can change it.</p>
        <blockquote>Save the question once, and stop rebuilding it every Monday.</blockquote>
        <p>Personal views stay private. To share one, open it and choose Share from the view menu.</p>
      </>
    ),
  },
  {
    id: 'oncall', tag: 'Engineering', title: 'A quieter on-call week', meta: '5 min read', image: articleArt.city, imageAlt: 'City towers with lit windows at night',
    author: { name: 'Jonas Weber', date: 'Jan 30' },
    body: (
      <>
        <p>Last autumn most of our pages fired for things that fixed themselves. People learned to ignore them, which is the worst habit an alert can teach.</p>
        <p>We gave every alert an owner and a written first step. Alerts that had neither were turned into dashboard lines.</p>
        <blockquote>A page should mean that someone needs to do something now.</blockquote>
        <p>We still look at the list monthly, because new services bring new noise.</p>
      </>
    ),
  },
]

/** Story cards that open into full articles. The card grows into the top of a reading sheet and shrinks back into its slot. */
export function StoryExpander({
  items = sample, value, defaultValue = null, onValueChange, aspectRatio = 4 / 3, closeLabel = 'Close article', className,
}: StoryExpanderProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const [inner, setInner] = useState<string | null>(defaultValue)
  const openId = value === undefined ? inner : value
  const open = items.find((i) => i.id === openId) ?? null
  const rowRefs = useRef(new Map<string, HTMLButtonElement>())
  const closeRef = useRef<HTMLButtonElement>(null)
  const lastOpened = useRef<string | null>(null)
  const [returning, setReturning] = useState<string | null>(null)
  const controls = useDragControls()
  const pull = useMotionValue(0)
  const pullScale = useTransform(pull, [0, 320], [1, 0.9])
  const progress = useMotionValue(0)

  const set = (id: string | null) => {
    if (id) lastOpened.current = id
    setReturning(id ?? lastOpened.current)
    if (id) { progress.set(0); pull.set(0) }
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
  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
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
      <section className={cx(styles.root, className)} style={{ '--ratio': aspectRatio } as CSSProperties} data-house="" aria-label="Journal">
        <header className={styles.head}>
          <h2 className={styles.heading}>Journal</h2>
          <span className={styles.note}>Sample posts</span>
        </header>
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item.id} className={styles.item} data-returning={(!open && returning === item.id) || undefined}>
              <button
                ref={(n) => { if (n) rowRefs.current.set(item.id, n); else rowRefs.current.delete(item.id) }}
                type="button"
                className={styles.row}
                aria-haspopup="dialog"
                aria-expanded={openId === item.id}
                onClick={() => set(item.id)}
              >
                <motion.span layoutId={`${uid}-${item.id}`} transition={morph} layoutCrossfade={false} className={styles.cover} style={{ borderRadius: 'var(--radius-surface)' }}>
                  <img className={styles.photo} src={item.image} alt="" draggable={false} />
                  {item.tag && <span className={styles.tag}>{item.tag}</span>}
                  <span className={styles.caption}>
                    <span className={styles.title}>{item.title}</span>
                    {item.meta && <span className={styles.meta}>{item.meta}</span>}
                  </span>
                </motion.span>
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
              onOpenAutoFocus={(e) => { e.preventDefault(); closeRef.current?.focus({ preventScroll: true }) }}
              onCloseAutoFocus={(e) => { e.preventDefault(); const id = lastOpened.current; if (id) rowRefs.current.get(id)?.focus({ preventScroll: true }) }}
            >
              <div className={styles.stage} style={{ '--ratio': aspectRatio } as CSSProperties} data-house="">
                <motion.article
                  className={styles.sheet}
                  style={{ y: pull, scale: pullScale }}
                  drag="y"
                  dragControls={controls}
                  dragListener={false}
                  dragConstraints={{ top: 0, bottom: 0 }}
                  dragElastic={{ top: 0, bottom: 0.7 }}
                  onDragEnd={onDragEnd}
                >
                  <motion.div
                    className={styles.surface}
                    aria-hidden="true"
                    initial={reduced ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, transition: transitions.instant }}
                    transition={transitions.enter}
                  />
                  <motion.div layoutScroll className={styles.scroller} onScroll={onScroll} onWheel={onWheel} tabIndex={-1}>
                    <div className={styles.chrome}>
                      <motion.div className={styles.progress} style={{ scaleX: progress }} exit={{ opacity: 0, transition: transitions.instant }} aria-hidden="true" />
                      <Dialog.Close asChild>
                        <motion.button
                          ref={closeRef}
                          type="button"
                          className={styles.close}
                          aria-label={closeLabel}
                          initial={reduced ? false : { opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, transition: transitions.exit }}
                          transition={{ ...transitions.enter, delay: reduced ? 0 : duration.standard }}
                        >
                          <X size={iconSize.md} aria-hidden="true" />
                        </motion.button>
                      </Dialog.Close>
                    </div>
                    <motion.div
                      layoutId={`${uid}-${open.id}`}
                      transition={morph}
                      layoutCrossfade={false}
                      className={cx(styles.cover, styles.hero)}
                      style={{ borderRadius: 'var(--radius-surface)' }}
                      onPointerDown={(e) => controls.start(e)}
                    >
                      <img className={styles.photo} src={open.image} alt={open.imageAlt ?? ''} draggable={false} />
                      {open.tag && <span className={styles.tag}>{open.tag}</span>}
                      <span className={styles.caption}>
                        <Dialog.Title className={styles.title}>{open.title}</Dialog.Title>
                        {open.meta && <span className={styles.meta}>{open.meta}</span>}
                      </span>
                    </motion.div>
                    <motion.div
                      className={styles.article}
                      initial={reduced ? false : { opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, transition: transitions.instant }}
                      transition={{ ...transitions.page, delay: reduced ? 0 : duration.fast }}
                    >
                      {open.author && (
                        <p className={styles.byline}>
                          <img className={styles.avatar} src={v2Avatar(open.author.name)} alt="" />
                          <span className={styles.author}>{open.author.name}</span>
                          {open.author.date && <span className={styles.date}>{open.author.date}</span>}
                        </p>
                      )}
                      <div className={styles.prose}>{open.body}</div>
                    </motion.div>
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
