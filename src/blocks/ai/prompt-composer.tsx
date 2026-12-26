'use client'
import { useState } from 'react'
import { useInterval } from '../../hooks/use-timers'
import { Collapse, kit, Panel, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Badge } from '../../components/data-display/badge/badge'
import { Select } from '../../components/inputs/select/select'

const commands = ['/summarise', '/translate', '/fix']
const mentions = ['@design', '@api-docs', '@roadmap']

/** The prompt box of an AI app: attachments, / commands, @ mentions, model choice and a stop control. */
export function PromptComposer({ onSend }: { onSend?: (text: string, model: string) => void }) {
  const [text, setText] = useState('')
  const [files, setFiles] = useState<string[]>([])
  const [model, setModel] = useState('balanced')
  const [progress, setProgress] = useState<number | null>(null)
  const [sent, setSent] = useState('')
  useInterval(() => setProgress((p) => (p === null || p >= 100 ? null : p + 10)), progress === null ? null : 250)
  const last = text.split(/\s/).pop() ?? ''
  const options = last.startsWith('/') ? commands : last.startsWith('@') ? mentions : []
  const matches = options.filter((o) => o.startsWith(last))
  const pick = (o: string) => setText(text.slice(0, text.length - last.length) + o + ' ')
  const send = () => { if (!text.trim()) return; setSent(text); onSend?.(text, model); setText(''); setFiles([]); setProgress(0) }
  return (
    <Panel style={{ gap: 'var(--space-2)' }}>
      {sent && <p className={kit.tile} role="status">{progress === null ? 'Answered' : 'Answering'}: {sent}</p>}
      <Row wrap>{files.map((f) => <Badge key={f} onRemove={() => setFiles(files.filter((x) => x !== f))} removeLabel={`Remove ${f}`}>{f}</Badge>)}</Row>
      <textarea className={kit.input} aria-label="Prompt" placeholder="Ask anything. / for commands, @ to mention" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (matches.length && !matches.includes(last)) pick(matches[0]); else send() } }} />
      <Collapse open={matches.length > 0 && !matches.includes(last)}><ul className={kit.list} aria-label="Suggestions">{matches.map((m) => <li key={m}><button type="button" className={kit.choice} onClick={() => pick(m)}>{m}</button></li>)}</ul></Collapse>
      <Row between wrap>
        <Row>
          <label className={kit.choice} style={{ width: 'auto' }}>Attach<input type="file" multiple className={kit.srOnly} onChange={(e) => setFiles([...new Set([...files, ...[...(e.target.files ?? [])].map((f) => f.name)])])} /></label>
          <Select label="Model" variant="inline" value={model} onValueChange={setModel} options={[{ value: 'fast', label: 'Fast' }, { value: 'balanced', label: 'Balanced' }, { value: 'deep', label: 'Deep' }]} />
        </Row>
        {progress === null ? <Button disabled={!text.trim()} onClick={send}>Send</Button> : <Button variant="secondary" onClick={() => setProgress(null)}>Stop ({progress}%)</Button>}
      </Row>
    </Panel>
  )
}
