'use client'
import { AnimatePresence, motion, type PanInfo } from 'motion/react'
import { ArrowLeft, ArrowRight, BookOpen, X } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { defocus, transitions } from '../../design-system/motion/presets'
import { blur, distance, iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { sceneArt, type Scene } from './testimonial-stories-art'
import { useReveal } from './customer-logos-reveal'
import styles from './testimonial-stories.module.css'

/** One story: a person, their role and a quote. Sample data, not real customers. */
export type Perspective = {
  id: string
  name: string
  role: string
  quote: string
  /** Longer paragraphs for the reading view. The Read button is left out without them. */
  story?: string[]
  /** Portrait URL. A drawn sample portrait is used when omitted. */
  portrait?: string
}

export interface TestimonialStoriesProps {
  /** Stories in order. Invented people by default. */
  items?: Perspective[]
  /** Heading above the stories. */
  caption?: string
  /** Called when the active person changes. */
  onPerspectiveChange?: (perspective: { id: string; name: string }) => void
  /** Appended to the root section. */
  className?: string
}

const stories: Perspective[] = [
  {
    id: 'sofia', name: 'Sofia Lindqvist', role: 'Product designer, Northwind', quote: 'We used to check three inboxes. Now Monday triage takes ten minutes.',
    story: ['Requests arrived by email, in chat and on calls, and each of us kept a private list. Nobody could say what had been promised.', 'We moved them into one queue with a named owner on every line. Monday became a short read through instead of a hunt.'],
  },
  {
    id: 'daniel', name: 'Daniel Okafor', role: 'Head of support, Halcyon', quote: 'The handover to engineering stopped being a meeting. The ticket carries everything.',
    story: ['Before, we retold every bug out loud and details fell out on the way.', 'Now the steps, the screenshots and the customer thread travel together, and engineering asks fewer questions.'],
  },
  {
    id: 'hana', name: 'Hana Kobayashi', role: 'Operations lead, Fernway', quote: 'I can answer “where is it?” without asking anyone. That gave me my afternoons back.',
    story: ['Half my day was chasing updates for other people.', 'The status page for each project is written by the work itself, so I share a link and get on with mine.'],
  },
]

const scenes: Scene[] = ['window', 'studio', 'evening']

/** Portrait led stories: a large portrait and quote that change together, with a reading view that opens the longer story. */
export function TestimonialStories({ items = stories, caption = 'Teams in their own words', onPerspectiveChange, className }: TestimonialStoriesProps) {
  const reduced = useReducedMotion()
  const reveal = useReveal<HTMLElement>()
  const uid = useId()
  const [at, setAt] = useState(0)
  const [dir, setDir] = useState(1)
  const [reading, setReading] = useState(false)
  const steps = useRef<Array<HTMLButtonElement | null>>([])
  const count = items.length
  const index = Math.min(at, Math.max(0, count - 1))
  const story = items[index]
  if (!story) return null

  const portrait = story.portrait ?? sceneArt(scenes[index % scenes.length])
  const go = (i: number, way: number, focus = false) => {
    const next = (i + count) % count
    if (next === index) return
    setDir(way)
    setAt(next)
    onPerspectiveChange?.({ id: items[next].id, name: items[next].name })
    if (focus) steps.current[next]?.focus()
  }
  const onKey = (e: KeyboardEvent) => {
    const next = { ArrowRight: [index + 1, 1], ArrowLeft: [index - 1, -1], Home: [0, -1], End: [count - 1, 1] }[e.key]
    if (!next) return
    e.preventDefault()
    go(next[0], next[1], true)
  }
  const swipe = (_: unknown, info: PanInfo) => {
    const travel = info.offset.x + info.velocity.x * 0.1
    if (Math.abs(travel) > 60) go(index + (travel < 0 ? 1 : -1), travel < 0 ? 1 : -1)
  }
  const shift = reduced ? 0 : distance.lg * dir

  return (
    <section className={cx(styles.root, className)} aria-labelledby={`${uid}-title`} data-house="" {...reveal}>
      <h2 id={`${uid}-title`} className={styles.caption}>{caption}</h2>
      <div className={styles.card} data-reading={reading || undefined}>
        <motion.div className={styles.stage} onPanEnd={swipe}>
          <AnimatePresence initial={false}>
            <motion.img
              key={story.id}
              className={styles.portrait}
              src={portrait}
              alt={`Portrait of ${story.name}`}
              draggable={false}
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.06, x: shift }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0 }}
              transition={reduced ? transitions.instant : transitions.page}
            />
          </AnimatePresence>
        </motion.div>

        <div className={styles.side}>
          <div className={styles.read} id={`${uid}-story`} aria-live="polite">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.figure
                key={story.id}
                className={styles.figure}
                initial={{ opacity: 0, x: shift, filter: defocus(blur.soft) }}
                animate={{ opacity: 1, x: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
                exit={{ opacity: 0, transition: transitions.instant }}
                transition={reduced ? transitions.instant : transitions.enter}
              >
                <blockquote className={styles.quote}>“{story.quote}”</blockquote>
                <figcaption className={styles.who}>
                  <span className={styles.name}>{story.name}</span>
                  <span className={styles.role}>{story.role}</span>
                </figcaption>
              </motion.figure>
            </AnimatePresence>
            <AnimatePresence initial={false}>
              {reading && story.story && (
                <motion.div key="long" className={styles.longWrap} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                  <div className={styles.long}>
                    {story.story.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {story.story && (
            <Button type="button" variant="secondary" className={styles.toggle} aria-expanded={reading} aria-controls={`${uid}-story`} onClick={() => setReading((v) => !v)} onKeyDown={(e) => { if (e.key === 'Escape') setReading(false) }}>
              {reading ? <X size={iconSize.md} aria-hidden="true" /> : <BookOpen size={iconSize.md} aria-hidden="true" />}
              {reading ? 'Close story' : 'Read the story'}
            </Button>
          )}

          <div className={styles.controls}>
            <div className={styles.steps} role="group" aria-label="Choose a story" onKeyDown={onKey}>
              <ElasticIndicator selector='[aria-current="true"]' className={styles.current} />
              {items.map((item, i) => (
                // reuse-ok: each short bar is one story; Pagination shows numbered pages.
                <button key={item.id} ref={(node) => { steps.current[i] = node }} type="button" className={styles.step} aria-label={item.name} title={item.name} aria-current={i === index ? 'true' : undefined} tabIndex={i === index ? 0 : -1} onClick={() => go(i, i > index ? 1 : -1)} />
              ))}
            </div>
            <div className={styles.arrows}>
              <Button type="button" variant="secondary" iconOnly aria-label="Previous story" onClick={() => go(index - 1, -1)}><ArrowLeft size={iconSize.md} aria-hidden="true" /></Button>
              <Button type="button" variant="secondary" iconOnly aria-label="Next story" onClick={() => go(index + 1, 1)}><ArrowRight size={iconSize.md} aria-hidden="true" /></Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
