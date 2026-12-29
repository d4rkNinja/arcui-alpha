/** Demo scene: who reviews a release, with people joining and leaving. */
import { useState } from 'react'
import { UserMinus, UserPlus } from 'lucide-react'
import { iconSize } from '../../design-system/tokens/tokens'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import { AvatarGroup, type AvatarGroupMember } from '../../components/data-display/avatar-group/avatar-group'
import s from './avatar-group.module.css'

const people: AvatarGroupMember[] = ([
  ['Priya Nair', 'Product', 'online'],
  ['Tomás Rivera', 'Backend', 'online'],
  ['Hana Sato', 'Design', 'away'],
  ['Owen Blake', 'QA', undefined],
  ['Leila Haddad', 'Frontend', 'online'],
  ['Mateo Ruiz', 'Security', 'busy'],
  ['Grace Lin', 'Docs', undefined],
  ['Arjun Mehta', 'Platform', 'offline'],
] as const).map(([name, detail, status]) => ({ name, detail, status, src: v2Avatar(name) }))

export function AvatarGroupDemo() {
  const [count, setCount] = useState(6)
  return (
    <div className={s.scene}>
      <section className={s.card} aria-label="Release reviewers">
        <div>
          <h2 className={s.title}>Billing release 4.2</h2>
          <p className={s.sub} role="status">{count} {count === 1 ? 'reviewer' : 'reviewers'}, sample data</p>
        </div>
        <AvatarGroup members={people.slice(0, count)} size="lg" expandable label="Reviewers" />
        <div className={s.actions}>
          <Button disabled={count === people.length} onClick={() => setCount(count + 1)}>
            <UserPlus size={iconSize.sm} aria-hidden="true" /> Add reviewer
          </Button>
          <Button variant="secondary" disabled={count === 1} onClick={() => setCount(count - 1)}>
            <UserMinus size={iconSize.sm} aria-hidden="true" /> Remove
          </Button>
        </div>
      </section>
    </div>
  )
}
