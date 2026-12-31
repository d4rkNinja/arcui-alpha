import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { HoverCard, HoverCardProfile } from './hover-card'
import s from './hover-card-demo.module.css'

const people = {
  maya: { name: 'Maya Okafor', role: 'Product designer, Billing', bio: 'Owns invoices and the checkout flow.', projects: 4, reviews: 28, meta: 'Lagos, 14:20 local time' },
  theo: { name: 'Theo Lindqvist', role: 'Platform engineer', bio: 'Looks after deploys, search and the API.', projects: 6, reviews: 41, meta: 'Stockholm, 15:20 local time' },
}

function Mention({ person }: { person: (typeof people)['maya'] }) {
  return (
    <HoverCard content={<HoverCardProfile name={person.name} role={person.role} avatar={v2Avatar(person.name, 192)} bio={person.bio} stats={[{ label: 'Projects', value: person.projects }, { label: 'Reviews', value: person.reviews }]} meta={person.meta} />}>
      <a className={s.mention} href={`#${person.name.split(' ')[0]!.toLowerCase()}`} onClick={(event) => event.preventDefault()}>{person.name}</a>
    </HoverCard>
  )
}

export function HoverCardDemo() {
  return (
    <div className={s.scene}>
      <article className={s.comment}>
        <img src={v2Avatar('Sana Rahman')} alt="" />
        <div>
          <p className={s.by}><strong>Sana Rahman</strong> <span>12 minutes ago</span></p>
          <p className={s.text}><Mention person={people.maya} /> asked <Mention person={people.theo} /> to review the invoice export before Friday.</p>
        </div>
      </article>
      <p className={s.note}>Sample profiles. Point at a name, or tab to it.</p>
    </div>
  )
}
