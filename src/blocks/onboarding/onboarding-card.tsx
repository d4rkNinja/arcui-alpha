'use client'
import { AnimatePresence, motion, type PanInfo } from 'motion/react'
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react'
import { useRef, useCallback, useId, useState, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { draw, gesture, page, transitions } from '../../design-system/motion/presets'
import { distance, iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { artViewBox, scenes } from './onboarding-card-art'
import styles from './onboarding-card.module.css'

export interface OnboardingStep {
  title: string
  body: string
}

const sampleSteps: OnboardingStep[] = [
  { title: 'Create your workspace', body: 'Projects, files and feedback live together in one place.' },
  { title: 'Invite your team', body: 'Add teammates by email and choose what each of them can edit.' },
  { title: 'Connect a repository', body: 'Every pull request gets its own preview to review.' },
  { title: 'Ship your first deploy', body: 'Merge to your main branch and the release goes out.' },
]

function Art({ index, reduced }: { index: number; reduced: boolean }) {
  const scene = scenes[Math.min(index, scenes.length - 1)]
  return (
    <svg className={styles.art} viewBox={artViewBox} aria-hidden="true">
      {scene.pieces.map(([x, y, w, h, r, tone], i) => (
        <motion.rect
          key={i}
          className={styles[tone]}
          initial={false}
          animate={{ attrX: x, attrY: y, width: w, height: h, rx: r }}
          transition={reduced ? transitions.instant : { ...transitions.morph, delay: i * stagger.line * 0.25 }}
        />
      ))}
      <AnimatePresence>
        {scene.stroke && (
          <motion.path
            key={scene.stroke.d}
            d={scene.stroke.d}
            className={scene.stroke.tone === 'accent' ? styles.stroke : styles.onAccent}
            initial={reduced ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            exit={{ opacity: 0, transition: transitions.instant }}
            transition={reduced ? transitions.instant : { ...draw.transition, delay: stagger.line * 4 }}
          />
        )}
      </AnimatePresence>
    </svg>
  )
}

/** A compact first-run card: a drawing that morphs from step to step above a title, one line of copy, progress dots and Back and Next. Swipe the drawing or use the arrow keys on the dots. */
export function OnboardingCard({ onDone, onSkip, steps = sampleSteps, doneTitle = 'You are all set', doneBody = 'Your workspace is ready. This guide stays available from the help menu.', className }: {
  /** Called when the last step is confirmed, and after a skip when `onSkip` is not given. */
  onDone?: () => void
  /** The steps. The first four have their own drawing. */
  steps?: OnboardingStep[]
  /** Called when Skip is pressed. */
  onSkip?: () => void
  /** Heading shown once the steps are finished. */
  doneTitle?: string
  /** Line shown under the finished heading. */
  doneBody?: string
  /** Extra class on the root element. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const id = useId()
  const [at, setAt] = useState(0)
  const [dir, setDir] = useState<1 | -1>(1)
  const [finished, setFinished] = useState(false)
  // The footer swaps whole at the end and on restart, so focus is handed to the button that replaces the pressed one.
  const handFocus = useRef(false)
  const takeFocus = useCallback((node: HTMLButtonElement | null) => {
    if (!node || !handFocus.current) return
    handFocus.current = false
    node.focus({ preventScroll: true })
  }, [])
  if (!steps.length) return null
  const last = at === steps.length - 1
  const step = steps[at]
  const go = (to: number) => {
    const next = Math.max(0, Math.min(steps.length - 1, to))
    if (next === at) return
    setDir(next > at ? 1 : -1)
    setAt(next)
  }
  const finish = (skipped: boolean) => {
    handFocus.current = true
    setDir(1)
    setFinished(true)
    if (skipped && onSkip) onSkip()
    else onDone?.()
  }
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const to = e.key === 'ArrowRight' ? at + 1 : e.key === 'ArrowLeft' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? steps.length - 1 : null
    if (to === null) return
    e.preventDefault()
    go(to)
    const dots = e.currentTarget.querySelectorAll('button')
    dots[Math.max(0, Math.min(steps.length - 1, to))]?.focus()
  }
  const swipe = (_: unknown, info: PanInfo) => {
    const reach = info.offset.x + info.velocity.x / 5
    if (reach < -distance.lg * 4) go(at + 1)
    else if (reach > distance.lg * 4) go(at - 1)
  }
  // The leaving words go at once, so two headings are never read on top of each other.
  const slide = { ...page(dir), exit: { ...page(dir).exit, transition: transitions.instant } }

  return (
    <section className={cx(styles.root, className)} data-house="" aria-labelledby={`${id}-title`}>
      <div className={styles.stage}>
        <motion.div
          className={styles.swipe}
          drag={finished ? false : 'x'}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={gesture.dragElastic}
          dragTransition={gesture.dragTransition}
          onDragEnd={swipe}
        >
          <Art index={finished ? scenes.length - 1 : at} reduced={reduced} />
        </motion.div>
        {!finished && (
          <Button variant="ghost" size="sm" className={styles.skip} onClick={() => finish(true)}>
            Skip
          </Button>
        )}
      </div>

      <div className={styles.body}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={finished ? 'done' : at}
            {...(reduced ? { initial: false as const, exit: { opacity: 0, transition: transitions.instant } } : slide)}
          >
            <h3 id={`${id}-title`} className={styles.title}>{finished ? doneTitle : step.title}</h3>
            <p className={styles.text}>{finished ? doneBody : step.body}</p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className={styles.foot}>
        {finished ? (
          <>
            <span className={styles.spacer} />
            <span>
              <Button ref={takeFocus} variant="secondary" onClick={() => { handFocus.current = true; setDir(-1); setAt(0); setFinished(false) }}>
                <RotateCcw size={iconSize.sm} aria-hidden="true" /> Start again
              </Button>
            </span>
          </>
        ) : (
          <>
            {/* reuse-ok: dots that open any step; Stepper only returns to completed ones */}
            <div className={styles.dots} role="group" aria-label="Steps" onKeyDown={keys}>
              <ElasticIndicator selector='[aria-current="step"] span' className={styles.pill} />
              {steps.map((s, i) => (
                // reuse-ok: Each step dot owns a larger hit area around the moving indicator.
                <button key={s.title} type="button" className={styles.dot} aria-label={`Step ${i + 1} of ${steps.length}: ${s.title}`} aria-current={i === at ? 'step' : undefined} tabIndex={i === at ? 0 : -1} onClick={() => go(i)}>
                  <span />
                </button>
              ))}
            </div>
            <span className={styles.spacer} />
            <AnimatePresence initial={false}>
              {at > 0 && (
                <motion.span key="back" initial={reduced ? false : { opacity: 0, x: distance.sm }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.exit }} transition={reduced ? transitions.instant : transitions.enter}>
                  <Button variant="secondary" className={styles.back} onClick={() => go(at - 1)}>
                    <ArrowLeft size={iconSize.sm} aria-hidden="true" /> Back
                  </Button>
                </motion.span>
              )}
            </AnimatePresence>
            <span>
              <Button ref={takeFocus} onClick={() => (last ? finish(false) : go(at + 1))}>
                {last ? 'Get started' : <>Next <ArrowRight size={iconSize.sm} aria-hidden="true" /></>}
              </Button>
            </span>
          </>
        )}
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">{finished ? doneTitle : `Step ${at + 1} of ${steps.length}: ${step.title}`}</p>
    </section>
  )
}
