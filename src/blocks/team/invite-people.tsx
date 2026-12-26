'use client'
import { useState } from 'react'
import { AnimatedList, Initials, kit, Meter, Panel, Pill, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { Select } from '../../components/inputs/select/select'

export function parseInvites(text: string, existing: string[] = []) {
  const all = text.split(/[\s,;]+/).map((v) => v.trim().toLowerCase()).filter(Boolean)
  const valid = [...new Set(all.filter((v) => /^\S+@\S+\.\S+$/.test(v)))].filter((v) => !existing.includes(v))
  return { valid, invalid: all.filter((v) => !/^\S+@\S+\.\S+$/.test(v)) }
}

/** Bulk invite with a role, live validation and a seat meter. */
export function InvitePeople({ seats = 10, used = 4 }: { seats?: number; used?: number }) {
  const [text, setText] = useState('')
  const [role, setRole] = useState('member')
  const [pending, setPending] = useState<{ email: string; role: string }[]>([])
  const { valid, invalid } = parseInvites(text, pending.map((p) => p.email))
  const over = used + pending.length + valid.length > seats
  return (
    <Panel title="Invite people">
      <Textarea label="Email addresses" description="Separate with commas, spaces or new lines." value={text} onChange={(e) => setText(e.target.value)} />
      <Row wrap><Pill tone="success">{valid.length} ready</Pill>{invalid.length > 0 && <Pill tone="danger">{invalid.length} invalid</Pill>}</Row>
      <Select label="Role" value={role} onValueChange={setRole} options={[{ value: 'admin', label: 'Admin' }, { value: 'member', label: 'Member' }, { value: 'guest', label: 'Guest' }]} />
      <Meter label="Seats after invites" value={used + pending.length + valid.length} max={seats} tone={over ? 'danger' : undefined} />
      <span className={kit.muted}>{used + pending.length + valid.length} of {seats} seats</span>
      <Button disabled={!valid.length || over} onClick={() => { setPending([...pending, ...valid.map((email) => ({ email, role }))]); setText('') }}>Send {valid.length || ''} invites</Button>
      <AnimatedList items={pending} getKey={(p) => p.email} label="Pending invites">
        {(p) => <div className={kit.item}><Initials name={p.email} /><span className={`${kit.grow} ${kit.truncate}`}>{p.email}</span><Pill>{p.role}</Pill><Button size="sm" variant="ghost" aria-label={`Cancel invite for ${p.email}`} onClick={() => setPending(pending.filter((x) => x !== p))}>Cancel</Button></div>}
      </AnimatedList>
    </Panel>
  )
}
