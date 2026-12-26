'use client'
import { useState } from 'react'
import { kit, Mark, Panel, Row, Step } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { HoldToConfirm } from '../../components/actions/hold-to-confirm/hold-to-confirm'

const offers: Record<string, string> = { 'Too expensive': 'Stay for 30% off the next three months.', 'Missing a feature': 'Tell us which one and keep the plan free for a month.', 'Not using it': 'Pause billing for two months instead.' }

/** Cancellation that answers each reason with an offer and ends in a deliberate hold. */
export function CancelFlow({ onCancel }: { onCancel?: (reason: string) => void }) {
  const [reason, setReason] = useState('')
  const [stage, setStage] = useState<'reason' | 'offer' | 'kept' | 'cancelled'>('reason')
  return (
    <Panel title="Cancel subscription" style={{ maxWidth: 'var(--width-panel)', minHeight: '18rem' }}>
      <Step id={stage}>
        {stage === 'reason' && (<><p>What is the main reason?</p><div role="group" aria-label="Reason" className={kit.stack}>{Object.keys(offers).map((r) => <button key={r} type="button" className={kit.choice} aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}</div><Button disabled={!reason} onClick={() => setStage('offer')}>Continue</Button></>)}
        {stage === 'offer' && (<><p className={kit.heading}>{offers[reason]}</p><Row><Button onClick={() => setStage('kept')}>Accept offer</Button><Button variant="ghost" onClick={() => setStage('reason')}>Back</Button></Row><HoldToConfirm label="Hold to cancel plan" confirmedLabel="Cancelled" onConfirm={() => { setStage('cancelled'); onCancel?.(reason) }} /></>)}
        {stage === 'kept' && <Row><Mark /><span role="status">Offer applied. Your plan stays active.</span></Row>}
        {stage === 'cancelled' && (<><p role="status">Your plan ends at the period end. Your data stays for 30 days.</p><Button variant="secondary" onClick={() => { setStage('reason'); setReason('') }}>Undo cancellation</Button></>)}
      </Step>
    </Panel>
  )
}
