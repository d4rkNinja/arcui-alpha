'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { Reorder, motion } from 'motion/react'
import { ArrowDown, ArrowUp, Check, GripVertical, Plus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { AgentPlan } from './agent-plan'
import s from './task-plan.module.css'

export { AgentPlan, sampleSteps } from './agent-plan'
export type { AgentPlanProps, AgentPlanStep, AgentPlanStatus, AgentPlanAction, AgentPlanState } from './agent-plan'

/** Plan preview: an editable draft that is approved and then runs as a live checklist (simulated). */
export function TaskPlanDemo() {
  return <AgentPlan />
}

/** A short release checklist. Add steps from the top, reorder them, then run the list from the footer and watch the spine fill as each step is ticked off. */
export function TaskPlan({
  initial = ['Review the release notes', 'Run the smoke tests', 'Tag version 4.12'],
  title = 'Release checklist',
}: {
  /** The steps the list starts with. */
  initial?: string[]
  /** Heading above the list. */
  title?: string
}) {
  const reduced = useReducedMotion()
  const [steps, setSteps] = useState(initial)
  const [draft, setDraft] = useState('')
  const [at, setAt] = useState(-1)
  const [dragging, setDragging] = useState<string | null>(null)
  const running = at >= 0
  useInterval(() => setAt(at + 1), running && at < steps.length ? 900 : null)
  const move = (i: number, d: number) => { const next = [...steps]; const [item] = next.splice(i, 1); next.splice(i + d, 0, item); setSteps(next) }
  const add = (e: FormEvent) => { e.preventDefault(); const v = draft.trim(); if (v && !steps.includes(v)) { setSteps([...steps, v]); setDraft('') } }
  const status = running ? (at >= steps.length ? 'All steps complete' : `Step ${at + 1} of ${steps.length}`) : 'Draft, edit before running'
  const finished = Math.min(at, steps.length)
  return (
    <section className={s.plan} aria-label={title}>
      <header className={s.head}>
        <h3 className={s.title}>{title}</h3>
        <span className={s.count}>{steps.length} {steps.length === 1 ? 'step' : 'steps'}</span>
      </header>
      {!running && (
        <form className={s.add} onSubmit={add}>
          <input className={s.input} aria-label="New step" placeholder="Add a step" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <Button type="submit" variant="secondary" size="sm"><Plus size={iconSize.sm} aria-hidden="true" />Add</Button>
        </form>
      )}
      <div className={s.listWrap}>
        {running && (
          <div className={s.spine} role="progressbar" aria-label="Plan progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={finished} aria-valuetext={`${finished} of ${steps.length} steps done`}>
            <motion.i className={s.spineFill} initial={false} animate={{ scaleY: steps.length ? finished / steps.length : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
          </div>
        )}
        <Reorder.Group as="ol" axis="y" values={steps} onReorder={(v) => !running && setSteps(v)} className={s.list}>
          {steps.map((step, i) => (
            <Reorder.Item key={step} as="li" value={step} className={cx(s.item, running && i === at && s.current)} data-dragging={dragging === step || undefined} drag={running ? false : 'y'} onDragStart={() => setDragging(step)} onDragEnd={() => setDragging(null)}>
              <span className={s.lead} aria-hidden="true">
                {running ? (i < at ? <span className={cx(s.badge, s.badgeDone)}><Check size={iconSize.xs} /></span> : i === at ? <span className={cx(s.badge, s.badgeNow)}><span className={s.arc} />{i + 1}</span> : <span className={s.badge}>{i + 1}</span>) : <span className={s.badge}>{i + 1}</span>}
              </span>
              <span className={s.text}>{step}</span>
              {!running && (
                <span className={s.tools}>
                  <Button size="sm" iconOnly variant="ghost" aria-label={`Move ${step} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={iconSize.sm} /></Button>
                  <Button size="sm" iconOnly variant="ghost" aria-label={`Move ${step} down`} disabled={i === steps.length - 1} onClick={() => move(i, 1)}><ArrowDown size={iconSize.sm} /></Button>
                  <Button size="sm" iconOnly variant="ghost" aria-label={`Remove ${step}`} onClick={() => setSteps(steps.filter((x) => x !== step))}><X size={iconSize.sm} /></Button>
                  <span className={s.grip} aria-hidden="true"><GripVertical size={iconSize.md} /></span>
                </span>
              )}
            </Reorder.Item>
          ))}
        </Reorder.Group>
      </div>
      <footer className={s.foot}>
        <p className={s.status} aria-live="polite">{status}</p>
        <Button size="sm" disabled={!steps.length} onClick={() => setAt(running ? -1 : 0)}>{running ? 'Edit plan' : 'Run plan'}</Button>
      </footer>
    </section>
  )
}
