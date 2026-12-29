'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Lock } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { collapse, draw, fade, transitions } from '../../../design-system/motion/presets'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button, type ButtonStatus } from '../../actions/button/button'
import { InlineCounter } from '../../kit/kit'
import s from './step-rail.module.css'

export type StepStatus = 'done' | 'current' | 'blocked' | 'upcoming'

export interface RailStep {
  /** Stable identifier of the step. */
  id: string
  /** Name of the step. */
  title: string
  /** One short line under the title. For a blocked step, say what it is waiting for. */
  description?: string
  /** Where the step is. */
  status: StepStatus
  /** Longer content that opens under the current step, and under a finished step when it is reviewed. */
  details?: ReactNode
  /** Label of the step's action button. Upcoming steps show none until they are reached. */
  action?: string
  /** What the step is waiting for, shown instead of `description` while it is blocked. */
  blockedDescription?: string
  /** Button label while the step is blocked. Falls back to `action`. */
  blockedAction?: string
}

export interface StepRailProps {
  /** The steps in order, with their starting status. */
  defaultSteps?: RailStep[]
  /**
   * Called when a step's action is pressed. Without it a current step is completed, the next upcoming step becomes
   * current and a blocked step becomes upcoming. Return a promise to show progress on the button: the step advances
   * when it resolves and the button reports the failure when it rejects.
   */
  onAction?: (step: RailStep) => void | Promise<unknown>
  /** Called with every step after a status changes. */
  onChange?: (steps: RailStep[]) => void
  /** Accessible name of the rail. */
  label?: string
  /** Heading over the rail, with a count of finished steps. Pass an empty string to hide it. */
  title?: string
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

const sampleSteps: RailStep[] = [
  { id: 'account', title: 'Create account', description: 'Finished on 3 March', status: 'done', action: 'Review', details: 'Signed up as maya@northwind.example with two-factor sign in turned on.' },
  { id: 'domain', title: 'Verify your domain', description: 'northwind.example', status: 'done', action: 'Review', details: 'The DNS record was found and checked. Keep it in place so email keeps sending.' },
  { id: 'bank', title: 'Connect a bank account', description: 'Needed to receive payouts', status: 'current', action: 'Connect account', details: 'Payouts go to this account every Friday. You can change it later in settings.' },
  { id: 'terms', title: 'Sign the data agreement', description: 'Data processing terms', blockedDescription: 'Waiting for a countersigned copy from legal', status: 'blocked', action: 'Sign agreement', blockedAction: 'Request a copy', details: 'Signing covers how customer data is stored and for how long.' },
  { id: 'live', title: 'Go live', description: 'Start sending invoices to customers', status: 'upcoming', action: 'Go live', details: 'Customers can pay new invoices as soon as you go live.' },
]

const statusLabel: Record<StepStatus, string> = { done: 'Done', current: 'Current step', blocked: 'Blocked', upcoming: 'Upcoming' }

/** Advances one step: a current step is done and the next upcoming step becomes current. A resolved blocked step is taken up at once when the process had already moved past it. */
function advance(steps: RailStep[], id: string): RailStep[] {
  const at = steps.findIndex((step) => step.id === id)
  const target = steps[at]
  if (!target) return steps
  const current = steps.findIndex((step) => step.status === 'current')
  if (target.status === 'blocked') {
    const now = current < 0 || at < current
    return steps.map((step, index): RailStep => (index === at ? { ...step, status: now ? 'current' : 'upcoming' } : now && index === current ? { ...step, status: 'upcoming' } : step))
  }
  if (target.status !== 'current') return steps
  const after = steps.findIndex((step, index) => index > at && step.status === 'upcoming')
  const next = after >= 0 ? after : steps.findIndex((step) => step.status === 'upcoming')
  return steps.map((step, index): RailStep => (index === at ? { ...step, status: 'done' } : index === next ? { ...step, status: 'current' } : step))
}

/** Vertical rail for multi step processes: a marker per step, a line that fills as steps finish, details that open where they are needed and one primary action on the current step. */
export function StepRail({ defaultSteps = sampleSteps, onAction, onChange, label = 'Setup steps', title = 'Workspace setup', className, style }: StepRailProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [steps, setSteps] = useState<RailStep[]>(defaultSteps)
  const [reviewing, setReviewing] = useState<string | null>(null)
  const [pending, setPending] = useState<{ id: string; status: ButtonStatus } | null>(null)
  const list = useRef<HTMLOListElement>(null)
  const refocus = useRef(false)
  const first = useRef(true)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    onChangeRef.current?.(steps)
    // The pressed button leaves with its step, so focus moves on to the next action.
    if (refocus.current) {
      refocus.current = false
      list.current?.querySelector<HTMLElement>('[aria-current="step"] [data-primary] button, [aria-current="step"] button[data-primary]')?.focus({ preventScroll: true })
    }
  }, [steps])

  const complete = (step: RailStep) => {
    refocus.current = Boolean(list.current?.contains(document.activeElement))
    setSteps((current) => advance(current, step.id))
  }
  const press = async (step: RailStep) => {
    if (!onAction) return complete(step)
    const result = onAction(step)
    if (!result) return
    setPending({ id: step.id, status: 'loading' })
    try {
      await result
      if (!mounted.current) return
      setPending(null)
      complete(step)
    } catch {
      if (mounted.current) setPending({ id: step.id, status: 'error' })
    }
  }

  const done = steps.filter((step) => step.status === 'done').length

  return (
    <nav data-house="" className={cx(s.root, className)} style={style} aria-label={label}>
      {title && (
        <div className={s.head}>
          <p className={s.heading}>{title}</p>
          <p className={s.tally} role="status">
            {done === steps.length ? 'All steps done' : <><InlineCounter value={done} /> of {steps.length} steps done</>}
          </p>
        </div>
      )}
      <div className={s.rail}>
        {/* One halo travels to whichever step is current. */}
        <GlideHighlight selector={'[aria-current="step"] [data-marker]'} className={s.halo} />
        <ol ref={list} className={s.list}>
          {steps.map((step, index) => {
            const isCurrent = step.status === 'current'
            const isDone = step.status === 'done'
            const open = Boolean(step.details) && (isCurrent || (isDone && reviewing === step.id))
            const panel = `${uid}-${step.id}-details`
            const busy = pending?.id === step.id ? pending.status : 'idle'
            const description = step.status === 'blocked' ? (step.blockedDescription ?? step.description) : step.description
            const unblock = step.status === 'blocked' ? (step.blockedAction ?? step.action) : undefined
            // A finished step only offers a button when pressing it does something.
            const review = !isDone ? undefined : step.details ? 'Review' : onAction ? step.action : undefined
            return (
              <li key={step.id} className={s.step} data-status={step.status} aria-current={isCurrent ? 'step' : undefined}>
                {index < steps.length - 1 && (
                  <span className={s.track} aria-hidden="true">
                    <motion.span className={s.line} initial={false} animate={{ scaleY: isDone ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
                  </span>
                )}
                <span className={s.marker} data-marker="" aria-hidden="true">
                  <motion.span
                    key={step.status}
                    className={s.markerInner}
                    initial={reduced || first.current ? false : { opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={reduced ? transitions.instant : transitions.press}
                  >
                    {isDone ? (
                      <svg width={iconSize.md} height={iconSize.md} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
                        <motion.path d="M20 6 9 17l-5-5" {...(reduced || first.current ? {} : draw)} />
                      </svg>
                    ) : step.status === 'blocked' ? <Lock size={iconSize.sm} /> : index + 1}
                  </motion.span>
                </span>
                <div className={s.body}>
                  <div className={s.row}>
                    <div className={s.text}>
                      <p className={s.titleText}>{step.title}<span className={s.hidden}>, {statusLabel[step.status]}</span></p>
                      {description && <p className={s.description}>{description}</p>}
                    </div>
                    {review && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`${review}: ${step.title}`}
                        aria-expanded={step.details ? open : undefined}
                        aria-controls={open ? panel : undefined}
                        onClick={() => {
                          if (step.details) setReviewing(reviewing === step.id ? null : step.id)
                          void onAction?.(step)
                        }}
                      >
                        {step.details && open ? 'Close' : review}
                      </Button>
                    )}
                    {unblock && (
                      <Button type="button" variant="secondary" size="sm" status={busy} aria-label={`${unblock}: ${step.title}`} onClick={() => void press(step)}>
                        {unblock}
                      </Button>
                    )}
                  </div>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div id={panel} className={s.details} {...(reduced ? fade : collapse)}>
                        <div className={s.detailsText}>{step.details}</div>
                        {isCurrent && step.action && (
                          <span className={s.action} data-primary="">
                            <Button type="button" variant="primary" status={busy} errorLabel="Try again" aria-label={`${step.action}: ${step.title}`} onClick={() => void press(step)}>
                              {step.action}
                            </Button>
                          </span>
                        )}
                        {isCurrent && busy === 'error' && <p className={s.error} role="alert">That did not go through. Nothing was changed.</p>}
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {isCurrent && !step.details && step.action && (
                    <span className={s.action} data-primary="">
                      <Button type="button" variant="primary" status={busy} errorLabel="Try again" aria-label={`${step.action}: ${step.title}`} onClick={() => void press(step)}>
                        {step.action}
                      </Button>
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </nav>
  )
}

/** The rail with a short pretend wait on each action, so progress and completion can be seen. Sample data; nothing is sent. */
export function StepRailDemo() {
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(window.clearTimeout), [])
  return (
    <div className={s.demo}>
      <StepRail onAction={() => new Promise<void>((resolve) => { timers.current.push(window.setTimeout(resolve, 900)) })} />
      <p className={s.note}>Actions are simulated. Nothing is sent.</p>
    </div>
  )
}
