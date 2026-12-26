'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { Building, Building2, ChevronRight, Check, CircleAlert, Code, Compass, LayoutTemplate, Package, Palette, RotateCw, Rocket, User, UserPlus, Users } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import s from './onboarding-survey.module.css'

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
  /** Names the summary row. Defaults to the id. */
  label?: string
  /** Two to four options read best. */
  options: OnboardingSurveyOption[]
}
export type OnboardingAnswers = Record<string, string | undefined>

const icon = (node: ReactNode) => node
const LinearGlyph = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="7" fill="currentColor" />
    <path d="M2.500 10 6 13.500M2 7.500 8.500 14M3.500 4.500 11.500 12.500M6 2.500 13.500 10" stroke="var(--surface)" strokeWidth="1.100" strokeLinecap="round" fill="none" />
  </svg>
)
const ic = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const

/** Sample questions: role, team size and first action. */
export const onboardingSurveySampleQuestions: OnboardingSurveyQuestion[] = [
  { id: 'role', title: 'What do you do?', description: 'We use this to set up the right views.', label: 'Role', options: [
    { value: 'engineering', label: 'Engineering', icon: icon(<Code {...ic} />) },
    { value: 'design', label: 'Design', icon: icon(<Palette {...ic} />) },
    { value: 'product', label: 'Product', icon: icon(<Package {...ic} />) },
    { value: 'founder', label: 'Founder', icon: icon(<Rocket {...ic} />) },
  ] },
  { id: 'size', title: 'How big is your team?', description: 'This sets up seats and defaults.', label: 'Team size', options: [
    { value: 'solo', label: 'Just me', icon: icon(<User {...ic} />) },
    { value: 'small', label: '2 to 10', icon: icon(<Users {...ic} />) },
    { value: 'mid', label: '11 to 50', icon: icon(<Building {...ic} />) },
    { value: 'large', label: '51 or more', icon: icon(<Building2 {...ic} />) },
  ] },
  { id: 'first', title: 'What would you like to do first?', description: 'You can change this any time.', label: 'First up', options: [
    { value: 'linear', label: 'Import from Linear', icon: <LinearGlyph /> },
    { value: 'invite', label: 'Invite teammates', icon: icon(<UserPlus {...ic} />) },
    { value: 'template', label: 'Start from a template', icon: icon(<LayoutTemplate {...ic} />) },
    { value: 'explore', label: 'Explore on my own', icon: icon(<Compass {...ic} />) },
  ] },
]

const sampleAnswers: OnboardingAnswers = { role: 'engineering', size: 'mid', first: 'linear' }
const scriptPicks = [0, 2, 0]
const seats: Record<string, number> = { solo: 1, small: 10, mid: 50, large: 200 }
const firstSteps: Record<string, string> = { linear: 'Preparing your Linear import', invite: 'Preparing your invites', template: 'Preparing your templates', explore: 'Preparing your tour' }

function sampleSteps(answers: OnboardingAnswers) {
  const role = onboardingSurveySampleQuestions[0].options.find((o) => o.value === answers.role)?.label
  return [
    role ? `Creating ${role} views` : 'Creating your views',
    `Adding seats for a team of ${seats[answers.size ?? 'small'] ?? 10}`,
    firstSteps[answers.first ?? 'explore'] ?? 'Preparing your workspace',
    'Applying your preferences',
  ]
}

type Phase = 'asking' | 'setup' | 'done'

export interface OnboardingSurveyProps {
  /** One question per step. */
  questions?: OnboardingSurveyQuestion[]
  /** Answers to start from, keyed by question id. Start over resets to these. */
  defaultAnswers?: OnboardingAnswers
  /** Checklist labels for the personalization step. */
  setupSteps?: string[] | ((answers: OnboardingAnswers) => string[])
  /** Your real setup work. The last checklist item waits for it; a rejection shows Try again. */
  personalize?: (answers: OnboardingAnswers, signal: AbortSignal) => Promise<void>
  /** Fires on every pick. value is undefined when a question is skipped. */
  onAnswer?: (questionId: string, value: string | undefined, answers: OnboardingAnswers) => void
  /** Runs when the finish button is pressed. Without it the finish is simulated. */
  onComplete?: (answers: OnboardingAnswers) => void | Promise<void>
  /** Plays a sample run and loops. Stops on the first pointer or key press. */
  autoPlay?: boolean
  /** Title of the final step. */
  doneTitle?: string
  /** Line under the final title. */
  doneDescription?: string
  /** Label of the finish button. */
  finishLabel?: string
  /** Accessible name of the card. */
  'aria-label'?: string
  /** Extra class on the card. */
  className?: string
}

/** Post signup survey: one question per step on option cards (keys 1 to 9 and Enter), a setup checklist, then an editable summary. Simulated, nothing is saved. */
export function OnboardingSurvey({ questions: questionsProp, defaultAnswers, setupSteps, personalize, onAnswer, onComplete, autoPlay, doneTitle = "You're all set", doneDescription = 'Your workspace is ready. Change any answer below.', finishLabel = 'Open workspace', 'aria-label': ariaLabel = 'Onboarding survey', className }: OnboardingSurveyProps) {
  const questions = questionsProp ?? onboardingSurveySampleQuestions
  const sample = !questionsProp
  const play = autoPlay ?? sample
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
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])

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

  const question = questions[q]
  const last = questions.length - 1
  const steps = useMemo(() => {
    const out = typeof setupSteps === 'function' ? setupSteps(answers) : setupSteps
    if (out && out.length) return out
    return sample ? sampleSteps(answers) : ['Creating your workspace', 'Applying your answers', 'Applying your preferences']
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
            setNote('Setup failed. Try again.')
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
      setNote(`${opt.label} selected`)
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
    if (onComplete) {
      try {
        await onComplete(answers)
        setFinish('done')
      } catch {
        setFinish('idle')
        setNote('Could not finish. Try again.')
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

  // Keyboard users keep their place: focus moves to the new step's selected or first option.
  useEffect(() => {
    if (phase !== 'asking' || !interacted.current) return
    const frame = window.requestAnimationFrame(() => {
      const at = Math.max(0, question.options.findIndex((o) => o.value === answers[question.id]))
      optionRefs.current[at]?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
    // Only when the step changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, q])

  const progress = phase === 'done' ? 1 : phase === 'setup' ? (questions.length + setupDone / steps.length) / (questions.length + 1) : (q + (selected ? 0.5 : 0)) / (questions.length + 1)
  const status = phase === 'asking' ? `Question ${q + 1} of ${questions.length}` : phase === 'setup' ? 'Setting up' : 'Ready'
  const stepKey = phase === 'asking' ? `q${q}` : phase
  const enter = { initial: { opacity: 0, y: reduced ? 0 : 2 }, animate: { opacity: 1, y: 0, transition: reduced ? { duration: 0 } : { duration: duration.standard, ease: easing.enter } }, exit: { opacity: 0, transition: reduced ? { duration: 0 } : { duration: duration.exit, ease: easing.exit } } }
  const titleId = `${baseId}-title`

  const onRadioKey = (e: ReactKeyboardEvent<HTMLButtonElement>, i: number) => {
    const count = question.options.length
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (i + step + count) % count
    pick(next)
    optionRefs.current[next]?.focus()
  }

  const primary =
    phase === 'asking' ? { label: editing ? 'Save' : q === last ? 'Finish' : 'Continue', disabled: !selected, loading: false, onClick: () => { interacted.current = true; stopAuto(); advance() } }
    : phase === 'setup' ? (setupError ? { label: 'Try again', disabled: false, loading: false, onClick: startSetup } : { label: 'Setting up', disabled: false, loading: true, onClick: () => {} })
    : { label: finish === 'done' ? 'Workspace opened' : finishLabel, disabled: finish === 'done', loading: finish === 'pending', onClick: () => void complete() }

  return (
    <section ref={cardRef} className={cx(s.card, className)} aria-label={ariaLabel} onPointerDownCapture={() => { interacted.current = true; stopAuto() }} onKeyDownCapture={() => { interacted.current = true; stopAuto() }}>
      <div className={s.bar} role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
        <motion.span className={s.barFill} initial={false} animate={{ scaleX: progress }} transition={reduced ? { duration: 0 } : transitions.spring} />
      </div>
      <p className={s.status}>{status}</p>

      <div className={s.stage}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={stepKey} className={s.step} {...enter}>
            {phase === 'asking' && (
              <>
                <h3 className={s.title} id={titleId}>{question.title}</h3>
                {question.description && <p className={s.desc}>{question.description}</p>}
                <div className={s.options} role="radiogroup" aria-labelledby={titleId}>
                  {question.options.map((o, i) => {
                    const checked = selected === o.value
                    const tabbable = checked || (!selected && i === 0)
                    return (
                      <button
                        key={o.value}
                        ref={(el) => {
                          optionRefs.current[i] = el
                        }}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        aria-keyshortcuts={String(i + 1)}
                        tabIndex={tabbable ? 0 : -1}
                        className={s.option}
                        onClick={() => pick(i)}
                        onKeyDown={(e) => onRadioKey(e, i)}
                      >
                        <span className={s.optionIcon}>{o.icon}</span>
                        <span className={s.optionText}>
                          <span className={s.optionLabel}>{o.label}</span>
                          {o.description && <span className={s.optionDesc}>{o.description}</span>}
                        </span>
                        <span className={s.key} aria-hidden="true" data-pressed={pressedKey === i + 1}>{i + 1}</span>
                      </button>
                    )
                  })}
                </div>
              </>
            )}

            {phase === 'setup' && (
              <>
                <h3 className={s.title}>Personalizing your workspace</h3>
                <p className={s.desc}>This takes a few seconds.</p>
                <ul className={s.list} aria-label="Setup progress">
                  {steps.map((label, i) => {
                    const state = i < setupDone ? 'done' : i === setupDone ? (setupError ? 'failed' : 'active') : 'pending'
                    return (
                      <li key={label} className={s.check} data-state={state}>
                        <span className={s.checkIcon}>
                          <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span key={state} style={{ display: 'grid', placeItems: 'center' }} initial={{ opacity: 0, scale: reduced ? 1 : 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.press}>
                              {state === 'done' ? <Check size={16} aria-hidden="true" /> : state === 'failed' ? <CircleAlert size={16} aria-hidden="true" /> : state === 'active' ? <span className={s.dots} aria-hidden="true">{Array.from({ length: 9 }, (_, k) => <i key={k} />)}</span> : <span className={s.dots} aria-hidden="true" style={{ opacity: 0.35 }}><i style={{ animation: 'none' }} /></span>}
                            </motion.span>
                          </AnimatePresence>
                        </span>
                        <span>{label}</span>
                        <span className={s.srOnly}>{state === 'done' ? 'Done' : state === 'failed' ? 'Failed' : state === 'active' ? 'In progress' : 'Waiting'}</span>
                        {state === 'failed' && <button type="button" className={s.retry} onClick={startSetup}>Try again</button>}
                      </li>
                    )
                  })}
                </ul>
              </>
            )}

            {phase === 'done' && (
              <>
                <h3 className={s.title}>{doneTitle}</h3>
                <p className={s.desc}>{doneDescription}</p>
                <ul className={s.summary} aria-label="Your answers">
                  {questions.map((item, i) => {
                    const opt = labelOf(item.id, answers[item.id])
                    return (
                      <li key={item.id}>
                        <button type="button" className={s.sumRow} onClick={() => edit(i)}>
                          <span>{item.label ?? item.id}</span>
                          <span />
                          <span className={s.sumValue} data-skipped={!opt}>
                            {opt?.icon}
                            <span>{opt?.label ?? 'Skipped'}</span>
                            <ChevronRight className={s.chev} size={16} aria-hidden="true" />
                          </span>
                          <span className={s.visuallyHidden}>. Change answer</span>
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

      <div className={s.foot}>
        {phase === 'asking' && (
          <Button variant="ghost" className={cx((q === 0 && !editing) && s.hide)} tabIndex={q === 0 && !editing ? -1 : 0} aria-hidden={q === 0 && !editing ? true : undefined} onClick={back}>Back</Button>
        )}
        {phase === 'done' && (
          <Button variant="ghost" onClick={() => { interacted.current = true; startOver() }}><RotateCw size={14} aria-hidden="true" /> Start over</Button>
        )}
        <div className={s.footEnd}>
          {phase === 'asking' && <Button variant="ghost" onClick={skip}>Skip</Button>}
          <Button className={cx(pressedEnter && s.pressed)} disabled={primary.disabled} loading={primary.loading} onClick={primary.onClick}>{primary.label}</Button>
        </div>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
