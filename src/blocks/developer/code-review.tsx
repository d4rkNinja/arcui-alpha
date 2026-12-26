'use client'
import { useState, type FormEvent } from 'react'
import { Collapse, kit, Mark, Meter, Panel, Row, Step } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const files: Record<string, { sign: ' ' | '+' | '-'; text: string }[]> = {
  'auth.ts': [{ sign: ' ', text: 'export async function signIn(user) {' }, { sign: '-', text: '  return api.post(user)' }, { sign: '+', text: '  const res = await api.post(user)' }, { sign: '+', text: '  return res.session' }, { sign: ' ', text: '}' }],
  'auth.test.ts': [{ sign: '+', text: "test('returns the session', async () => {" }, { sign: '+', text: '  expect(await signIn(user)).toBeDefined()' }, { sign: '+', text: '})' }],
}

/** File tabs with viewed progress, line comments that resolve, and approval. */
export function CodeReview() {
  const [file, setFile] = useState(Object.keys(files)[0])
  const [viewed, setViewed] = useState<string[]>([])
  const [at, setAt] = useState('')
  const [draft, setDraft] = useState('')
  const [threads, setThreads] = useState<{ key: string; text: string; resolved: boolean }[]>([])
  const [approved, setApproved] = useState(false)
  const open = threads.filter((t) => !t.resolved).length
  const add = (e: FormEvent) => { e.preventDefault(); if (draft.trim()) { setThreads([...threads, { key: at, text: draft.trim(), resolved: false }]); setDraft(''); setAt('') } }
  return (
    <Panel title="Return the session from sign in" description={`${viewed.length} of ${Object.keys(files).length} files viewed`}>
      <Meter label="Files viewed" value={viewed.length} max={Object.keys(files).length} />
      <SegmentedControl label="File" value={file} onValueChange={setFile} options={Object.keys(files).map((f) => ({ value: f, label: f }))} />
      <Step id={file}>
        <div className={kit.code} tabIndex={0} role="region" aria-label={`Diff of ${file}`}>
          {files[file].map((l, i) => { const key = `${file}:${i + 1}`; return (
            <div key={key}>
              <button type="button" className={`${kit.bare} ${l.sign === '+' ? kit.success : l.sign === '-' ? kit.danger : ''}`} aria-label={`Comment on line ${i + 1}: ${l.sign}${l.text}`} onClick={() => setAt(at === key ? '' : key)} style={{ whiteSpace: 'pre', width: '100%' }}>{l.sign} {l.text}</button>
              {threads.filter((t) => t.key === key).map((t, k) => <Collapse key={k} open={!t.resolved}><Row className={kit.tile} style={{ flexDirection: 'row' }}><span className={kit.grow}>{t.text}</span><Button size="sm" variant="ghost" onClick={() => setThreads(threads.map((x) => (x === t ? { ...x, resolved: true } : x)))}>Resolve</Button></Row></Collapse>)}
              <Collapse open={at === key}><form onSubmit={add}><Row><input className={`${kit.input} ${kit.grow}`} aria-label={`Comment for line ${i + 1}`} value={draft} onChange={(e) => setDraft(e.target.value)} /><Button size="sm" type="submit">Add</Button></Row></form></Collapse>
            </div>
          ) })}
        </div>
      </Step>
      <Checkbox label={`Mark ${file} as viewed`} checked={viewed.includes(file)} onCheckedChange={(v) => setViewed(v === true ? [...viewed, file] : viewed.filter((x) => x !== file))} />
      {approved ? <Row><Mark /><span role="status">Approved</span></Row> : <Row><Button disabled={open > 0 || viewed.length < Object.keys(files).length} onClick={() => setApproved(true)}>Approve</Button><span className={kit.muted}>{open ? `${open} open threads` : 'View every file to approve'}</span></Row>}
    </Panel>
  )
}
