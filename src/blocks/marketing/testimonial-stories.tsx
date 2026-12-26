'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { portrait } from '../team/team-grid-portraits'
import styles from './testimonial-stories.module.css'

/** One story: a person, their role and company, and a quote. Sample data, not real customers. */
export type Perspective = {
  id: string
  name: string
  role: string
  quote: string
}

export interface TestimonialStoriesProps {
  /** Stories in tab order. Placeholder people by default. */
  items?: Perspective[]
  /** Short line above the quote. */
  caption?: string
  /** Called when the active person changes. */
  onPerspectiveChange?: (perspective: { id: string; name: string }) => void
  /** Appended to the root section. */
  className?: string
}

const stories: Perspective[] = [
  { id: 'emma', name: 'Emma Collins', role: 'Product designer, Northwind', quote: 'We used to check three inboxes. Now Monday triage takes ten minutes.' },
  { id: 'marcus', name: 'Marcus Johnson', role: 'Frontend engineer, Harbor', quote: 'Every screen finally looks like one product, and the motion respects our users.' },
  { id: 'ava', name: 'Ava Mitchell', role: 'Design lead, Fieldnote', quote: 'Handoff went from days to an afternoon, with nothing lost on the way.' },
]

/** Portrait-led stories with a tab list of people and a quote panel. */
export function TestimonialStories({ items = stories, caption = 'Teams using Beacon', onPerspectiveChange, className }: TestimonialStoriesProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [at, setAt] = useState(0)
  const [dir, setDir] = useState(1)
  const tabs = useRef<Array<HTMLButtonElement | null>>([])
  const count = items.length
  const index = Math.min(at, Math.max(0, count - 1))
  const story = items[index]
  if (!story) return null

  const go = (i: number, focus = false) => {
    const next = (i + count) % count
    if (next === index) return
    setDir(i > index || (index === count - 1 && next === 0) ? 1 : -1)
    setAt(next)
    onPerspectiveChange?.({ id: items[next].id, name: items[next].name })
    if (focus) tabs.current[next]?.focus()
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1, true) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1, true) }
  }
  const shift = reduced ? 0 : 16
  const motionProps = {
    initial: { opacity: 0, x: shift * dir },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -shift * dir, transition: reduced ? transitions.instant : transitions.exit },
    transition: reduced ? transitions.instant : transitions.enter,
  } as const

  return (
    <section className={cx(styles.root, className)} aria-label="Customer stories">
      <div className={styles.card}>
        <div className={styles.portraitWrap}>
          <AnimatePresence initial={false}>
            <motion.img
              key={story.id}
              className={styles.portrait}
              src={portrait(story.name)}
              alt={`Portrait of ${story.name}`}
              width={327}
              height={328}
              {...motionProps}
            />
          </AnimatePresence>
        </div>
        <div className={styles.content}>
          <p className={styles.caption}>{caption}</p>
          <div className={styles.panel} role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${index}`} aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.figure key={story.id} className={styles.figure} {...motionProps}>
                <blockquote className={styles.quote}>
                  <p>“{story.quote}”</p>
                </blockquote>
                <figcaption className={styles.who}>
                  <span className={styles.name}>{story.name}</span>
                  <span className={styles.role}>{story.role}</span>
                </figcaption>
              </motion.figure>
            </AnimatePresence>
          </div>
          <div className={styles.footer}>
            <LayoutGroup id={uid}>
              <div className={styles.tabs} role="tablist" aria-label="Choose a story" onKeyDown={onKey}>
                {items.map((s, i) => (
                  <button
                    key={s.id}
                    ref={(node) => { tabs.current[i] = node }}
                    type="button"
                    role="tab"
                    id={`${uid}-tab-${i}`}
                    aria-selected={i === index}
                    aria-controls={`${uid}-panel`}
                    aria-label={s.name}
                    tabIndex={i === index ? 0 : -1}
                    className={styles.tab}
                    onClick={() => go(i)}
                  >
                    <span className={styles.dash} aria-hidden>
                      {i === index && <motion.span layoutId="fill" className={styles.fill} transition={reduced ? transitions.instant : transitions.layout} />}
                    </span>
                  </button>
                ))}
              </div>
            </LayoutGroup>
            <div className={styles.arrows}>
              <button type="button" className={styles.arrow} aria-label="Previous story" onClick={() => go(index - 1)}><ArrowLeft size={16} aria-hidden /></button>
              <button type="button" className={styles.arrow} aria-label="Next story" onClick={() => go(index + 1)}><ArrowRight size={16} aria-hidden /></button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
