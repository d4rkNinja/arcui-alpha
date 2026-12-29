'use client'
import { AvatarGroup } from '../avatar-group/avatar-group'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { Kanban, type Card } from './kanban'
import s from './kanban.module.css'

const team = ['Ava Mitchell', 'Daniel Kim', 'Emma Collins', 'Marcus Johnson']
const cards: Card[] = [
  { id: '1', title: 'Add single sign-on for Okta', column: 'Done', tag: 'Auth', assignee: 'Ava Mitchell' },
  { id: '5', title: 'Send receipts after each payment', column: 'Done', tag: 'Billing', assignee: 'Marcus Johnson' },
  { id: '2', title: 'Fix invoice PDF totals', column: 'In progress', tag: 'Billing', assignee: 'Daniel Kim' },
  { id: '6', title: 'Retry failed webhooks', column: 'In progress', tag: 'API', assignee: 'Emma Collins' },
  { id: '3', title: 'Write docs', column: 'To do', tag: 'Docs', assignee: 'Emma Collins' },
  { id: '4', title: 'Rate limit the public API', column: 'To do', tag: 'API' },
]

/** A sprint board with the team on it and a two card limit on work in progress. */
export function KanbanDemo() {
  return (
    <div className={s.demo}>
      <header className={s.demoHead}>
        <div>
          <h2 className={s.demoTitle}>Sprint 38</h2>
          <p className={s.demoMeta}>Sample tasks for the platform team</p>
        </div>
        <AvatarGroup size="sm" members={team.map((name) => ({ name, src: v2Avatar(name) }))} />
      </header>
      <Kanban cards={cards} limits={{ 'In progress': 2 }} />
    </div>
  )
}
