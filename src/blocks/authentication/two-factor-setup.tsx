'use client'
import { useState } from 'react'
import { kit, Mark, Panel, Row, Step, Grid } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { OtpInput } from './otp-input/otp-input'
import { Stepper } from '../../components/feedback/stepper/stepper'

const codes = ['4kd9-22aa', 'p0qm-7v1x', 'z83n-kk20', 'h5tt-9c4e']

/** Authenticator setup: key, code check, backup codes. The demo accepts code 123456; verify on your server. */
export function TwoFactorSetup({ secret = 'JBSW Y3DP EHPK 3PXP', verify = (code: string) => code === '123456', onEnabled }: { secret?: string; verify?: (code: string) => boolean; onEnabled?: () => void }) {
  const [at, setAt] = useState(0)
  const [error, setError] = useState(false)
  const [saved, setSaved] = useState(false)
  const [code, setCode] = useState('')
  return (
    <Panel title="Two-factor authentication" style={{ maxWidth: 'var(--width-dialog)', minHeight: '22rem' }}>
      <Stepper current={at} steps={[{ id: 'key', label: 'Add key' }, { id: 'code', label: 'Verify' }, { id: 'backup', label: 'Backup' }]} />
      <Step id={at}>
        {at === 0 && (<><p>Add this key to your authenticator app.</p><Row between><code className={kit.code}>{secret}</code><CopyButton value={secret} /></Row><Button onClick={() => setAt(1)}>I added it</Button></>)}
        {at === 1 && (<><p>Enter the 6 digit code. Demo code: 123456.</p><OtpInput label="Verification code" value={code} onChange={(c) => { setCode(c); if (c.length < 6) return setError(false); const ok = verify(c); setError(!ok); if (ok) setAt(2) }} />{error && <p role="alert" className={kit.danger}>That code did not match.</p>}<Button variant="ghost" onClick={() => setAt(0)}>Back</Button></>)}
        {at === 2 && (<><p>Store these backup codes somewhere safe.</p><Grid min="8rem">{codes.map((c) => <code key={c} className={kit.tile}>{c}</code>)}</Grid><Checkbox label="I saved my backup codes" checked={saved} onCheckedChange={(v) => setSaved(v === true)} /><Button disabled={!saved} onClick={() => { setAt(3); onEnabled?.() }}>Turn on</Button></>)}
        {at === 3 && <Row><Mark /><span role="status">Two-factor authentication is on.</span></Row>}
      </Step>
    </Panel>
  )
}
