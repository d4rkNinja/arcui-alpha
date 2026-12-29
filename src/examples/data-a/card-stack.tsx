/** Demo scene: approving expense claims one at a time, with undo. */
import { useState } from 'react'
import { CircleAlert, CircleCheck, Paperclip } from 'lucide-react'
import { iconSize } from '../../design-system/tokens/tokens'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { CardStack } from '../../components/data-display/card-stack/card-stack'
import s from './card-stack.module.css'

const claims = [
  { id: 'EXP-481', person: 'Priya Nair', team: 'Support', amount: '$86.40', merchant: 'Harbor Street Deli', category: 'Meals', date: 'Mar 3', note: 'Lunch for the on-call handover.', ok: true, check: 'Within meal policy' },
  { id: 'EXP-482', person: 'Tomás Rivera', team: 'Backend', amount: '$1,240.00', merchant: 'Northline Air', category: 'Travel', date: 'Mar 2', note: 'Return flight to the Denver planning week.', ok: true, check: 'Booked 3 weeks ahead' },
  { id: 'EXP-483', person: 'Hana Sato', team: 'Design', amount: '$312.00', merchant: 'Fieldnote Studio', category: 'Software', date: 'Feb 27', note: 'Annual seat for the prototyping tool.', ok: false, check: 'Over the $250 limit' },
  { id: 'EXP-484', person: 'Owen Blake', team: 'QA', amount: '$58.90', merchant: 'City Cab', category: 'Travel', date: 'Feb 26', note: 'Late ride home after the release.', ok: true, check: 'Within travel policy' },
  { id: 'EXP-485', person: 'Leila Haddad', team: 'Frontend', amount: '$449.00', merchant: 'Deskworks', category: 'Equipment', date: 'Feb 24', note: 'Monitor arm and laptop stand.', ok: true, check: 'Within equipment budget' },
]

export function CardStackDemo() {
  const [last, setLast] = useState('')
  return (
    <div className={s.scene}>
      <header className={s.head}>
        <h2 className={s.title}>Expense approvals</h2>
        <p className={s.sub}>March, sample claims</p>
      </header>
      <CardStack
        label="Expense claims"
        showProgress
        cardHeight="calc(var(--unit) * 70)"
        items={claims}
        getKey={(c) => c.id}
        getLabel={(c) => `${c.person}, ${c.amount}`}
        labels={{ left: 'Decline', right: 'Approve' }}
        outcomes={{ left: 'declined', right: 'approved' }}
        onDecide={(c, decision) => setLast(`${decision === 'right' ? 'Approved' : 'Declined'} ${c.id}, simulated`)}
        onUndo={(c) => setLast(`${c.id} is back in the queue`)}
        onReset={() => setLast('')}
        renderCard={(c) => (
          <div className={s.claim}>
            <div className={s.who}>
              <Avatar name={c.person} src={v2Avatar(c.person)} size="md" />
              <span className={s.name}><strong>{c.person}</strong><span>{c.team}</span></span>
              <Badge tone="info">{c.category}</Badge>
            </div>
            <div className={s.sum}>
              <strong>{c.amount}</strong>
              <span>{c.merchant}, {c.date}</span>
            </div>
            <p className={s.note}>{c.note}</p>
            <ul className={s.checks}>
              <li data-ok={c.ok}>{c.ok ? <CircleCheck size={iconSize.sm} aria-hidden="true" /> : <CircleAlert size={iconSize.sm} aria-hidden="true" />}{c.check}</li>
              <li><Paperclip size={iconSize.sm} aria-hidden="true" />Receipt attached</li>
            </ul>
          </div>
        )}
      />
      <p className={s.status} role="status">{last}</p>
    </div>
  )
}
