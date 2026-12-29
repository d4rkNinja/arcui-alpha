/** Demo scene: the people on a support rota, with your own availability as the one control. */
import { useState } from 'react'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Badge } from '../../components/data-display/badge/badge'
import { Avatar, type AvatarProps } from '../../components/data-display/avatar/avatar'
import s from './avatar.module.css'

type Status = NonNullable<AvatarProps['status']>
const statuses: Record<Status, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  online: { label: 'Online', tone: 'success' },
  away: { label: 'Away', tone: 'warning' },
  busy: { label: 'Busy', tone: 'danger' },
  offline: { label: 'Offline', tone: 'neutral' },
}
const team: { name: string; role: string; status: Status; photo?: boolean }[] = [
  { name: 'Priya Nair', role: 'Support lead', status: 'online', photo: true },
  { name: 'Tomás Rivera', role: 'Billing specialist', status: 'busy', photo: true },
  { name: 'Hana Sato', role: 'Technical support', status: 'away' },
  { name: 'Owen Blake', role: 'Weekend cover', status: 'offline' },
]

export function AvatarDemo() {
  const [own, setOwn] = useState<Status>('online')
  return (
    <div className={s.scene}>
      <section className={s.card} aria-label="Support rota">
        <header className={s.head}>
          <Avatar name="Support team" size="lg" shape="square" />
          <div className={s.who}>
            <h2 className={s.title}>Support rota</h2>
            <p className={s.sub}>4 people, sample data</p>
          </div>
        </header>
        <ul className={s.list}>
          {team.map((person, i) => {
            const status = i === 0 ? own : person.status
            return (
              <li key={person.name} className={s.row}>
                <Avatar name={person.name} src={person.photo ? v2Avatar(person.name, 192) : undefined} size="lg" status={status} />
                <div className={s.who}>
                  <strong>{person.name}{i === 0 && <span className={s.you}> (you)</span>}</strong>
                  <span>{person.role}</span>
                </div>
                <Badge tone={statuses[status].tone}>{statuses[status].label}</Badge>
              </li>
            )
          })}
        </ul>
      </section>
      <SegmentedControl label="Your status" value={own} onValueChange={(v) => setOwn(v as Status)} options={(Object.keys(statuses) as Status[]).map((value) => ({ value, label: statuses[value].label }))} />
    </div>
  )
}
