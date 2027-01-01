'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, CircleAlert, Code, Compass, FolderPlus, LayoutList, Megaphone, PenTool, RotateCcw, UploadCloud, User, UserPlus, Users } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { defocus, draw, transitions } from '../../design-system/motion/presets'
import { blur, iconSize, distance } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { doneTick } from './onboarding-survey-art'
import s from './onboarding-survey.module.css'
import { RadioCards } from '../../components/inputs/radio-cards/radio-cards'
import { Progress } from '../../components/feedback/progress/progress'
import { InlineCounter, Spinner } from '../../components/kit/kit'
import { GlideHighlight } from '../../design-system/motion/indicator'

export interface OnboardingSurveyOption {
  value: string
  label: string
  description?: string
  /** A 16px icon. */
  icon?: ReactNode
}
export interface OnboardingSurveyQuestion {
  id: string
  title: string
  description?: string
  /** Names the summary row and the index entry. Defaults to the id. */
  label?: string
  /** Two to four options read best. */
  options: OnboardingSurveyOption[]
}
export type OnboardingAnswers = Record<string, string | undefined>

const ic = { size: 18, strokeWidth: 1.75, 'aria-hidden': true } as const

/** Sample questions for a project workspace: role, team size and first task. */
export const onboardingSurveySampleQuestions: OnboardingSurveyQuestion[] = [
  { id: 'role', title: 'What do you work on?', description: 'We use this to choose your starting views.', label: 'Role', options: [
    { value: 'engineering', label: 'Engineering', description: 'Issues, cycles and releases', icon: <Code {...ic} /> },
    { value: 'design', label: 'Design', description: 'Files, reviews and handoff', icon: <PenTool {...ic} /> },
    { value: 'product', label: 'Product', description: 'Roadmaps and feedback', icon: <LayoutList {...ic} /> },
    { value: 'marketing', label: 'Marketing', description: 'Campaigns and calendars', icon: <Megaphone {...ic} /> },
  ] },
  { id: 'size', title: 'How big is your team?', description: 'This sets the number of seats to prepare.', label: 'Team size', options: [
    { value: 'solo', label: 'Just me', description: 'One seat', icon: <User {...ic} /> },
    { value: 'small', label: '2 to 10', description: 'One shared board', icon: <Users {...ic} /> },
    { value: 'mid', label: '11 to 50', description: 'A board per team', icon: <Users {...ic} /> },
    { value: 'large', label: 'Over 50', description: 'Teams and roles', icon: <Users {...ic} /> },
  ] },
  { id: 'first', title: 'What should we set up first?', description: 'You can do the others later.', label: 'First up', options: [
    { value: 'project', label: 'Create a project', description: 'Start from a blank board', icon: <FolderPlus {...ic} /> },
    { value: 'import', label: 'Import tasks', description: 'Bring a CSV file', icon: <UploadCloud {...ic} /> },
    { value: 'invite', label: 'Invite teammates', description: 'Send email invites', icon: <UserPlus {...ic} /> },
    { value: 'explore', label: 'Look around', description: 'Open a sample project', icon: <Compass {...ic} /> },
  ] },
]

const sampleAnswers: OnboardingAnswers = { role: 'engineering', size: 'mid', first: 'import' }
const scriptPicks = [0, 2, 1]
const seats: Record<string, string> = { solo: 'Setting up your seat', small: 'Adding seats for a team of 10', mid: 'Adding seats for a team of 50', large: 'Setting up teams and roles' }
const firstSteps: Record<string, string> = { project: 'Drafting your first project', import: 'Preparing the task import', invite: 'Preparing team invites', explore: 'Loading a sample project' }

function sampleSteps(answers: OnboardingAnswers) {
  const role = onboardingSurveySampleQuestions[0].options.find((o) => o.value === answers.role)?.label
  return [
    role ? `Creating ${role.toLowerCase()} views` : 'Creating your views',
    seats[answers.size ?? ''] ?? 'Adding seats',
    firstSteps[answers.first ?? ''] ?? 'Preparing your workspace',
    'Saving your preferences',
  ]
}

type Phase = 'asking' | 'setup' | 'done'

export interface OnboardingSurveyProps {
  /** One question per step. */
  questions?: OnboardingSurveyQuestion[]
  /** Answers to start from, keyed by question id. Start over resets to these. */
  defaultAnswers?: OnboardingAnswers
  /** Checklist labels for the preparation step. */
  setupSteps?: string[] | ((answers: OnboardingAnswers) => string[])
  /** Your real setup work. The last checklist item waits for it; a rejection shows Try again. */
  personalize?: (answers: OnboardingAnswers, signal: AbortSignal) => Promise<void>
  /** Fires on every pick. value is undefined when a question is skipped. */
  onAnswer?: (questionId: string, value: string | undefined, answers: OnboardingAnswers) => void
  /** Runs when the finish button is pressed. Without it the finish is simulated. */
  onComplete?: (answers: OnboardingAnswers) => void | Promise<void>
  /** Plays a sample run and loops. Defaults off so the first render waits for the person; stops on the first pointer or key press. */
  autoPlay?: boolean
  /** Title of the final step. */
  doneTitle?: string
  /** Line under the final title. */
  doneDescription?: string
  /** Label of the finish button. */
  finishLabel?: string
  /** Accessible name of the root. */
  'aria-label'?: string
  /** Extra class on the root. */
  className?: string
}

/** A post-signup survey: one question per step as large option cards (keys 1 to 9 and Enter), a short preparation checklist, then an editable summary. Simulated unless you pass personalize and onComplete. */
export function OnboardingSurvey({ questions: questionsProp, defaultAnswers, setupSteps, personalize, onAnswer, onComplete, autoPlay, doneTitle = 'You are all set', doneDescription = 'Your workspace is ready. Change any answer below.', finishLabel = 'Open workspace', 'aria-label': ariaLabel = 'Workspace setup survey', className }: OnboardingSurveyProps) {
  const questions = questionsProp ?? onboardingSurveySampleQuestions
  const sample = !questionsProp
  const play = autoPlay ?? false
  const reduced = useReducedMotion()
  const baseId = useId()
  const tickT = useTimeout()
  const autoT = useTimeout()
  const pressT = useTimeout()
  const finT = useTimeout()
  const cardRef = useRef<HTMLElement>(null)
  const interacted = useRef(false)
  const started = useRef(false)
  const aborter = useRef<AbortController | null>(null)
  const optionsRef = useRef<HTMLDivElement>(null)
  const phaseHeading = useRef<HTMLHeadingElement>(null)

  const [phase, setPhase] = useState<Phase>(play && sample ? 'setup' : 'asking')
  const [q, setQ] = useState(0)
  const [answers, setAnswers] = useState<OnboardingAnswers>(() => (play && sample ? sampleAnswers : (defaultAnswers ?? {})))
  const [editing, setEditing] = useState(false)
  const [setupDone, setSetupDone] = useState(play && sample ? 3 : 0)
  const [setupError, setSetupError] = useState(false)
  const [auto, setAuto] = useState(play)
  const [visible, setVisible] = useState(true)
  const [finish, setFinish] = useState<'idle' | 'pending' | 'done'>('idle')
  const [pressedKey, setPressedKey] = useState<number | null>(null)
  const [pressedEnter, setPressedEnter] = useState(false)
  const [note, setNote] = useState('')
  const [finishError, setFinishError] = useState(false)

  const question = questions[q]
  const last = questions.length - 1
  const steps = useMemo(() => {
    const out = typeof setupSteps === 'function' ? setupSteps(answers) : setupSteps
    if (out && out.length) return out
    return sample ? sampleSteps(answers) : ['Creating your workspace', 'Applying your answers', 'Saving your preferences']
  }, [setupSteps, answers, sample])
  const labelOf = (id: string, value: string | undefined) => questions.find((x) => x.id === id)?.options.find((o) => o.value === value)

  const stopAuto = useCallback(() => {
    setAuto(false)
    autoT(() => {}, 0)
  }, [autoT])

  useEffect(() => {
    aborter.current = null
    return () => aborter.current?.abort()
  }, [])

  // The sample is seeded mid setup; with reduced motion it starts on the finished summary instead.
  useEffect(() => {
    if (reduced && play && sample && phase === 'setup' && !interacted.current) {
      setPhase('done')
      setSetupDone(steps.length)
      setAuto(false)
    }
    // Only on mount and when the preference changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced])

  useEffect(() => {
    if (!cardRef.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(cardRef.current)
    return () => observer.disconnect()
  }, [])

  const startSetup = useCallback(() => {
    started.current = false
    setSetupDone(0)
    setSetupError(false)
    setPhase('setup')
    setNote('Setting up your workspace')
  }, [])

  // Checklist: items tick on a timer, the last one waits for personalize.
  useEffect(() => {
    if (phase !== 'setup' || setupError) return
    const n = steps.length
    if (setupDone < n - 1) {
      tickT(() => setSetupDone((d) => d + 1), 800)
      return
    }
    if (setupDone === n - 1) {
      if (!personalize) {
        tickT(() => setSetupDone(n), 900)
        return
      }
      if (started.current) return
      started.current = true
      aborter.current?.abort()
      aborter.current = new AbortController()
      const { signal } = aborter.current
      personalize(answers, signal).then(
        () => {
          if (!signal.aborted) setSetupDone(n)
        },
        () => {
          if (!signal.aborted) {
            setSetupError(true)
            setNote('Preparation failed. Try again.')
          }
        },
      )
      return
    }
    tickT(() => {
      setPhase('done')
      setNote(`${doneTitle}. ${doneDescription}${personalize ? '' : ' Simulated, nothing was saved.'}`)
    }, 600)
  }, [phase, setupDone, setupError, steps.length, personalize, answers, tickT, doneTitle, doneDescription])

  const press = (key: number | 'enter') => {
    if (key === 'enter') setPressedEnter(true)
    else setPressedKey(key)
    pressT(() => {
      setPressedKey(null)
      setPressedEnter(false)
    }, 150)
  }

  const pick = useCallback(
    (i: number) => {
      const opt = question.options[i]
      if (!opt) return
      const next = { ...answers, [question.id]: opt.value }
      setAnswers(next)
      onAnswer?.(question.id, opt.value, next)
      setNote(`${opt.label} chosen`)
    },
    [answers, question, onAnswer],
  )

  const advance = useCallback(() => {
    if (editing) {
      setEditing(false)
      setPhase('done')
    } else if (q < last) setQ(q + 1)
    else startSetup()
  }, [editing, q, last, startSetup])

  const skip = () => {
    interacted.current = true
    const next = { ...answers, [question.id]: undefined }
    setAnswers(next)
    onAnswer?.(question.id, undefined, next)
    advance()
  }
  const back = () => {
    interacted.current = true
    if (editing) {
      setEditing(false)
      setPhase('done')
    } else setQ(Math.max(0, q - 1))
  }
  const startOver = useCallback(() => {
    aborter.current?.abort()
    tickT(() => {}, 0)
    setAnswers(defaultAnswers ?? {})
    setQ(0)
    setEditing(false)
    setFinish('idle')
    setSetupDone(0)
    setSetupError(false)
    setFinishError(false)
    setPhase('asking')
    setNote('Started over')
  }, [defaultAnswers, tickT])
  const edit = (i: number) => {
    interacted.current = true
    setQ(i)
    setEditing(true)
    setPhase('asking')
  }
  const complete = async () => {
    interacted.current = true
    setFinish('pending')
    setFinishError(false)
    if (onComplete) {
      try {
        await onComplete(answers)
        setFinish('done')
      } catch {
        setFinish('idle')
        setFinishError(true)
      }
    } else {
      finT(() => {
        setFinish('done')
        setNote('Workspace opened. Simulated, nothing was saved.')
      }, 900)
    }
  }

  // The sample run: pick with a number key, press Enter, loop. Stops on the first interaction.
  const selected = answers[question.id]
  useEffect(() => {
    if (!auto || reduced || !visible) return
    if (phase === 'asking') {
      if (!selected) {
        autoT(() => {
          const i = scriptPicks[q] ?? 0
          press(i + 1)
          pick(i)
        }, 1200)
      } else {
        autoT(() => {
          press('enter')
          advance()
        }, 700)
      }
    } else if (phase === 'done') {
      autoT(startOver, 3600)
    }
    // press is stable enough: it only touches timers and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, reduced, visible, phase, q, selected, pick, advance, startOver, autoT])

  // Number keys and Enter.
  useEffect(() => {
    if (phase !== 'asking') return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement
      if (target.closest?.('input, textarea, select, [contenteditable="true"]')) return
      const inside = Boolean(cardRef.current?.contains(target))
      if (!inside && target !== document.body) return
      const n = Number(e.key)
      if (n >= 1 && n <= question.options.length) {
        e.preventDefault()
        interacted.current = true
        stopAuto()
        press(n)
        pick(n - 1)
      } else if (e.key === 'Enter' && selected && (target === document.body || target.getAttribute('role') === 'radio')) {
        e.preventDefault()
        interacted.current = true
        stopAuto()
        press('enter')
        advance()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, question, selected, pick, advance, stopAuto])

  // Keyboard users keep their place: once the next question is in, focus moves to its selected or first option.
  const landed = (definition: unknown) => {
    if (!interacted.current || (definition as { opacity?: number }).opacity !== 1) return
    // The setup and ready views have no option to land on, so their heading takes focus.
    if (phase !== 'asking') {
      phaseHeading.current?.focus({ preventScroll: true })
      return
    }
    const at = Math.max(0, question.options.findIndex((o) => o.value === answers[question.id]))
    optionsRef.current?.querySelectorAll<HTMLElement>('[role="radio"]')[at]?.focus({ preventScroll: true })
  }

  const progress = phase === 'done' ? 1 : phase === 'setup' ? (questions.length + setupDone / steps.length) / (questions.length + 1) : (q + (selected ? 0.5 : 0)) / (questions.length + 1)
  const stepKey = phase === 'asking' ? `q${q}` : phase
  const enter = {
    initial: reduced ? false as const : { opacity: 0, x: distance.md, filter: defocus(blur.soft) },
    animate: { opacity: 1, x: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' }, transition: reduced ? transitions.instant : transitions.enter },
    exit: { opacity: 0, filter: defocus(blur.soft), transition: reduced ? transitions.instant : transitions.exit },
  }
  const titleId = `${baseId}-title`

  const primary =
    phase === 'asking' ? { label: editing ? 'Save' : q === last ? 'Finish' : 'Continue', disabled: !selected, loading: false, onClick: () => { interacted.current = true; stopAuto(); advance() } }
    : phase === 'setup' ? (setupError ? { label: 'Try again', disabled: false, loading: false, onClick: startSetup } : { label: 'Setting up', disabled: false, loading: true, onClick: () => {} })
    : { label: finish === 'done' ? 'Opened' : finishLabel, disabled: finish === 'done', loading: finish === 'pending', onClick: () => void complete() }
  const canGoBack = phase === 'asking' && (q > 0 || editing)

  return (
    <section ref={cardRef} data-house="" className={cx(s.card, className)} aria-label={ariaLabel} onPointerDownCapture={() => { interacted.current = true; stopAuto() }} onKeyDownCapture={() => { interacted.current = true; stopAuto() }}>
      <Progress value={Math.round(progress * 100)} size="sm" />
      <p className={s.status}>
        {phase === 'asking' ? <>Question <InlineCounter value={q + 1} /> of {questions.length}</> : phase === 'setup' ? 'Setting up' : 'Ready'}
      </p>

      <div className={s.stage}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={stepKey} className={s.step} {...enter} onAnimationComplete={landed}>
            {phase === 'asking' && (
              <>
                <div className={s.intro}>
                  <h3 className={s.title} id={titleId}>{question.title}</h3>
                  {question.description && <p className={s.desc}>{question.description}</p>}
                </div>
                <RadioCards
                  ref={optionsRef}
                  className={s.options}
                  layout="grid"
                  minColumnWidth={200}
                  aria-labelledby={titleId}
                  value={selected ?? null}
                  onValueChange={(value) => pick(question.options.findIndex((o) => o.value === value))}
                  options={question.options.map((o, i) => ({
                    value: o.value,
                    label: o.label,
                    description: o.description,
                    icon: o.icon,
                    meta: <span className={s.key} aria-hidden="true" data-pressed={pressedKey === i + 1}>{i + 1}</span>,
                  }))}
                />
              </>
            )}

            {phase === 'setup' && (
              <>
                <div className={s.intro}>
                  <h3 ref={phaseHeading} tabIndex={-1} className={s.title}>Setting up your workspace</h3>
                  <p className={s.desc}>This takes a few seconds.</p>
                </div>
                <ul className={s.list} aria-label="Preparation progress">
                  {steps.map((label, i) => {
                    const state = i < setupDone ? 'done' : i === setupDone ? (setupError ? 'failed' : 'active') : 'pending'
                    return (
                      <li key={label} className={s.check} data-state={state}>
                        <span className={s.checkIcon} aria-hidden="true">
                          <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span key={state} className={s.checkSwap} initial={{ opacity: 0, scale: reduced ? 1 : 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.press}>
                              {state === 'done' ? (
                                <svg className={s.tick} viewBox="0 0 24 24"><motion.path d={doneTick} {...(reduced ? {} : draw)} /></svg>
                              ) : state === 'failed' ? <CircleAlert size={iconSize.md} /> : state === 'active' ? <Spinner label="" /> : <span className={s.pendingDot} />}
                            </motion.span>
                          </AnimatePresence>
                        </span>
                        <span className={s.checkLabel}>{label}</span>
                        <span className={s.srOnly}>{state === 'done' ? 'Done' : state === 'failed' ? 'Failed' : state === 'active' ? 'In progress' : 'Waiting'}</span>
                      </li>
                    )
                  })}
                </ul>
                {setupError && <p className={s.error} role="alert">We could not finish setting up. Your answers are kept.</p>}
              </>
            )}

            {phase === 'done' && (
              <>
                <div className={s.intro}>
                  <h3 ref={phaseHeading} tabIndex={-1} className={s.title}>{doneTitle}</h3>
                  <p className={s.desc}>{doneDescription}</p>
                </div>
                <ul className={s.summary} aria-label="Your answers">
                  <GlideHighlight hover="li" className={s.glide} />
                  {questions.map((item, i) => {
                    const opt = labelOf(item.id, answers[item.id])
                    return (
                      <li key={item.id}>
                        {/* reuse-ok: the whole answer row is one hit area */}
                        <button type="button" className={s.sumRow} onClick={() => edit(i)}>
                          <span className={s.sumLabel}>{item.label ?? item.id}</span>
                          <span className={s.sumValue} data-skipped={!opt}>
                            {opt?.icon}
                            <span>{opt?.label ?? 'Skipped'}</span>
                            <ChevronRight className={s.chev} size={iconSize.md} aria-hidden="true" />
                          </span>
                          <span className={s.srOnly}>. Change answer</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div role="alert">{finishError && phase === 'done' && <p className={s.error}>Your workspace did not open. Your answers are kept, so try again.</p>}</div>

      <div className={s.actions}>
        {canGoBack && <Button variant="ghost" onClick={back}>Back</Button>}
        {phase === 'done' && (
          <Button variant="ghost" onClick={() => { interacted.current = true; startOver() }}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Start over</Button>
        )}
        <span className={s.spacer} />
        {phase === 'asking' && <Button variant="ghost" onClick={skip}>Skip</Button>}
        <Button className={cx(s.primary, pressedEnter && s.pressed)} disabled={primary.disabled} loading={primary.loading} onClick={primary.onClick}>{primary.label}</Button>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
