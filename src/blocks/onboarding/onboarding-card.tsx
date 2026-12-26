'use client'
import { AnimatePresence, motion, type Variants } from 'motion/react'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { transitions } from '../../design-system/motion/presets'
import { stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import styles from './onboarding-card.module.css'

export interface OnboardingStep {
  title: string
  body: string
}

const sampleSteps: OnboardingStep[] = [
  { title: 'Create your first workspace', body: 'Keep project files and feedback together.' },
  { title: 'Invite your team', body: 'Everyone sees the same page and the same comments.' },
  { title: 'Connect your tools', body: 'Link design files and trackers so nothing is copied by hand.' },
  { title: 'Review and ship', body: 'Check the list, then publish when it all looks right.' },
]

const parts: Variants = {
  hidden: { opacity: 0, y: 10 },
  shown: { opacity: 1, y: 0, transition: transitions.gesture },
}
const group: Variants = { hidden: {}, shown: { transition: { staggerChildren: stagger.line } } }

function Scene({ step, reduced }: { step: number; reduced: boolean }) {
  const g = (children: ReactNode) => (
    <motion.svg key={step} className={styles.art} viewBox="0 0 240 160" aria-hidden="true" variants={group} initial={reduced ? false : 'hidden'} animate="shown">
      {children}
    </motion.svg>
  )
  const item = (children: ReactNode, key?: string) => <motion.g key={key} variants={reduced ? undefined : parts}>{children}</motion.g>
  if (step === 0) {
    return g(
      <>
        {item(<><path d="M120 12v16M112 20h16" className={styles.plusLine} /></>, 'plus')}
        {item(<><rect x="52" y="42" width="34" height="26" rx="8" className={styles.fillAccent} /><rect x="44" y="52" width="152" height="64" rx="12" className={styles.fillAccent} /></>, 'back')}
        {item(<><rect x="44" y="82" width="152" height="64" rx="12" className={styles.panelFront} /><path d="M112 108h16" className={styles.dash} /></>, 'front')}
      </>,
    )
  }
  if (step === 1) {
    return g(
      <>
        {[72, 120, 168].map((x, i) => item(
          <><circle cx={x} cy="66" r="16" className={i === 1 ? styles.fillAccent : styles.person} /><path d={`M${x - 26} 126c0-20 12-32 26-32s26 12 26 32z`} className={i === 1 ? styles.fillAccent : styles.person} /></>, `p${x}`,
        ))}
        {item(<><circle cx="192" cy="40" r="14" className={styles.panelFront} /><path d="M192 33v14M185 40h14" className={styles.plusLine} /></>, 'add')}
      </>,
    )
  }
  if (step === 2) {
    return g(
      <>
        {item(<rect x="34" y="52" width="60" height="56" rx="14" className={styles.panelFront} />, 'a')}
        {item(<rect x="146" y="52" width="60" height="56" rx="14" className={styles.panelFront} />, 'b')}
        {item(<><path d="M94 80h52" className={styles.dashed} /><circle cx="120" cy="80" r="12" className={styles.fillAccent} /><path d="m114 80 4 4 8-8" className={styles.tick} /></>, 'link')}
        {item(<><path d="M52 72h24M52 84h16" className={styles.dash} /><path d="M164 72h24M164 84h16" className={styles.dash} /></>, 'lines')}
      </>,
    )
  }
  return g(
    <>
      {item(<rect x="52" y="22" width="136" height="116" rx="14" className={styles.panelFront} />, 'card')}
      {[48, 76, 104].map((y, i) => item(
        <><circle cx="74" cy={y} r="9" className={styles.fillAccent} /><motion.path d={`m70 ${y} 3 3 6-6`} className={styles.tick} initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={reduced ? { duration: 0 } : { ...transitions.page, delay: 0.3 + i * 0.12 }} /><path d={`M94 ${y}h72`} className={styles.dash} /></>, `r${y}`,
      ))}
    </>,
  )
}

/** A short tour with an illustration that assembles for each step, a progress pill and Back, Next and Skip controls. */
export function OnboardingCard({ onDone, steps = sampleSteps, className }: {
  /** Called when the tour is finished or skipped. */
  onDone?: () => void
  /** The tour steps. Up to four have an illustration. */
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
  const slide = { initial: reduced ? false as const : { opacity: 0, x: 16 * dir }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -16 * dir, transition: reduced ? { duration: 0 } : transitions.exit }, transition: reduced ? { duration: 0 } : transitions.enter }

  return (
    <section className={cx(styles.card, className)} aria-label="Onboarding">
      <div className={styles.stage}>
        {!finished && <Button className={styles.skip} variant="ghost" size="sm" onClick={finish}>Skip</Button>}
        <AnimatePresence mode="popLayout" initial={false}>
          {finished ? (
            <motion.div key="done" className={styles.doneMark} initial={reduced ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={reduced ? { duration: 0 } : transitions.gesture}><Check size={40} aria-hidden="true" /></motion.div>
          ) : (
            <motion.div key={at} className={styles.scene} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }}>
              <Scene step={Math.min(at, 3)} reduced={reduced} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className={styles.body}>
        <div className={styles.copy}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={finished ? 'done' : at} {...slide}>
              <h2 className={styles.title}>{finished ? 'You are all set' : step.title}</h2>
              <p className={styles.text}>{finished ? 'Your workspace is ready. Restart the tour any time.' : step.body}</p>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className={styles.foot}>
          {finished ? (
            <Button variant="secondary" onClick={() => { setFinished(false); setAt(0); setDir(-1) }}>Restart tour</Button>
          ) : (
            <>
              <ol className={styles.dots} aria-label="Progress">
                {steps.map((s, i) => (
                  <li key={s.title}>
                    <button type="button" className={styles.dotButton} aria-label={`Step ${i + 1} of ${steps.length}: ${s.title}`} aria-current={i === at ? 'step' : undefined} onClick={() => go(i)}>
                      <motion.span className={styles.dot} data-on={i === at || undefined} initial={false} animate={{ width: i === at ? 20 : 6 }} transition={reduced ? { duration: 0 } : transitions.layout} />
                    </button>
                  </li>
                ))}
              </ol>
              <div className={styles.actions}>
                <Button variant="secondary" aria-disabled={at === 0 || undefined} onClick={() => { if (at > 0) go(at - 1) }}><ArrowLeft size={14} aria-hidden="true" /> Back</Button>
                <Button onClick={() => (last ? finish() : go(at + 1))}>{last ? 'Get started' : <>Next <ArrowRight size={14} aria-hidden="true" /></>}</Button>
              </div>
            </>
          )}
        </div>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">{finished ? 'Tour finished.' : `Step ${at + 1} of ${steps.length}: ${step.title}`}</p>
    </section>
  )
}
