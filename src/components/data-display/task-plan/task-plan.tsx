'use client'
import { Reorder } from 'motion/react'
import { ArrowDown, ArrowUp, GripVertical, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useInterval } from '../../../hooks/use-timers'
import { kit, Mark, Meter, Panel, Row, Spinner } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { AgentPlan } from './agent-plan'

export { AgentPlan, sampleSteps } from './agent-plan'
export type { AgentPlanProps, AgentPlanStep, AgentPlanStatus, AgentPlanAction, AgentPlanState } from './agent-plan'

/** Agent plan preview: an editable draft that is approved and then runs as a live checklist (simulated). */
export function TaskPlanDemo() {
  return <AgentPlan />
}

/** Edit and reorder a draft plan, then watch it execute as a checklist. */
export function TaskPlan({ initial = ['Audit the current tokens', 'Draft the new scale', 'Migrate components'] }: { initial?: string[] }) {
  const [steps, setSteps] = useState(initial)
  const [draft, setDraft] = useState('')
  const [at, setAt] = useState(-1)
  const running = at >= 0
  useInterval(() => setAt(at + 1), running && at < steps.length ? 900 : null)
  const move = (i: number, d: number) => { const next = [...steps]; const [s] = next.splice(i, 1); next.splice(i + d, 0, s); setSteps(next) }
  const add = (e: FormEvent) => { e.preventDefault(); const v = draft.trim(); if (v && !steps.includes(v)) { setSteps([...steps, v]); setDraft('') } }
  return (
    <Panel title="Plan" description={running ? (at >= steps.length ? 'All steps complete' : `Step ${at + 1} of ${steps.length}`) : 'Draft. Edit before running.'}>
      {running && <Meter label="Plan progress" value={at} max={steps.length} />}
      <Reorder.Group axis="y" values={steps} onReorder={(v) => !running && setSteps(v)} className={kit.list}>
        {steps.map((s, i) => (
          <Reorder.Item key={s} value={s} className={kit.item} drag={running ? false : 'y'}>
            {running ? (i < at ? <Mark size="var(--icon-md)" /> : i === at ? <Spinner /> : <span style={{ width: 'var(--icon-md)' }} />) : <GripVertical size={16} aria-hidden="true" />}
            <span className={kit.grow}>{s}</span>
            {!running && (
              <>
                <Button size="sm" iconOnly variant="ghost" aria-label={`Move ${s} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={14} /></Button>
                <Button size="sm" iconOnly variant="ghost" aria-label={`Move ${s} down`} disabled={i === steps.length - 1} onClick={() => move(i, 1)}><ArrowDown size={14} /></Button>
                <Button size="sm" iconOnly variant="ghost" aria-label={`Remove ${s}`} onClick={() => setSteps(steps.filter((x) => x !== s))}><X size={14} /></Button>
              </>
            )}
          </Reorder.Item>
        ))}
      </Reorder.Group>
      {!running && <form onSubmit={add}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="New step" placeholder="Add a step" value={draft} onChange={(e) => setDraft(e.target.value)} /><Button type="submit" variant="secondary">Add</Button></Row></form>}
      <Row><Button disabled={!steps.length} onClick={() => setAt(running ? -1 : 0)}>{running ? 'Edit plan' : 'Run plan'}</Button></Row>
    </Panel>
  )
}
