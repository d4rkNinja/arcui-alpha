'use client'
import { AnimatePresence, motion, type Variants } from 'motion/react'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/actions/button/button'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { artViewBox, scenes, type ArtShape } from './onboarding-card-art'
import styles from './onboarding-card.module.css'

export interface OnboardingStep {
  title: string
  body: string
}

const sampleSteps: OnboardingStep[] = [
  { title: 'Label the first seed tray', body: 'Give the tray a name and a sowing date so every cell can be traced back to its batch.' },
  { title: 'Add the potting crew', body: 'List who waters, who repots and who signs off, so each bench has one person to ask.' },
  { title: 'Link the watering schedule', body: 'Connect the tap timers to the trays. Dry benches then show up on the morning round.' },
  { title: 'Walk the greenhouse', body: 'Tick each row once it is labelled, watered and counted. Then open the shed for the day.' },
]

const parts: Variants = {
  hidden: { opacity: 0, y: 10 },
  shown: { opacity: 1, y: 0, transition: transitions.gesture },
}
const group: Variants = { hidden: {}, shown: { transition: { staggerChildren: stagger.line } } }

function Shape({ shape, reduced, order }: { shape: ArtShape; reduced: boolean; order: number }) {
  const cls = styles[shape.tone]
  if (shape.kind === 'rect') return <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.r} className={cls} />
  if (shape.kind === 'circle') return <circle cx={shape.cx} cy={shape.cy} r={shape.r} className={cls} />
  if (shape.kind === 'ellipse') return <ellipse cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} className={cls} />
  if (shape.draw) {
    return (
      <motion.path
        d={shape.d}
        className={cls}
        initial={reduced ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={reduced ? transitions.instant : { ...transitions.page, delay: stagger.line * 4 + order * stagger.line }}
      />
    )
  }
  return <path d={shape.d} className={cls} />
}

function Scene({ index, reduced }: { index: number; reduced: boolean }) {
  const scene = scenes[Math.min(index, scenes.length - 1)]
  return (
    <motion.svg key={index} className={styles.art} viewBox={artViewBox} aria-hidden="true" variants={group} initial={reduced ? false : 'hidden'} animate="shown">
      {scene.map((part, order) => (
        <motion.g key={part.key} variants={reduced ? undefined : parts}>
          {part.shapes.map((shape, i) => <Shape key={i} shape={shape} reduced={reduced} order={order} />)}
        </motion.g>
      ))}
    </motion.svg>
  )
}

/** A short setup tour for a plant nursery: a vertical step index on the left, a drawing and short copy on the right, and Back and Next below. */
export function OnboardingCard({ onDone, steps = sampleSteps, className }: {
  /** Called when the tour is finished or skipped. */
  onDone?: () => void
  /** The tour steps. Up to four have a drawing. */
  steps?: OnboardingStep[]
  /** Extra class on the root element. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const [at, setAt] = useState(0)
  const [dir, setDir] = useState(1)
  const [finished, setFinished] = useState(false)
  const last = at === steps.length - 1
  const step = steps[at]
  const go = (to: number) => { setDir(to > at ? 1 : -1); setAt(to) }
  const finish = () => { setFinished(true); onDone?.() }
  const slide = {
    initial: reduced ? false as const : { opacity: 0, x: 16 * dir },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -16 * dir, transition: reduced ? transitions.instant : transitions.exit },
    transition: reduced ? transitions.instant : transitions.enter,
  }
  const reach = finished ? 1 : steps.length > 1 ? at / (steps.length - 1) : 0

  return (
    <section className={cx(styles.root, className)} data-house="" aria-label="Nursery setup tour">
      <header className={styles.head}>
        <h2 className={styles.heading}>{finished ? 'The shed is ready' : 'Set up the potting shed'}</h2>
        <div className={styles.headEnd}>
          <span className={styles.count}>{finished ? `${steps.length} of ${steps.length} done` : `Part ${at + 1} of ${steps.length}`}</span>
          {!finished && <Button variant="ghost" size="sm" onClick={finish}>Not now</Button>}
        </div>
      </header>

      <div className={styles.main}>
        <nav className={styles.index} aria-label="Setup steps">
          <span className={styles.rail} aria-hidden="true">
            <motion.span className={styles.railFill} initial={false} animate={{ scaleY: reach }} transition={reduced ? transitions.instant : transitions.layout} />
          </span>
          <ol className={styles.steps}>
            {steps.map((s, i) => {
              const state = finished || i < at ? 'done' : i === at ? 'now' : 'next'
              return (
                <li key={s.title} className={styles.stepItem}>
                  {/* reuse-ok: any part can be opened from here; Stepper only returns to completed steps */}
                  <button type="button" className={styles.stepButton} data-state={state} aria-label={`${state === 'done' ? '' : `${i + 1} `}${s.title}, part ${i + 1} of ${steps.length}`} aria-current={!finished && i === at ? 'step' : undefined} onClick={() => { setFinished(false); go(i) }}>
                    <span className={styles.marker} aria-hidden="true">{state === 'done' ? <Check size={iconSize.xs} /> : i + 1}</span>{' '}
                    <span className={styles.stepTitle} aria-hidden="true">{s.title}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>

        <div className={styles.panel}>
          <div className={styles.stage}>
            <AnimatePresence mode="popLayout" initial={false}>
              {finished ? (
                <motion.div key="done" className={styles.doneMark} initial={reduced ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={reduced ? transitions.instant : transitions.gesture}>
                  <Check size={32} aria-hidden="true" />
                </motion.div>
              ) : (
                <motion.div key={at} className={styles.scene} exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.exit }}>
                  <Scene index={at} reduced={reduced} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className={styles.copy}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={finished ? 'done' : at} {...slide}>
                <h3 className={styles.title}>{finished ? 'Every bench is labelled and watered' : step.title}</h3>
                <p className={styles.text}>{finished ? 'Trays, crew and timers are set. You can walk the tour again whenever the layout changes.' : step.body}</p>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      <footer className={styles.foot}>
        {finished ? (
          <Button variant="secondary" onClick={() => { setFinished(false); setAt(0); setDir(-1) }}>Start again</Button>
        ) : (
          <>
            <Button variant="secondary" aria-disabled={at === 0 || undefined} onClick={() => { if (at > 0) go(at - 1) }}><ArrowLeft size={iconSize.sm} aria-hidden="true" /> Back</Button>
            <Button onClick={() => (last ? finish() : go(at + 1))}>{last ? 'Open the shed' : <>Next <ArrowRight size={iconSize.sm} aria-hidden="true" /></>}</Button>
          </>
        )}
      </footer>
      <p className={styles.srOnly} role="status" aria-live="polite">{finished ? 'Setup finished.' : `Part ${at + 1} of ${steps.length}: ${step.title}`}</p>
    </section>
  )
}
