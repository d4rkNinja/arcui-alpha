'use client'
import { useState, type FormEvent } from 'react'
import { AnimatedList, kit, Meter, Panel, Pill, Row } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { CopyButton } from '../../actions/copy-button/copy-button'
import { AnimatedCounter } from '../animated-counter/animated-counter'

type Invite = { email: string; stage: 0 | 1 | 2 }
const stages = ['Invited', 'Signed up', 'Earned']

/** Share a referral link, invite by email and watch credit add up toward a milestone. */
export function InviteRewards({ link = 'https://example.com/r/demo', reward = 10, goal = 5 }: { link?: string; reward?: number; goal?: number }) {
  const [invites, setInvites] = useState<Invite[]>([{ email: 'sam@example.com', stage: 2 }, { email: 'kai@example.com', stage: 0 }])
  const [email, setEmail] = useState('')
  const earned = invites.filter((i) => i.stage === 2).length
  const add = (e: FormEvent) => { e.preventDefault(); if (/^\S+@\S+\.\S+$/.test(email) && !invites.some((i) => i.email === email)) { setInvites([...invites, { email, stage: 0 }]); setEmail('') } }
  return (
    <Panel title="Give and get credit" description={`You both get $${reward}`}>
      <Row between><span className={`${kit.mono} ${kit.truncate}`}>{link}</span><CopyButton value={link} /></Row>
      <form onSubmit={add}><Row><input className={`${kit.input} ${kit.grow}`} type="email" aria-label="Friend's email" placeholder="friend@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /><Button type="submit">Invite</Button></Row></form>
      <AnimatedList items={invites} getKey={(i) => i.email} label="Invites">
        {(i) => (
          <div className={kit.item}>
            <span className={`${kit.grow} ${kit.truncate}`}>{i.email}</span>
            <Pill tone={i.stage === 2 ? 'success' : i.stage === 1 ? 'accent' : 'neutral'}>{stages[i.stage]}</Pill>
            {i.stage < 2 && <Button size="sm" variant="ghost" aria-label={`Simulate next stage for ${i.email}`} onClick={() => setInvites(invites.map((x) => (x === i ? { ...x, stage: (x.stage + 1) as Invite['stage'] } : x)))}>Simulate</Button>}
          </div>
        )}
      </AnimatedList>
      <Row between><span>Credit earned</span><span className={kit.title}><AnimatedCounter value={earned * reward} prefix="$" /></span></Row>
      <Meter label={`${earned} of ${goal} toward a free month`} value={earned} max={goal} tone={earned >= goal ? 'success' : undefined} />
      <span className={kit.muted} role="status">{earned >= goal ? 'Free month unlocked' : `${goal - earned} more for a free month`}</span>
    </Panel>
  )
}
