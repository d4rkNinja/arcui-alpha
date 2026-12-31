/** Demo scene: recent deploys whose status badge morphs in place when one is redeployed. Filter chips leave and return in place. */
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Clock, RotateCw, X } from 'lucide-react'
import { fade, transitions } from '../../../design-system/motion/presets'
import { delay, iconSize } from '../../../design-system/tokens/tokens'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Avatar } from '../avatar/avatar'
import { Badge, type BadgeTone, type BadgeVariant } from '../badge/badge'
import s from './badge-demo.module.css'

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
  const chips = useRef<HTMLDivElement>(null)

  /** Removing a chip would drop focus on the page, so it moves to the next one, or to the restore button. */
  function remove(label: string) {
    const index = filters.indexOf(label)
    const rest = filters.filter((x) => x !== label)
    setFilters(rest)
    window.requestAnimationFrame(() => {
      const next = rest[Math.min(index, rest.length - 1)]
      chips.current?.querySelector<HTMLButtonElement>(next ? `[aria-label="Remove ${next}"]` : '[data-restore]')?.focus()
    })
  }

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
        <div ref={chips} className={s.labels}>
          {/* The leaving chip is lifted out of the row and gone quickly, so the rest can close the gap. */}
          <AnimatePresence mode="popLayout" initial={false}>
            {filters.map((label) => <motion.span key={label} layout="position" className={s.chip} {...fade} exit={{ opacity: 0, transition: transitions.instant }} transition={{ ...fade.transition, layout: transitions.layout }}>
              <Badge size="lg" variant={variant} removeLabel={`Remove ${label}`} onRemove={() => remove(label)}>{label}</Badge>
            </motion.span>)}
            {/* It appears once the chips have made room, so it never fades in on top of one. */}
            {filters.length < labels.length && <motion.span key="restore" layout="position" className={s.chip} {...fade} exit={{ opacity: 0, transition: transitions.instant }} transition={{ ...fade.transition, delay: delay.intent, layout: transitions.layout }}>
              <Button size="sm" variant="ghost" data-restore onClick={() => setFilters(labels)}>Restore filters</Button>
            </motion.span>}
          </AnimatePresence>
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
