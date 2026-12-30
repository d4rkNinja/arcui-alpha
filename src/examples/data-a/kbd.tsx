/** Demo scene: the actions on a support ticket, run by click or by the shortcut beside each one. */
import { useEffect, useRef, useState } from 'react'
import { AlarmClock, CircleCheck, CornerUpLeft, Inbox, UserRound, type LucideIcon } from 'lucide-react'
import { iconSize } from '../../design-system/tokens/tokens'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge, type BadgeTone } from '../../components/data-display/badge/badge'
import { Kbd } from '../../components/data-display/kbd/kbd'
import s from './kbd.module.css'

type State = { label: string; tone: BadgeTone }
const actions: { id: string; label: string; keys: string; icon: LucideIcon; done: string; state?: State }[] = [
  { id: 'reply', label: 'Send reply', keys: 'mod+enter', icon: CornerUpLeft, done: 'Reply sent', state: { label: 'Waiting', tone: 'warning' } },
  { id: 'assign', label: 'Assign to me', keys: 'shift+a', icon: UserRound, done: 'Assigned to you' },
  { id: 'snooze', label: 'Snooze until Monday', keys: 'shift+s', icon: AlarmClock, done: 'Snoozed', state: { label: 'Snoozed', tone: 'neutral' } },
  { id: 'resolve', label: 'Resolve ticket', keys: 'mod+shift+e', icon: CircleCheck, done: 'Ticket resolved', state: { label: 'Solved', tone: 'success' } },
  { id: 'inbox', label: 'Go to inbox', keys: 'g then i', icon: Inbox, done: 'Back to the inbox' },
]
const open: State = { label: 'Open', tone: 'info' }

export function KbdDemo() {
  const [platform, setPlatform] = useState<'mac' | 'pc'>('pc')
  const [state, setState] = useState(open)
  const [mine, setMine] = useState(false)
  const [last, setLast] = useState('Shortcuts work on this page. Actions are simulated.')
  const [flash, setFlash] = useState('')
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function run(action: (typeof actions)[number]) {
    if (action.state) setState(action.state)
    if (action.id === 'assign') setMine(true)
    if (action.id === 'inbox') { setState(open); setMine(false) }
    setLast(`${action.done}, simulated`)
  }
  function click(action: (typeof actions)[number]) {
    run(action)
    window.clearTimeout(timer.current)
    setFlash(action.id)
    timer.current = window.setTimeout(() => setFlash(''), 180)
  }

  return (
    <div className={s.scene}>
      <section className={s.card} aria-label="Ticket actions">
        <header className={s.head}>
          <div className={s.who}>
            <h2 className={s.title}>Charged twice for March</h2>
            <p className={s.sub}>#1042 from Dana Ortiz</p>
          </div>
          {mine && <Avatar name="Priya Nair" src={v2Avatar('Priya Nair')} size="sm" />}
          <Badge size="lg" tone={state.tone}>{state.label}</Badge>
        </header>
        <ul className={s.list}>
          <GlideHighlight hover="li" className={s.glide} />
          {actions.map((action) => (
            <li key={action.id}>
              {/* reuse-ok: The entire shortcut row is a single hit area under GlideHighlight. */}
              <button type="button" className={s.action} onClick={() => click(action)}>
                <action.icon size={iconSize.md} aria-hidden="true" />
                <span className={s.label}>{action.label}</span>
                <Kbd keys={action.keys} platform={platform} listen pressed={flash === action.id} onTrigger={() => run(action)} />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <p className={s.status} role="status">{last}</p>
      <SegmentedControl label="Keyboard" value={platform} onValueChange={(v) => setPlatform(v as 'mac')} options={[{ value: 'mac', label: 'macOS' }, { value: 'pc', label: 'Windows' }]} />
    </div>
  )
}
