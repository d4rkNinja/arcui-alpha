'use client'
import { useState } from 'react'
import SegmentedControl from '../../../components/inputs/segmented-control/segmented-control'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { NotificationCenter, type NotificationItem } from './notification-center'
import s from './notification-center-demo.module.css'

const note = (id: string, name: string, title: string, description: string, time: string, read = false): NotificationItem => ({ id, title, description, time, read, actor: { name, photo: v2Avatar(name) } })

const INBOX: NotificationItem[] = [
  note('1', 'Priya Nair', 'Priya mentioned you', 'Can you check the invoice copy before the review?', '2m'),
  { id: '2', title: 'Deploy finished', description: 'billing-api is live on staging.', time: '18m', tone: 'success' },
  note('3', 'Lena Fischer', 'Lena requested a review', 'Spend alert changes are ready.', '1h'),
  note('4', 'Mateo Rivera', 'Mateo shared a file', 'Rollout plan.pdf', '3h', true),
]

const WORK = [
  ['billing-api', 'Live on staging'],
  ['Spend alerts', 'In review'],
  ['Invoice copy', 'Waiting on Priya'],
  ['Rollout plan', 'Draft'],
] as const

type State = 'unread' | 'read' | 'empty'

/** The bell in an app header, large enough for the panel to open beneath it. Sample notifications. */
export function NotificationCenterDemo() {
  const [state, setState] = useState<State>('unread')
  const list = state === 'empty' ? [] : state === 'read' ? INBOX.map((item) => ({ ...item, read: true })) : INBOX
  return (
    <div className={s.stage}>
      <div className={s.app}>
        <div className={s.bar}>
          <span className={s.name}>Tallyhouse</span>
          <NotificationCenter key={state} notifications={list} align="end" />
        </div>
        {/* The page behind the bell, so the panel opens over real work and not over blank space. */}
        <ul className={s.work} aria-label="Sample work in progress">
          {WORK.map(([name, status]) => <li key={name}><span>{name}</span><span>{status}</span></li>)}
        </ul>
      </div>
      <div className={s.foot}>
        <SegmentedControl label="Inbox state" value={state} onValueChange={(value) => setState(value as State)} options={[{ value: 'unread', label: 'Unread' }, { value: 'read', label: 'All read' }, { value: 'empty', label: 'Empty' }]} />
        <p className={s.note}>Sample notifications. Nothing is sent or saved.</p>
      </div>
    </div>
  )
}
