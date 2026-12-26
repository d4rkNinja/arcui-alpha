'use client'
import { useState, type FormEvent } from 'react'
import { AnimatedList, Initials, kit, Panel, Row } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { CopyButton } from '../../actions/copy-button/copy-button'
import { Select } from '../../inputs/select/select'

type Member = { email: string; role: string }
const roles = [{ value: 'view', label: 'Can view' }, { value: 'comment', label: 'Can comment' }, { value: 'edit', label: 'Can edit' }]

/** Invite people, change their role, and undo a removal. */
export function AccessPanel({ initial = [{ email: 'ana@example.com', role: 'edit' }, { email: 'marc@example.com', role: 'view' }], link = 'https://example.com/d/roadmap' }: { initial?: Member[]; link?: string }) {
  const [members, setMembers] = useState(initial)
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [removed, setRemoved] = useState<Member | null>(null)
  const invite = (e: FormEvent) => {
    e.preventDefault()
    const value = email.trim().toLowerCase()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) return setError('Enter a full email address.')
    if (members.some((m) => m.email === value)) return setError('That person already has access.')
    setMembers([...members, { email: value, role: 'view' }])
    setEmail('')
    setError('')
  }
  return (
    <Panel title="Share" description="People with access">
      <form onSubmit={invite} noValidate>
        <Row wrap>
          <input className={`${kit.input} ${kit.grow}`} type="email" aria-label="Email to invite" aria-invalid={!!error} placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit">Invite</Button>
        </Row>
        {error && <p className={`${kit.danger} ${kit.small}`} role="alert">{error}</p>}
      </form>
      <AnimatedList items={members} getKey={(m) => m.email} label="Members">
        {(m) => (
          <div className={`${kit.item} ${kit.wrap}`}>
            <Initials name={m.email} />
            <span className={`${kit.grow} ${kit.truncate}`}>{m.email}</span>
            <Select label={`Role for ${m.email}`} variant="inline" options={roles} value={m.role} onValueChange={(role) => setMembers(members.map((x) => (x.email === m.email ? { ...x, role } : x)))} />
            <Button size="sm" variant="ghost" aria-label={`Remove ${m.email}`} onClick={() => { setMembers(members.filter((x) => x.email !== m.email)); setRemoved(m) }}>Remove</Button>
          </div>
        )}
      </AnimatedList>
      {removed && (
        <Row between>
          <span role="status" className={kit.muted}>Removed {removed.email}</span>
          <Button size="sm" variant="secondary" onClick={() => { setMembers((m) => [...m, removed]); setRemoved(null) }}>Undo</Button>
        </Row>
      )}
      <Row between>
        <span className={`${kit.mono} ${kit.truncate}`}>{link}</span>
        <CopyButton value={link} />
      </Row>
    </Panel>
  )
}
