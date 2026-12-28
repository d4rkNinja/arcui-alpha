'use client'
import { Panel } from '../../kit/kit'
import { AvatarGroup } from '../avatar-group/avatar-group'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { Kanban, type Card } from './kanban'

const team = ['Ava Mitchell', 'Daniel Kim', 'Emma Collins', 'Marcus Johnson']
const cards: Card[] = [
  { id: '1', title: 'Define tokens', column: 'Done', tag: 'Design', assignee: 'Ava Mitchell' },
  { id: '5', title: 'Ship the install command', column: 'Done', tag: 'Code', assignee: 'Marcus Johnson' },
  { id: '2', title: 'Build chart core', column: 'In progress', tag: 'Code', assignee: 'Daniel Kim' },
  { id: '6', title: 'Record motion walkthrough', column: 'In progress', tag: 'Docs', assignee: 'Emma Collins' },
  { id: '3', title: 'Write docs', column: 'To do', tag: 'Docs', assignee: 'Emma Collins' },
  { id: '4', title: 'Audit focus order', column: 'To do', tag: 'A11y' },
]

/** A sprint board with the team on it and a two card limit on work in progress. */
export function KanbanDemo() {
  return (
    <Panel
      title="Sprint 38"
      description="Sample tasks. Drag a card, or move it with its arrows."
      actions={<AvatarGroup size="sm" members={team.map((name) => ({ name, src: v2Avatar(name) }))} />}
    >
      <Kanban cards={cards} limits={{ 'In progress': 2 }} />
    </Panel>
  )
}
