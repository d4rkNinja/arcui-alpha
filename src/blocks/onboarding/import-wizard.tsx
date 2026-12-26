'use client'
import { useState } from 'react'
import { useInterval } from '../../hooks/use-timers'
import { kit, Panel, Pill, Row, Step } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Select } from '../../components/inputs/select/select'
import { Progress } from '../../components/feedback/progress/progress'

const headers = ['Full name', 'Mail', 'Company']
const initialRows = [['Ana Ruiz', 'ana@example.com', 'Acme'], ['Marc Bell', 'marc-at-example', 'Globex'], ['', 'ines@example.com', 'Initech']]
const fields = [{ value: 'name', label: 'Name' }, { value: 'email', label: 'Email' }, { value: 'company', label: 'Company' }]
const invalid = (field: string, v: string) => (field === 'email' ? !/^\S+@\S+\.\S+$/.test(v) : !v.trim())

/** Map CSV columns, fix highlighted cells, then import in batches. */
export function ImportWizard() {
  const [step, setStep] = useState<'map' | 'fix' | 'import'>('map')
  const [map, setMap] = useState(['name', 'email', 'company'])
  const [rows, setRows] = useState(initialRows)
  const [progress, setProgress] = useState(0)
  useInterval(() => setProgress((p) => Math.min(100, p + 25)), step === 'import' && progress < 100 ? 350 : null)
  const issues = rows.flatMap((r) => r.filter((v, i) => invalid(map[i], v))).length
  return (
    <Panel title="Import contacts" description="Sample CSV">
      <Step id={step}>
        {step === 'map' && (<>{headers.map((h, i) => <Row key={h} between><span>{h} <Pill tone="success">{i === 1 ? '92' : '98'}% match</Pill></span><Select label={`Field for ${h}`} variant="inline" value={map[i]} onValueChange={(v) => setMap(map.map((x, j) => (j === i ? v : x)))} options={fields} /></Row>)}<Button disabled={new Set(map).size !== 3} onClick={() => setStep('fix')}>Check data</Button></>)}
        {step === 'fix' && (<>
          <Row><Pill tone={issues ? 'danger' : 'success'}>{issues} issues</Pill></Row>
          <div className={kit.scroll} tabIndex={0} role="region" aria-label="Rows to import"><table className={kit.table}><thead><tr>{map.map((m) => <th key={m}>{m}</th>)}</tr></thead><tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((v, ci) => <td key={ci}><input className={kit.input} aria-label={`${map[ci]} row ${ri + 1}`} aria-invalid={invalid(map[ci], v)} value={v} onChange={(e) => setRows(rows.map((x, i) => (i === ri ? x.map((y, j) => (j === ci ? e.target.value : y)) : x)))} /></td>)}</tr>)}</tbody></table></div>
          <Row><Button variant="ghost" onClick={() => setStep('map')}>Back</Button><Button disabled={!!issues} onClick={() => { setProgress(0); setStep('import') }}>Import {rows.length} rows</Button></Row>
        </>)}
        {step === 'import' && (<><Progress value={progress} label="Importing" showValue /><p role="status">{progress < 100 ? 'Importing in batches' : `${rows.length} contacts imported.`}</p>{progress >= 100 && <Button variant="secondary" onClick={() => { setRows(initialRows); setStep('map') }}>Import another file</Button>}</>)}
      </Step>
    </Panel>
  )
}
