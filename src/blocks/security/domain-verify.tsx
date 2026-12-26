'use client'
import { useState, type FormEvent } from 'react'
import { useInterval } from '../../hooks/use-timers'
import { kit, Mark, Panel, Pill, Row, Spinner, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'

const records = [{ type: 'CNAME', name: 'app', value: 'edge.example-host.com' }, { type: 'TXT', name: '_verify', value: 'site-verification=demo123' }]

/** Add a domain, copy DNS records and watch each one verify, then issue a certificate. Simulated checks. */
export function DomainVerify() {
  const [domain, setDomain] = useState('')
  const [added, setAdded] = useState('')
  const [checked, setChecked] = useState(0)
  useInterval(() => setChecked(checked + 1), added && checked < records.length + 1 ? 900 : null)
  const done = checked > records.length
  const valid = /^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(domain)
  return (
    <Panel title="Custom domain">
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (valid) { setAdded(domain); setChecked(0) } }}>
        <Row><input className={`${kit.input} ${kit.grow}`} aria-label="Domain" placeholder="app.yourcompany.com" value={domain} onChange={(e) => setDomain(e.target.value)} /><Button type="submit" disabled={!valid}>Add domain</Button></Row>
      </form>
      {added && (
        <>
          <ul className={kit.list} aria-label="DNS records">
            {records.map((r, i) => <li key={r.type} className={`${kit.item} ${kit.wrap}`}><Pill>{r.type}</Pill><span className={kit.mono}>{r.name}</span><span className={`${kit.mono} ${kit.grow} ${kit.truncate}`}>{r.value}</span><CopyButton value={r.value} />{checked > i ? <Pill tone="success">Valid</Pill> : <Spinner label={`Checking ${r.type}`} />}</li>)}
          </ul>
          <Row>{done ? <Mark /> : <Spinner />}<span role="status"><Swap id={String(done)}>{done ? `${added} is verified and the certificate is issued.` : 'Waiting for DNS'}</Swap></span></Row>
          <Button size="sm" variant="ghost" onClick={() => { setAdded(''); setDomain('') }}>Remove domain</Button>
        </>
      )}
    </Panel>
  )
}
