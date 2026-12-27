'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { sceneArt, type Scene } from './testimonial-stories-art'
import styles from './testimonial-stories.module.css'

/** One story: a person, their role and studio, and a quote. Sample data, not real students. */
export type Perspective = {
  id: string
  name: string
  role: string
  quote: string
}

export interface TestimonialStoriesProps {
  /** Stories in list order. Invented students by default. */
  items?: Perspective[]
  /** Title in the header band above the stories. */
  caption?: string
  /** Called when the active person changes. */
  onPerspectiveChange?: (perspective: { id: string; name: string }) => void
  /** Appended to the root section. */
  className?: string
}

const stories: Perspective[] = [
  { id: 'marisol', name: 'Marisol Quade', role: 'Studio owner, Quade and Daughters', quote: 'My first gather slumped off the rod. By week six I was selling goblets at the weekend market.' },
  { id: 'dembe', name: 'Dembe Achterberg', role: 'Sculptor, Low Tide Glass', quote: 'The annealing lesson alone saved me a year of cracked work. Nothing sat in the kiln by guesswork again.' },
  { id: 'yusuf', name: 'Yusuf Lindqvist', role: 'Evening student, retired joiner', quote: 'I came for one winter of classes. The bench felt familiar, only hotter, and I never left.' },
]

const scenes: Scene[] = ['glory', 'bench', 'lehr']

/** Student stories: a list of people on the left, the chosen quote on the right, and a drawing of the studio scene it describes. */
export function TestimonialStories({ items = stories, caption = 'Stories from the benches', onPerspectiveChange, className }: TestimonialStoriesProps) {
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
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); go(index + 1, true) }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); go(index - 1, true) }
  }
  const shift = reduced ? 0 : 12
  const motionProps = {
    initial: { opacity: 0, y: shift * dir },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -shift * dir, transition: reduced ? transitions.instant : transitions.exit },
    transition: reduced ? transitions.instant : transitions.enter,
  } as const

  return (
    <section className={cx(styles.root, className)} aria-label="Student stories" data-house="">
      <div className={styles.card}>
        <div className={styles.head}>
          <h2 className={styles.caption}>{caption}</h2>
          <div className={styles.arrows}>
            <Button type="button" variant="secondary" size="sm" iconOnly aria-label="Previous story" onClick={() => go(index - 1)}><ArrowLeft size={iconSize.md} aria-hidden /></Button>
            <Button type="button" variant="secondary" size="sm" iconOnly aria-label="Next story" onClick={() => go(index + 1)}><ArrowRight size={iconSize.md} aria-hidden /></Button>
          </div>
        </div>
        <div className={styles.body}>
          {/* reuse-ok: vertical tabs with a portrait, name and role; Tabs only draws a horizontal pill or underline bar. */}
          <div className={styles.tabs} role="tablist" aria-label="Choose a story" aria-orientation="vertical" onKeyDown={onKey}>
            <GlideHighlight selector='[aria-selected="true"]' className={styles.mark} />
            {items.map((s, i) => (
              // reuse-ok: the whole portrait, name and role row is one tab.
              <button
                key={s.id}
                ref={(node) => { tabs.current[i] = node }}
                type="button"
                role="tab"
                id={`${uid}-tab-${i}`}
                aria-selected={i === index}
                aria-controls={`${uid}-panel`}
                tabIndex={i === index ? 0 : -1}
                className={styles.tab}
                onClick={() => go(i)}
              >
                <img className={styles.avatar} src={v2Avatar(s.name)} alt="" width={36} height={36} loading="lazy" />
                <span className={styles.tabText}>
                  <span className={styles.tabName}>{s.name}</span>
                  <span className={styles.tabRole}>{s.role}</span>
                </span>
              </button>
            ))}
          </div>
          <div className={styles.panel} role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${index}`} aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.figure key={story.id} className={styles.figure} {...motionProps}>
                <blockquote className={styles.quote}>
                  <p>“{story.quote}”</p>
                </blockquote>
                <figcaption className={styles.who}>
                  <img className={styles.plate} src={sceneArt(scenes[index % scenes.length])} alt="" width={120} height={80} loading="lazy" />
                  <span className={styles.whoText}>
                    <span className={styles.name}>{story.name}</span>
                    <span className={styles.role}>{story.role}</span>
                  </span>
                </figcaption>
              </motion.figure>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  )
}
