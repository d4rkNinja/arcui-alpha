'use client'
import { useState } from 'react'
import { AnimatedList, Collapse, kit, Panel, Pill, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { PasswordStrength } from '../../components/inputs/password-strength/password-strength'
import { TwoFactorSetup } from '../authentication/two-factor-setup'

const initial = [{ id: 'this', device: 'Laptop, Lisbon', current: true }, { id: 'phone', device: 'Phone, Lisbon', current: false }, { id: 'old', device: 'Desktop, Berlin', current: false }]

/** Password change, two-factor enrolment and active session revocation. */
export function SecuritySettings() {
  const [sessions, setSessions] = useState(initial)
  const [open, setOpen] = useState('')
  const [password, setPassword] = useState('')
  const [twoFactor, setTwoFactor] = useState(false)
  const [saved, setSaved] = useState(false)
  return (
    <Panel title="Security">
      <Row between><span>Password</span><Button size="sm" variant="secondary" aria-expanded={open === 'pw'} onClick={() => { setOpen(open === 'pw' ? '' : 'pw'); setSaved(false) }}>Change</Button></Row>
      <Collapse open={open === 'pw'}>
        <div className={kit.stack}>
          <PasswordStrength label="New password" value={password} onValueChange={setPassword} />
          <Button disabled={password.length < 8} onClick={() => { setSaved(true); setPassword(''); setOpen('') }}>Save password</Button>
        </div>
      </Collapse>
      {saved && <p role="status" className={kit.success}>Password updated.</p>}
      <Row between><span>Two-factor {twoFactor ? <Pill tone="success">On</Pill> : <Pill tone="warning">Off</Pill>}</span><Button size="sm" variant="secondary" aria-expanded={open === '2fa'} disabled={twoFactor} onClick={() => setOpen(open === '2fa' ? '' : '2fa')}>Set up</Button></Row>
      <Collapse open={open === '2fa'}><TwoFactorSetup onEnabled={() => { setTwoFactor(true); setOpen('') }} /></Collapse>
      <Row between><h4 className={kit.heading}>Sessions</h4><Button size="sm" variant="danger" disabled={sessions.length < 2} onClick={() => setSessions(sessions.filter((s) => s.current))}>Sign out others</Button></Row>
      <AnimatedList items={sessions} getKey={(s) => s.id} label="Active sessions">
        {(s) => <div className={kit.item}><span className={kit.grow}>{s.device}</span>{s.current ? <Pill tone="accent">This device</Pill> : <Button size="sm" variant="ghost" aria-label={`Revoke ${s.device}`} onClick={() => setSessions(sessions.filter((x) => x.id !== s.id))}>Revoke</Button>}</div>}
      </AnimatedList>
    </Panel>
  )
}
