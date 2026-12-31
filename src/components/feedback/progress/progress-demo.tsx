/** A simulated contact import. The figures are sample data. */
import { RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Progress } from './progress'
import s from './progress-demo.module.css'

const TOTAL = 2480
const actions = ['Start import', 'Pause', 'Resume import', 'Import again']

/**
 * The button's words. Every label holds its place in one cell, so the button keeps one width, and the old word has
 * gone before the new one appears. Button crossfades labels that change under it; this one changes inside itself.
 */
function ActionLabel({ current }: { current: string }) {
  return (
    <span className={s.action}>
      {actions.map((action) => (
        <span key={action} data-current={action === current || undefined} aria-hidden={action === current ? undefined : true}>
          {action === 'Import again' && <RotateCcw size={iconSize.sm} aria-hidden="true" />}
          {action}
        </span>
      ))}
    </span>
  )
}

export function ProgressDemo() {
  const [value, set] = useState(38)
  const [running, setRunning] = useState(false)
  const [kind, setKind] = useState('Simple')
  const done = value >= 100
  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => {
      const next = Math.min(100, value + 9)
      set(next)
      if (next >= 100) setRunning(false)
    }, 420)
    return () => clearTimeout(timer)
  }, [running, value])
  const unknown = kind === 'Unknown'
  return (
    <div className={s.scene}>
      <div className={s.card}>
        <div className={s.fill}>
          <Progress
            size="lg"
            value={value}
            label={unknown ? 'Reading the file' : done ? 'Contacts imported' : 'Importing contacts'}
            showValue={!unknown}
            indeterminate={unknown}
            detail={unknown ? 'Row count not known yet' : `${Math.round((TOTAL * value) / 100).toLocaleString('en-US')} of ${TOTAL.toLocaleString('en-US')} rows`}
            milestones={kind === 'Milestones' ? [{ at: 25, label: 'Uploaded' }, { at: 60, label: 'Checked' }, { at: 100, label: 'Saved' }] : undefined}
          />
        </div>
        <Button variant={done ? 'secondary' : 'primary'} disabled={unknown} onClick={() => { if (done) set(0); setRunning(!running) }}>
          <ActionLabel current={running ? 'Pause' : done ? 'Import again' : value > 0 ? 'Resume import' : 'Start import'} />
        </Button>
      </div>
      <SegmentedControl label="Variant" value={kind} onValueChange={(next) => { setKind(next); setRunning(false) }} options={['Simple', 'Milestones', 'Unknown'].map((option) => ({ value: option, label: option }))} />
      <p className={s.note}>Sample import, simulated in the browser.</p>
    </div>
  )
}
