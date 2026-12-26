'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useAsyncAction } from '../../../hooks/use-timers'
import { kit, Mark, Row, Step } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Textarea } from '../../inputs/textarea/textarea'

/** One container that steps from trigger to form to thanks. */
export function FeedbackWidget({ onSubmit }: { onSubmit?: (rating: string, note: string) => Promise<unknown> }) {
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState('')
  const [note, setNote] = useState('')
  const send = useAsyncAction(onSubmit ? () => onSubmit(rating, note) : undefined)
  const state = send.state === 'done' ? 'thanks' : open ? 'form' : 'closed'
  return (
    <motion.div layout className={kit.panel} transition={transitions.layout} style={{ maxWidth: state === 'closed' ? '14rem' : 'var(--width-panel)', borderRadius: 'var(--radius-surface)' }}>
      <Step id={state}>
        {state === 'closed' && <Button variant="secondary" onClick={() => setOpen(true)}>Share feedback</Button>}
        {state === 'form' && (
          <>
            <Row role="group" aria-label="How was it?">
              {['Poor', 'Fine', 'Great'].map((r) => <button key={r} type="button" className={kit.choice} aria-pressed={rating === r} onClick={() => setRating(r)}>{r}</button>)}
            </Row>
            <Textarea label="What should change?" value={note} onChange={(e) => setNote(e.target.value)} />
            {send.state === 'error' && <p role="alert" className={kit.danger}>Sending failed. Your note is still here.</p>}
            <Row>
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button disabled={!rating} loading={send.state === 'pending'} onClick={send.run}>Send</Button>
            </Row>
          </>
        )}
        {state === 'thanks' && (
          <Row between>
            <Row><Mark /><span role="status">Thanks, we read every note.</span></Row>
            <Button size="sm" variant="ghost" onClick={() => { send.reset(); setOpen(false); setRating(''); setNote('') }}>Close</Button>
          </Row>
        )}
      </Step>
    </motion.div>
  )
}
