import { Clock, Save, Send, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useTimeout } from '../../../hooks/use-timers'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import type { ButtonStatus } from '../button/button'
import { SplitButton } from './split-button'
import s from './split-button-demo.module.css'

/** Publish now, or pick another way from the chevron. The request is simulated and can be made to fail. */
export function SplitButtonDemo() {
  const later = useTimeout()
  const [outcome, setOutcome] = useState('succeeds')
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const [picked, setPicked] = useState('')
  const publish = () => {
    if (status !== 'idle') return
    setPicked('')
    setStatus('loading')
    later(() => {
      setStatus(outcome === 'fails' ? 'error' : 'success')
      later(() => setStatus('idle'), 2000)
    }, 1200)
  }
  return (
    <div className={s.scene}>
      <SplitButton
        size="lg" label="Publish" icon={<Send data-nudge size={iconSize.md} aria-hidden="true" />} status={status} loadingLabel="Publishing" successLabel="Published" errorLabel="Try again" onClick={publish}
        actions={[
          { label: 'Schedule', description: 'Pick a date and time', icon: <Clock size={iconSize.md} />, onSelect: () => setPicked('Schedule chosen. This sample has no calendar.') },
          { label: 'Save draft', description: 'Keep it private for now', icon: <Save size={iconSize.md} />, onSelect: () => setPicked('Draft kept in this sample.') },
          { label: 'Discard draft', icon: <Trash2 size={iconSize.md} />, destructive: true, onSelect: () => setPicked('Draft discarded in this sample.') },
        ]}
      />
      <p className={s.result} role="status">{status === 'success' ? 'Release note published' : status === 'error' ? 'Publishing failed. Press to retry.' : picked}</p>
      <SegmentedControl label="Publish outcome" value={outcome} onValueChange={setOutcome} options={[{ value: 'succeeds', label: 'Succeeds' }, { value: 'fails', label: 'Fails' }]} />
      <p className={s.note}>Sample release note. Nothing is published.</p>
    </div>
  )
}
