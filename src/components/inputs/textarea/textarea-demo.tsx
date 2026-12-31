'use client'
import { useState } from 'react'
import Button, { type ButtonStatus } from '../../actions/button/button'
import { useTimeout } from '../../../hooks/use-timers'
import SegmentedControl from '../segmented-control/segmented-control'
import { Textarea } from './textarea'
import styles from './textarea-demo.module.css'

const states = [
  { value: 'ready', label: 'Ready' },
  { value: 'error', label: 'Error' },
  { value: 'read-only', label: 'Read only' },
  { value: 'disabled', label: 'Disabled' },
]

/** A handoff note with a soft limit, and one click to each field state. */
export function TextareaDemo() {
  const [note, setNote] = useState('The billing export is ready for testing. Refunds still show the old totals.')
  const [state, setState] = useState('ready')
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const later = useTimeout()
  const locked = state === 'disabled' || state === 'read-only'

  const save = () => {
    setState('ready')
    setStatus('loading')
    later(() => {
      setStatus('success')
      later(() => setStatus('idle'), 1700)
    }, 800)
  }

  return (
    <div className={styles.scene}>
      <div className={styles.panel}>
        <Textarea label="Handoff note" rows={4} autoResize showCount maxLength={240} value={note} disabled={state === 'disabled'} readOnly={state === 'read-only'}
          description={state === 'read-only' ? 'Only the author can edit this note.' : 'Everyone on the project can read this.'}
          error={state === 'error' ? 'The note could not be saved. Try again.' : undefined}
          onChange={(event) => { setNote(event.target.value); if (state === 'error') setState('ready') }} />
        <div className={styles.actions}>
          <Button status={status} successLabel="Saved" disabled={!note.trim() || locked} onClick={save}>Save note</Button>
        </div>
      </div>
      <SegmentedControl label="State" options={states} value={state} onValueChange={setState} />
      <p className={styles.caption}>Saving is simulated.</p>
    </div>
  )
}
