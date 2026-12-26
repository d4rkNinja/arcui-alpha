'use client'
import { useState, type FormEvent } from 'react'
import { useTimeout } from '../../../hooks/use-timers'
import { AnimatedList, Collapse, kit, Panel, Row, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { CopyButton } from '../../actions/copy-button/copy-button'

type Secret = { name: string; value: string }
const mask = (v: string) => `${v.slice(0, 4)}••••••••${v.slice(-4)}`

/** Masked keys with timed reveal, copy, remove with undo and a format-checked add form. */
export function SecretManager({ initial = [{ name: 'Demo provider', value: 'sk-demo-1234567890abcd' }], prefix = 'sk-', revealMs = 5000 }: { initial?: Secret[]; prefix?: string; revealMs?: number }) {
  const [secrets, setSecrets] = useState(initial)
  const [shown, setShown] = useState('')
  const [removed, setRemoved] = useState<Secret | null>(null)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ name: '', value: '' })
  const later = useTimeout()
  const valid = draft.value.startsWith(prefix) && draft.value.length >= 12 && !!draft.name.trim() && !secrets.some((s) => s.name === draft.name.trim())
  const save = (e: FormEvent) => { e.preventDefault(); if (!valid) return; setSecrets([...secrets, { name: draft.name.trim(), value: draft.value }]); setDraft({ name: '', value: '' }); setAdding(false) }
  return (
    <Panel title="API keys" actions={<Button size="sm" aria-expanded={adding} onClick={() => setAdding(!adding)}>Add key</Button>}>
      <Collapse open={adding}>
        <form onSubmit={save} className={kit.stack}>
          <input className={kit.input} aria-label="Key name" placeholder="Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input className={kit.input} aria-label="Secret value" type="password" placeholder={`${prefix}…`} value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} />
          <span className={`${kit.small} ${valid ? kit.success : kit.muted}`} role="status">{valid ? 'Format looks right' : `Starts with ${prefix}, at least 12 characters, unique name`}</span>
          <Button type="submit" disabled={!valid}>Save key</Button>
        </form>
      </Collapse>
      <AnimatedList items={secrets} getKey={(s) => s.name} label="Keys">
        {(s) => (
          <div className={`${kit.item} ${kit.wrap}`}>
            <span className={kit.grow}>{s.name}<span className={kit.mono} style={{ display: 'block' }}><Swap id={shown === s.name ? 'clear' : 'mask'}>{shown === s.name ? s.value : mask(s.value)}</Swap></span></span>
            <Button size="sm" variant="ghost" aria-pressed={shown === s.name} onClick={() => { setShown(shown === s.name ? '' : s.name); later(() => setShown(''), revealMs) }}>{shown === s.name ? 'Hide' : 'Reveal'}</Button>
            <CopyButton value={s.value} />
            <Button size="sm" variant="ghost" aria-label={`Remove ${s.name}`} onClick={() => { setSecrets(secrets.filter((x) => x !== s)); setRemoved(s) }}>Remove</Button>
          </div>
        )}
      </AnimatedList>
      {removed && <Row between><span role="status">Removed {removed.name}</span><Button size="sm" variant="secondary" onClick={() => { setSecrets([...secrets, removed]); setRemoved(null) }}>Undo</Button></Row>}
    </Panel>
  )
}
