import { Check, Plus, Send, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { Avatar } from '../../data-display/avatar/avatar'
import { Switch } from '../../inputs/switch/switch'
import { ActionSwap } from './action-swap'
import s from './action-swap-demo.module.css'

const people = [
  { name: 'Emma Collins', note: 'Product designer', off: 'Follow', on: 'Following', undo: 'Unfollow', pending: 'Following', said: ['You follow Emma Collins', 'You unfollowed Emma Collins'], icon: <UserPlus size={iconSize.sm} />, person: true, tone: 'accent' as const },
  { name: 'Calm interfaces', note: 'Article, 8 min read', off: 'Save', on: 'Saved', undo: 'Remove', pending: 'Saving', said: ['Saved to your reading list', 'Removed from your reading list'], icon: <Plus size={iconSize.sm} />, person: false, tone: 'quiet' as const },
  { name: 'Ava Mitchell', note: 'Research lead', off: 'Invite', on: 'Invited', undo: 'Revoke', pending: 'Inviting', said: ['Ava Mitchell is invited', 'Invite to Ava Mitchell revoked'], icon: <Send size={iconSize.sm} />, person: true, tone: 'accent' as const },
]

export function ActionSwapDemo() {
  const [offline, setOffline] = useState(false)
  const [message, setMessage] = useState('')
  const send = () => new Promise<void>((resolve, reject) => setTimeout(() => {
    if (!offline) return resolve()
    setMessage('You are offline. Nothing changed.')
    reject(new Error('offline'))
  }, 800))
  return (
    <div className={s.scene}>
      <ul className={s.card}>
        {people.map((p) => (
          <li key={p.name}>
            <Avatar name={p.name} src={p.person ? v2Avatar(p.name) : undefined} shape={p.person ? 'circle' : 'square'} size="md" />
            <span className={s.text}><strong>{p.name}</strong><span>{p.note}</span></span>
            <ActionSwap
              states={[{ id: 'off', label: p.off, icon: p.icon, tone: p.tone }, { id: 'on', label: p.on, icon: <Check size={iconSize.sm} />, tone: 'success', hoverLabel: p.undo, pendingLabel: p.pending }]}
              onAction={send}
              onValueChange={(value) => setMessage(p.said[value === 'on' ? 0 : 1]!)}
            />
          </li>
        ))}
      </ul>
      {/* Reserved, so the switch stays put when the first message arrives. */}
      <p className={s.status} role="status">{message}</p>
      <Switch label="Simulate offline" checked={offline} onCheckedChange={(next) => { setOffline(next); setMessage('') }} />
      <p className={s.note}>Sample people. Nothing is sent.</p>
    </div>
  )
}
