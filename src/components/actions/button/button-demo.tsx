import { Settings, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Button, type ButtonStatus } from './button'
import s from './button-demo.module.css'

export function ButtonDemo() {
  const [outcome, setOutcome] = useState('succeeds')
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const clear = () => timers.current.splice(0).forEach(clearTimeout)
  useEffect(() => clear, [])
  const upload = () => {
    clear()
    setStatus('loading')
    timers.current.push(setTimeout(() => {
      setStatus(outcome === 'fails' ? 'error' : 'success')
      timers.current.push(setTimeout(() => setStatus('idle'), 2400))
    }, 1300))
  }
  return (
    <div className={s.scene}>
      <div className={s.hero}>
        <Button size="lg" status={status} successLabel="Uploaded" errorLabel="Try again" onClick={upload}><Upload size={iconSize.md} aria-hidden="true" /> Upload file</Button>
        {/* Its line is always there, so the variants below never jump when the result arrives. */}
        <p className={s.result} role="status">{status === 'success' ? 'q3-report.pdf uploaded' : status === 'error' ? 'The upload failed. Press to retry.' : ''}</p>
      </div>
      <div className={s.variants}>
        <Button variant="secondary">Save draft</Button>
        <Button variant="soft">Preview</Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="danger">Delete</Button>
        <Button variant="secondary" iconOnly aria-label="Settings"><Settings size={iconSize.md} aria-hidden="true" /></Button>
      </div>
      <SegmentedControl label="Upload outcome" value={outcome} onValueChange={setOutcome} options={[{ value: 'succeeds', label: 'Succeeds' }, { value: 'fails', label: 'Fails' }]} />
      <p className={s.note}>Sample upload. No file leaves your browser.</p>
    </div>
  )
}
