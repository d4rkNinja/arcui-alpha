/** Demo scene: recent deploys whose status badge morphs in place when one is redeployed. */
import { useEffect, useRef, useState } from 'react'
import { Check, Clock, RotateCw, X } from 'lucide-react'
import { iconSize } from '../../design-system/tokens/tokens'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge, type BadgeTone, type BadgeVariant } from '../../components/data-display/badge/badge'
import s from './badge.module.css'

type State = 'failed' | 'queued' | 'building' | 'ready'
const states: Record<State, { label: string; tone: BadgeTone }> = {
  failed: { label: 'Failed', tone: 'danger' },
  queued: { label: 'Queued', tone: 'neutral' },
  building: { label: 'Building', tone: 'info' },
  ready: { label: 'Ready', tone: 'success' },
}
const labels = ['Production', 'main', 'Last 7 days']

export function BadgeDemo() {
  const [variant, setVariant] = useState<BadgeVariant>('soft')
  const [state, setState] = useState<State>('failed')
  const [filters, setFilters] = useState(labels)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(window.clearTimeout), [])

  function redeploy() {
    timers.current.forEach(window.clearTimeout)
    setState('queued')
    timers.current = [window.setTimeout(() => setState('building'), 900), window.setTimeout(() => setState('ready'), 2900)]
  }

  const icon = state === 'failed' ? <X aria-hidden="true" /> : state === 'queued' ? <Clock aria-hidden="true" /> : state === 'ready' ? <Check aria-hidden="true" /> : undefined
  const busy = state === 'queued' || state === 'building'
  return (
    <div className={s.scene}>
      <section className={s.card} aria-label="Recent deploys">
        <header>
          <h2 className={s.title}>Recent deploys</h2>
          <p className={s.sub}>atlas-web, simulated</p>
        </header>
        <div className={s.labels}>
          {filters.map((label) => <Badge key={label} size="lg" variant={variant} removeLabel={`Remove ${label}`} onRemove={() => setFilters((all) => all.filter((x) => x !== label))}>{label}</Badge>)}
          {filters.length < labels.length && <Button size="sm" variant="ghost" onClick={() => setFilters(labels)}>Restore filters</Button>}
        </div>
        <ul className={s.list}>
          <li className={s.row}>
            <div className={s.what}>
              <strong>Retry declined card payments</strong>
              <span className={s.meta}>
                <Badge size="sm" variant={variant} icon={<Avatar name="Priya Nair" src={v2Avatar('Priya Nair')} size="sm" />}>Priya Nair</Badge>
                4f2c91a
              </span>
            </div>
            <div className={s.side}>
              <Badge size="lg" variant={variant} tone={states[state].tone} icon={icon} dot={state === 'building'} pulse={state === 'building'} role="status">{states[state].label}</Badge>
              <Button size="sm" variant="secondary" disabled={busy} onClick={redeploy}><RotateCw size={iconSize.sm} aria-hidden="true" /> Redeploy</Button>
            </div>
          </li>
          <li className={s.row}>
            <div className={s.what}>
              <strong>Add invoice export to CSV</strong>
              <span className={s.meta}><Badge size="sm" variant={variant} tone="info">Preview</Badge>b81d07e</span>
            </div>
            <div className={s.side}><Badge size="lg" variant={variant} tone="success" icon={<Check aria-hidden="true" />}>Ready</Badge></div>
          </li>
          <li className={s.row}>
            <div className={s.what}>
              <strong>Raise API rate limit</strong>
              <span className={s.meta}><Badge size="sm" variant={variant} tone="warning">Needs review</Badge>2 comments</span>
            </div>
            <div className={s.side}><Badge size="lg" variant={variant} dot>Paused</Badge></div>
          </li>
        </ul>
      </section>
      <SegmentedControl label="Badge style" value={variant} onValueChange={(v) => setVariant(v as BadgeVariant)} options={[{ value: 'soft', label: 'Soft' }, { value: 'outline', label: 'Outline' }]} />
    </div>
  )
}
