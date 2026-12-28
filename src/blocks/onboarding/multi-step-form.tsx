'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { draw, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { RadioCards } from '../../components/inputs/radio-cards/radio-cards'
import styles from './multi-step-form.module.css'

/** One step: the title becomes the fieldset legend and the label in the side index. */
export type FormStep = {
  id: string
  title: string
  description?: string
  content: ReactNode
}

export interface MultiStepFormProps {
  /** Steps in order. Without steps, a three question workshop enrolment runs. */
  steps?: FormStep[]
  /** Called when the last step is submitted. */
  onComplete?: () => void
  /** Submit label on every step except the last. */
  nextLabel?: string
  /** Submit label on the last step. */
  completeLabel?: string
  /** Zero-based starting step, clamped to the range. */
  initialStep?: number
  /** Extra class on the form shell. */
  className?: string
}

const SLIDE = 12

/** A guided form that shows one fieldset at a time. A vertical index on the side lists the steps, answers slide in the direction you move, and a confirmation closes the flow. */
export function MultiStepForm({ steps, onComplete, nextLabel = 'Continue', completeLabel = 'Finish', initialStep = 0, className }: MultiStepFormProps) {
  if (!steps) return <SampleForm onComplete={onComplete} nextLabel={nextLabel} completeLabel={completeLabel} initialStep={initialStep} className={className} />
  return <Wizard steps={steps} onComplete={onComplete} nextLabel={nextLabel} completeLabel={completeLabel} initialStep={initialStep} className={className} />
}

type WizardProps = Required<Pick<MultiStepFormProps, 'steps' | 'nextLabel' | 'completeLabel' | 'initialStep'>> & Pick<MultiStepFormProps, 'onComplete' | 'className'>

function Wizard({ steps, onComplete, nextLabel, completeLabel, initialStep, className }: WizardProps) {
  const reduced = useReducedMotion()
  const last = steps.length - 1
  const [at, setAt] = useState(() => Math.max(0, Math.min(last, initialStep)))
  const [dir, setDir] = useState(1)
  const [done, setDone] = useState(false)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  const inner = useRef<HTMLDivElement>(null)
  const legend = useRef<HTMLLegendElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)

  useEffect(() => {
    const node = inner.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => { if (entry) setHeight(entry.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight) })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!moved.current) return
    ;(done ? heading.current : legend.current)?.focus({ preventScroll: true })
  }, [at, done])

  if (!steps.length) return null
  const step = steps[at]
  const submit = (e: FormEvent) => {
    e.preventDefault()
    moved.current = true
    setDir(1)
    if (at === last) { setDone(true); onComplete?.() } else setAt(at + 1)
  }
  const back = () => { moved.current = true; setDir(-1); setAt(at - 1) }
  const restart = () => { moved.current = true; setDir(-1); setDone(false); setAt(0) }
  const y = reduced ? 0 : SLIDE
  const slide = {
    initial: { opacity: 0, y: y * dir },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -y * dir, transition: reduced ? transitions.instant : transitions.exit },
    transition: reduced ? transitions.instant : transitions.page,
  }

  return (
    <section className={cx(styles.root, className)} aria-label="Workshop enrolment" data-house="">
      <div className={styles.shell}>
        <header className={styles.head}>
          <p className={styles.title}>Workshop enrolment</p>
          <p className={styles.count} aria-hidden>
            Step{' '}
            <span className={styles.roll}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={done ? last + 1 : at + 1} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }} transition={reduced ? transitions.instant : transitions.enter}>
                  {done ? steps.length : at + 1}
                </motion.span>
              </AnimatePresence>
            </span>{' '}
            of {steps.length}
          </p>
          <p className={styles.srOnly} role="status" aria-live="polite">{done ? 'All steps complete' : `Step ${at + 1} of ${steps.length}`}</p>
        </header>

        <div className={styles.layout}>
          <nav aria-label="Progress" className={styles.index}>
            <ol className={styles.steps}>
              {steps.map((s, i) => {
                const complete = done || i < at
                const current = !done && i === at
                return (
                  <li key={s.id} className={cx(styles.stepItem, complete && styles.complete, current && styles.current)} aria-current={current ? 'step' : undefined}>
                    <span className={styles.marker} aria-hidden>
                      {complete ? (
                        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <motion.path d="M3.5 8.5 6.5 11.5 12.5 4.5" {...(reduced ? {} : draw)} />
                        </svg>
                      ) : i + 1}
                    </span>
                    <span className={styles.stepLabel}>{s.title}</span>
                    {complete && <span className={styles.srOnly}>, completed</span>}
                  </li>
                )
              })}
            </ol>
          </nav>

          <motion.div className={styles.body} initial={false} animate={{ height }} transition={reduced ? transitions.instant : transitions.layout}>
            <div ref={inner} className={styles.inner}>
              <AnimatePresence mode="wait" initial={false}>
                {done ? (
                  <motion.div key="done" className={styles.success} role="status" {...slide}>
                    <span className={styles.successMark} aria-hidden><Check size={iconSize.lg} /></span>
                    <h2 className={styles.successTitle} tabIndex={-1} ref={heading}>You are on the roster</h2>
                    <p className={styles.description}>Your place is held. Answers stay in this preview only, so nothing is sent anywhere.</p>
                    <div className={styles.successActions}>
                      <Button type="button" variant="secondary" onClick={restart}>Start over</Button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.form key={step.id} className={styles.form} onSubmit={submit} {...slide}>
                    <fieldset className={styles.fieldset}>
                      <legend className={styles.legend} tabIndex={-1} ref={legend}>{step.title}</legend>
                      {step.description && <p className={styles.description}>{step.description}</p>}
                      <div className={styles.fields}>{step.content}</div>
                    </fieldset>
                    <div className={styles.footer}>
                      {at > 0 && (
                        <Button type="button" variant="ghost" onClick={back}><ArrowLeft size={iconSize.md} aria-hidden /> Back</Button>
                      )}
                      <span className={styles.spacer} />
                      <Button type="submit">
                        {at === last ? completeLabel : <>{nextLabel} <ArrowRight size={iconSize.md} aria-hidden /></>}
                      </Button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}

/** Sample questions with answers held in parent state, so stepping back keeps them. */
function SampleForm(props: Omit<WizardProps, 'steps'>) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [workshop, setWorkshop] = useState('goblets')
  const [apron, setApron] = useState(true)
  const [glazing, setGlazing] = useState(false)
  const [notes, setNotes] = useState('')
  const steps: FormStep[] = [
    {
      id: 'student',
      title: 'Your details',
      description: 'The name and email we use for the bench roster and firing notice.',
      content: (
        <>
          <Input label="Student name" value={name} placeholder="Name on the roster" required autoComplete="name" onChange={(e) => setName(e.target.value)} />
          <Input label="Email" type="email" value={email} placeholder="you@example.com" required autoComplete="email" description="Only used for this sample enrolment." onChange={(e) => setEmail(e.target.value)} />
        </>
      ),
    },
    {
      id: 'workshop',
      title: 'Pick a workshop',
      description: 'Choose the bench you want. Places and times are sample data.',
      content: (
        <RadioCards
          aria-label="Workshop"
          name="workshop"
          required
          layout="grid"
          minColumnWidth={150}
          value={workshop}
          onValueChange={setWorkshop}
          options={[
            { value: 'goblets', label: 'Beginner goblets', description: 'Throwing basics, trimming and a first glaze.', meta: 'Sat 10:00' },
            { value: 'bowls', label: 'Wide bowls', description: 'Centring larger clay and controlled pulling.', meta: 'Sun 14:00' },
            { value: 'glaze', label: 'Glaze clinic', description: 'Test tiles, layering and kiln-safe finishes.', meta: 'Wed 18:30' },
          ]}
        />
      ),
    },
    {
      id: 'access',
      title: 'Studio access',
      description: 'Optional. Tell us what to prepare before you arrive.',
      content: (
        <>
          <Checkbox label="Borrow an apron" description="We will put one on your bench." checked={apron} onCheckedChange={(checked) => setApron(checked === true)} />
          <Checkbox label="Stay for glazing" description="Add the finishing hour after the main session." checked={glazing} onCheckedChange={(checked) => setGlazing(checked === true)} />
          <Input label="Access notes" value={notes} placeholder="Heat sensitivity, mobility, left handed tools" onChange={(e) => setNotes(e.target.value)} />
        </>
      ),
    },
  ]
  return <Wizard steps={steps} {...props} />
}
