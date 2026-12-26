'use client'
import { useState, type FormEvent } from 'react'
import { AnimatedList, Collapse, kit, Panel, Pill, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Select } from '../../components/inputs/select/select'
import { InlineConfirm } from '../../components/overlays/inline-confirm/inline-confirm'

type Key = { id: number; name: string; scope: string; tail: string }

/** Create scoped keys, show each secret exactly once, and revoke with confirmation. */
export function ApiKeys() {
  const [keys, setKeys] = useState<Key[]>([{ id: 1, name: 'CI pipeline', scope: 'read', tail: '9f2a' }])
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [scope, setScope] = useState('read')
  const [secret, setSecret] = useState('')
  const create = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const value = `demo_${crypto.randomUUID().replace(/-/g, '')}`
    setKeys([...keys, { id: Date.now(), name: name.trim(), scope, tail: value.slice(-4) }])
    setSecret(value)
    setName('')
    setCreating(false)
  }
  return (
    <Panel title="API keys" actions={<Button size="sm" aria-expanded={creating} onClick={() => { setCreating(!creating); setSecret('') }}>Create key</Button>}>
      <Collapse open={creating}>
        <form className={kit.stack} onSubmit={create}>
          <input className={kit.input} aria-label="Key name" placeholder="What is this key for?" value={name} onChange={(e) => setName(e.target.value)} />
          <Select label="Scope" value={scope} onValueChange={setScope} options={[{ value: 'read', label: 'Read only' }, { value: 'write', label: 'Read and write' }]} />
          <Button type="submit" disabled={!name.trim()}>Create</Button>
        </form>
      </Collapse>
      {secret && <div className={kit.tile} role="status"><span>Copy this key now. It is shown once.</span><Row between><code className={`${kit.mono} ${kit.truncate}`}>{secret}</code><CopyButton value={secret} /></Row><Button size="sm" variant="secondary" onClick={() => setSecret('')}>Done</Button></div>}
      <AnimatedList items={keys} getKey={(k) => k.id} label="Keys">
        {(k) => <div className={`${kit.item} ${kit.wrap}`}><span className={kit.grow}>{k.name}<span className={kit.mono} style={{ display: 'block' }}>••••{k.tail}</span></span><Pill>{k.scope}</Pill><InlineConfirm label="Revoke" consequence={`Requests using ${k.name} will fail.`} onConfirm={() => new Promise<void>((r) => setTimeout(() => { setKeys((x) => x.filter((y) => y.id !== k.id)); r() }, 300))} /></div>}
      </AnimatedList>
      {!keys.length && <p className={kit.muted}>No keys yet.</p>}
    </Panel>
  )
}
