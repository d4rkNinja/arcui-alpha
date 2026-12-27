'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Lock } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { collapse, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { Button } from '../../actions/button/button'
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
  /** Longer content that opens under the current step. */
  details?: ReactNode
  /** Label of the step's action button. */
  action?: string
}

export interface StepRailProps {
  /** The steps in order, with their starting status. */
  defaultSteps?: RailStep[]
  /** Called when a step's action is pressed. By default a current step is completed and the next upcoming step becomes current, and a blocked step becomes upcoming. */
  onAction?: (step: RailStep) => void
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
  { id: 'account', title: 'Create account', description: 'Finished on 3 March', status: 'done', action: 'Review' },
  { id: 'identity', title: 'Verify identity', description: 'Passport checked', status: 'done', action: 'Review' },
  {
    id: 'bank', title: 'Connect a bank account', description: 'Needed to receive payouts', status: 'current', action: 'Connect account',
    details: 'Choose the account payouts go to. Sample data only: no bank is contacted. You can change this later in settings.',
  },
  { id: 'terms', title: 'Sign the agreement', description: 'Waiting for a countersigned copy from the legal team', status: 'blocked', action: 'Resolve' },
  { id: 'live', title: 'Go live', description: 'Open your store to customers', status: 'upcoming', action: 'Go live' },
]

const statusLabel: Record<StepStatus, string> = { done: 'Done', current: 'Current step', blocked: 'Blocked', upcoming: 'Upcoming' }

/** Advances one step: a current step is done and the next upcoming step becomes current, a blocked step returns to upcoming. */
function advance(steps: RailStep[], id: string): RailStep[] {
  const target = steps.find((step) => step.id === id)
  if (!target) return steps
  if (target.status === 'blocked') {
    const hasCurrent = steps.some((step) => step.status === 'current')
    return steps.map((step): RailStep => (step.id === id ? { ...step, status: hasCurrent ? 'upcoming' : 'current' } : step))
  }
  if (target.status !== 'current') return steps
  const next = steps.findIndex((step, index) => index > steps.indexOf(target) && step.status === 'upcoming')
  return steps.map((step, index): RailStep => (step.id === id ? { ...step, status: 'done' } : index === next ? { ...step, status: 'current' } : step))
}

/** Vertical rail for multi step processes, with a status marker, a line that fills as steps finish, expandable details and an action for each step. */
export function StepRail({ defaultSteps = sampleSteps, onAction, onChange, label = 'Setup steps', title = 'Store setup', className, style }: StepRailProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [steps, setSteps] = useState<RailStep[]>(defaultSteps)
  const [closed, setClosed] = useState<string[]>([])
  const first = useRef(true)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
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
  }, [steps])

  const press = (step: RailStep) => {
    if (onAction) onAction(step)
    else setSteps((list) => advance(list, step.id))
    if (step.status === 'current') setClosed((list) => list.filter((id) => id !== step.id))
  }
  const toggle = (id: string) => setClosed((list) => (list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id]))

  const fill = reduced ? transitions.instant : transitions.spring
  const fade = reduced ? transitions.instant : transitions.collapse

  return (
    <nav className={cx(s.root, className)} style={style} aria-label={label}>
      {title && (
        <div className={s.head}>
          <span className={s.heading}>{title}</span>
          <span className={s.tally}><InlineCounter value={steps.filter((step) => step.status === 'done').length} /> of {steps.length} done</span>
          <span className={s.meter} aria-hidden="true">{steps.map((step) => <i key={step.id} data-status={step.status} />)}</span>
        </div>
      )}
      <div className={s.rail}>
      {/* One halo travels to whichever step is current. */}
      <GlideHighlight selector={'[aria-current="step"] [data-marker]'} className={s.halo} />
      <ol className={s.list}>
        {steps.map((step, index) => {
          const isCurrent = step.status === 'current'
          const open = isCurrent && Boolean(step.details) && !closed.includes(step.id)
          const panel = `${uid}-${step.id}-details`
          const last = index === steps.length - 1
          return (
            <li key={step.id} className={s.step} data-status={step.status} aria-current={isCurrent ? 'step' : undefined}>
              {!last && (
                <span className={s.track} aria-hidden="true">
                  <motion.span
                    className={s.line}
                    initial={false}
                    animate={{ scaleY: step.status === 'done' ? 1 : 0 }}
                    transition={fill}
                  />
                </span>
              )}
              <span className={s.marker} data-marker="">
                <motion.span
                  key={step.status}
                  className={s.markerInner}
                  initial={reduced || !mounted.current ? false : { opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={reduced ? transitions.instant : transitions.press}
                >
                  {step.status === 'done' ? <Check size={iconSize.md} aria-hidden="true" /> : step.status === 'blocked' ? <Lock size={iconSize.sm} aria-hidden="true" /> : index + 1}
                </motion.span>
              </span>
              <div className={s.body}>
                <div className={s.header}>
                  {isCurrent && step.details ? (
                    <button type="button" className={s.titleButton} aria-expanded={open} aria-controls={panel} onClick={() => toggle(step.id)}>
                      {step.title}
                    </button>
                  ) : (
                    <span className={s.titleText}>{step.title}</span>
                  )}
                  <span className={cx(s.badge, step.status === 'blocked' && s.badgeBlocked, isCurrent && s.badgeCurrent)}>{statusLabel[step.status]}</span>
                </div>
                {step.description && <p className={s.description}>{step.description}</p>}
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div
                      id={panel}
                      className={s.details}
                      initial={reduced ? false : collapse.initial}
                      animate={collapse.animate}
                      exit={reduced ? { opacity: 0 } : collapse.exit}
                      transition={fade}
                    >
                      <p className={s.detailsText}>{step.details}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
                {step.action && (
                  <Button
                    size={isCurrent ? 'sm' : 'xs'}
                    variant={isCurrent ? 'primary' : 'secondary'}
                    className={s.action}
                    disabled={step.status === 'upcoming'}
                    onClick={() => press(step)}
                    aria-label={`${step.action}: ${step.title}`}
                  >
                    {step.action}
                  </Button>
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
