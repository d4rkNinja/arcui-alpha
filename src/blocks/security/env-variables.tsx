'use client'
import { useState } from 'react'
import { AnimatedList, Collapse, kit, Panel, Pill, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Textarea } from '../../components/inputs/textarea/textarea'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

type Env = { key: string; value: string; env: string }
export function parseEnv(text: string) {
  const ok: [string, string][] = [], bad: string[] = []
  for (const line of text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))) {
    const m = line.match(/^([A-Za-z_]\w*)=(.*)$/)
    if (m) ok.push([m[1], m[2].replace(/^"|"$/g, '')])
    else bad.push(line)
  }
  return { ok, bad }
}

/** Environment variables with scope tabs, masked values, .env paste import and a redeploy notice. */
export function EnvVariables() {
  const [vars, setVars] = useState<Env[]>([{ key: 'DATABASE_URL', value: 'postgres://demo', env: 'Production' }, { key: 'LOG_LEVEL', value: 'debug', env: 'Preview' }])
  const [env, setEnv] = useState('Production')
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')
  const [dirty, setDirty] = useState(false)
  const { ok, bad } = parseEnv(text)
  const shown = vars.filter((v) => v.env === env)
  const duplicates = ok.filter(([k]) => shown.some((v) => v.key === k)).length
  const change = (next: Env[]) => { setVars(next); setDirty(true) }
  return (
    <Panel title="Environment variables" actions={<Button size="sm" aria-expanded={adding} onClick={() => setAdding(!adding)}>Import .env</Button>}>
      <SegmentedControl label="Environment" value={env} onValueChange={setEnv} options={['Production', 'Preview', 'Development'].map((e) => ({ value: e, label: e }))} />
      <Collapse open={adding}>
        <div className={kit.stack}>
          <Textarea label="Paste KEY=value lines" value={text} onChange={(e) => setText(e.target.value)} />
          <Row wrap><Pill tone="success">{ok.length} valid</Pill>{duplicates > 0 && <Pill tone="warning">{duplicates} will overwrite</Pill>}{bad.length > 0 && <Pill tone="danger">{bad.length} invalid</Pill>}</Row>
          <Button disabled={!ok.length} onClick={() => { change([...vars.filter((v) => v.env !== env || !ok.some(([k]) => k === v.key)), ...ok.map(([key, value]) => ({ key, value, env }))]); setText(''); setAdding(false) }}>Add to {env}</Button>
        </div>
      </Collapse>
      <AnimatedList items={shown} getKey={(v) => v.env + v.key} label={`${env} variables`}>
        {(v) => <div className={`${kit.item} ${kit.wrap}`}><span className={`${kit.grow} ${kit.mono}`}>{v.key}</span><span className={kit.mono} aria-label="Value hidden">••••••••</span><Button size="sm" variant="ghost" aria-label={`Delete ${v.key}`} onClick={() => change(vars.filter((x) => x !== v))}>Delete</Button></div>}
      </AnimatedList>
      {!shown.length && <p className={kit.muted}>No variables in {env}.</p>}
      {dirty && <Row between className={kit.tile} style={{ flexDirection: 'row' }}><span role="status">Redeploy to apply changes.</span><Button size="sm" onClick={() => setDirty(false)}>Redeploy</Button></Row>}
    </Panel>
  )
}
