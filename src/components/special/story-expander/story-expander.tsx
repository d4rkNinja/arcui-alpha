'use client'
import * as Dialog from '@radix-ui/react-dialog'
import { AnimatePresence, animate, motion, useDragControls, useMotionValue, useTransform, type PanInfo } from 'motion/react'
import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type UIEvent, type WheelEvent } from 'react'
import { scrim, transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { art } from '../../../utilities/art'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import styles from './story-expander.module.css'

export interface ArticleItem {
  /** Unique id. */
  id: string
  /** Headline drawn on the photo. */
  title: string
  /** Short label in the pill on the card. */
  tag?: string
  /** Reading time or similar, shown under the title. */
  meta?: string
  /** Photo address. Keep every photo at the aspectRatio so the morph never distorts. */
  image: string
  /** Description of the photo. */
  imageAlt?: string
  /** Article content. */
  body: ReactNode
  /** Author line shown above the body. */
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
  /** Ratio of the card and the article hero. They match, so the morph is a pure scale. */
  aspectRatio?: number
  /** Accessible name of the close button. */
  closeLabel?: string
  /** Extra class on the root. */
  className?: string
}

const sample: ArticleItem[] = [
  {
    id: 'summer-house', tag: 'Case study', title: 'A house built for summer', meta: '5 min read', image: art.coast, imageAlt: 'A modern glass house beside a long pool',
    author: { name: 'Jasmine Brooks', date: 'Sep 18, 2026' },
    body: (
      <>
        <p>The brief was simple and a little unreasonable: all glass on the south side, no air conditioning, and a pool that feels like part of the living room.</p>
        <p>We started with the roof. A deep overhang shades the glass from the high summer sun but lets the low winter light reach the back wall, which is poured concrete and holds the warmth into the evening.</p>
        <blockquote>The pool does half the work. Air crossing the water drops a few degrees before it reaches the house.</blockquote>
        <p>Every pane opens. On a still day the house breathes through the long side; when the wind turns, the clerestory at the back pulls warm air up and out.</p>
        <p>After two summers the owners have not once wished for a thermostat. The electricity bill is lower than the apartment they left.</p>
      </>
    ),
  },
  {
    id: 'lisbon', tag: 'Travel', title: 'Three slow days in Lisbon', meta: '4 min read', image: art.lamp, imageAlt: 'A yellow tram on a steep street',
    author: { name: 'Mateus Rocha', date: 'Aug 30, 2026' },
    body: (
      <>
        <p>Start at the top of the hill before the trams fill up. The light is low, the streets are quiet and the river is the color of slate.</p>
        <p>Spend the middle day on foot. Every stair leads somewhere, and the best lunch is always the place without a menu in English.</p>
        <blockquote>Plan one thing a day and let the city fill in the rest.</blockquote>
        <p>On the last evening, take the ferry across and watch the whole waterfront turn gold from the other side.</p>
      </>
    ),
  },
  {
    id: 'menus', tag: 'Changelog', title: 'Live menus', meta: '2 min read', image: art.vase, imageAlt: 'A plated dish being finished with tweezers',
    author: { name: 'Priya Nair', date: 'Sep 2, 2026' },
    body: (
      <>
        <p>Menus now update the moment the kitchen changes them. A sold out dish disappears from every table at once.</p>
        <p>Prices, allergens and photos live in one place, so the printed card and the screen can never disagree.</p>
        <blockquote>The kitchen edits once and every guest sees it.</blockquote>
        <p>Staff can pin a special to the top of the menu for a single service and it clears itself afterwards.</p>
      </>
    ),
  },
  {
    id: 'seasons', tag: 'Essay', title: 'Planning in seasons', meta: '6 min read', image: art.mountains, imageAlt: 'Misty ridges at sunset',
    author: { name: 'Owen Hale', date: 'Sep 9, 2026' },
    body: (
      <>
        <p>Quarterly plans assume the world holds still for three months. Seasons are a better unit: they have a mood, a pace and a natural end.</p>
        <p>In a growth season we ship and measure. In a harvest season we finish and tidy. In winter we rest, read and decide what to plant next.</p>
        <blockquote>A team that never rests is only slow in a different way.</blockquote>
        <p>Name the season at the start of each cycle and say out loud what it is for. Most disagreements about priority turn out to be disagreements about season.</p>
      </>
    ),
  },
]

/** A grid of story cards. A card morphs into a full scrolling article and shrinks back into its slot. */
export function StoryExpander({
  items = sample, value, defaultValue = null, onValueChange, aspectRatio = 4 / 3, closeLabel = 'Close article', className,
}: StoryExpanderProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const [inner, setInner] = useState<string | null>(defaultValue)
  const openId = value === undefined ? inner : value
  const open = items.find((i) => i.id === openId) ?? null
  const cardRefs = useRef(new Map<string, HTMLButtonElement>())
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
  const morph = reduced ? { duration: duration.instant } : transitions.layout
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
      else animate(pull, 0, reduced ? { duration: duration.instant } : { duration: duration.standard, ease: easing.enter })
    }, 140)
  }
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 600) set(null)
  }

  return (
    <Dialog.Root open={!!open} onOpenChange={(o) => { if (!o) set(null) }}>
      <div className={cx(styles.root, className)} style={{ '--ratio': aspectRatio } as CSSProperties}>
        <div className={styles.grid}>
          {items.map((item) => (
            <motion.button
              key={item.id}
              ref={(n) => { if (n) cardRefs.current.set(item.id, n); else cardRefs.current.delete(item.id) }}
              layoutId={`${uid}-${item.id}`}
              transition={morph}
              type="button"
              className={styles.card}
              aria-haspopup="dialog"
              aria-expanded={openId === item.id}
              onClick={() => set(item.id)}
              whileTap={reduced ? undefined : { scale: 0.985 }}
              style={{ borderRadius: 'var(--radius-surface)' }}
            >
              <img className={styles.photo} src={item.image} alt="" draggable={false} />
              <span className={styles.shade} aria-hidden="true" />
              {item.tag && <span className={styles.tag}>{item.tag}</span>}
              <motion.span layout="position" transition={morph} className={styles.caption}>
                <span className={styles.title}>{item.title}</span>
                {item.meta && <span className={styles.meta}>{item.meta}</span>}
              </motion.span>
            </motion.button>
          ))}
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div {...scrim} className={styles.scrim} />
            </Dialog.Overlay>
            <Dialog.Content
              asChild
              forceMount
              aria-describedby={undefined}
              onCloseAutoFocus={(e) => { e.preventDefault(); const id = lastOpened.current; if (id) cardRefs.current.get(id)?.focus() }}
            >
              <div className={styles.stage} style={{ '--ratio': aspectRatio } as CSSProperties}>
                <motion.article
                  layoutId={`${uid}-${open.id}`}
                  transition={morph}
                  className={styles.sheet}
                  style={{ borderRadius: 'var(--radius-surface)', y: pull, scale: pullScale }}
                  drag="y"
                  dragControls={controls}
                  dragListener={false}
                  dragConstraints={{ top: 0, bottom: 0 }}
                  dragElastic={{ top: 0, bottom: 0.7 }}
                  onDragEnd={onDragEnd}
                  onScroll={onScroll}
                  onWheel={onWheel}
                >
                  <motion.div className={styles.progress} style={{ scaleX: progress }} aria-hidden="true" />
                  <div className={styles.closeRow}>
                    <Dialog.Close asChild>
                      <motion.button
                        type="button"
                        className={styles.close}
                        aria-label={closeLabel}
                        initial={reduced ? false : { opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: duration.standard, ease: easing.enter, delay: reduced ? 0 : duration.considered }}
                      >
                        <X size={16} aria-hidden="true" />
                      </motion.button>
                    </Dialog.Close>
                  </div>
                  <div className={styles.hero} onPointerDown={(e) => controls.start(e)}>
                    <img className={styles.photo} src={open.image} alt={open.imageAlt ?? ''} draggable={false} />
                    <span className={styles.shade} aria-hidden="true" />
                    <motion.div layout="position" transition={morph} className={styles.caption}>
                      <Dialog.Title className={styles.title}>{open.title}</Dialog.Title>
                      {open.meta && <span className={styles.meta}>{open.meta}</span>}
                    </motion.div>
                  </div>
                  <motion.div
                    className={styles.article}
                    initial={reduced ? false : { opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: duration.considered, ease: easing.enter, delay: reduced ? 0 : duration.standard }}
                  >
                    {open.author && (
                      <div className={styles.byline}>
                        <img className={styles.avatar} src={v2Avatar(open.author.name)} alt="" />
                        <span className={styles.author}>{open.author.name}</span>
                        {open.author.date && <span className={styles.date}>{open.author.date}</span>}
                      </div>
                    )}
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
