'use client'
import { useState } from 'react'
import { useStream } from '../../hooks/use-timers'
import { kit, Panel, Pill, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { Input } from '../../components/inputs/input/input'

export const fillTemplate = (t: string, vars: Record<string, string>) => t.replace(/\{\{(\w+)\}\}/g, (m, k) => vars[k] || m)
export const variablesOf = (t: string) => [...new Set([...t.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))]

/** Edit a prompt template, fill variables, run it, save versions and promote one. */
export function PromptLab() {
  const [template, setTemplate] = useState('Write a {{tone}} update about {{topic}}.')
  const [values, setValues] = useState<Record<string, string>>({ tone: 'short', topic: 'the release' })
  const [versions, setVersions] = useState([template])
  const [prod, setProd] = useState(0)
  const [run, setRun] = useState('')
  const out = useStream(run ? `Sample output for: ${run}` : '', !!run)
  return (
    <Panel title="Prompt template" actions={<Pill tone="success">Production: v<Swap id={prod}>{prod + 1}</Swap></Pill>}>
      <Textarea label="Template" description="Use {{name}} for variables." value={template} onChange={(e) => setTemplate(e.target.value)} />
      <Row wrap>{variablesOf(template).map((v) => <Input key={v} label={v} value={values[v] ?? ''} onChange={(e) => setValues({ ...values, [v]: e.target.value })} />)}</Row>
      <Row wrap><Button onClick={() => { setRun(fillTemplate(template, values)); out.restart() }}>Test run</Button><Button variant="secondary" disabled={versions.includes(template)} onClick={() => setVersions([...versions, template])}>Save version</Button></Row>
      {run && <p className={kit.tile} aria-live="polite">{out.text}</p>}
      <ul className={kit.list} aria-label="Versions">{versions.map((v, i) => <li key={v} className={kit.item}><button type="button" className={`${kit.bare} ${kit.grow} ${kit.truncate}`} onClick={() => setTemplate(v)}>v{i + 1}: {v}</button><Button size="sm" variant="ghost" disabled={prod === i} aria-label={`Promote version ${i + 1}`} onClick={() => setProd(i)}>Promote</Button></li>)}</ul>
    </Panel>
  )
}
