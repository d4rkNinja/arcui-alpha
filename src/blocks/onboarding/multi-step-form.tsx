'use client'
import { blur, iconSize, duration, distance } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { defocus, draw, shake, success, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { RadioCards } from '../../components/inputs/radio-cards/radio-cards'
import { Stepper } from '../../components/feedback/stepper/stepper'
import { InlineCounter } from '../../components/kit/kit'
import styles from './multi-step-form.module.css'

/** One step: the title heads the step and labels it in the progress rail. */
export type FormStep = {
  id: string
  title: string
  description?: string
  content: ReactNode
  /** Short name for the progress rail. Defaults to the title. */
  label?: string
  /** Return false to stay on this step, after showing your own field errors. Without it the browser's own checks run. */
  validate?: () => boolean
}

export interface MultiStepFormProps {
  /** Steps in order. Without steps, a three step course enrolment runs. */
  steps?: FormStep[]
  /** Called when the last step is submitted. A returned promise shows progress on the button, and a rejection shows an error. */
  onComplete?: () => void | Promise<void>
  /** Submit label on every step except the last. */
  nextLabel?: string
  /** Submit label on the last step. */
  completeLabel?: string
  /** Zero-based starting step, clamped to the range. */
  initialStep?: number
  /** Name of the form, announced to assistive tech. */
  title?: string
  /** Heading of the confirmation. */
  doneTitle?: string
  /** Line under the confirmation heading. */
  doneDescription?: string
  /** Answers repeated on the confirmation. */
  summary?: { label: string; value: string }[]
  /** Extra class on the form shell. */
  className?: string
}

/** A guided form that shows one step at a time under a progress rail, keeps answers while you move back and forth, and closes on a confirmation. */
export function MultiStepForm({ steps, ...props }: MultiStepFormProps) {
  const merged = {
    onComplete: props.onComplete,
    nextLabel: props.nextLabel ?? 'Continue',
    completeLabel: props.completeLabel ?? 'Finish',
    initialStep: props.initialStep ?? 0,
    title: props.title ?? 'Course enrolment',
    doneTitle: props.doneTitle ?? 'All done',
    doneDescription: props.doneDescription ?? 'Your answers were submitted.',
    summary: props.summary,
    className: props.className,
  }
  if (!steps) return <SampleForm {...merged} doneTitle={props.doneTitle ?? 'You are enrolled'} doneDescription={props.doneDescription ?? 'Sample form, so nothing was sent.'} />
  return <Wizard steps={steps} {...merged} />
}

type WizardProps = Required<Pick<MultiStepFormProps, 'steps' | 'nextLabel' | 'completeLabel' | 'initialStep' | 'title' | 'doneTitle' | 'doneDescription'>> & Pick<MultiStepFormProps, 'onComplete' | 'className' | 'summary'>

function Wizard({ steps, onComplete, nextLabel, completeLabel, initialStep, title, doneTitle, doneDescription, summary, className }: WizardProps) {
  const reduced = useReducedMotion()
  const id = useId()
  const last = steps.length - 1
  const [at, setAt] = useState(() => Math.max(0, Math.min(last, initialStep)))
  const [dir, setDir] = useState(1)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [misses, setMisses] = useState(0)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  const inner = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)

  useEffect(() => {
    const node = inner.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => { if (entry) setHeight(entry.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight) })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  if (!steps.length) return null
  const step = steps[at]
  const go = (next: number) => {
    moved.current = true
    setProblem('')
    setDir(next > at ? 1 : -1)
    setAt(next)
  }
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (busy) return
    const form = e.currentTarget
    if (step.validate && !step.validate()) {
      setMisses((n) => n + 1)
      // The errors render first, then focus moves to the first field that has one.
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    if (at < last) return go(at + 1)
    setProblem('')
    const pending = onComplete?.()
    if (pending) {
      setBusy(true)
      try {
        await pending
      } catch {
        setBusy(false)
        setProblem('That did not go through. Your answers are kept, so you can try again.')
        return
      }
      setBusy(false)
    }
    moved.current = true
    setDir(1)
    setDone(true)
  }
  const restart = () => { moved.current = true; setDir(-1); setDone(false); setAt(0) }
  const x = reduced ? 0 : distance.lg * dir
  const slide = {
    initial: { opacity: 0, x, filter: defocus(blur.soft) },
    animate: { opacity: 1, x: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } },
    exit: { opacity: 0, x: -x, filter: defocus(blur.soft), transition: reduced ? transitions.instant : transitions.exit },
    transition: reduced ? transitions.instant : transitions.page,
    // Land on the new step's heading, so keyboard and screen reader users start at the top of it.
    onAnimationComplete: (target: unknown) => { if (moved.current && (target as { opacity?: number }).opacity === 1) heading.current?.focus({ preventScroll: true }) },
  }

  return (
    <section className={cx(styles.root, className)} aria-label={title} data-house="">
      <Stepper
        label="Progress"
        steps={steps.map((s) => ({ id: s.id, label: s.label ?? s.title }))}
        current={done ? steps.length : at}
        onStepSelect={done || busy ? undefined : go}
      />
      <p className={styles.srOnly} role="status" aria-live="polite">{done ? 'All steps complete' : `Step ${at + 1} of ${steps.length}`}</p>

      <motion.div className={styles.body} initial={false} animate={{ height }} transition={reduced ? transitions.instant : transitions.layout}>
        <div ref={inner} className={styles.inner}>
          <AnimatePresence mode="wait" initial={false}>
            {done ? (
              <motion.div key="done" className={styles.success} {...slide}>
                <motion.span className={styles.successMark} aria-hidden {...(reduced ? {} : success)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                    <motion.path d="M5.5 12.5l4.25 4.25L18.5 8" {...(reduced ? {} : { ...draw, transition: { ...draw.transition, delay: duration.fast } })} />
                  </svg>
                </motion.span>
                <div className={styles.intro}>
                  <h2 className={styles.heading} tabIndex={-1} ref={heading}>{doneTitle}</h2>
                  <p className={styles.description}>{doneDescription}</p>
                </div>
                {summary && summary.length > 0 && (
                  <dl className={styles.summary}>
                    {summary.map((row) => (
                      <div key={row.label}>
                        <dt>{row.label}</dt>
                        <dd>{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <Button type="button" variant="secondary" onClick={restart}>Start over</Button>
              </motion.div>
            ) : (
              <motion.form key={step.id} className={styles.form} onSubmit={submit} noValidate={Boolean(step.validate)} {...slide}>
                <div role="group" aria-labelledby={`${id}-h`} className={styles.group}>
                  <div className={styles.intro}>
                    <h2 id={`${id}-h`} className={styles.heading} tabIndex={-1} ref={heading}>{step.title}</h2>
                    {step.description && <p className={styles.description}>{step.description}</p>}
                  </div>
                  <motion.div key={misses} className={styles.fields} animate={misses && !reduced ? shake.animate : undefined} transition={shake.transition}>
                    {step.content}
                  </motion.div>
                </div>
                {problem && <p className={styles.problem} role="alert">{problem}</p>}
                <div className={styles.footer}>
                  {at > 0 && (
                    <Button type="button" variant="ghost" disabled={busy} onClick={() => go(at - 1)}><ArrowLeft size={iconSize.md} aria-hidden /> Back</Button>
                  )}
                  <span className={styles.spacer} />
                  <span className={styles.count} aria-hidden>Step <InlineCounter value={at + 1} /> of {steps.length}</span>
                  <Button type="submit" className={styles.next} loading={busy}>
                    {at === last ? completeLabel : <>{nextLabel} <ArrowRight size={iconSize.md} aria-hidden /></>}
                  </Button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </section>
  )
}

const courses = [
  { value: 'security', label: 'Security basics', description: 'Passwords, access reviews and incident reporting.', meta: '2 hours' },
  { value: 'api', label: 'API design', description: 'Resources, errors, versioning and pagination.', meta: '4 hours' },
  { value: 'reporting', label: 'Data reporting', description: 'Queries, dashboards and scheduled exports.', meta: '3 hours' },
]
const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Sample questions with answers held in parent state, so stepping back keeps them. */
function SampleForm({ onComplete, ...props }: Omit<WizardProps, 'steps'>) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [course, setCourse] = useState('security')
  const [invite, setInvite] = useState(true)
  const [chat, setChat] = useState(false)
  const [notes, setNotes] = useState('')
  const [tried, setTried] = useState(false)
  const nameError = tried && !name.trim() ? 'Enter your name' : undefined
  const emailError = tried && !validEmail.test(email) ? 'Enter a valid email address' : undefined
  const steps: FormStep[] = [
    {
      id: 'details',
      label: 'Details',
      title: 'Your details',
      description: 'Where we send the calendar invite.',
      validate: () => {
        setTried(true)
        return Boolean(name.trim()) && validEmail.test(email)
      },
      content: (
        <>
          <Input label="Student name" value={name} placeholder="Jordan Ellis" required autoComplete="name" error={nameError} onChange={(e) => setName(e.target.value)} />
          <Input label="Email" type="email" value={email} placeholder="you@example.com" required autoComplete="email" error={emailError} onChange={(e) => setEmail(e.target.value)} />
        </>
      ),
    },
    {
      id: 'course',
      label: 'Course',
      title: 'Choose a course',
      description: 'You can switch up to the day before it starts.',
      content: <RadioCards aria-label="Course" name="course" required layout="list" value={course} onValueChange={setCourse} options={courses} />,
    },
    {
      id: 'preferences',
      label: 'Preferences',
      title: 'Preferences',
      description: 'All optional.',
      content: (
        <>
          <Checkbox label="Send a calendar invite" description="Includes the joining link." checked={invite} onCheckedChange={(checked) => setInvite(checked === true)} />
          <Checkbox label="Join the cohort chat" description="Ask questions before and after the session." checked={chat} onCheckedChange={(checked) => setChat(checked === true)} />
          <Input label="Access needs" value={notes} placeholder="Captions, screen reader friendly slides" onChange={(e) => setNotes(e.target.value)} />
        </>
      ),
    },
  ]
  return (
    <Wizard
      steps={steps}
      {...props}
      // The sample has nowhere to send answers, so it waits briefly to show the busy state.
      onComplete={onComplete ?? (() => new Promise<void>((resolve) => window.setTimeout(resolve, duration.considered * 1000 * 3)))}
      summary={props.summary ?? [
        { label: 'Student', value: `${name}, ${email}` },
        { label: 'Course', value: courses.find((c) => c.value === course)?.label ?? '' },
        { label: 'Calendar invite', value: invite ? 'Yes' : 'No' },
        { label: 'Cohort chat', value: chat ? 'Yes' : 'No' },
      ]}
    />
  )
}
