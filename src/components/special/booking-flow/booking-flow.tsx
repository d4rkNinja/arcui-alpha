'use client'
import { useState } from 'react'
import { kit, Mark, Panel, Row, Step } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Stepper } from '../../feedback/stepper/stepper'

const steps: [string, string, string[]][] = [['guests', 'Party size', ['1', '2', '4', '6']], ['day', 'Day', ['Today', 'Tomorrow', 'Friday', 'Saturday']], ['time', 'Time', ['18:00', '19:30', '20:00', '21:15']]]

/** A short booking: party, day, time, then a summary. Back keeps earlier choices. */
export function BookingFlow({ onBook }: { onBook?: (b: Record<string, string>) => void }) {
  const [at, setAt] = useState(0)
  const [picked, setPicked] = useState<Record<string, string>>({})
  const done = at >= steps.length
  const step = steps[at]
  return (
    <Panel title="Reserve a table" style={{ maxWidth: 'var(--width-panel)' }}>
      <Stepper steps={steps.map((s) => ({ id: s[0], label: s[1] }))} current={at} />
      <Step id={at}>
        {!done ? (
          <div role="group" aria-label={step[1]} className={kit.grid} style={{ ['--grid-min' as string]: '6rem' }}>
            {step[2].map((o) => (
              <button key={o} type="button" className={kit.choice} aria-pressed={picked[step[0]] === o} onClick={() => { const next = { ...picked, [step[0]]: o }; setPicked(next); setAt(at + 1); if (at === steps.length - 1) onBook?.(next) }}>{o}</button>
            ))}
          </div>
        ) : (
          <Row><Mark /><span role="status">Table for {picked.guests}, {picked.day} at {picked.time}.</span></Row>
        )}
      </Step>
      <Button size="sm" variant="ghost" disabled={at === 0} onClick={() => setAt(at - 1)}>Back</Button>
    </Panel>
  )
}
